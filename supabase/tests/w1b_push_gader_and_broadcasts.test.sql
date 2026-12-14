-- Integration tests for 20261218000100_w1b_push_gader_and_admin_broadcasts.sql
-- Verifies:
--   1. First push subscription awards +25 Gader ONCE.
--   2. Adding a 2nd phone grants 0 extra Gader.
--   3. Removing 1 of 2 phones keeps the +25 Gader.
--   4. Removing the last phone claws back the exact +25 Gader.
--   5. Toggling off -> on cannot farm Gader (net bonus stays +25).
--   6. Setting push_preferences.enabled = false claws back; true restores once.
--   7. Shared phone handoff (User A -> User B) claws back from A and awards B.
--   8. Direct client tampering of push_gader_awarded_amount is rejected.
--   9. admin_broadcasts has RLS enabled and anon/authenticated locked out.

\set ON_ERROR_STOP 1
BEGIN;

CREATE SCHEMA IF NOT EXISTS tests;
GRANT USAGE ON SCHEMA tests TO authenticated, anon, service_role;

CREATE OR REPLACE FUNCTION tests.ok(p_cond boolean, p_msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    IF p_cond IS NOT TRUE THEN
        RAISE EXCEPTION 'ASSERTION FAILED: %', p_msg;
    END IF;
    RAISE NOTICE 'ok - %', p_msg;
END $$;

CREATE OR REPLACE FUNCTION tests.login(p_uid uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    PERFORM set_config('request.jwt.claim.sub', p_uid::text, true);
    PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
    PERFORM set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
    PERFORM set_config('role', 'authenticated', true);
END $$;

GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA tests TO authenticated, anon, service_role;

-- Fixtures
INSERT INTO auth.users (id, email) VALUES
  ('22222222-0000-4000-8000-000000000001', 'gader-push-a@t.test'),
  ('22222222-0000-4000-8000-000000000002', 'gader-push-b@t.test');

DELETE FROM public.profiles WHERE id IN (
  '22222222-0000-4000-8000-000000000001',
  '22222222-0000-4000-8000-000000000002'
);

INSERT INTO public.profiles (id, full_name, role, status, gader_points, vip_tier) VALUES
  ('22222222-0000-4000-8000-000000000001', 'Push Gader A', 'user', 'Active', 100, 'Bronze'),
  ('22222222-0000-4000-8000-000000000002', 'Push Gader B', 'user', 'Active', 50, 'Bronze');

-- 1. Schema & lockdown checks
SELECT tests.ok(
    EXISTS (SELECT 1 FROM public.platform_config WHERE key = 'push_optin_gader_bonus'),
    'push_optin_gader_bonus config key exists'
);
SELECT tests.ok(
    COALESCE((SELECT relrowsecurity FROM pg_class WHERE oid = to_regclass('public.admin_broadcasts')), false)
    AND NOT has_table_privilege('anon', 'public.admin_broadcasts', 'SELECT')
    AND NOT has_table_privilege('authenticated', 'public.admin_broadcasts', 'SELECT'),
    'admin_broadcasts has RLS enabled and anon/authenticated locked out'
);
SELECT tests.ok(
    NOT has_function_privilege('authenticated', 'public._reconcile_push_gader(uuid)', 'EXECUTE')
    AND NOT has_function_privilege('anon', 'public._reconcile_push_gader(uuid)', 'EXECUTE')
    AND NOT has_function_privilege('authenticated', 'public._sync_push_sub_gader()', 'EXECUTE')
    AND NOT has_function_privilege('authenticated', 'public._sync_push_pref_gader()', 'EXECUTE'),
    'internal push Gader helpers are not callable over PostgREST'
);

-- 2. First phone opt-in grants +25 Gader ONCE
SELECT tests.login('22222222-0000-4000-8000-000000000001');
SELECT public.save_push_subscription(
    'https://web.push.apple.com/phone-1',
    'p256dh-phone-1',
    'auth-phone-1',
    'public',
    'iPhone/1'
);

RESET ROLE;
SELECT tests.ok(
    (SELECT gader_points = 125 AND push_gader_awarded_amount = 25
     FROM public.profiles WHERE id = '22222222-0000-4000-8000-000000000001'),
    'First device opt-in awards +25 Gader once (100 -> 125)'
);

-- 3. Second phone opt-in grants ZERO extra Gader
SELECT tests.login('22222222-0000-4000-8000-000000000001');
SELECT public.save_push_subscription(
    'https://fcm.googleapis.com/fcm/send/phone-2',
    'p256dh-phone-2',
    'auth-phone-2',
    'public',
    'Android/2'
);

RESET ROLE;
SELECT tests.ok(
    (SELECT gader_points = 125 AND push_gader_awarded_amount = 25
     FROM public.profiles WHERE id = '22222222-0000-4000-8000-000000000001'),
    'Second device opt-in does NOT double-award Gader (still 125)'
);

-- 4. Turning off 2nd phone while 1st stays active keeps the +25 Gader
SELECT tests.login('22222222-0000-4000-8000-000000000001');
DELETE FROM public.push_subscriptions
 WHERE endpoint = 'https://fcm.googleapis.com/fcm/send/phone-2';

RESET ROLE;
SELECT tests.ok(
    (SELECT gader_points = 125 AND push_gader_awarded_amount = 25
     FROM public.profiles WHERE id = '22222222-0000-4000-8000-000000000001'),
    'Removing 2nd phone keeps +25 Gader while 1st phone remains active'
);

-- 5. Turning off push_preferences.enabled = false claws back -25 Gader; re-enabling restores to 125 (no farming)
SELECT tests.login('22222222-0000-4000-8000-000000000001');
INSERT INTO public.push_preferences (profile_id, enabled)
VALUES ('22222222-0000-4000-8000-000000000001', false);

RESET ROLE;
SELECT tests.ok(
    (SELECT gader_points = 100 AND push_gader_awarded_amount = 0
     FROM public.profiles WHERE id = '22222222-0000-4000-8000-000000000001'),
    'Disabling push_preferences claws back +25 Gader (125 -> 100)'
);

SELECT tests.login('22222222-0000-4000-8000-000000000001');
UPDATE public.push_preferences
   SET enabled = true
 WHERE profile_id = '22222222-0000-4000-8000-000000000001';

RESET ROLE;
SELECT tests.ok(
    (SELECT gader_points = 125 AND push_gader_awarded_amount = 25
     FROM public.profiles WHERE id = '22222222-0000-4000-8000-000000000001'),
    'Re-enabling push_preferences restores exact +25 Gader (100 -> 125, no farming)'
);

-- 6. Shared phone handoff: User B takes over phone-1 -> User A loses +25, User B earns +25
SELECT tests.login('22222222-0000-4000-8000-000000000002');
SELECT public.save_push_subscription(
    'https://web.push.apple.com/phone-1',
    'p256dh-phone-1-b',
    'auth-phone-1-b',
    'public',
    'iPhone/1'
);

RESET ROLE;
SELECT tests.ok(
    (SELECT gader_points = 100 AND push_gader_awarded_amount = 0
     FROM public.profiles WHERE id = '22222222-0000-4000-8000-000000000001')
    AND (SELECT gader_points = 75 AND push_gader_awarded_amount = 25
         FROM public.profiles WHERE id = '22222222-0000-4000-8000-000000000002'),
    'Shared phone handoff claws back +25 from User A and awards +25 to User B'
);

-- 7. Turning off last phone claws back from User B (75 -> 50)
SELECT tests.login('22222222-0000-4000-8000-000000000002');
DELETE FROM public.push_subscriptions
 WHERE endpoint = 'https://web.push.apple.com/phone-1';

RESET ROLE;
SELECT tests.ok(
    (SELECT gader_points = 50 AND push_gader_awarded_amount = 0
     FROM public.profiles WHERE id = '22222222-0000-4000-8000-000000000002'),
    'Deleting last subscription claws back +25 Gader (75 -> 50)'
);

-- 8. Authenticated user cannot tamper with push_gader_awarded_amount directly
SELECT tests.login('22222222-0000-4000-8000-000000000001');
DO $$
DECLARE v_blocked boolean := false;
BEGIN
    BEGIN
        UPDATE public.profiles
           SET push_gader_awarded_amount = 999
         WHERE id = '22222222-0000-4000-8000-000000000001';
    EXCEPTION WHEN insufficient_privilege THEN
        v_blocked := true;
    END;
    PERFORM tests.ok(v_blocked, 'protect_profile_sensitive_columns blocks direct client edit of push_gader_awarded_amount');
END $$;

ROLLBACK;
