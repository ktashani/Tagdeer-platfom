-- Integration tests for 20270114000100_paid_plan_lifecycle.sql (PL-4)
-- Run by supabase/tests/replay.sh against a throwaway local database.
-- Everything runs in one transaction that is rolled back at the end.

\set ON_ERROR_STOP 1
BEGIN;

CREATE SCHEMA tests_pl4;
GRANT USAGE ON SCHEMA tests_pl4 TO authenticated, anon, service_role;

CREATE FUNCTION tests_pl4.ok(p_cond boolean, p_msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    IF p_cond IS NOT TRUE THEN
        RAISE EXCEPTION 'ASSERTION FAILED: %', p_msg;
    END IF;
    RAISE NOTICE 'ok - %', p_msg;
END $$;

CREATE FUNCTION tests_pl4.as_server() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    PERFORM set_config('request.jwt.claim.sub', '', true);
    PERFORM set_config('request.jwt.claim.role', 'service_role', true);
    PERFORM set_config('request.jwt.claims', json_build_object('role', 'service_role')::text, true);
    PERFORM set_config('role', 'service_role', true);
END $$;

GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA tests_pl4 TO authenticated, anon, service_role;

-- ── Fixtures ─────────────────────────────────────────────────────────────────
-- u1: Pro expiring in 5 days (T-7d reminder)
-- u2: Enterprise expiring in 12 hours (T-1d reminder, label 'Business')
-- u3: Pro expired 1 day ago with 3-day grace (enters Grace Period)
-- u4: Pro expired 5 days ago with 3-day grace (becomes Expired, pauses campaign & ribbon)
-- u5: Trial Pro expired 5 days ago (must NOT be touched by paid lifecycle)
-- u6: Free plan with an expired ribbon add-on (addon expires, excess ribbon pauses)
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-0000000f4001', 'pl4_1@t.test'),
  ('00000000-0000-0000-0000-0000000f4002', 'pl4_2@t.test'),
  ('00000000-0000-0000-0000-0000000f4003', 'pl4_3@t.test'),
  ('00000000-0000-0000-0000-0000000f4004', 'pl4_4@t.test'),
  ('00000000-0000-0000-0000-0000000f4005', 'pl4_5@t.test'),
  ('00000000-0000-0000-0000-0000000f4006', 'pl4_6@t.test');

DELETE FROM public.profiles WHERE id IN (
  '00000000-0000-0000-0000-0000000f4001',
  '00000000-0000-0000-0000-0000000f4002',
  '00000000-0000-0000-0000-0000000f4003',
  '00000000-0000-0000-0000-0000000f4004',
  '00000000-0000-0000-0000-0000000f4005',
  '00000000-0000-0000-0000-0000000f4006'
);

INSERT INTO public.profiles (id, email, full_name, role, phone_verified) VALUES
  ('00000000-0000-0000-0000-0000000f4001', 'pl4_1@t.test', 'Shop 1', 'merchant', true),
  ('00000000-0000-0000-0000-0000000f4002', 'pl4_2@t.test', 'Shop 2', 'merchant', true),
  ('00000000-0000-0000-0000-0000000f4003', 'pl4_3@t.test', 'Shop 3', 'merchant', true),
  ('00000000-0000-0000-0000-0000000f4004', 'pl4_4@t.test', 'Shop 4', 'merchant', true),
  ('00000000-0000-0000-0000-0000000f4005', 'pl4_5@t.test', 'Shop 5', 'merchant', true),
  ('00000000-0000-0000-0000-0000000f4006', 'pl4_6@t.test', 'Shop 6', 'merchant', true);

INSERT INTO public.businesses (id, name, region, category, status, claimed_by) VALUES
  ('00000000-0000-0000-0000-0000000b4004', 'Expired Pro Shop', 'Tripoli', 'Cafes', 'published', '00000000-0000-0000-0000-0000000f4004'),
  ('00000000-0000-0000-0000-0000000b4006', 'Addon Shop', 'Tripoli', 'Cafes', 'published', '00000000-0000-0000-0000-0000000f4006');

INSERT INTO public.subscriptions (profile_id, business_id, tier, status, expires_at, is_trial, grace_period_days) VALUES
  ('00000000-0000-0000-0000-0000000f4001', NULL, 'Pro', 'Active', now() + interval '5 days', false, 3),
  ('00000000-0000-0000-0000-0000000f4002', NULL, 'Enterprise', 'Active', now() + interval '12 hours', false, 3),
  ('00000000-0000-0000-0000-0000000f4003', NULL, 'Pro', 'Expiring Soon', now() - interval '1 day', false, 3),
  ('00000000-0000-0000-0000-0000000f4004', '00000000-0000-0000-0000-0000000b4004', 'Pro', 'Grace Period', now() - interval '5 days', false, 3),
  ('00000000-0000-0000-0000-0000000f4005', NULL, 'Pro', 'Active', now() - interval '5 days', true, 3);

-- Active ribbon for u4 (Pro includes 1 ribbon -> should pause when Expired -> Free 0 ribbons)
INSERT INTO public.business_ribbons (business_id, text_en, text_ar, color, is_active, source) VALUES
  ('00000000-0000-0000-0000-0000000b4004', 'Hot Deal', 'عرض ساخن', 'emerald', true, 'merchant'),
  ('00000000-0000-0000-0000-0000000b4006', 'Addon Ribbon', 'شريط إضافي', 'emerald', true, 'merchant');

-- Expired ribbon add-on for u6 (Free plan -> 0 ribbons once add-on expires)
INSERT INTO public.merchant_addons (profile_id, addon_type, quantity, status, expires_at) VALUES
  ('00000000-0000-0000-0000-0000000f4006', 'ribbon', 1, 'active', now() - interval '1 hour');

-- ── 1. Security checks ───────────────────────────────────────────────────────
SELECT tests_pl4.ok(
    NOT has_function_privilege('authenticated', 'public.run_paid_plan_lifecycle()', 'EXECUTE')
    AND NOT has_function_privilege('anon', 'public.run_paid_plan_lifecycle()', 'EXECUTE')
    AND has_function_privilege('service_role', 'public.run_paid_plan_lifecycle()', 'EXECUTE'),
    'run_paid_plan_lifecycle is service_role only'
);

-- ── 2. First run processes all 5 scenarios ───────────────────────────────────
SELECT tests_pl4.as_server();

DO $$
DECLARE
    v_res jsonb;
BEGIN
    v_res := public.run_paid_plan_lifecycle();
    PERFORM tests_pl4.ok((v_res->>'reminded_7d')::int >= 1, 'first run sent 7d reminder');
    PERFORM tests_pl4.ok((v_res->>'reminded_1d')::int >= 1, 'first run sent 1d reminder');
    PERFORM tests_pl4.ok((v_res->>'grace_period')::int >= 1, 'first run moved expired sub to Grace Period');
    PERFORM tests_pl4.ok((v_res->>'expired')::int >= 1, 'first run expired post-grace sub');
    PERFORM tests_pl4.ok((v_res->>'addons_expired')::int >= 1, 'first run expired past-due add-on');
END $$;

-- Check resulting subscription states
SELECT tests_pl4.ok(
    (SELECT status FROM public.subscriptions WHERE profile_id = '00000000-0000-0000-0000-0000000f4001') = 'Expiring Soon',
    'u1 (5d left) moved to Expiring Soon'
);
SELECT tests_pl4.ok(
    (SELECT status FROM public.subscriptions WHERE profile_id = '00000000-0000-0000-0000-0000000f4002') = 'Expiring Soon',
    'u2 (12h left) moved to Expiring Soon'
);
SELECT tests_pl4.ok(
    EXISTS (
        SELECT 1 FROM public.notifications
        WHERE profile_id = '00000000-0000-0000-0000-0000000f4002'
          AND type = 'subscription_expiring'
          AND title LIKE '%Business%'
          AND metadata->>'stage' = '1d'
    ),
    'u2 Enterprise notification shows Business label and stage=1d'
);
SELECT tests_pl4.ok(
    (SELECT status FROM public.subscriptions WHERE profile_id = '00000000-0000-0000-0000-0000000f4003') = 'Grace Period',
    'u3 (-1d, 3d grace) moved to Grace Period'
);
SELECT tests_pl4.ok(
    (SELECT status FROM public.subscriptions WHERE profile_id = '00000000-0000-0000-0000-0000000f4004') = 'Expired',
    'u4 (-5d, 3d grace) moved to Expired'
);
SELECT tests_pl4.ok(
    NOT (SELECT is_active FROM public.business_ribbons WHERE business_id = '00000000-0000-0000-0000-0000000b4004' LIMIT 1),
    'u4 excess merchant ribbon paused on expiry'
);
SELECT tests_pl4.ok(
    (SELECT status FROM public.subscriptions WHERE profile_id = '00000000-0000-0000-0000-0000000f4005') = 'Active',
    'u5 trial subscription untouched by paid-plan lifecycle'
);
SELECT tests_pl4.ok(
    (SELECT status FROM public.merchant_addons WHERE profile_id = '00000000-0000-0000-0000-0000000f4006' LIMIT 1) = 'expired'
    AND NOT (SELECT is_active FROM public.business_ribbons WHERE business_id = '00000000-0000-0000-0000-0000000b4006' LIMIT 1),
    'u6 expired ribbon add-on marked expired and excess ribbon paused'
);
SELECT tests_pl4.ok(
    EXISTS (
        SELECT 1 FROM public.payment_audit_log
        WHERE entity_type = 'subscription' AND action = 'expired'
          AND entity_id = (SELECT id FROM public.subscriptions WHERE profile_id = '00000000-0000-0000-0000-0000000f4004')
    ),
    'payment_audit_log recorded subscription expiry'
);

-- ── 3. Second immediate run is a complete no-op (idempotent, no duplicate alerts) ─
DO $$
DECLARE
    v_res jsonb;
BEGIN
    v_res := public.run_paid_plan_lifecycle();
    PERFORM tests_pl4.ok((v_res->>'reminded_7d')::int = 0, 'second run sends 0 duplicate 7d reminders');
    PERFORM tests_pl4.ok((v_res->>'reminded_1d')::int = 0, 'second run sends 0 duplicate 1d reminders');
    PERFORM tests_pl4.ok((v_res->>'grace_period')::int = 0, 'second run moves 0 duplicate grace subs');
    PERFORM tests_pl4.ok((v_res->>'expired')::int = 0, 'second run expires 0 duplicate subs');
    PERFORM tests_pl4.ok((v_res->>'addons_expired')::int = 0, 'second run expires 0 duplicate addons');
END $$;

ROLLBACK;
