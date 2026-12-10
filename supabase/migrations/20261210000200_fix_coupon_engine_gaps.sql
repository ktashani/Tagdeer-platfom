-- ============================================================================
-- Migration: 20261210000200_fix_coupon_engine_gaps.sql
-- Purpose: Fixes all verified backend gaps in Tagdeer's Coupon & Loyalty Engine:
--   1. Shared atomic `_issue_coupon_from_campaign()` helper:
--      - Consumes imported POS codes (`source = 'merchant_import'`,
--        `imported_codes[0]`) atomically with `FOR UPDATE` row lock before
--        falling back to `generate_coupon_serial()`.
--      - Caps coupon `valid_until` at `LEAST(NOW() + 30 days, campaign.expiry_date)`.
--      - Automatically sets `merchant_coupons.status = 'exhausted'` when
--        `remaining_quantity` hits 0.
--   2. Adds `grant_resolution_coupon(p_thread_id, p_campaign_id)` so
--      `/merchant/inbox` `RESOLUTION_ONLY` apology coupons actually mint a
--      redeemable `user_coupons` row (`source = 'RESOLUTION'`), backfill
--      `resolution_threads.consumer_id` if null, and attach the serial to chat.
--   3. Updates `grant_direct_coupon()` & `submit_vote()` to share
--      `_issue_coupon_from_campaign()`, respect dynamic `platform_config`
--      (`max_coupons_per_week`, `second_coupon_min_gader`), update
--      `total_coupons_earned`, and return `item_name` & `title` in payload.
--   4. Fixes `merchant_verify_coupon()`, `redeem_coupon()`, and adds
--      `lookup_coupon_for_redemption()` + `get_recent_merchant_redemptions()`
--      so `/merchant/verify` and `/redeem/[serial]` work against live schema
--      (using `serial_code` + campaign join + owner/team member authorization).
--   5. Fixes `expire_coupons_batch()` so `claimed_count` decrements directly
--      from the batch of newly expired coupons (no fragile 2-min window) and
--      expires overdue `merchant_coupons` campaigns.
-- ============================================================================

-- ── 1. Shared Internal Coupon Issuance Helper ────────────────────────────────
CREATE OR REPLACE FUNCTION public._issue_coupon_from_campaign(
    p_campaign_id uuid,
    p_target_user_id uuid,
    p_source text,
    p_trigger_type text,
    p_audit_business_id uuid DEFAULT NULL,
    p_difficulty integer DEFAULT NULL,
    p_weight numeric DEFAULT 1.0
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_mc RECORD;
    v_now TIMESTAMPTZ := NOW();
    v_serial TEXT;
    v_valid_until TIMESTAMPTZ;
    v_new_remaining INT;
    v_imported JSONB;
BEGIN
    SELECT mc.*, b.name AS business_name
    INTO v_mc
    FROM public.merchant_coupons mc
    JOIN public.businesses b ON b.id = mc.business_id
    WHERE mc.id = p_campaign_id
    FOR UPDATE OF mc;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Campaign not found');
    END IF;

    IF v_mc.status <> 'active' THEN
        RETURN jsonb_build_object('success', false, 'error', 'Campaign is not active');
    END IF;

    IF v_mc.expiry_date IS NOT NULL AND v_mc.expiry_date <= v_now THEN
        UPDATE public.merchant_coupons SET status = 'expired', updated_at = v_now WHERE id = p_campaign_id;
        RETURN jsonb_build_object('success', false, 'error', 'Campaign has expired');
    END IF;

    IF COALESCE(v_mc.remaining_quantity, 0) <= 0 THEN
        UPDATE public.merchant_coupons SET status = 'exhausted', updated_at = v_now WHERE id = p_campaign_id;
        RETURN jsonb_build_object('success', false, 'error', 'No coupons remaining in this campaign');
    END IF;

    -- Pop next external POS code if campaign was imported with codes
    v_imported := COALESCE(v_mc.imported_codes, '[]'::jsonb);
    IF v_mc.source = 'merchant_import' AND jsonb_typeof(v_imported) = 'array' AND jsonb_array_length(v_imported) > 0 THEN
        v_serial := NULLIF(TRIM(v_imported ->> 0), '');
        v_imported := v_imported - 0;
    END IF;

    IF v_serial IS NULL THEN
        v_serial := public.generate_coupon_serial(v_mc.business_name);
    END IF;

    v_valid_until := v_now + INTERVAL '30 days';
    IF v_mc.expiry_date IS NOT NULL AND v_mc.expiry_date < v_valid_until THEN
        v_valid_until := v_mc.expiry_date;
    END IF;

    INSERT INTO public.user_coupons (campaign_id, user_id, serial_code, source, status, valid_until)
    VALUES (p_campaign_id, p_target_user_id, v_serial, p_source, 'ACTIVE', v_valid_until);

    v_new_remaining := GREATEST(0, v_mc.remaining_quantity - 1);

    UPDATE public.merchant_coupons
    SET remaining_quantity = v_new_remaining,
        claimed_count = COALESCE(claimed_count, 0) + 1,
        imported_codes = v_imported,
        status = CASE WHEN v_new_remaining <= 0 THEN 'exhausted' ELSE status END,
        updated_at = v_now
    WHERE id = p_campaign_id;

    INSERT INTO public.coupon_audit_log (
        coupon_id,
        profile_id,
        business_id,
        serial_code,
        trigger_type,
        difficulty_level,
        weight_at_creation
    )
    VALUES (
        p_campaign_id,
        p_target_user_id,
        COALESCE(p_audit_business_id, v_mc.business_id),
        v_serial,
        p_trigger_type,
        p_difficulty,
        p_weight
    );

    RETURN jsonb_build_object(
        'success', true,
        'serial', v_serial,
        'valid_until', v_valid_until,
        'business_id', v_mc.business_id,
        'business_name', v_mc.business_name,
        'title', v_mc.title,
        'item_name', v_mc.item_name,
        'offer_type', v_mc.offer_type,
        'discount_value', v_mc.discount_value
    );
END;
$function$;

REVOKE ALL ON FUNCTION public._issue_coupon_from_campaign(uuid, uuid, text, text, uuid, integer, numeric) FROM PUBLIC, anon, authenticated;

-- ── 2. Update grant_direct_coupon() (VIP_SCAN / DIRECT) ──────────────────────
CREATE OR REPLACE FUNCTION public.grant_direct_coupon(
    p_campaign_id uuid,
    p_target_user_id uuid,
    p_merchant_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_campaign RECORD;
    v_target_profile RECORD;
    v_issue_res JSONB;
BEGIN
    IF COALESCE(auth.role(), '') <> 'service_role'
       AND (auth.uid() IS NULL OR auth.uid() <> p_merchant_id) THEN
        RETURN jsonb_build_object('success', false, 'error', 'Unauthorized caller');
    END IF;

    SELECT mc.*, b.name AS business_name, b.claimed_by
    INTO v_campaign
    FROM public.merchant_coupons mc
    JOIN public.businesses b ON b.id = mc.business_id
    WHERE mc.id = p_campaign_id;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Campaign not found');
    END IF;

    IF v_campaign.claimed_by IS NULL
       OR (v_campaign.claimed_by <> p_merchant_id AND NOT public.is_business_team_member(p_merchant_id, v_campaign.business_id)) THEN
        RETURN jsonb_build_object('success', false, 'error', 'Not authorized — you do not own this business');
    END IF;

    SELECT id, phone_verified, full_name, gader_points, vip_tier
    INTO v_target_profile
    FROM public.profiles
    WHERE id = p_target_user_id;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Target user not found');
    END IF;

    IF NOT COALESCE(v_target_profile.phone_verified, FALSE) THEN
        RETURN jsonb_build_object('success', false, 'error', 'User must have a verified phone to receive coupons');
    END IF;

    IF EXISTS (
        SELECT 1 FROM public.user_coupons
        WHERE campaign_id = p_campaign_id
          AND user_id = p_target_user_id
          AND status = 'ACTIVE'
    ) THEN
        RETURN jsonb_build_object('success', false, 'error', 'User already has an active coupon from this campaign');
    END IF;

    v_issue_res := public._issue_coupon_from_campaign(
        p_campaign_id,
        p_target_user_id,
        'DIRECT',
        'merchant_direct',
        v_campaign.business_id,
        NULL,
        1.0
    );

    IF NOT COALESCE((v_issue_res->>'success')::BOOLEAN, FALSE) THEN
        RETURN v_issue_res;
    END IF;

    RETURN jsonb_build_object(
        'success', true,
        'serial', v_issue_res->>'serial',
        'campaign_name', CASE
            WHEN v_campaign.offer_type = 'free_item' THEN COALESCE(NULLIF(v_campaign.item_name, ''), NULLIF(v_campaign.title, ''), 'Free Item')
            ELSE v_campaign.discount_value || CASE WHEN v_campaign.offer_type = 'percentage' THEN '%' ELSE ' LYD' END || ' Off'
        END,
        'business_name', v_campaign.business_name,
        'valid_until', v_issue_res->>'valid_until',
        'user_name', COALESCE(v_target_profile.full_name, 'Tagdeer User')
    );
END;
$function$;

REVOKE ALL ON FUNCTION public.grant_direct_coupon(uuid, uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.grant_direct_coupon(uuid, uuid, uuid) TO authenticated, service_role;

-- ── 3. Add grant_resolution_coupon() for Inbox Apology / Recovery Coupons ────
CREATE OR REPLACE FUNCTION public.grant_resolution_coupon(
    p_thread_id uuid,
    p_campaign_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_caller UUID := auth.uid();
    v_thread RECORD;
    v_consumer_id UUID;
    v_campaign RECORD;
    v_issue_res JSONB;
    v_offer_label TEXT;
    v_msg_text TEXT;
    v_msg_row RECORD;
BEGIN
    IF COALESCE(auth.role(), '') <> 'service_role' AND v_caller IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Not authenticated');
    END IF;

    SELECT rt.*, b.claimed_by, b.name AS business_name
    INTO v_thread
    FROM public.resolution_threads rt
    JOIN public.businesses b ON b.id = rt.business_id
    WHERE rt.id = p_thread_id;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Resolution thread not found');
    END IF;

    IF COALESCE(auth.role(), '') <> 'service_role'
       AND v_thread.claimed_by IS DISTINCT FROM v_caller
       AND v_thread.merchant_id IS DISTINCT FROM v_caller
       AND NOT public.is_business_team_member(v_caller, v_thread.business_id) THEN
        RETURN jsonb_build_object('success', false, 'error', 'Not authorized for this business thread');
    END IF;

    v_consumer_id := v_thread.consumer_id;
    IF v_consumer_id IS NULL AND v_thread.log_id IS NOT NULL THEN
        SELECT l.profile_id INTO v_consumer_id
        FROM public.logs l
        WHERE l.id = v_thread.log_id;

        IF v_consumer_id IS NOT NULL THEN
            UPDATE public.resolution_threads
            SET consumer_id = v_consumer_id
            WHERE id = p_thread_id;
        END IF;
    END IF;

    IF v_consumer_id IS NULL THEN
        RETURN jsonb_build_object(
            'success', false,
            'error', 'هذه الشكوى مقدمة من زائر غير مسجل ولا يمكن إرسال كوبون لمحفظته — Anonymous complaint has no verified wallet account'
        );
    END IF;

    SELECT * INTO v_campaign
    FROM public.merchant_coupons
    WHERE id = p_campaign_id
      AND business_id = v_thread.business_id;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Campaign does not belong to this business');
    END IF;

    IF EXISTS (
        SELECT 1 FROM public.user_coupons
        WHERE campaign_id = p_campaign_id
          AND user_id = v_consumer_id
          AND status = 'ACTIVE'
    ) THEN
        RETURN jsonb_build_object('success', false, 'error', 'User already holds an active coupon from this campaign');
    END IF;

    v_issue_res := public._issue_coupon_from_campaign(
        p_campaign_id,
        v_consumer_id,
        'RESOLUTION',
        'resolution_apology',
        v_thread.business_id,
        NULL,
        1.0
    );

    IF NOT COALESCE((v_issue_res->>'success')::BOOLEAN, FALSE) THEN
        RETURN v_issue_res;
    END IF;

    v_offer_label := CASE
        WHEN v_campaign.offer_type = 'percentage' THEN COALESCE(v_campaign.discount_value::TEXT, '') || '%'
        WHEN v_campaign.offer_type = 'fixed' THEN COALESCE(v_campaign.discount_value::TEXT, '') || ' LYD'
        WHEN v_campaign.offer_type = 'free_item' THEN COALESCE(NULLIF(v_campaign.item_name, ''), NULLIF(v_campaign.title, ''), 'Free Item')
        ELSE COALESCE(NULLIF(v_campaign.title, ''), 'Offer')
    END;

    v_msg_text := format(
        'Apology Coupon Issued: %s (%s) — Code: %s',
        COALESCE(NULLIF(v_campaign.title, ''), v_offer_label),
        v_offer_label,
        v_issue_res->>'serial'
    );

    INSERT INTO public.resolution_messages (thread_id, sender_id, sender_role, message, coupon_id)
    VALUES (p_thread_id, COALESCE(v_caller, v_thread.claimed_by), 'merchant', v_msg_text, p_campaign_id)
    RETURNING * INTO v_msg_row;

    UPDATE public.resolution_threads
    SET updated_at = NOW()
    WHERE id = p_thread_id;

    RETURN jsonb_build_object(
        'success', true,
        'serial', v_issue_res->>'serial',
        'valid_until', v_issue_res->>'valid_until',
        'message_row', to_jsonb(v_msg_row)
    );
END;
$function$;

REVOKE ALL ON FUNCTION public.grant_resolution_coupon(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.grant_resolution_coupon(uuid, uuid) TO authenticated, service_role;

-- ── 4. Update submit_vote() with platform_config limits, imported codes & exhausted flip ──
CREATE OR REPLACE FUNCTION public.submit_vote(
    p_business_id uuid,
    p_interaction_type text,
    p_reason_text text DEFAULT NULL::text,
    p_profile_id uuid DEFAULT NULL::uuid,
    p_fingerprint text DEFAULT NULL::text,
    p_is_flagged boolean DEFAULT false,
    p_receipt_url text DEFAULT NULL::text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_log_id BIGINT;
    v_weight NUMERIC := 1.0;
    v_now TIMESTAMPTZ := NOW();
    v_cooldown_count INT;
    v_anon_count INT;
    v_past_vote_count INT := 0;
    v_new_gader INT;
    v_profile_role TEXT;
    v_profile_gader INT;
    v_profile_phone_verified BOOLEAN := FALSE;
    v_shield_level INT := 0;
    v_claimed_by UUID;
    v_coupon_awarded JSONB := NULL;
BEGIN
    -- A0. AUTHENTICATION SPOOF GUARD
    IF p_profile_id IS NOT NULL
       AND COALESCE(auth.role(), '') <> 'service_role'
       AND (auth.uid() IS NULL OR p_profile_id <> auth.uid()) THEN
        RETURN jsonb_build_object('error', 'unauthorized_profile');
    END IF;

    -- A. PROFILE LOOKUP & MERCHANT BLOCK
    IF p_profile_id IS NOT NULL THEN
        SELECT role::TEXT, gader_points, COALESCE(phone_verified, FALSE)
        INTO v_profile_role, v_profile_gader, v_profile_phone_verified
        FROM public.profiles
        WHERE id = p_profile_id;

        IF v_profile_role = 'merchant' THEN
            RETURN jsonb_build_object('error', 'Merchant accounts cannot vote');
        END IF;
    END IF;

    -- B. SHIELD ENFORCEMENT
    SELECT COALESCE(b.shield_level, 0), b.claimed_by
    INTO v_shield_level, v_claimed_by
    FROM public.businesses b
    WHERE b.id = p_business_id;

    IF v_shield_level >= 1 AND p_interaction_type = 'complain' THEN
        IF p_profile_id IS NULL OR NOT v_profile_phone_verified THEN
            RETURN jsonb_build_object('error', 'shield_requires_verification');
        END IF;
    END IF;

    IF v_shield_level >= 2 AND p_interaction_type = 'complain' THEN
        IF p_receipt_url IS NULL OR p_receipt_url = '' THEN
            RETURN jsonb_build_object('error', 'shield_requires_receipt');
        END IF;
    END IF;

    -- C. ANONYMOUS DAILY LIMIT (5 votes / 24 hours)
    IF p_profile_id IS NULL AND p_fingerprint IS NOT NULL THEN
        SELECT COUNT(*) INTO v_anon_count
        FROM public.logs
        WHERE fingerprint = p_fingerprint
          AND created_at > v_now - INTERVAL '24 hours';

        IF v_anon_count >= 5 THEN
            RETURN jsonb_build_object('error', 'anonymous_daily_limit');
        END IF;
    END IF;

    -- D. 24-HOUR SAME-BUSINESS COOLDOWN
    IF p_profile_id IS NOT NULL THEN
        SELECT COUNT(*) INTO v_cooldown_count
        FROM public.logs
        WHERE business_id = p_business_id
          AND profile_id = p_profile_id
          AND created_at > v_now - INTERVAL '24 hours';
    ELSE
        SELECT COUNT(*) INTO v_cooldown_count
        FROM public.logs
        WHERE business_id = p_business_id
          AND fingerprint = p_fingerprint
          AND created_at > v_now - INTERVAL '24 hours';
    END IF;

    IF v_cooldown_count > 0 THEN
        RETURN jsonb_build_object('error', 'cooldown_active');
    END IF;

    -- E. WEIGHT CALCULATION (Tier Multipliers & 30-Day Diminishing Returns)
    IF p_profile_id IS NOT NULL THEN
        SELECT COUNT(*) INTO v_past_vote_count
        FROM public.logs
        WHERE business_id = p_business_id
          AND profile_id = p_profile_id
          AND created_at > v_now - INTERVAL '30 days';

        IF v_past_vote_count = 0 THEN
            v_weight := 1.0;
        ELSIF v_past_vote_count = 1 THEN
            v_weight := 0.5;
        ELSE
            v_weight := 0.25;
        END IF;

        IF v_profile_gader IS NOT NULL THEN
            IF v_profile_gader >= 20000 THEN
                v_weight := v_weight * 2.5;
            ELSIF v_profile_gader >= 5000 THEN
                v_weight := v_weight * 2.0;
            ELSIF v_profile_gader >= 1000 THEN
                v_weight := v_weight * 1.5;
            END IF;
        END IF;
    ELSE
        v_weight := 0.25;
    END IF;

    -- F. INSERT LOG
    INSERT INTO public.logs (
        business_id,
        interaction_type,
        reason_text,
        profile_id,
        fingerprint,
        weight,
        is_flagged,
        receipt_url,
        created_at
    ) VALUES (
        p_business_id,
        p_interaction_type,
        p_reason_text,
        p_profile_id,
        p_fingerprint,
        v_weight,
        p_is_flagged,
        p_receipt_url,
        v_now
    )
    RETURNING id INTO v_log_id;

    -- G. AWARD GADER POINTS (+10 per vote) & NEUTRAL CROSS-DISCOVERY COUPON POOL
    v_new_gader := NULL;
    IF p_profile_id IS NOT NULL THEN
        UPDATE public.profiles
        SET gader_points = COALESCE(gader_points, 0) + 10
        WHERE id = p_profile_id
        RETURNING gader_points INTO v_new_gader;

        IF v_new_gader >= 200 AND v_profile_phone_verified = TRUE AND NOT COALESCE(p_is_flagged, FALSE) THEN
            DECLARE
                v_weekly_logs INT;
                v_difficulty INT;
                v_coupons_this_week INT;
                v_threshold INT;
                v_max_weekly INT := 1;
                v_second_min_gader INT := 500;
                v_weekly_cap INT := 1;
                v_selected_campaign_id UUID;
                v_issue_res JSONB;
            BEGIN
                SELECT COALESCE((SELECT TRIM(BOTH '"' FROM value::TEXT)::INT FROM public.platform_config WHERE key = 'max_coupons_per_week'), 1)
                INTO v_max_weekly;

                SELECT COALESCE((SELECT TRIM(BOTH '"' FROM value::TEXT)::INT FROM public.platform_config WHERE key = 'second_coupon_min_gader'), 500)
                INTO v_second_min_gader;

                v_weekly_cap := CASE
                    WHEN v_new_gader >= v_second_min_gader THEN GREATEST(v_max_weekly, 2)
                    ELSE v_max_weekly
                END;

                SELECT weekly_log_count, coupon_difficulty_level, coupons_earned_this_week
                INTO v_weekly_logs, v_difficulty, v_coupons_this_week
                FROM public.profiles WHERE id = p_profile_id;

                IF COALESCE(v_coupons_this_week, 0) < v_weekly_cap THEN
                    v_threshold := 3 + COALESCE(v_difficulty, 1);

                    IF COALESCE(v_weekly_logs, 0) + 1 >= v_threshold THEN
                        SELECT mc.id
                        INTO v_selected_campaign_id
                        FROM public.merchant_coupons mc
                        WHERE mc.status = 'active'
                          AND mc.remaining_quantity > 0
                          AND (mc.expiry_date IS NULL OR mc.expiry_date > v_now)
                          AND mc.distribution_rule = 'PUBLIC_POOL'
                          -- Fair Judge Anti-Bribery Rule: NEVER award a coupon for the same business just voted on
                          AND mc.business_id <> p_business_id
                          AND (
                              mc.target_tier = 'ALL' OR
                              (mc.target_tier = 'VIP_ONLY' AND v_new_gader >= 20000) OR
                              (mc.target_tier = 'GOLD_ONLY' AND v_new_gader >= 5000) OR
                              (mc.target_tier = 'SILVER_ONLY' AND v_new_gader >= 1000) OR
                              (mc.target_tier = 'BRONZE_ONLY' AND v_new_gader < 1000)
                          )
                        ORDER BY
                          (EXISTS (SELECT 1 FROM public.logs l WHERE l.business_id = mc.business_id AND l.profile_id = p_profile_id)) ASC,
                          (EXISTS (SELECT 1 FROM public.user_coupons uc JOIN public.merchant_coupons mc2 ON uc.campaign_id = mc2.id WHERE mc2.business_id = mc.business_id AND uc.user_id = p_profile_id AND uc.status = 'REDEEMED')) ASC,
                          RANDOM()
                        LIMIT 1;

                        IF v_selected_campaign_id IS NOT NULL THEN
                            v_issue_res := public._issue_coupon_from_campaign(
                                v_selected_campaign_id,
                                p_profile_id,
                                'POOL',
                                'vote_reward',
                                p_business_id,
                                v_difficulty,
                                v_weight
                            );

                            IF COALESCE((v_issue_res->>'success')::BOOLEAN, FALSE) THEN
                                UPDATE public.profiles SET
                                    weekly_log_count = 0,
                                    coupon_difficulty_level = COALESCE(coupon_difficulty_level, 1) + 1,
                                    coupons_earned_this_week = COALESCE(coupons_earned_this_week, 0) + 1,
                                    total_coupons_earned = COALESCE(total_coupons_earned, 0) + 1
                                WHERE id = p_profile_id;

                                v_coupon_awarded := jsonb_build_object(
                                    'campaign_id', v_selected_campaign_id,
                                    'serial', v_issue_res->>'serial',
                                    'business', v_issue_res->>'business_name',
                                    'title', v_issue_res->>'title',
                                    'item_name', v_issue_res->>'item_name',
                                    'discount_value', v_issue_res->'discount_value',
                                    'offer_type', v_issue_res->>'offer_type'
                                );
                            ELSE
                                UPDATE public.profiles SET weekly_log_count = COALESCE(weekly_log_count, 0) + 1 WHERE id = p_profile_id;
                            END IF;
                        ELSE
                            UPDATE public.profiles SET weekly_log_count = COALESCE(weekly_log_count, 0) + 1 WHERE id = p_profile_id;
                        END IF;
                    ELSE
                        UPDATE public.profiles SET weekly_log_count = COALESCE(weekly_log_count, 0) + 1 WHERE id = p_profile_id;
                    END IF;
                ELSE
                    UPDATE public.profiles SET weekly_log_count = COALESCE(weekly_log_count, 0) + 1 WHERE id = p_profile_id;
                END IF;
            END;
        END IF;
    END IF;

    RETURN jsonb_build_object(
        'log_id', v_log_id,
        'weight', v_weight,
        'created_at', v_now,
        'new_gader_total', v_new_gader,
        'past_vote_count', v_past_vote_count,
        'reason_text', p_reason_text,
        'profile_id', p_profile_id,
        'fingerprint', p_fingerprint,
        'coupon_awarded', v_coupon_awarded
    );
END;
$function$;

-- ── 5. Redeem & Lookup RPCs (Sync merchant_verified_at, fix /merchant/verify & /redeem/[serial]) ──
CREATE OR REPLACE FUNCTION public.redeem_coupon(
    p_serial_code text,
    p_merchant_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_coupon_record RECORD;
    v_campaign_record RECORD;
    v_caller_id UUID := auth.uid();
    v_is_authorized BOOLEAN := FALSE;
    v_hot_coupon BOOLEAN;
    v_pts_awarded INTEGER := 0;
BEGIN
    SELECT * INTO v_coupon_record
    FROM public.user_coupons
    WHERE UPPER(serial_code) = UPPER(TRIM(p_serial_code))
      AND status = 'ACTIVE';

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Invalid or inactive coupon', 'message', 'Invalid or inactive coupon');
    END IF;

    IF v_coupon_record.valid_until IS NOT NULL AND v_coupon_record.valid_until < NOW() THEN
        UPDATE public.user_coupons SET status = 'EXPIRED' WHERE id = v_coupon_record.id;
        RETURN jsonb_build_object('success', false, 'error', 'Coupon has expired', 'message', 'Coupon has expired');
    END IF;

    SELECT mc.*, b.claimed_by AS business_owner_id, b.name AS business_name
    INTO v_campaign_record
    FROM public.merchant_coupons mc
    JOIN public.businesses b ON b.id = mc.business_id
    WHERE mc.id = v_coupon_record.campaign_id;

    IF v_campaign_record.business_id <> p_merchant_id
       AND v_campaign_record.created_by <> p_merchant_id
       AND v_campaign_record.business_owner_id <> p_merchant_id THEN
        RETURN jsonb_build_object(
            'success', false,
            'error', 'Unauthorized scanner: Merchant does not own this campaign',
            'message', 'Unauthorized scanner: Merchant does not own this campaign'
        );
    END IF;

    IF COALESCE(auth.role(), '') = 'service_role' THEN
        v_is_authorized := TRUE;
    ELSIF v_caller_id IS NOT NULL THEN
        v_is_authorized := (
            v_caller_id = v_campaign_record.created_by
            OR v_caller_id = v_campaign_record.business_owner_id
            OR public.is_business_team_member(v_caller_id, v_campaign_record.business_id)
        );
    END IF;

    IF NOT v_is_authorized THEN
        RETURN jsonb_build_object(
            'success', false,
            'error', 'Unauthorized scanner: Merchant does not own this campaign',
            'message', 'Unauthorized scanner: Merchant does not own this campaign'
        );
    END IF;

    IF v_coupon_record.user_id = COALESCE(v_caller_id, p_merchant_id) THEN
        RETURN jsonb_build_object(
            'success', false,
            'error', 'Fraud Prevention: Merchants cannot redeem their own coupons',
            'message', 'Fraud Prevention: Merchants cannot redeem their own coupons'
        );
    END IF;

    v_hot_coupon := (NOW() - COALESCE(v_coupon_record.generated_at, v_coupon_record.created_at)) <= INTERVAL '48 hours';
    v_pts_awarded := CASE WHEN v_hot_coupon THEN 15 ELSE 10 END;

    UPDATE public.user_coupons
    SET status = 'REDEEMED',
        redeemed_at = NOW(),
        merchant_verified_at = NOW(),
        redemption_metadata = jsonb_build_object(
            'scanned_by', COALESCE(v_caller_id, p_merchant_id),
            'business_id', v_campaign_record.business_id,
            'hot_coupon', v_hot_coupon,
            'points_awarded', v_pts_awarded
        )
    WHERE id = v_coupon_record.id;

    UPDATE public.profiles
    SET gader_points = COALESCE(gader_points, 0) + v_pts_awarded
    WHERE id = v_coupon_record.user_id;

    RETURN jsonb_build_object(
        'success', true,
        'points_awarded', v_pts_awarded,
        'hot_coupon', v_hot_coupon,
        'verified_at', NOW(),
        'business_name', v_campaign_record.business_name,
        'coupon_details', jsonb_build_object(
            'title', v_campaign_record.title,
            'item_name', v_campaign_record.item_name,
            'offer_type', v_campaign_record.offer_type,
            'discount_value', v_campaign_record.discount_value,
            'business_name', v_campaign_record.business_name
        )
    );
END;
$function$;

CREATE OR REPLACE FUNCTION public.lookup_coupon_for_redemption(p_lookup text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_caller UUID := auth.uid();
    v_clean TEXT := TRIM(COALESCE(p_lookup, ''));
    v_row RECORD;
BEGIN
    IF v_caller IS NULL AND COALESCE(auth.role(), '') <> 'service_role' THEN
        RETURN jsonb_build_object('success', false, 'error', 'Authentication required');
    END IF;

    IF v_clean = '' THEN
        RETURN jsonb_build_object('success', false, 'error', 'Coupon code is required');
    END IF;

    IF v_clean LIKE '%/redeem/%' THEN
        v_clean := split_part(v_clean, '/redeem/', 2);
    END IF;

    SELECT
        uc.id,
        uc.serial_code,
        uc.status,
        uc.source,
        uc.generated_at,
        uc.valid_until,
        uc.redeemed_at,
        uc.merchant_verified_at,
        uc.created_at,
        mc.id AS campaign_id,
        mc.title,
        mc.offer_type,
        mc.discount_value,
        mc.item_name,
        mc.business_id,
        mc.created_by,
        b.name AS business_name,
        b.claimed_by AS business_owner_id,
        p.full_name AS holder_name,
        p.vip_tier AS holder_tier
    INTO v_row
    FROM public.user_coupons uc
    JOIN public.merchant_coupons mc ON mc.id = uc.campaign_id
    JOIN public.businesses b ON b.id = mc.business_id
    LEFT JOIN public.profiles p ON p.id = uc.user_id
    WHERE (UPPER(uc.serial_code) = UPPER(v_clean) OR uc.id::TEXT = v_clean)
      AND (
          COALESCE(auth.role(), '') = 'service_role'
          OR b.claimed_by = v_caller
          OR mc.created_by = v_caller
          OR public.is_business_team_member(v_caller, mc.business_id)
      )
    LIMIT 1;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Coupon not found for your business');
    END IF;

    RETURN jsonb_build_object('success', true, 'coupon', to_jsonb(v_row));
END;
$function$;

REVOKE ALL ON FUNCTION public.lookup_coupon_for_redemption(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lookup_coupon_for_redemption(text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.get_recent_merchant_redemptions(p_limit integer DEFAULT 10)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_caller UUID := auth.uid();
    v_items JSONB;
BEGIN
    IF v_caller IS NULL AND COALESCE(auth.role(), '') <> 'service_role' THEN
        RETURN '[]'::jsonb;
    END IF;

    SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
    INTO v_items
    FROM (
        SELECT
            uc.id,
            uc.serial_code,
            uc.status,
            uc.source,
            uc.redeemed_at,
            uc.merchant_verified_at,
            mc.title,
            mc.offer_type,
            mc.discount_value,
            mc.item_name,
            b.name AS business_name
        FROM public.user_coupons uc
        JOIN public.merchant_coupons mc ON mc.id = uc.campaign_id
        JOIN public.businesses b ON b.id = mc.business_id
        WHERE uc.status = 'REDEEMED'
          AND (
              COALESCE(auth.role(), '') = 'service_role'
              OR b.claimed_by = v_caller
              OR mc.created_by = v_caller
              OR public.is_business_team_member(v_caller, mc.business_id)
          )
        ORDER BY COALESCE(uc.merchant_verified_at, uc.redeemed_at, uc.created_at) DESC
        LIMIT LEAST(GREATEST(COALESCE(p_limit, 10), 1), 50)
    ) t;

    RETURN v_items;
END;
$function$;

REVOKE ALL ON FUNCTION public.get_recent_merchant_redemptions(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_recent_merchant_redemptions(integer) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.merchant_verify_coupon(p_coupon_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_row RECORD;
BEGIN
    SELECT uc.serial_code, mc.business_id
    INTO v_row
    FROM public.user_coupons uc
    JOIN public.merchant_coupons mc ON mc.id = uc.campaign_id
    WHERE uc.id = p_coupon_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Coupon not found' USING ERRCODE = 'P0002';
    END IF;

    RETURN public.redeem_coupon(v_row.serial_code, v_row.business_id);
END;
$function$;

REVOKE ALL ON FUNCTION public.merchant_verify_coupon(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.merchant_verify_coupon(uuid) TO authenticated, service_role;

-- ── 6. Fix expire_coupons_batch() CTE Claimed Count & Campaign Expiry ────────
CREATE OR REPLACE FUNCTION public.expire_coupons_batch()
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_expired_count INTEGER := 0;
    v_returned_count INTEGER := 0;
    v_campaigns_expired INTEGER := 0;
BEGIN
    WITH expired AS (
        UPDATE public.user_coupons
        SET status = 'EXPIRED'
        WHERE status = 'ACTIVE'
          AND valid_until IS NOT NULL
          AND valid_until < NOW()
        RETURNING id, campaign_id
    ),
    grouped AS (
        SELECT campaign_id, COUNT(*) AS cnt
        FROM expired
        GROUP BY campaign_id
    ),
    adjusted AS (
        UPDATE public.merchant_coupons mc
        SET claimed_count = GREATEST(0, COALESCE(mc.claimed_count, 0) - g.cnt)
        FROM grouped g
        WHERE mc.id = g.campaign_id
        RETURNING mc.id
    )
    SELECT
        (SELECT COUNT(*) FROM expired),
        (SELECT COUNT(*) FROM adjusted)
    INTO v_expired_count, v_returned_count;

    UPDATE public.merchant_coupons
    SET status = 'expired',
        updated_at = NOW()
    WHERE status = 'active'
      AND expiry_date IS NOT NULL
      AND expiry_date < NOW();

    GET DIAGNOSTICS v_campaigns_expired = ROW_COUNT;

    RETURN json_build_object(
        'expired_count', v_expired_count,
        'campaigns_adjusted', v_returned_count,
        'campaigns_expired', v_campaigns_expired
    );
END;
$function$;
