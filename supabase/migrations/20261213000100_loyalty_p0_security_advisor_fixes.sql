-- ============================================================================
-- Migration: 20261213000100_loyalty_p0_security_advisor_fixes.sql
-- Follow-up to 20261212000100, from the Supabase security advisor on staging.
--
-- 1. function_search_path_mutable: pin search_path on the three functions
--    20261212000100 (re)defined without one. They stay SECURITY INVOKER;
--    protect_profile_sensitive_columns relies on current_user, which a
--    search_path setting does not change.
-- 2. anon/authenticated could call trigger-only SECURITY DEFINER functions over
--    /rest/v1/rpc. Postgres refuses to run a trigger function outside a trigger,
--    so this was noise, but revoking removes it from the API surface. Triggers
--    keep firing: EXECUTE is checked when a trigger is created, not when it fires.
-- Idempotent; safe to re-run.
-- ============================================================================

BEGIN;

DO $$
DECLARE
    f text;
BEGIN
    FOREACH f IN ARRAY ARRAY[
        'public.protect_profile_sensitive_columns()',
        'public.prevent_admin_role_demotion()',
        'public._campaign_channel_limit(text)'
    ] LOOP
        IF to_regprocedure(f) IS NOT NULL THEN
            EXECUTE format('ALTER FUNCTION %s SET search_path TO %L', f, 'public');
        END IF;
    END LOOP;

    FOREACH f IN ARRAY ARRAY[
        'public.enforce_merchant_coupon_tier_rules()',
        'public.trg_auto_publish_storefront_fn()',
        'public.handle_new_user()'
    ] LOOP
        IF to_regprocedure(f) IS NOT NULL THEN
            EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
        END IF;
    END LOOP;
END $$;

COMMIT;
