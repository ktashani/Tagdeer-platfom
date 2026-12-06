-- ============================================================
-- Pre-Staging Logic Audit & Security Fixes (2026-12-06)
--
-- 1. Harden submit_vote against p_profile_id spoofing (auth.uid() check).
-- 2. Add admin SELECT policy on resolution_threads so /admin/reports
--    displays accurate Resolution Thread counts.
-- 3. Populate confirmed_at = NOW() inside admin_confirm_payment and
--    admin_reject_payment so merchant approval toasts & revenue reports
--    have exact resolution timestamps.
-- ============================================================

-- 1. HARDEN submit_vote (auth.uid() guard against profile spoofing)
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
    -- A0. AUTHENTICATION SPOOF GUARD
    -- Prevent anon/authenticated callers from spoofing another user's profile_id.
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

-- 2. ADMIN SELECT POLICY ON resolution_threads (fixes /admin/reports always reading 0)
DROP POLICY IF EXISTS "rt_select_admin" ON public.resolution_threads;
CREATE POLICY "rt_select_admin"
    ON public.resolution_threads
    FOR SELECT
    TO authenticated
    USING (public.is_platform_admin());

-- 3. POPULATE confirmed_at IN admin_confirm_payment & admin_reject_payment
CREATE OR REPLACE FUNCTION public.admin_confirm_payment(p_txn_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_txn RECORD;
    v_quotas JSONB;
    v_duration_days INTEGER;
    v_duration_text TEXT;
BEGIN
    IF NOT public.is_platform_admin() THEN
        RAISE EXCEPTION 'Unauthorized' USING ERRCODE = 'P0001';
    END IF;

    SELECT * INTO v_txn FROM public.transactions WHERE id = p_txn_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Transaction not found' USING ERRCODE = 'P0002';
    END IF;
    IF v_txn.status != 'pending' THEN
        RAISE EXCEPTION 'Transaction is not pending (status: %)', v_txn.status USING ERRCODE = 'P0003';
    END IF;

    BEGIN
        SELECT allocations INTO v_quotas
        FROM public.subscription_tiers
        WHERE LOWER(name) = LOWER(v_txn.requested_tier)
        LIMIT 1;
    EXCEPTION WHEN undefined_table THEN
        v_quotas := NULL;
    END;
    v_quotas := COALESCE(v_quotas, '{}'::jsonb);

    v_duration_text := COALESCE(v_txn.duration, 'Month 1');
    v_duration_days := CASE
        WHEN v_duration_text ~* '(\d+)' THEN
            (regexp_match(v_duration_text, '(\d+)'))[1]::INTEGER * 30
        ELSE 30
    END;
    IF v_duration_text ~* 'day' THEN
        v_duration_days := (regexp_match(v_duration_text, '(\d+)'))[1]::INTEGER;
    END IF;

    UPDATE public.transactions
    SET status = 'completed',
        confirmed_by = auth.uid(),
        confirmed_at = NOW(),
        updated_at = NOW()
    WHERE id = p_txn_id;

    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema='public' AND table_name='subscriptions' AND column_name='profile_id'
    ) THEN
        IF EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema='public' AND table_name='subscriptions' AND column_name='quotas'
        ) THEN
            INSERT INTO public.subscriptions (business_id, profile_id, tier, status, expires_at, quotas)
            VALUES (v_txn.business_id, v_txn.owner_id, v_txn.requested_tier,
                    'Active', NOW() + (v_duration_days || ' days')::interval, v_quotas)
            ON CONFLICT (profile_id)
            DO UPDATE SET
                tier = EXCLUDED.tier,
                status = 'Active',
                expires_at = EXCLUDED.expires_at,
                business_id = EXCLUDED.business_id,
                quotas = EXCLUDED.quotas;
        ELSE
            INSERT INTO public.subscriptions (business_id, profile_id, tier, status, expires_at)
            VALUES (v_txn.business_id, v_txn.owner_id, v_txn.requested_tier,
                    'Active', NOW() + (v_duration_days || ' days')::interval)
            ON CONFLICT (profile_id)
            DO UPDATE SET
                tier = EXCLUDED.tier,
                status = 'Active',
                expires_at = EXCLUDED.expires_at,
                business_id = EXCLUDED.business_id;
        END IF;
    ELSE
        INSERT INTO public.subscriptions (business_id, tier, status, expires_at)
        VALUES (v_txn.business_id, v_txn.requested_tier,
                'Active', NOW() + (v_duration_days || ' days')::interval)
        ON CONFLICT (business_id)
        DO UPDATE SET
            tier = EXCLUDED.tier,
            status = 'Active',
            expires_at = EXCLUDED.expires_at;
    END IF;

    INSERT INTO public.payment_audit_log (entity_type, entity_id, action, actor_id, metadata)
    VALUES ('transaction', p_txn_id, 'confirmed', auth.uid(),
            jsonb_build_object(
                'tier', v_txn.requested_tier,
                'amount', v_txn.amount,
                'duration_days', v_duration_days,
                'merchant_id', v_txn.owner_id
            ));

    BEGIN
        INSERT INTO public.notifications (user_id, type, title, body)
        VALUES (v_txn.owner_id, 'payment_confirmed',
                'تمت الموافقة على طلب الترقية ✅',
                'تم تفعيل اشتراك ' || v_txn.requested_tier || ' لمدة ' || v_duration_days || ' يوم. مبروك!');
    EXCEPTION WHEN undefined_table THEN NULL;
              WHEN undefined_column THEN NULL;
    END;

    RETURN jsonb_build_object(
        'success', true,
        'txn_id', p_txn_id,
        'tier', v_txn.requested_tier,
        'duration_days', v_duration_days,
        'expires_at', NOW() + (v_duration_days || ' days')::interval
    );
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_reject_payment(
    p_txn_id uuid,
    p_reason text DEFAULT 'غير مطابق للشروط'::text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_txn RECORD;
BEGIN
    IF NOT public.is_platform_admin() THEN
        RAISE EXCEPTION 'Unauthorized' USING ERRCODE = 'P0001';
    END IF;

    SELECT * INTO v_txn FROM public.transactions WHERE id = p_txn_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Transaction not found' USING ERRCODE = 'P0002';
    END IF;
    IF v_txn.status != 'pending' THEN
        RAISE EXCEPTION 'Transaction is not pending (status: %)', v_txn.status USING ERRCODE = 'P0003';
    END IF;

    UPDATE public.transactions
    SET status = 'rejected',
        rejection_reason = p_reason,
        confirmed_by = auth.uid(),
        confirmed_at = NOW(),
        updated_at = NOW()
    WHERE id = p_txn_id;

    INSERT INTO public.payment_audit_log (entity_type, entity_id, action, actor_id, metadata)
    VALUES ('transaction', p_txn_id, 'rejected', auth.uid(),
            jsonb_build_object('reason', p_reason, 'merchant_id', v_txn.owner_id));

    BEGIN
        INSERT INTO public.notifications (user_id, type, title, body)
        VALUES (v_txn.owner_id, 'payment_rejected',
                'تم رفض طلب الترقية ❌',
                'السبب: ' || p_reason || '. يمكنك إعادة المحاولة.');
    EXCEPTION WHEN undefined_table THEN NULL;
              WHEN undefined_column THEN NULL;
    END;

    RETURN jsonb_build_object('success', true, 'txn_id', p_txn_id, 'reason', p_reason);
END;
$function$;

-- Re-assert strict EXECUTE grants (anon cannot call admin RPCs)
REVOKE ALL ON FUNCTION public.admin_confirm_payment(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_confirm_payment(uuid) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.admin_reject_payment(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_reject_payment(uuid, text) TO authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.submit_vote(uuid, text, text, uuid, text, boolean, text) TO anon, authenticated, service_role;
