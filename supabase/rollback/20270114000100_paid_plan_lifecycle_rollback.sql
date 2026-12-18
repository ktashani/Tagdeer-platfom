-- Rollback for 20270114000100_paid_plan_lifecycle.sql

BEGIN;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
        BEGIN PERFORM cron.unschedule('paid_plan_lifecycle'); EXCEPTION WHEN others THEN NULL; END;
    END IF;
EXCEPTION WHEN others THEN NULL;
END $$;

DROP FUNCTION IF EXISTS public.run_paid_plan_lifecycle();
DROP INDEX IF EXISTS public.idx_subscriptions_paid_active_expiry;
DROP INDEX IF EXISTS public.idx_merchant_addons_active_expiry;

COMMIT;
NOTIFY pgrst, 'reload schema';
