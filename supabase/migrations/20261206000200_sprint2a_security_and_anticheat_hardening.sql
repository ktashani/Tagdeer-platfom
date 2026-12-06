-- ============================================================
-- Migration: Sprint 2A — Security & Anti-Cheat Hardening
-- Date: 2026-12-06
--
-- Actions:
--   1. Fix ERROR-level SECURITY DEFINER views (security_invoker = true):
--      - public.active_merchant_addons
--      - public.public_profiles
--   2. Pin search_path = public on all mutable-search-path functions
--   3. Lock down EXECUTE grants on SECURITY DEFINER & trigger functions:
--      - Revoke PUBLIC/anon/authenticated on trigger functions
--      - Restrict server/cron-only RPCs to service_role
--      - Restrict admin/merchant/user RPCs to authenticated + service_role
--      - Preserve anon ONLY on explicitly public vote/RLS-predicate functions
--   4. Harden submit_vote: enforce phone_verified = true on Shield Level 1+ complaints
--   5. Harden award_scan_points: add device_fingerprint + ip_address columns to
--      business_interactions and enforce real 3-profiles-per-device/IP 24h sybil cap
-- ============================================================

-- ═══════════════════════════════════════════════════════════
-- 1. FIX SECURITY DEFINER VIEWS (Switch to security_invoker)
-- ═══════════════════════════════════════════════════════════
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_views WHERE schemaname = 'public' AND viewname = 'active_merchant_addons') THEN
        ALTER VIEW public.active_merchant_addons SET (security_invoker = true);
    END IF;
    IF EXISTS (SELECT 1 FROM pg_views WHERE schemaname = 'public' AND viewname = 'public_profiles') THEN
        ALTER VIEW public.public_profiles SET (security_invoker = true);
    END IF;
END $$;

-- ═══════════════════════════════════════════════════════════
-- 2. ADD SYBIL TRACKING COLUMNS TO business_interactions
-- ═══════════════════════════════════════════════════════════
ALTER TABLE public.business_interactions
    ADD COLUMN IF NOT EXISTS device_fingerprint TEXT,
    ADD COLUMN IF NOT EXISTS ip_address TEXT;

CREATE INDEX IF NOT EXISTS idx_biz_interactions_fp_created
    ON public.business_interactions (device_fingerprint, created_at)
    WHERE device_fingerprint IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_biz_interactions_ip_created
    ON public.business_interactions (ip_address, created_at)
    WHERE ip_address IS NOT NULL;

-- ═══════════════════════════════════════════════════════════
-- 3. HARDEN submit_vote (Enforce phone_verified on Shield >= 1)
-- ═══════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION public.submit_vote(
    p_business_id UUID,
    p_interaction_type TEXT,
    p_reason_text TEXT DEFAULT NULL,
    p_profile_id UUID DEFAULT NULL,
    p_fingerprint TEXT DEFAULT NULL,
    p_is_flagged BOOLEAN DEFAULT FALSE,
    p_receipt_url TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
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

    -- B. SHIELD ENFORCEMENT (Trust Shield requires phone_verified; Fatora Shield requires receipt)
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

    -- G. AWARD GADER POINTS (+10 per vote for verified users) & COUPON DISTRIBUTION
    v_new_gader := NULL;
    IF p_profile_id IS NOT NULL THEN
        UPDATE public.profiles
        SET gader_points = COALESCE(gader_points, 0) + 10
        WHERE id = p_profile_id
        RETURNING gader_points INTO v_new_gader;

        IF v_new_gader >= 200 THEN
            DECLARE
                v_weekly_logs INT;
                v_difficulty INT;
                v_coupons_this_week INT;
                v_threshold INT;
                v_selected_campaign_id UUID;
                v_business_name TEXT;
                v_discount_val NUMERIC;
                v_offer_type TEXT;
                v_serial TEXT;
            BEGIN
                SELECT weekly_log_count, coupon_difficulty_level, coupons_earned_this_week
                INTO v_weekly_logs, v_difficulty, v_coupons_this_week
                FROM public.profiles WHERE id = p_profile_id;

                IF COALESCE(v_coupons_this_week, 0) < 2 THEN
                    v_threshold := 3 + COALESCE(v_difficulty, 1);

                    IF COALESCE(v_weekly_logs, 0) + 1 >= v_threshold THEN
                        SELECT mc.id, b.name, mc.discount_value, mc.offer_type
                        INTO v_selected_campaign_id, v_business_name, v_discount_val, v_offer_type
                        FROM public.merchant_coupons mc
                        JOIN public.businesses b ON b.id = mc.business_id
                        WHERE mc.status = 'active'
                          AND mc.remaining_quantity > 0
                          AND mc.distribution_rule = 'PUBLIC_POOL'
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
                            v_serial := public.generate_coupon_serial(v_business_name);

                            INSERT INTO public.user_coupons (campaign_id, user_id, serial_code, source, status, valid_until)
                            VALUES (v_selected_campaign_id, p_profile_id, v_serial, 'POOL', 'ACTIVE', v_now + INTERVAL '30 days');

                            UPDATE public.merchant_coupons
                            SET remaining_quantity = remaining_quantity - 1,
                                claimed_count = COALESCE(claimed_count, 0) + 1
                            WHERE id = v_selected_campaign_id;

                            INSERT INTO public.coupon_audit_log (coupon_id, profile_id, business_id, serial_code, trigger_type, difficulty_level, weight_at_creation)
                            VALUES (v_selected_campaign_id, p_profile_id, p_business_id, v_serial, 'vote_reward', v_difficulty, v_weight);

                            UPDATE public.profiles SET
                                weekly_log_count = 0,
                                coupon_difficulty_level = COALESCE(coupon_difficulty_level, 1) + 1,
                                coupons_earned_this_week = COALESCE(coupons_earned_this_week, 0) + 1
                            WHERE id = p_profile_id;

                            v_coupon_awarded := jsonb_build_object(
                                'campaign_id', v_selected_campaign_id,
                                'serial', v_serial,
                                'business', v_business_name,
                                'discount_value', v_discount_val,
                                'offer_type', v_offer_type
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
$$;

-- ═══════════════════════════════════════════════════════════
-- 4. HARDEN award_scan_points (Real IP/Device Sybil Cap + search_path)
-- ═══════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION public.award_scan_points(
    p_user_id UUID,
    p_business_id UUID,
    p_device_fingerprint TEXT DEFAULT NULL,
    p_ip_address TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_interactions_today INTEGER;
    v_same_business_today INTEGER;
    v_last_scan_time TIMESTAMPTZ;
    v_sybil_profiles_today INTEGER := 0;
    v_sub_tier TEXT;
    v_merchant_id UUID;
    v_pts_to_award INTEGER;
    v_must_give_coupon BOOLEAN := false;
BEGIN
    SELECT claimed_by INTO v_merchant_id FROM public.businesses WHERE id = p_business_id;

    -- Self-scan verification block
    IF v_merchant_id = p_user_id THEN
        RETURN jsonb_build_object('success', false, 'error', 'Merchants cannot scan their own business.');
    END IF;

    -- Rule A: 7-day Same-Business Cooldown
    SELECT COUNT(*) INTO v_same_business_today
    FROM public.business_interactions
    WHERE profile_id = p_user_id
      AND business_id = p_business_id
      AND created_at > (NOW() - INTERVAL '7 days');

    IF v_same_business_today > 0 THEN
        RETURN jsonb_build_object('success', false, 'error', 'You have already scanned this business within the last 7 days.');
    END IF;

    -- Rule B: Global Daily Scans Limit (5 unique scans / 24 hours)
    SELECT COUNT(*) INTO v_interactions_today
    FROM public.business_interactions
    WHERE profile_id = p_user_id
      AND created_at > (NOW() - INTERVAL '24 hours');

    IF v_interactions_today >= 5 THEN
        RETURN jsonb_build_object('success', false, 'error', 'You have reached your daily maximum of 5 scans across different businesses.');
    END IF;

    -- Rule C: 60-Minute Inter-Scan Cooldown
    SELECT MAX(created_at) INTO v_last_scan_time
    FROM public.business_interactions
    WHERE profile_id = p_user_id;

    IF v_last_scan_time IS NOT NULL AND (NOW() - v_last_scan_time) < INTERVAL '60 minutes' THEN
        RETURN jsonb_build_object('success', false, 'error', 'Farming protection: Please wait at least 60 minutes between scanning different businesses.');
    END IF;

    -- Rule D: Real IP & Device Fingerprint Profile Cap (Max 3 unique profiles / 24h)
    IF p_device_fingerprint IS NOT NULL OR p_ip_address IS NOT NULL THEN
        SELECT COUNT(DISTINCT profile_id) INTO v_sybil_profiles_today
        FROM public.business_interactions
        WHERE created_at > (NOW() - INTERVAL '24 hours')
          AND profile_id != p_user_id
          AND (
              (p_device_fingerprint IS NOT NULL AND device_fingerprint = p_device_fingerprint) OR
              (p_ip_address IS NOT NULL AND ip_address = p_ip_address)
          );

        IF v_sybil_profiles_today >= 3 THEN
            RETURN jsonb_build_object('success', false, 'error', 'Device/IP daily profile limit reached (max 3 accounts per 24 hours).');
        END IF;
    END IF;

    -- Points & Rewards Allocation
    SELECT tier INTO v_sub_tier
    FROM public.subscriptions
    WHERE profile_id = v_merchant_id
      AND status IN ('Active', 'Expiring Soon', 'Grace Period');
    v_sub_tier := COALESCE(v_sub_tier, 'Free');

    IF v_sub_tier = 'Enterprise' THEN
        v_pts_to_award := 30;
        v_must_give_coupon := true;
    ELSIF v_sub_tier = 'Pro' THEN
        v_pts_to_award := 15;
    ELSE
        v_pts_to_award := 5;
    END IF;

    INSERT INTO public.business_interactions (business_id, profile_id, interaction_type, device_fingerprint, ip_address)
    VALUES (p_business_id, p_user_id, 'scan', p_device_fingerprint, p_ip_address);

    UPDATE public.profiles
    SET gader_points = COALESCE(gader_points, 0) + v_pts_to_award
    WHERE id = p_user_id;

    RETURN jsonb_build_object(
        'success', true,
        'points_awarded', v_pts_to_award,
        'business_tier', v_sub_tier,
        'must_receive_coupon', v_must_give_coupon
    );
END;
$$;

-- ═══════════════════════════════════════════════════════════
-- 5. PIN search_path = public ON ALL MUTABLE FUNCTIONS
-- ═══════════════════════════════════════════════════════════
DO $$
DECLARE
    fn RECORD;
BEGIN
    FOR fn IN
        SELECT p.oid::regprocedure AS sig
        FROM pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public'
          AND (p.proconfig IS NULL OR NOT EXISTS (
              SELECT 1 FROM unnest(p.proconfig) cfg WHERE cfg LIKE 'search_path=%'
          ))
    LOOP
        EXECUTE format('ALTER FUNCTION %s SET search_path = public', fn.sig);
    END LOOP;
END $$;

-- ═══════════════════════════════════════════════════════════
-- 6. LOCK DOWN EXECUTE GRANTS ON ALL SECURITY DEFINER & TRIGGER FUNCTIONS
-- ═══════════════════════════════════════════════════════════
DO $$
DECLARE
    fn RECORD;
    v_public_anon_allowlist TEXT[] := ARRAY[
        'submit_vote',
        'check_anon_vote_limit',
        'check_anonymous_vote_limit',
        'record_anon_vote',
        'is_platform_admin',
        'is_merchant',
        'is_own_profile',
        'is_business_team_member'
    ];
    v_service_only TEXT[] := ARRAY[
        'expire_coupons_batch',
        'check_otp_rate_limit',
        'check_and_expire_subscriptions',
        'check_expiring_subscriptions',
        'subscription_lifecycle_check',
        'reset_weekly_counters',
        'init_merchant_role',
        'increment_business_stat',
        'increment_gader_points',
        'distribute_coupon_on_quota',
        'decrement_campaign_claimed_count',
        'hash_ip'
    ];
BEGIN
    FOR fn IN
        SELECT
            p.oid::regprocedure AS sig,
            p.proname AS name,
            p.prorettype = 'trigger'::regtype AS is_trigger,
            p.prosecdef AS is_secdef
        FROM pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public'
    LOOP
        -- 6a. Trigger functions need NO direct client execution privileges
        IF fn.is_trigger THEN
            EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', fn.sig);
            CONTINUE;
        END IF;

        -- 6b. Service-role / cron-only functions
        IF fn.name = ANY(v_service_only) THEN
            EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', fn.sig);
            EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', fn.sig);
            CONTINUE;
        END IF;

        -- 6c. All other SECURITY DEFINER functions (admin_*, merchant_*, user actions)
        IF fn.is_secdef THEN
            IF fn.name = ANY(v_public_anon_allowlist) THEN
                EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC', fn.sig);
                EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO anon, authenticated, service_role', fn.sig);
            ELSE
                EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon', fn.sig);
                EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated, service_role', fn.sig);
            END IF;
        END IF;
    END LOOP;
END $$;

NOTIFY pgrst, 'reload schema';
