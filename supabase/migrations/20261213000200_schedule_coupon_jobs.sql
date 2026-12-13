-- ============================================================================
-- Migration: 20261213000200_schedule_coupon_jobs.sql
-- Schedule the coupon housekeeping inside the database with pg_cron.
--
-- Until now nothing called the coupon-expiry-cron edge function, so
--   * expire_coupons_batch()   (ACTIVE -> EXPIRED, returns unclaimed stock) and
--   * notify_expiring_coupons() (wallet reminders 3 days / 1 day before expiry)
-- never ran on their own. Both are plain SQL functions, so pg_cron can run them
-- directly: no HTTP call, no secret. Both are idempotent (expired coupons are
-- skipped; each reminder is sent once via user_coupons.reminder_stage), so the
-- edge function can still be called by hand or by another scheduler safely.
--
-- Where pg_cron cannot be enabled (e.g. a bare test container) this migration
-- only raises a NOTICE.
-- ============================================================================

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
        IF NOT EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'pg_cron') THEN
            RAISE NOTICE 'pg_cron is not available here; coupon jobs not scheduled.';
            RETURN;
        END IF;
        BEGIN
            CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;
        EXCEPTION WHEN others THEN
            RAISE NOTICE 'pg_cron could not be enabled (%); coupon jobs not scheduled.', SQLERRM;
            RETURN;
        END;
    END IF;

    -- Re-scheduling by name is idempotent.
    BEGIN PERFORM cron.unschedule('expire_coupons_batch'); EXCEPTION WHEN others THEN NULL; END;
    BEGIN PERFORM cron.unschedule('notify_expiring_coupons'); EXCEPTION WHEN others THEN NULL; END;

    -- Expire first (minute 7), then remind (minute 17) so expired coupons are not reminded.
    PERFORM cron.schedule('expire_coupons_batch', '7 * * * *', 'SELECT public.expire_coupons_batch()');
    PERFORM cron.schedule('notify_expiring_coupons', '17 * * * *', 'SELECT public.notify_expiring_coupons()');
EXCEPTION WHEN others THEN
    RAISE NOTICE 'Scheduling coupon jobs failed: %', SQLERRM;
END $$;
