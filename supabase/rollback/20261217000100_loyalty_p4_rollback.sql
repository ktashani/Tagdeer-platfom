-- Rollback for 20261217000100_loyalty_p4_mechanics.sql
-- Only run when the owner asks. One transaction; safe to run twice.
--
-- What it does:
--   * Stops if any program uses a P4 mechanic or any counter offer exists: those
--     rows have no meaning without P4, so the owner decides first (archive or
--     delete them by hand).
--   * Restores the earlier versions of _issue_coupon_from_campaign (P1),
--     submit_vote (20261210000200), grant_direct_coupon, redeem_coupon(text, uuid),
--     scan_gader_pass, enforce_subscription_campaign_limits(uuid, integer, text, text)
--     (P0) and trg_coupon_redeemed_notify (P3a).
--   * Drops the P4 trigger, functions, the expire_stamp_cards job and the
--     stamp_cards / stamp_ledger tables, and narrows the mechanic and source checks.
-- What it loses: stamp cards and their ledger.
-- Afterwards delete the version row:
--   DELETE FROM supabase_migrations.schema_migrations WHERE version = '20261217000100';

BEGIN;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM public.merchant_coupons WHERE mechanic <> 'coupon') THEN
        RAISE EXCEPTION 'P4 rollback stopped: programs with P4 mechanics exist. Decide what happens to them first.';
    END IF;
    IF EXISTS (SELECT 1 FROM public.user_coupons WHERE source = 'COUNTER') THEN
        RAISE EXCEPTION 'P4 rollback stopped: counter offers exist in user_coupons. Decide what happens to them first.';
    END IF;
END $$;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
        BEGIN PERFORM cron.unschedule('expire_stamp_cards'); EXCEPTION WHEN others THEN NULL; END;
    END IF;
END $$;

DROP TRIGGER IF EXISTS trg_validate_program_mechanic ON public.merchant_coupons;

-- P1 issue path.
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
    v_inventory_id UUID;
    v_valid_until TIMESTAMPTZ;
    v_new_remaining INT;
    v_coupon_id UUID;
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

    IF v_mc.mechanic <> 'coupon' THEN
        RETURN jsonb_build_object('success', false, 'error', 'This program type cannot issue coupons yet');
    END IF;

    IF v_mc.expiry_date IS NOT NULL AND v_mc.expiry_date <= v_now THEN
        UPDATE public.merchant_coupons SET status = 'expired', updated_at = v_now WHERE id = p_campaign_id;
        RETURN jsonb_build_object('success', false, 'error', 'Campaign has expired');
    END IF;

    IF COALESCE(v_mc.remaining_quantity, 0) <= 0 THEN
        UPDATE public.merchant_coupons SET status = 'exhausted', updated_at = v_now WHERE id = p_campaign_id;
        RETURN jsonb_build_object('success', false, 'error', 'No coupons remaining in this campaign');
    END IF;

    IF v_mc.source = 'merchant_import' THEN
        SELECT ci.id, ci.code INTO v_inventory_id, v_serial
        FROM public.code_inventory ci
        WHERE ci.program_id = p_campaign_id AND ci.status = 'available'
        ORDER BY ci.seq
        LIMIT 1
        FOR UPDATE SKIP LOCKED;
    END IF;

    IF v_serial IS NULL THEN
        v_serial := public.generate_coupon_serial(v_mc.business_name);
    END IF;

    v_valid_until := v_now + make_interval(days => COALESCE(v_mc.validity_days, 14));
    IF v_mc.expiry_date IS NOT NULL AND v_mc.expiry_date < v_valid_until THEN
        v_valid_until := v_mc.expiry_date;
    END IF;

    INSERT INTO public.user_coupons (campaign_id, user_id, serial_code, source, status, valid_until, code_inventory_id)
    VALUES (p_campaign_id, p_target_user_id, v_serial, p_source, 'ACTIVE', v_valid_until, v_inventory_id)
    RETURNING id INTO v_coupon_id;

    IF v_inventory_id IS NOT NULL THEN
        UPDATE public.code_inventory
        SET status = 'issued', entitlement_id = v_coupon_id, issued_at = v_now
        WHERE id = v_inventory_id;
    END IF;

    v_new_remaining := GREATEST(0, v_mc.remaining_quantity - 1);

    UPDATE public.merchant_coupons
    SET remaining_quantity = v_new_remaining,
        claimed_count = COALESCE(claimed_count, 0) + 1,
        status = CASE WHEN v_new_remaining <= 0 THEN 'exhausted' ELSE status END,
        updated_at = v_now
    WHERE id = p_campaign_id;

    INSERT INTO public.coupon_audit_log (
        coupon_id, profile_id, business_id, serial_code, trigger_type, difficulty_level, weight_at_creation
    )
    VALUES (
        p_campaign_id, p_target_user_id, COALESCE(p_audit_business_id, v_mc.business_id),
        v_serial, p_trigger_type, p_difficulty, p_weight
    );

    RETURN jsonb_build_object(
        'success', true,
        'coupon_id', v_coupon_id,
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

-- Pool pick as of 20261210000200.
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

-- P0 walk-in grant.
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
    v_visit_id uuid;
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
       OR NOT public.is_business_team_member(p_merchant_id, v_campaign.business_id) THEN
        RETURN jsonb_build_object('success', false, 'error', 'Not authorized — you do not own this business');
    END IF;

    IF v_campaign.distribution_rule <> 'VIP_SCAN' THEN
        RETURN jsonb_build_object('success', false, 'error', 'Only walk-in (Gader Card) campaigns can be granted at the counter. Pool and apology campaigns have their own channels.');
    END IF;

    SELECT id, phone_verified, full_name, status
    INTO v_target_profile
    FROM public.profiles
    WHERE id = p_target_user_id;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Target user not found');
    END IF;

    IF NOT COALESCE(v_target_profile.phone_verified, FALSE) THEN
        RETURN jsonb_build_object('success', false, 'error', 'User must have a verified phone to receive coupons');
    END IF;

    IF v_target_profile.status = 'Banned' THEN
        RETURN jsonb_build_object('success', false, 'error', 'This account cannot receive coupons');
    END IF;

    SELECT bi.id INTO v_visit_id
    FROM public.business_interactions bi
    WHERE bi.profile_id = p_target_user_id
      AND bi.business_id = v_campaign.business_id
      AND bi.pass_token_id IS NOT NULL
      AND bi.created_at > now() - INTERVAL '10 minutes'
    ORDER BY bi.created_at DESC
    LIMIT 1;

    IF v_visit_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Scan the customer''s live Gader Pass first. Walk-in coupons can only be granted within 10 minutes of a scan.');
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
        p_campaign_id, p_target_user_id, 'DIRECT', 'merchant_direct', v_campaign.business_id, NULL, 1.0
    );

    IF NOT COALESCE((v_issue_res->>'success')::BOOLEAN, FALSE) THEN
        RETURN v_issue_res;
    END IF;

    UPDATE public.user_coupons
    SET anchor_visit_id = v_visit_id
    WHERE id = (v_issue_res->>'coupon_id')::uuid;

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

DROP FUNCTION IF EXISTS public.apply_walk_in_offer(uuid, uuid, boolean);

-- P0 redeem.
DROP FUNCTION IF EXISTS public.redeem_coupon(text, uuid, boolean);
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
      AND status = 'ACTIVE'
    FOR UPDATE;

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
       AND v_campaign_record.business_owner_id IS DISTINCT FROM p_merchant_id THEN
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

    -- Decided rule: only community pool coupons pay Gader on redemption.
    IF v_coupon_record.source = 'POOL' THEN
        v_pts_awarded := CASE WHEN v_hot_coupon THEN 15 ELSE 10 END;
    ELSE
        v_pts_awarded := 0;
        v_hot_coupon := FALSE;
    END IF;

    UPDATE public.user_coupons
    SET status = 'REDEEMED',
        redeemed_at = NOW(),
        merchant_verified_at = NOW(),
        redemption_metadata = jsonb_build_object(
            'scanned_by', COALESCE(v_caller_id, p_merchant_id),
            'business_id', v_campaign_record.business_id,
            'hot_coupon', v_hot_coupon,
            'points_awarded', v_pts_awarded,
            'source', v_coupon_record.source
        )
    WHERE id = v_coupon_record.id;

    IF v_pts_awarded > 0 THEN
        UPDATE public.profiles
        SET gader_points = COALESCE(gader_points, 0) + v_pts_awarded
        WHERE id = v_coupon_record.user_id;
    END IF;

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
            'business_name', v_campaign_record.business_name,
            'source', v_coupon_record.source
        )
    );
END;
$function$;
REVOKE ALL ON FUNCTION public.redeem_coupon(text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.redeem_coupon(text, uuid) TO authenticated, service_role;

-- P0 scan.
CREATE OR REPLACE FUNCTION public.scan_gader_pass(
    p_pass text,
    p_business_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_caller uuid := auth.uid();
    v_is_service boolean := COALESCE(auth.role(), '') = 'service_role';
    v_clean text := trim(COALESCE(p_pass, ''));
    v_tok public.gader_pass_tokens%ROWTYPE;
    v_res jsonb;
    v_prof jsonb;
BEGIN
    IF v_caller IS NULL AND NOT v_is_service THEN
        RETURN jsonb_build_object('success', false, 'error', 'Authentication required');
    END IF;

    IF NOT v_is_service AND NOT public.is_business_team_member(v_caller, p_business_id) THEN
        RETURN jsonb_build_object('success', false, 'error', 'Only staff of this business can scan Gader Passes.');
    END IF;

    IF position('/verify-user/' IN v_clean) > 0 THEN
        v_clean := split_part(v_clean, '/verify-user/', 2);
    END IF;
    IF v_clean LIKE 'p-%' THEN
        v_clean := substr(v_clean, 3);
    END IF;
    IF v_clean = '' OR length(v_clean) > 64 THEN
        RETURN jsonb_build_object('success', false, 'error', 'Invalid Gader Pass');
    END IF;

    SELECT * INTO v_tok
    FROM public.gader_pass_tokens
    WHERE token = v_clean OR short_code = upper(v_clean)
    LIMIT 1
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Invalid Gader Pass');
    END IF;

    IF v_tok.used_at IS NOT NULL THEN
        -- Same scanner re-opening the same pass (page refresh) inside the window.
        IF v_tok.used_by IS NOT DISTINCT FROM v_caller
           AND v_tok.used_business_id = p_business_id
           AND v_tok.used_at > now() - INTERVAL '10 minutes' THEN
            v_res := jsonb_build_object(
                'success', true,
                'replay', true,
                'visit_id', v_tok.visit_id,
                'points_awarded', 0,
                'grant_window_until', v_tok.used_at + INTERVAL '10 minutes'
            );
        ELSE
            RETURN jsonb_build_object('success', false, 'error', 'This Gader Pass was already used. Ask the customer to refresh it.');
        END IF;
    ELSE
        IF v_tok.expires_at < now() THEN
            RETURN jsonb_build_object('success', false, 'error', 'This Gader Pass has expired. Ask the customer to refresh it.');
        END IF;

        v_res := public._record_walk_in_scan(
            v_tok.user_id, p_business_id, v_caller, v_tok.id, v_tok.device_fingerprint, v_tok.ip_hash
        );

        IF NOT COALESCE((v_res ->> 'success')::boolean, false) THEN
            RETURN v_res;
        END IF;

        UPDATE public.gader_pass_tokens
        SET used_at = now(),
            used_by = v_caller,
            used_business_id = p_business_id,
            visit_id = (v_res ->> 'visit_id')::uuid
        WHERE id = v_tok.id;
    END IF;

    -- to_jsonb: profiles.user_id (member number) exists on hosted projects only.
    SELECT to_jsonb(p) INTO v_prof
    FROM public.profiles p
    WHERE p.id = v_tok.user_id;

    RETURN v_res || jsonb_build_object(
        'customer', jsonb_build_object(
            'id', v_prof ->> 'id',
            'member_id', v_prof ->> 'user_id',
            'full_name', COALESCE(v_prof ->> 'full_name', 'Tagdeer Member'),
            'avatar_url', v_prof ->> 'avatar_url',
            'gader_points', COALESCE((v_prof ->> 'gader_points')::numeric, 0),
            'vip_tier', v_prof ->> 'vip_tier',
            'phone_verified', COALESCE((v_prof ->> 'phone_verified')::boolean, false)
        )
    );
END;
$function$;

-- P3a notification trigger.
CREATE OR REPLACE FUNCTION public.trg_coupon_redeemed_notify()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_camp RECORD;
    v_recipient_id UUID;
    v_offer_label TEXT;
BEGIN
    IF current_setting('tagdeer.vote_audit_restore', true) = 'on' THEN
        RETURN NEW;
    END IF;

    IF NEW.status = 'REDEEMED' AND (OLD.status IS NULL OR OLD.status != 'REDEEMED') THEN
        SELECT
            mc.business_id,
            mc.created_by,
            mc.offer_type,
            mc.discount_value,
            mc.item_name,
            mc.title,
            b.name AS biz_name,
            b.claimed_by
        INTO v_camp
        FROM public.merchant_coupons mc
        LEFT JOIN public.businesses b ON b.id = mc.business_id
        WHERE mc.id = NEW.campaign_id;

        v_recipient_id := COALESCE(v_camp.claimed_by, v_camp.created_by);

        IF FOUND AND v_recipient_id IS NOT NULL THEN
            v_offer_label := CASE
                WHEN UPPER(COALESCE(v_camp.offer_type, '')) = 'PERCENTAGE' THEN COALESCE(v_camp.discount_value::TEXT, '') || '%'
                WHEN UPPER(COALESCE(v_camp.offer_type, '')) = 'FIXED' THEN COALESCE(v_camp.discount_value::TEXT, '') || ' د.ل'
                WHEN UPPER(COALESCE(v_camp.offer_type, '')) = 'FREE_ITEM' THEN COALESCE(NULLIF(v_camp.item_name, ''), NULLIF(v_camp.title, ''), 'هدية مجانية')
                ELSE COALESCE(NULLIF(v_camp.title, ''), v_camp.discount_value::TEXT, 'كوبون')
            END;

            BEGIN
                INSERT INTO public.notifications (profile_id, type, title, message, metadata)
                VALUES (
                    v_recipient_id,
                    'coupon_redeemed',
                    '🎫 تم استخدام كوبون!',
                    format('تم استخدام كوبون %s في %s', v_offer_label, COALESCE(v_camp.biz_name, 'متجرك')),
                    jsonb_build_object(
                        'business_id', v_camp.business_id,
                        'campaign_id', NEW.campaign_id,
                        'coupon_id', NEW.id,
                        'serial_code', NEW.serial_code,
                        'offer_type', v_camp.offer_type,
                        'discount_value', v_camp.discount_value
                    )
                );
            EXCEPTION WHEN OTHERS THEN
                NULL;
            END;
        END IF;
    END IF;

    RETURN NEW;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.trg_coupon_redeemed_notify() FROM PUBLIC, anon, authenticated;

-- P0 plan pre-check.
DROP FUNCTION IF EXISTS public.enforce_subscription_campaign_limits(uuid, integer, text, text, text);
CREATE OR REPLACE FUNCTION public.enforce_subscription_campaign_limits(
    p_business_id uuid,
    p_quantity integer DEFAULT NULL,
    p_target_tier text DEFAULT NULL,
    p_distribution_rule text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_merchant_id UUID;
    v_active_same_channel INTEGER;
    v_sub_tier TEXT;
    v_limit INTEGER;
    v_rule TEXT := COALESCE(p_distribution_rule, 'PUBLIC_POOL');
BEGIN
    SELECT claimed_by INTO v_merchant_id
    FROM public.businesses
    WHERE id = p_business_id;

    IF v_merchant_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Business must be claimed and verified before launching loyalty campaigns.');
    END IF;

    SELECT tier INTO v_sub_tier
    FROM public.subscriptions
    WHERE profile_id = v_merchant_id
      AND status IN ('Active', 'Expiring Soon', 'Grace Period')
    ORDER BY created_at DESC
    LIMIT 1;
    v_sub_tier := COALESCE(v_sub_tier, 'Free');
    v_limit := public._campaign_channel_limit(v_sub_tier);

    IF v_sub_tier = 'Free' THEN
        IF p_quantity IS NOT NULL AND p_quantity > 25 THEN
            RETURN jsonb_build_object('success', false, 'tier', 'Free', 'max_campaigns', v_limit, 'max_quantity', 25,
                'error', 'Free Starter loyalty campaigns support up to 25 coupons. Upgrade to Pro for larger campaigns.');
        END IF;
        IF p_target_tier IS NOT NULL AND p_target_tier <> 'ALL' THEN
            RETURN jsonb_build_object('success', false, 'tier', 'Free', 'max_campaigns', v_limit, 'max_quantity', 25,
                'error', 'Free Starter campaigns target All Unlocked Community Members (ALL). Upgrade to Pro for Silver/Gold/VIP-only targeting.');
        END IF;
    END IF;

    -- Apology (RESOLUTION_ONLY) campaigns are never counted against the plan.
    IF v_rule <> 'RESOLUTION_ONLY' AND v_limit >= 0 THEN
        SELECT COUNT(*) INTO v_active_same_channel
        FROM public.merchant_coupons
        WHERE business_id = p_business_id
          AND status = 'active'
          AND distribution_rule = v_rule;

        IF v_active_same_channel >= v_limit THEN
            RETURN jsonb_build_object(
                'success', false,
                'tier', v_sub_tier,
                'max_campaigns', v_limit,
                'channel', v_rule,
                'error', format(
                    '%s plan allows %s active %s campaign(s) per business. Pause one or upgrade your plan.',
                    v_sub_tier, v_limit,
                    CASE v_rule WHEN 'VIP_SCAN' THEN 'walk-in' ELSE 'community pool' END
                )
            );
        END IF;
    END IF;

    RETURN jsonb_build_object(
        'success', true,
        'tier', v_sub_tier,
        'max_campaigns', v_limit,
        'channel', v_rule,
        'max_quantity', CASE WHEN v_sub_tier = 'Free' THEN 25 ELSE NULL END,
        'allowed_tiers', CASE WHEN v_sub_tier = 'Free' THEN jsonb_build_array('ALL') ELSE NULL END
    );
END;
$function$;
REVOKE ALL ON FUNCTION public.enforce_subscription_campaign_limits(uuid, integer, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.enforce_subscription_campaign_limits(uuid, integer, text, text) TO authenticated, service_role;


DROP FUNCTION IF EXISTS public.expire_stamp_cards();
DROP FUNCTION IF EXISTS public.get_my_stamp_cards();
DROP FUNCTION IF EXISTS public._stamp_summary_for_visit(uuid);
DROP FUNCTION IF EXISTS public._stamp_walk_in_visit(uuid);
DROP FUNCTION IF EXISTS public._issue_stamp_reward(uuid, uuid);
DROP FUNCTION IF EXISTS public._release_stamp_card_stock(uuid, integer);
DROP TABLE IF EXISTS public.stamp_ledger;
DROP TABLE IF EXISTS public.stamp_cards;
DROP FUNCTION IF EXISTS public.stamp_ledger_append_only();
DROP FUNCTION IF EXISTS public.validate_program_mechanic();
DROP FUNCTION IF EXISTS public._program_person_limit_reached(uuid, uuid);
DROP FUNCTION IF EXISTS public._validate_program_mechanic(text, text, jsonb, text, timestamptz);
DROP FUNCTION IF EXISTS public._is_json_int_between(jsonb, integer, integer);
DROP FUNCTION IF EXISTS public._mechanic_channel_error(text, text);
DROP FUNCTION IF EXISTS public._business_plan_tier(uuid);
DROP FUNCTION IF EXISTS public._meets_target_tier(text, numeric);
DROP FUNCTION IF EXISTS public._gader_tier_rank(numeric);

ALTER TABLE public.user_coupons DROP CONSTRAINT IF EXISTS user_coupons_source_check;
ALTER TABLE public.user_coupons
    ADD CONSTRAINT user_coupons_source_check
    CHECK (source = ANY (ARRAY['POOL'::text, 'VIP_SCAN'::text, 'RESOLUTION'::text, 'DIRECT'::text]));

ALTER TABLE public.merchant_coupons DROP CONSTRAINT IF EXISTS merchant_coupons_mechanic_check;
ALTER TABLE public.merchant_coupons
    ADD CONSTRAINT merchant_coupons_mechanic_check CHECK (mechanic IN ('coupon'));

COMMIT;
