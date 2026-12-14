-- Integration tests for 20261216000100_w1_web_push.sql
-- Verifies RLS isolation, admin app rejection, endpoint reassignment across
-- accounts, CASCADE cleanup on profile delete, and no-op trigger safety when
-- Vault secrets are absent. Runs in one transaction that rolls back.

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

CREATE OR REPLACE FUNCTION tests.as_anon() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    PERFORM set_config('request.jwt.claim.sub', '', true);
    PERFORM set_config('request.jwt.claim.role', 'anon', true);
    PERFORM set_config('request.jwt.claims', '{"role":"anon"}', true);
    PERFORM set_config('role', 'anon', true);
END $$;

GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA tests TO authenticated, anon, service_role;

-- ── Fixtures ────────────────────────────────────────────────────────────────
INSERT INTO auth.users (id, email) VALUES
  ('11111111-0000-4000-8000-000000000001', 'push-a@t.test'),
  ('11111111-0000-4000-8000-000000000002', 'push-b@t.test');

DELETE FROM public.profiles WHERE id IN (
  '11111111-0000-4000-8000-000000000001',
  '11111111-0000-4000-8000-000000000002'
);

INSERT INTO public.profiles (id, full_name, role, status) VALUES
  ('11111111-0000-4000-8000-000000000001', 'Push User A', 'user', 'Active'),
  ('11111111-0000-4000-8000-000000000002', 'Push User B', 'merchant', 'Active');

-- ── 1. Schema, RLS, and function lockdown ───────────────────────────────────
SELECT tests.ok(
    COALESCE((SELECT relrowsecurity FROM pg_class WHERE oid = to_regclass('public.push_subscriptions')), false),
    'push_subscriptions exists with RLS enabled'
);
SELECT tests.ok(
    COALESCE((SELECT relrowsecurity FROM pg_class WHERE oid = to_regclass('public.push_preferences')), false),
    'push_preferences exists with RLS enabled'
);
SELECT tests.ok(
    EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'notifications' AND column_name = 'pushed_at'
    ),
    'notifications.pushed_at column exists'
);
SELECT tests.ok(
    EXISTS (
        SELECT 1 FROM pg_trigger
        WHERE tgrelid = 'public.notifications'::regclass
          AND tgname = 'notifications_push'
          AND NOT tgisinternal
    ),
    'notifications_push trigger is attached to public.notifications'
);
SELECT tests.ok(
    NOT has_table_privilege('anon', 'public.push_subscriptions', 'SELECT')
    AND NOT has_table_privilege('anon', 'public.push_subscriptions', 'INSERT')
    AND NOT has_table_privilege('anon', 'public.push_preferences', 'SELECT')
    AND NOT has_table_privilege('anon', 'public.push_preferences', 'INSERT'),
    'anon has zero privileges on push_subscriptions and push_preferences'
);
SELECT tests.ok(
    has_function_privilege('authenticated', 'public.save_push_subscription(text,text,text,text,text)', 'EXECUTE')
    AND NOT has_function_privilege('anon', 'public.save_push_subscription(text,text,text,text,text)', 'EXECUTE'),
    'save_push_subscription callable by authenticated only'
);
SELECT tests.ok(
    NOT has_function_privilege('anon', 'public._push_on_notification()', 'EXECUTE')
    AND NOT has_function_privilege('authenticated', 'public._push_on_notification()', 'EXECUTE'),
    '_push_on_notification trigger function is not callable over the API'
);
SELECT tests.ok(
    (SELECT bool_and(COALESCE(proconfig @> ARRAY['search_path=public'], false))
     FROM pg_proc
     WHERE pronamespace = 'public'::regnamespace
       AND proname IN ('save_push_subscription', '_push_on_notification')),
    'W1 SECURITY DEFINER functions pin search_path=public'
);

-- ── 2. Authenticated user A saves a subscription via RPC ────────────────────
SELECT tests.login('11111111-0000-4000-8000-000000000001');

DO $$
DECLARE v_id uuid;
BEGIN
    v_id := public.save_push_subscription(
        'https://fcm.googleapis.com/fcm/send/test-device-1',
        'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM',
        'tBHItJI5svbpez7KI4CCXg',
        'public',
        'TestBrowser/1.0'
    );
    PERFORM tests.ok(v_id IS NOT NULL, 'User A can save a public push subscription via RPC');
END $$;

SELECT tests.ok(
    (SELECT count(*) FROM public.push_subscriptions) = 1,
    'User A sees their own push subscription'
);

-- Admin app is rejected by RPC and by direct INSERT RLS policy
DO $$
DECLARE v_blocked boolean := false;
BEGIN
    BEGIN
        PERFORM public.save_push_subscription(
            'https://fcm.googleapis.com/fcm/send/test-admin',
            'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM',
            'tBHItJI5svbpez7KI4CCXg',
            'admin',
            'TestBrowser/1.0'
        );
    EXCEPTION WHEN OTHERS THEN
        v_blocked := true;
    END;
    PERFORM tests.ok(v_blocked, 'save_push_subscription blocks app=admin');
END $$;

DO $$
DECLARE v_blocked boolean := false;
BEGIN
    BEGIN
        INSERT INTO public.push_subscriptions (profile_id, app, endpoint, p256dh, auth)
        VALUES (
            '11111111-0000-4000-8000-000000000001',
            'admin',
            'https://fcm.googleapis.com/fcm/send/test-admin-direct',
            'p256dh-val',
            'auth-val'
        );
    EXCEPTION WHEN insufficient_privilege THEN
        v_blocked := true;
    END;
    PERFORM tests.ok(v_blocked, 'RLS policy blocks direct INSERT with app=admin');
END $$;

-- Non-HTTPS endpoint is rejected by RPC
DO $$
DECLARE v_blocked boolean := false;
BEGIN
    BEGIN
        PERFORM public.save_push_subscription(
            'http://insecure.example/push',
            'p256dh-val',
            'auth-val',
            'public',
            NULL
        );
    EXCEPTION WHEN OTHERS THEN
        v_blocked := true;
    END;
    PERFORM tests.ok(v_blocked, 'save_push_subscription rejects non-https endpoints');
END $$;

-- User A saves preferences
INSERT INTO public.push_preferences (profile_id, enabled, muted_types)
VALUES ('11111111-0000-4000-8000-000000000001', true, ARRAY['coupon_expiring']);

SELECT tests.ok(
    (SELECT count(*) FROM public.push_preferences WHERE 'coupon_expiring' = ANY(muted_types)) = 1,
    'User A can save and read their own push preferences'
);

-- ── 3. User B isolation & shared-device endpoint handoff ────────────────────
RESET ROLE;
UPDATE public.push_subscriptions
   SET failure_count = 3
 WHERE endpoint = 'https://fcm.googleapis.com/fcm/send/test-device-1';

SELECT tests.login('11111111-0000-4000-8000-000000000002');

SELECT tests.ok(
    (SELECT count(*) FROM public.push_subscriptions) = 0,
    'User B cannot read User A push subscriptions'
);
SELECT tests.ok(
    (SELECT count(*) FROM public.push_preferences) = 0,
    'User B cannot read User A push preferences'
);

DELETE FROM public.push_subscriptions
 WHERE endpoint = 'https://fcm.googleapis.com/fcm/send/test-device-1';

RESET ROLE;
SELECT tests.ok(
    EXISTS (
        SELECT 1 FROM public.push_subscriptions
        WHERE endpoint = 'https://fcm.googleapis.com/fcm/send/test-device-1'
          AND profile_id = '11111111-0000-4000-8000-000000000001'
    ),
    'User B cannot delete User A push subscription'
);

-- Shared phone: User B signs in on the same device and subscribes as merchant
SELECT tests.login('11111111-0000-4000-8000-000000000002');
SELECT public.save_push_subscription(
    'https://fcm.googleapis.com/fcm/send/test-device-1',
    'NEW_P256DH_KEY',
    'NEW_AUTH_KEY',
    'merchant',
    'SharedPhone/2.0'
);

SELECT tests.ok(
    (SELECT count(*) FROM public.push_subscriptions
     WHERE endpoint = 'https://fcm.googleapis.com/fcm/send/test-device-1'
       AND app = 'merchant'
       AND failure_count = 0) = 1,
    'Shared-device upsert reassigns endpoint to User B, updates app, and resets failure_count'
);

SELECT tests.login('11111111-0000-4000-8000-000000000001');
SELECT tests.ok(
    (SELECT count(*) FROM public.push_subscriptions) = 0,
    'User A no longer sees the reassigned shared device'
);

-- ── 4. Anon gets nothing ────────────────────────────────────────────────────
RESET ROLE;
SELECT tests.as_anon();
DO $$
DECLARE v_denied boolean := false;
BEGIN
    BEGIN
        PERFORM count(*) FROM public.push_subscriptions;
    EXCEPTION WHEN insufficient_privilege THEN
        v_denied := true;
    END;
    PERFORM tests.ok(v_denied, 'anon is denied SELECT on push_subscriptions');
END $$;

-- ── 5. Trigger skips cleanly when Vault has no secrets ──────────────────────
RESET ROLE;
INSERT INTO public.notifications (profile_id, type, title, message, metadata)
VALUES (
    '11111111-0000-4000-8000-000000000002',
    'system_announcement',
    'اختبار إشعار',
    'تحقق من عدم فشل الإدراج عند غياب مفاتيح Vault',
    '{"test":true}'::jsonb
);

SELECT tests.ok(
    EXISTS (
        SELECT 1 FROM public.notifications
        WHERE profile_id = '11111111-0000-4000-8000-000000000002'
          AND type = 'system_announcement'
          AND pushed_at IS NULL
    ),
    'notifications insert succeeds and trigger skips cleanly when Vault has no push secrets'
);

-- ── 6. Deleting a profile cascades to push_subscriptions & push_preferences ─
INSERT INTO public.push_preferences (profile_id, enabled)
VALUES ('11111111-0000-4000-8000-000000000002', true);

DELETE FROM public.profiles WHERE id = '11111111-0000-4000-8000-000000000002';

SELECT tests.ok(
    NOT EXISTS (
        SELECT 1 FROM public.push_subscriptions
        WHERE profile_id = '11111111-0000-4000-8000-000000000002'
    )
    AND NOT EXISTS (
        SELECT 1 FROM public.push_preferences
        WHERE profile_id = '11111111-0000-4000-8000-000000000002'
    ),
    'deleting a profile cascades and removes its push subscriptions and preferences'
);

ROLLBACK;
