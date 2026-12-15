-- ============================================================================
-- Rollback for 20261220000100_g3_tier_rules.sql
-- Puts back the P4 vote and walk-in functions, the G1 ledger caps and the
-- Gader-only tier rank, removes the tier gates, the new settings and the
-- nightly refresh. Balances and the Gader ledger are not touched. Stored
-- profiles.vip_tier values stay as the last refresh left them.
-- ============================================================================

BEGIN;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
        BEGIN PERFORM cron.unschedule('refresh_member_tiers'); EXCEPTION WHEN others THEN NULL; END;
    END IF;
END $$;

DROP TRIGGER IF EXISTS zzz_member_tier ON public.profiles;
DROP TRIGGER IF EXISTS zzz_member_tier_insert ON public.profiles;

-- Functions as they were before G3.
CREATE OR REPLACE FUNCTION public._gader_tier_rank(p_gader numeric)
RETURNS integer
LANGUAGE sql
IMMUTABLE
SET search_path TO 'public'
AS $function$
    SELECT CASE
        WHEN COALESCE(p_gader, 0) >= 20000 THEN 3  -- VIP
        WHEN COALESCE(p_gader, 0) >= 5000 THEN 2   -- Gold
        WHEN COALESCE(p_gader, 0) >= 1000 THEN 1   -- Silver
        ELSE 0                                      -- Bronze
    END;
$function$;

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
                          -- P4: only mechanics that become wallet coupons, within each person's limit
                          AND mc.mechanic IN ('coupon', 'promotion', 'buy_x_get_y')
                          AND NOT public._program_person_limit_reached(mc.id, p_profile_id)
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

CREATE OR REPLACE FUNCTION public.apply_walk_in_offer(
    p_program_id uuid,
    p_customer_id uuid,
    p_basket_confirmed boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_caller uuid := auth.uid();
    v_is_service boolean := COALESCE(auth.role(), '') = 'service_role';
    v_prog RECORD;
    v_cust RECORD;
    v_visit_id uuid;
    v_today date := (now() AT TIME ZONE 'Africa/Tripoli')::date;
    v_issue jsonb;
    v_entitlement uuid;
BEGIN
    IF v_caller IS NULL AND NOT v_is_service THEN
        RETURN jsonb_build_object('success', false, 'error', 'Authentication required');
    END IF;

    SELECT mc.*, b.name AS business_name
    INTO v_prog
    FROM public.merchant_coupons mc
    JOIN public.businesses b ON b.id = mc.business_id
    WHERE mc.id = p_program_id;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Program not found');
    END IF;

    IF NOT v_is_service AND NOT public.is_business_team_member(v_caller, v_prog.business_id) THEN
        RETURN jsonb_build_object('success', false, 'error', 'Only staff of this business can apply its offers.');
    END IF;

    IF v_prog.distribution_rule <> 'VIP_SCAN' THEN
        RETURN jsonb_build_object('success', false, 'error', 'Only walk-in programs are applied at the counter.');
    END IF;

    IF v_prog.mechanic NOT IN ('promotion', 'buy_x_get_y', 'tier_perk') THEN
        RETURN jsonb_build_object('success', false, 'error', CASE v_prog.mechanic
            WHEN 'stamp_card' THEN 'Stamp cards fill up by themselves when you scan the customer''s Gader Pass.'
            ELSE 'Walk-in coupons are given to the customer''s wallet, not applied at the counter.' END);
    END IF;

    IF v_prog.status <> 'active' THEN
        RETURN jsonb_build_object('success', false, 'error', 'This program is not active.');
    END IF;

    SELECT id, full_name, phone_verified, status, COALESCE(gader_points, 0) AS gader_points
    INTO v_cust
    FROM public.profiles
    WHERE id = p_customer_id;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Customer not found');
    END IF;

    IF v_cust.id = v_caller OR public.is_business_team_member(v_cust.id, v_prog.business_id) THEN
        RETURN jsonb_build_object('success', false, 'error', 'Staff cannot apply offers to themselves.');
    END IF;

    IF NOT COALESCE(v_cust.phone_verified, false) THEN
        RETURN jsonb_build_object('success', false, 'error', 'The customer needs a verified phone to receive offers.');
    END IF;

    IF v_cust.status = 'Banned' THEN
        RETURN jsonb_build_object('success', false, 'error', 'This account cannot receive offers.');
    END IF;

    SELECT bi.id INTO v_visit_id
    FROM public.business_interactions bi
    WHERE bi.profile_id = p_customer_id
      AND bi.business_id = v_prog.business_id
      AND bi.pass_token_id IS NOT NULL
      AND bi.created_at > now() - INTERVAL '10 minutes'
    ORDER BY bi.created_at DESC
    LIMIT 1;

    IF v_visit_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Scan the customer''s live Gader Pass first. Counter offers can only be applied within 10 minutes of a scan.');
    END IF;

    IF NOT public._meets_target_tier(v_prog.target_tier, v_cust.gader_points) THEN
        RETURN jsonb_build_object('success', false, 'error_code', 'tier_not_met',
            'error', CASE v_prog.target_tier
                WHEN 'SILVER_ONLY' THEN 'This offer is for Silver members and above.'
                WHEN 'GOLD_ONLY' THEN 'This offer is for Gold members and above.'
                WHEN 'VIP_ONLY' THEN 'This offer is for VIP members.'
                ELSE 'This offer is for Bronze members.' END);
    END IF;

    IF v_prog.mechanic = 'buy_x_get_y' AND NOT COALESCE(p_basket_confirmed, false) THEN
        RETURN jsonb_build_object('success', false, 'error_code', 'basket_confirmation_required',
            'error', format('Confirm the basket first: the customer buys %s × %s.',
                v_prog.rules ->> 'buy_quantity', v_prog.rules ->> 'buy_item'),
            'rules', v_prog.rules);
    END IF;

    IF EXISTS (
        SELECT 1 FROM public.user_coupons
        WHERE campaign_id = p_program_id AND anchor_visit_id = v_visit_id AND source = 'COUNTER'
    ) THEN
        RETURN jsonb_build_object('success', false, 'error', 'This offer was already applied on this visit.');
    END IF;

    IF v_prog.mechanic = 'tier_perk' AND EXISTS (
        SELECT 1 FROM public.user_coupons
        WHERE campaign_id = p_program_id AND user_id = p_customer_id AND source = 'COUNTER'
          AND status = 'REDEEMED'
          AND (redeemed_at AT TIME ZONE 'Africa/Tripoli')::date = v_today
    ) THEN
        RETURN jsonb_build_object('success', false, 'error', 'This perk was already used today.');
    END IF;

    v_issue := public._issue_coupon_from_campaign(
        p_program_id, p_customer_id, 'COUNTER', 'counter_offer', v_prog.business_id, NULL, 1.0
    );
    IF NOT COALESCE((v_issue ->> 'success')::boolean, false) THEN
        RETURN v_issue;
    END IF;
    v_entitlement := (v_issue ->> 'coupon_id')::uuid;

    UPDATE public.user_coupons
    SET anchor_visit_id = v_visit_id,
        status = 'REDEEMED',
        redeemed_at = now(),
        merchant_verified_at = now(),
        redemption_metadata = jsonb_build_object(
            'scanned_by', v_caller,
            'business_id', v_prog.business_id,
            'hot_coupon', false,
            'points_awarded', 0,
            'source', 'COUNTER',
            'mechanic', v_prog.mechanic,
            'applied_at_counter', true,
            'basket_confirmed', COALESCE(p_basket_confirmed, false)
        )
    WHERE id = v_entitlement;

    RETURN jsonb_build_object(
        'success', true,
        'entitlement_id', v_entitlement,
        'serial', v_issue ->> 'serial',
        'mechanic', v_prog.mechanic,
        'title', v_prog.title,
        'offer_type', v_prog.offer_type,
        'discount_value', v_prog.discount_value,
        'item_name', v_prog.item_name,
        'rules', v_prog.rules,
        'business_name', v_prog.business_name,
        'user_name', COALESCE(v_cust.full_name, 'Tagdeer Member')
    );
END;
$function$;

CREATE OR REPLACE FUNCTION public.gader_ledger_capture()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
    v_old       numeric := COALESCE(OLD.gader_points, 0);
    v_new       numeric := COALESCE(NEW.gader_points, 0);
    v_requested numeric;
    v_amount    numeric;
    v_ctx       text;
    v_function  text;
    v_reason    text;
    v_capped    text;
    v_day_cap   numeric;
    v_week_cap  numeric;
    v_day_sum   numeric;
    v_week_sum  numeric;
    v_room      numeric;
    v_actor     uuid;
    v_db_role   text := COALESCE(NULLIF(current_setting('role', true), 'none'), session_user);
BEGIN
    v_requested := v_new - v_old;
    IF v_requested = 0 THEN
        RETURN NEW;
    END IF;

    -- Which database function made this change (innermost first, skipping this one).
    GET DIAGNOSTICS v_ctx = PG_CONTEXT;
    SELECT m[1] INTO v_function
    FROM regexp_matches(v_ctx, 'function "?(?:public\.)?([A-Za-z_][A-Za-z0-9_]*)[("]', 'g') AS m
    WHERE m[1] NOT IN ('gader_ledger_capture')
    LIMIT 1;

    v_reason := NULLIF(current_setting('tagdeer.gader_reason', true), '');
    IF v_reason IS NULL OR v_reason NOT IN (
        'vote', 'helpful_vote', 'coupon_redemption', 'walk_in_scan', 'business_creation',
        'push_opt_in', 'push_opt_out', 'fraud_clawback', 'fraud_reversal', 'admin_adjustment',
        'account_purge', 'service_adjustment', 'direct_update', 'other'
    ) THEN
        v_reason := public._gader_reason_for(v_function, v_requested);
    END IF;

    v_amount := v_requested;

    -- Caps and stop switch apply to earning only. They never raise.
    IF v_requested > 0 AND public._gader_is_earning(v_reason) THEN
        BEGIN
            IF public._gader_config_switch('gader_earning_paused') THEN
                v_amount := 0;
                v_capped := 'paused';
            ELSE
                v_day_cap  := public._gader_config_number('gader_daily_earn_cap', 150);
                v_week_cap := public._gader_config_number('gader_weekly_earn_cap', 600);

                SELECT COALESCE(SUM(amount) FILTER (WHERE created_at > now() - interval '24 hours'), 0),
                       COALESCE(SUM(amount), 0)
                INTO v_day_sum, v_week_sum
                FROM public.gader_ledger
                WHERE profile_id = NEW.id
                  AND amount > 0
                  AND reason IN ('vote', 'helpful_vote', 'coupon_redemption', 'walk_in_scan', 'business_creation')
                  AND created_at > now() - interval '7 days';

                IF v_day_cap IS NOT NULL AND v_day_cap >= 0 THEN
                    v_room := GREATEST(v_day_cap - v_day_sum, 0);
                    IF v_amount > v_room THEN
                        v_amount := v_room;
                        v_capped := 'daily_cap';
                    END IF;
                END IF;
                IF v_week_cap IS NOT NULL AND v_week_cap >= 0 THEN
                    v_room := GREATEST(v_week_cap - v_week_sum, 0);
                    IF v_amount > v_room THEN
                        v_amount := v_room;
                        v_capped := 'weekly_cap';
                    END IF;
                END IF;
            END IF;
        EXCEPTION WHEN others THEN
            v_amount := v_requested;
            v_capped := NULL;
        END;
        NEW.gader_points := v_old + v_amount;
    END IF;

    BEGIN
        v_actor := auth.uid();
    EXCEPTION WHEN others THEN
        v_actor := NULL;
    END;

    INSERT INTO public.gader_ledger
        (profile_id, amount, requested, balance_after, reason, capped, source_function, actor_id, db_role, note)
    VALUES
        (NEW.id, v_amount, v_requested, v_old + v_amount, v_reason, v_capped, v_function, v_actor,
         v_db_role, NULLIF(left(current_setting('tagdeer.gader_note', true), 500), ''));

    RETURN NEW;
END;
$function$;

DROP FUNCTION IF EXISTS public.member_tier_status(uuid);
DROP FUNCTION IF EXISTS public.refresh_member_tiers();
DROP FUNCTION IF EXISTS public.member_tier_sync();
DROP FUNCTION IF EXISTS public._meets_target_tier_for_profile(text, uuid);
DROP FUNCTION IF EXISTS public._vote_gader_for(text, integer);
DROP FUNCTION IF EXISTS public._pool_coupon_open_to(timestamptz, text, timestamptz);
DROP FUNCTION IF EXISTS public.member_tier_of(uuid);
DROP FUNCTION IF EXISTS public._compute_member_tier(numeric, boolean, timestamptz, integer);
DROP FUNCTION IF EXISTS public._meets_tier_gate(integer, boolean, timestamptz, integer);
DROP FUNCTION IF EXISTS public._member_business_count(uuid);
DROP FUNCTION IF EXISTS public._tier_name(integer);
DROP FUNCTION IF EXISTS public._tier_rank(text);
DROP FUNCTION IF EXISTS public._tier_config(text);
DROP FUNCTION IF EXISTS public._tier_json_number(jsonb, text[], numeric);
DROP INDEX IF EXISTS public.idx_logs_profile_business;

DELETE FROM public.platform_config
WHERE key IN ('tier_gates', 'vote_gader_by_tier', 'repeat_vote_gader', 'gader_earn_caps_by_tier',
              'pool_coupons_per_week_by_tier', 'pool_early_access');
UPDATE public.platform_config
SET value = jsonb_set(value, '{vip}', '20000'::jsonb)
WHERE key = 'vip_thresholds' AND (value ->> 'vip')::numeric = 30000;

COMMIT;
