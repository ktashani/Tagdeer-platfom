-- Rollback for 20261224000100_p7a_loyalty_metrics.sql
-- Removes the nightly loyalty numbers. Nothing else depends on them.
BEGIN;
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
        BEGIN PERFORM cron.unschedule('loyalty_daily_metrics'); EXCEPTION WHEN others THEN NULL; END;
    END IF;
END $$;
DROP FUNCTION IF EXISTS public.admin_refresh_loyalty_metrics();
DROP FUNCTION IF EXISTS public.admin_loyalty_health(integer);
DROP FUNCTION IF EXISTS public.compute_loyalty_metrics(date, boolean);
DROP FUNCTION IF EXISTS public._loyalty_today();
DROP FUNCTION IF EXISTS public._loyalty_channel_of_source(text);
DROP TABLE IF EXISTS public.loyalty_daily_metrics;
COMMIT;
