-- =============================================================================
-- PL-4: Paid-plan & add-on expiry lifecycle
--
-- Finding from PL-3: free-plan offers expire automatically (plan_offers_daily),
-- but paid subscriptions had no working scheduled expiry job (legacy 2026-03
-- cron blocks failed on unschedule and referenced outdated notification columns).
--
-- What this does:
--   1. Adds partial indexes for active paid subscriptions and active add-ons
--      with an expiry date.
--   2. Locks down legacy broken lifecycle functions so authenticated/anon users
--      cannot execute them.
--   3. Creates public.run_paid_plan_lifecycle() (service_role only):
--        * Paid plans only (is_trial = false, tier <> 'Free', expires_at set);
--          free-plan offers stay managed by plan_offers_daily().
--        * T-7 days: Active -> Expiring Soon + deduplicated 7-day reminder.
--        * T-1 day:  ensures Expiring Soon + deduplicated 1-day reminder.
--        * Past expires_at (within grace_period_days, default 3):
--            -> Grace Period + audit log + grace-period reminder.
--        * Past grace window:
--            -> Expired (auto_renew = false), existing trigger pauses campaigns,
--               excess active merchant ribbons above owner_quota pause (newest
--               kept), audit log written, subscription_expired notification sent.
--        * Expired merchant_addons (status = 'active' AND expires_at <= now()):
--            -> status = 'expired'; if ribbon add-on expired, pauses excess
--               merchant ribbons above remaining quota.
--   4. Schedules pg_cron job 'paid_plan_lifecycle' hourly at :23 and removes
--      any legacy subscription expiry cron jobs.
--
-- Idempotent. Rollback: supabase/rollback/20270114000100_paid_plan_lifecycle_rollback.sql
-- Tests:    supabase/tests/paid_plan_lifecycle.test.sql
-- =============================================================================

BEGIN;

-- ── 1. Partial indexes for fast hourly scans ─────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_subscriptions_paid_active_expiry
    ON public.subscriptions (expires_at)
    WHERE status IN ('Active', 'Expiring Soon', 'Grace Period')
      AND expires_at IS NOT NULL
      AND NOT COALESCE(is_trial, false);

CREATE INDEX IF NOT EXISTS idx_merchant_addons_active_expiry
    ON public.merchant_addons (expires_at)
    WHERE status = 'active'
      AND expires_at IS NOT NULL;

-- ── 2. Lock down legacy lifecycle functions (were granted to authenticated) ──
DO $$
BEGIN
    IF to_regprocedure('public.subscription_lifecycle_check()') IS NOT NULL THEN
        REVOKE ALL ON FUNCTION public.subscription_lifecycle_check() FROM PUBLIC, anon, authenticated;
    END IF;
    IF to_regprocedure('public.check_expiring_subscriptions()') IS NOT NULL THEN
        REVOKE ALL ON FUNCTION public.check_expiring_subscriptions() FROM PUBLIC, anon, authenticated;
    END IF;
    IF to_regprocedure('public.check_and_expire_subscriptions()') IS NOT NULL THEN
        REVOKE ALL ON FUNCTION public.check_and_expire_subscriptions() FROM PUBLIC, anon, authenticated;
    END IF;
END $$;

-- ── 3. Canonical paid-plan & add-on lifecycle function ───────────────────────
CREATE OR REPLACE FUNCTION public.run_paid_plan_lifecycle()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    s              public.subscriptions%ROWTYPE;
    v_grace_days   int;
    v_grace_end    timestamptz;
    v_label        text;
    v_date         text;
    v_grace_date   text;
    v_exp_iso      text;
    v_max_ribbons  int;
    v_reminded_7d  int := 0;
    v_reminded_1d  int := 0;
    v_grace        int := 0;
    v_expired      int := 0;
    v_addons       int := 0;
    v_addon_owner  uuid;
BEGIN
    -- A. Paid subscriptions (exclude Free and free-plan offers handled by plan_offers_daily)
    FOR s IN
        SELECT *
        FROM public.subscriptions
        WHERE status IN ('Active', 'Expiring Soon', 'Grace Period')
          AND NOT COALESCE(is_trial, false)
          AND lower(COALESCE(tier, 'Free')) <> 'free'
          AND expires_at IS NOT NULL
          AND expires_at <= now() + interval '7 days'
        ORDER BY expires_at
        FOR UPDATE SKIP LOCKED
    LOOP
        v_grace_days := GREATEST(
            0,
            COALESCE(s.grace_period_days, (s.quotas->>'gracePeriodDays')::int, 3)
        );
        v_grace_end  := s.expires_at + make_interval(days => v_grace_days);
        v_label      := CASE WHEN lower(s.tier) = 'enterprise' THEN 'Business' ELSE s.tier END;
        v_date       := to_char(s.expires_at AT TIME ZONE 'Africa/Tripoli', 'YYYY-MM-DD');
        v_grace_date := to_char(v_grace_end AT TIME ZONE 'Africa/Tripoli', 'YYYY-MM-DD');
        v_exp_iso    := to_char(s.expires_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"');

        IF v_grace_end <= now() THEN
            -- Past expiry + grace window -> Expired (existing trigger pauses campaigns)
            UPDATE public.subscriptions
            SET status = 'Expired',
                auto_renew = false
            WHERE id = s.id;

            -- Pause active merchant ribbons above remaining quota (Free + active ribbon add-ons)
            v_max_ribbons := public.owner_quota(s.profile_id, 'max_ribbons');
            IF v_max_ribbons <> -1 THEN
                UPDATE public.business_ribbons
                SET is_active = false
                WHERE id IN (
                    SELECT br.id
                    FROM public.business_ribbons br
                    JOIN public.businesses b ON b.id = br.business_id
                    WHERE b.claimed_by = s.profile_id
                      AND br.is_active
                      AND COALESCE(br.source, 'merchant') = 'merchant'
                    ORDER BY br.created_at DESC
                    OFFSET GREATEST(v_max_ribbons, 0)
                );
            END IF;

            INSERT INTO public.payment_audit_log
                (entity_type, entity_id, action, old_status, new_status, reason, metadata)
            VALUES (
                'subscription', s.id, 'expired', s.status, 'Expired',
                'Paid plan ended after grace period',
                jsonb_build_object(
                    'profile_id', s.profile_id,
                    'tier', s.tier,
                    'expires_at', s.expires_at,
                    'grace_days', v_grace_days
                )
            );

            IF NOT EXISTS (
                SELECT 1 FROM public.notifications n
                WHERE n.profile_id = s.profile_id
                  AND n.type = 'subscription_expired'
                  AND n.metadata->>'subscription_id' = s.id::text
                  AND n.metadata->>'stage' = 'expired'
                  AND n.metadata->>'expires_at' = v_exp_iso
            ) THEN
                INSERT INTO public.notifications (profile_id, type, title, message, metadata)
                VALUES (
                    s.profile_id,
                    'subscription_expired',
                    'Your ' || v_label || ' plan has ended',
                    'You are on the Free plan now. Nothing was deleted; campaigns and extra ribbons are paused. Renew from Billing to turn them back on.',
                    jsonb_build_object(
                        'subscription_id', s.id,
                        'tier', s.tier,
                        'stage', 'expired',
                        'expires_at', v_exp_iso,
                        'link', '/merchant/billing'
                    )
                );
            END IF;

            v_expired := v_expired + 1;

        ELSIF s.expires_at <= now() THEN
            -- Past expiry, still inside grace window -> Grace Period
            IF s.status <> 'Grace Period' THEN
                UPDATE public.subscriptions
                SET status = 'Grace Period'
                WHERE id = s.id;

                INSERT INTO public.payment_audit_log
                    (entity_type, entity_id, action, old_status, new_status, reason, metadata)
                VALUES (
                    'subscription', s.id, 'grace_period', s.status, 'Grace Period',
                    'Entered grace period',
                    jsonb_build_object(
                        'profile_id', s.profile_id,
                        'tier', s.tier,
                        'expires_at', s.expires_at,
                        'grace_until', v_grace_end
                    )
                );

                IF NOT EXISTS (
                    SELECT 1 FROM public.notifications n
                    WHERE n.profile_id = s.profile_id
                      AND n.type = 'subscription_expiring'
                      AND n.metadata->>'subscription_id' = s.id::text
                      AND n.metadata->>'stage' = 'grace'
                      AND n.metadata->>'expires_at' = v_exp_iso
                ) THEN
                    INSERT INTO public.notifications (profile_id, type, title, message, metadata)
                    VALUES (
                        s.profile_id,
                        'subscription_expiring',
                        'Your ' || v_label || ' plan is in its grace period',
                        'Your plan ended on ' || v_date || '. Renew by ' || v_grace_date || ' from Billing to keep your campaigns and ribbons active.',
                        jsonb_build_object(
                            'subscription_id', s.id,
                            'tier', s.tier,
                            'stage', 'grace',
                            'expires_at', v_exp_iso,
                            'grace_until', v_grace_end,
                            'link', '/merchant/billing'
                        )
                    );
                END IF;

                v_grace := v_grace + 1;
            END IF;

        ELSIF s.expires_at <= now() + interval '1 day' THEN
            -- Within 24 hours -> ensure Expiring Soon + 1-day reminder
            IF s.status = 'Active' THEN
                UPDATE public.subscriptions
                SET status = 'Expiring Soon'
                WHERE id = s.id;
            END IF;

            IF NOT EXISTS (
                SELECT 1 FROM public.notifications n
                WHERE n.profile_id = s.profile_id
                  AND n.type = 'subscription_expiring'
                  AND n.metadata->>'subscription_id' = s.id::text
                  AND n.metadata->>'stage' = '1d'
                  AND n.metadata->>'expires_at' = v_exp_iso
            ) THEN
                INSERT INTO public.notifications (profile_id, type, title, message, metadata)
                VALUES (
                    s.profile_id,
                    'subscription_expiring',
                    'Your ' || v_label || ' plan ends tomorrow',
                    'It ends on ' || v_date || '. Renew from Billing to keep your campaigns and ribbons active.',
                    jsonb_build_object(
                        'subscription_id', s.id,
                        'tier', s.tier,
                        'stage', '1d',
                        'expires_at', v_exp_iso,
                        'link', '/merchant/billing'
                    )
                );
                v_reminded_1d := v_reminded_1d + 1;
            END IF;

        ELSE
            -- Within 7 days -> Active -> Expiring Soon + 7-day reminder
            IF s.status = 'Active' THEN
                UPDATE public.subscriptions
                SET status = 'Expiring Soon'
                WHERE id = s.id;
            END IF;

            IF NOT EXISTS (
                SELECT 1 FROM public.notifications n
                WHERE n.profile_id = s.profile_id
                  AND n.type = 'subscription_expiring'
                  AND n.metadata->>'subscription_id' = s.id::text
                  AND n.metadata->>'stage' = '7d'
                  AND n.metadata->>'expires_at' = v_exp_iso
            ) THEN
                INSERT INTO public.notifications (profile_id, type, title, message, metadata)
                VALUES (
                    s.profile_id,
                    'subscription_expiring',
                    'Your ' || v_label || ' plan ends in 7 days',
                    'It ends on ' || v_date || '. Renew from Billing to keep your campaigns and ribbons active.',
                    jsonb_build_object(
                        'subscription_id', s.id,
                        'tier', s.tier,
                        'stage', '7d',
                        'expires_at', v_exp_iso,
                        'link', '/merchant/billing'
                    )
                );
                v_reminded_7d := v_reminded_7d + 1;
            END IF;
        END IF;
    END LOOP;

    -- B. Expire merchant add-ons past their expires_at
    WITH expired_addons AS (
        UPDATE public.merchant_addons
        SET status = 'expired',
            updated_at = now()
        WHERE status = 'active'
          AND expires_at IS NOT NULL
          AND expires_at <= now()
        RETURNING profile_id, addon_type
    )
    SELECT count(*) INTO v_addons FROM expired_addons;

    -- If any expired ribbon add-on left a merchant over their ribbon quota, pause excess (newest kept)
    IF v_addons > 0 THEN
        FOR v_addon_owner IN
            SELECT DISTINCT a.profile_id
            FROM public.merchant_addons a
            WHERE a.addon_type = 'ribbon'
              AND a.status = 'expired'
              AND a.updated_at >= now() - interval '5 minutes'
        LOOP
            v_max_ribbons := public.owner_quota(v_addon_owner, 'max_ribbons');
            IF v_max_ribbons <> -1 THEN
                UPDATE public.business_ribbons
                SET is_active = false
                WHERE id IN (
                    SELECT br.id
                    FROM public.business_ribbons br
                    JOIN public.businesses b ON b.id = br.business_id
                    WHERE b.claimed_by = v_addon_owner
                      AND br.is_active
                      AND COALESCE(br.source, 'merchant') = 'merchant'
                    ORDER BY br.created_at DESC
                    OFFSET GREATEST(v_max_ribbons, 0)
                );
            END IF;
        END LOOP;
    END IF;

    RETURN jsonb_build_object(
        'reminded_7d', v_reminded_7d,
        'reminded_1d', v_reminded_1d,
        'grace_period', v_grace,
        'expired', v_expired,
        'addons_expired', v_addons,
        'run_at', now()
    );
END;
$$;

REVOKE ALL ON FUNCTION public.run_paid_plan_lifecycle() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.run_paid_plan_lifecycle() TO service_role;

-- ── 4. Schedule hourly via pg_cron and clean up legacy jobs ──────────────────
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
        RAISE NOTICE 'pg_cron not available: call run_paid_plan_lifecycle() on a schedule.';
        RETURN;
    END IF;

    BEGIN PERFORM cron.unschedule('expire-subscriptions'); EXCEPTION WHEN others THEN NULL; END;
    BEGIN PERFORM cron.unschedule('subscription-lifecycle-daily'); EXCEPTION WHEN others THEN NULL; END;
    BEGIN PERFORM cron.unschedule('check_expiring_subscriptions'); EXCEPTION WHEN others THEN NULL; END;
    BEGIN PERFORM cron.unschedule('paid_plan_lifecycle'); EXCEPTION WHEN others THEN NULL; END;

    PERFORM cron.schedule('paid_plan_lifecycle', '23 * * * *', 'SELECT public.run_paid_plan_lifecycle()');
EXCEPTION WHEN others THEN
    RAISE NOTICE 'pg_cron scheduling for paid_plan_lifecycle failed: %', SQLERRM;
END $$;

COMMIT;
NOTIFY pgrst, 'reload schema';
