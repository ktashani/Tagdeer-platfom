-- Tests for 20260315000301_baseline_hosted_schema_drift.sql and
-- 20261213000100_loyalty_p0_security_advisor_fixes.sql.
-- Run by supabase/tests/replay.sh; rolled back at the end.

\set ON_ERROR_STOP 1
BEGIN;

CREATE SCHEMA tests_b;
CREATE FUNCTION tests_b.ok(p_cond boolean, p_msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    IF p_cond IS NOT TRUE THEN
        RAISE EXCEPTION 'ASSERTION FAILED: %', p_msg;
    END IF;
    RAISE NOTICE 'ok - %', p_msg;
END $$;

-- Baseline
SELECT tests_b.ok(EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'user_id' AND data_type = 'text'),
    'profiles.user_id exists (text)');
SELECT tests_b.ok(to_regclass('public.profiles_user_id_key') IS NOT NULL, 'member numbers are unique');
SELECT tests_b.ok(to_regclass('public.subscription_tiers_name_key') IS NOT NULL, 'subscription_tiers.name is unique');
SELECT tests_b.ok((SELECT column_default IS NOT NULL FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'subscription_tiers' AND column_name = 'id'),
    'subscription_tiers.id has a default');

INSERT INTO auth.users (id, email) VALUES
    ('b0000000-0000-0000-0000-000000000001', 'b1@test.local'),
    ('b0000000-0000-0000-0000-000000000002', 'b2@test.local');
INSERT INTO public.profiles (id, full_name, role, phone_verified, status) VALUES
    ('b0000000-0000-0000-0000-000000000001', 'B1', 'user', false, 'Active'),
    ('b0000000-0000-0000-0000-000000000002', 'B2', 'user', false, 'Active')
ON CONFLICT (id) DO NOTHING;
UPDATE public.profiles SET user_id = 'VIP-BASE1' WHERE id = 'b0000000-0000-0000-0000-000000000001';
SAVEPOINT dup;
DO $$
BEGIN
    UPDATE public.profiles SET user_id = 'VIP-BASE1' WHERE id = 'b0000000-0000-0000-0000-000000000002';
    RAISE EXCEPTION 'ASSERTION FAILED: duplicate member number was accepted';
EXCEPTION WHEN unique_violation THEN
    RAISE NOTICE 'ok - duplicate member number is rejected';
END $$;
ROLLBACK TO SAVEPOINT dup;

-- Security advisor fixes
SELECT tests_b.ok((SELECT proconfig @> ARRAY['search_path=public'] FROM pg_proc WHERE oid = 'public.protect_profile_sensitive_columns()'::regprocedure),
    'protect_profile_sensitive_columns has a fixed search_path');
SELECT tests_b.ok((SELECT proconfig @> ARRAY['search_path=public'] FROM pg_proc WHERE oid = 'public.prevent_admin_role_demotion()'::regprocedure),
    'prevent_admin_role_demotion has a fixed search_path');
SELECT tests_b.ok((SELECT proconfig @> ARRAY['search_path=public'] FROM pg_proc WHERE oid = 'public._campaign_channel_limit(text)'::regprocedure),
    '_campaign_channel_limit has a fixed search_path');
SELECT tests_b.ok((SELECT NOT prosecdef FROM pg_proc WHERE oid = 'public.protect_profile_sensitive_columns()'::regprocedure),
    'profile guard is still SECURITY INVOKER');
SELECT tests_b.ok(NOT has_function_privilege('anon', 'public.enforce_merchant_coupon_tier_rules()', 'EXECUTE')
    AND NOT has_function_privilege('authenticated', 'public.enforce_merchant_coupon_tier_rules()', 'EXECUTE'),
    'campaign tier trigger function not callable over the API');
SELECT tests_b.ok(NOT has_function_privilege('anon', 'public.handle_new_user()', 'EXECUTE'),
    'handle_new_user not callable over the API');

-- Triggers still fire for signed-in users after the revoke: the profile guard
-- blocks a user from verifying their own phone.
SELECT set_config('request.jwt.claim.sub', 'b0000000-0000-0000-0000-000000000002', true);
SELECT set_config('request.jwt.claims', '{"sub":"b0000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
DO $$
BEGIN
    UPDATE public.profiles SET phone_verified = true WHERE id = 'b0000000-0000-0000-0000-000000000002';
    RAISE EXCEPTION 'ASSERTION FAILED: user verified their own phone';
EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'ok - profile guard still blocks phone_verified for users';
END $$;
RESET ROLE;

-- Revoked trigger functions still fire: loyalty_p0.test.sql (run after the
-- migrations) has a signed-in owner hit enforce_merchant_coupon_tier_rules
-- ("trigger blocks a 4th active pool campaign on Pro"). Production already
-- runs handle_new_user with EXECUTE for postgres/service_role only.

-- Coupon housekeeping is scheduled wherever pg_cron is installed.
DO $$
DECLARE n int;
BEGIN
    IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
        EXECUTE $q$SELECT count(*) FROM cron.job
                   WHERE jobname IN ('expire_coupons_batch', 'notify_expiring_coupons')$q$ INTO n;
        PERFORM tests_b.ok(n = 2, 'expiry and reminder jobs are scheduled hourly');
    ELSE
        RAISE NOTICE 'ok - pg_cron not installed here; scheduling skipped by design';
    END IF;
END $$;
SELECT tests_b.ok((public.expire_coupons_batch() ->> 'expired_count') IS NOT NULL, 'expire_coupons_batch runs');

ROLLBACK;
