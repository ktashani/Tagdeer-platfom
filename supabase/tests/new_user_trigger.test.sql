-- Tests for 20261214000200_align_new_user_trigger: every sign-up gets a profile.
-- Runs inside a transaction that is rolled back.
\set ON_ERROR_STOP 1
BEGIN;

CREATE TEMP TABLE results (n serial, name text, ok boolean);

INSERT INTO results (name, ok)
SELECT 'trigger on_auth_user_created present',
       EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'auth.users'::regclass
               AND tgname = 'on_auth_user_created' AND NOT tgisinternal);

-- E-mail sign-up gets a profile.
INSERT INTO auth.users (id, email, raw_user_meta_data, raw_app_meta_data)
VALUES ('aaaaaaaa-0000-4000-8000-000000000001', 'new.member@example.com',
        '{"full_name":"New Member"}', '{"provider":"email"}');

INSERT INTO results (name, ok)
SELECT 'e-mail sign-up gets a profile',
       EXISTS (SELECT 1 FROM public.profiles WHERE id = 'aaaaaaaa-0000-4000-8000-000000000001'
               AND email = 'new.member@example.com' AND full_name = 'New Member'
               AND role = 'user' AND vip_tier = 'Guest');

-- Name falls back to the e-mail's local part.
INSERT INTO auth.users (id, email, raw_user_meta_data, raw_app_meta_data)
VALUES ('aaaaaaaa-0000-4000-8000-000000000002', 'nameless@example.com', '{}', '{"provider":"email"}');

INSERT INTO results (name, ok)
SELECT 'name falls back to e-mail local part',
       (SELECT full_name FROM public.profiles WHERE id = 'aaaaaaaa-0000-4000-8000-000000000002') = 'nameless';

-- OAuth sign-up still gets exactly one profile (both triggers fire).
INSERT INTO auth.users (id, email, raw_user_meta_data, raw_app_meta_data)
VALUES ('aaaaaaaa-0000-4000-8000-000000000003', 'oauth.member@example.com',
        '{"name":"OAuth Member"}', '{"provider":"google"}');

INSERT INTO results (name, ok)
SELECT 'oauth sign-up gets exactly one profile',
       (SELECT count(*) FROM public.profiles WHERE id = 'aaaaaaaa-0000-4000-8000-000000000003') = 1;

-- The repair step: an account without a profile gets one when the migration re-runs.
INSERT INTO auth.users (id, email, raw_user_meta_data, raw_app_meta_data)
VALUES ('aaaaaaaa-0000-4000-8000-000000000004', 'orphan@example.com', '{}', '{"provider":"email"}');
DELETE FROM public.profiles WHERE id = 'aaaaaaaa-0000-4000-8000-000000000004';

INSERT INTO results (name, ok)
SELECT 'orphan has no profile before repair',
       NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = 'aaaaaaaa-0000-4000-8000-000000000004');

INSERT INTO public.profiles (id, email, phone, full_name, gader_points, vip_tier, role, status)
SELECT u.id, NULLIF(TRIM(COALESCE(u.email, '')), ''), NULL,
       split_part(TRIM(u.email), '@', 1), 0, 'Guest', 'user'::user_role, 'Active'
FROM auth.users u
WHERE NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = u.id)
ON CONFLICT (id) DO NOTHING;

INSERT INTO results (name, ok)
SELECT 'repair creates the missing profile',
       EXISTS (SELECT 1 FROM public.profiles WHERE id = 'aaaaaaaa-0000-4000-8000-000000000004'
               AND full_name = 'orphan' AND tos_accepted_at IS NULL);

INSERT INTO results (name, ok)
SELECT 'no account left without a profile',
       NOT EXISTS (SELECT 1 FROM auth.users u WHERE NOT EXISTS
                   (SELECT 1 FROM public.profiles p WHERE p.id = u.id));

SELECT CASE WHEN ok THEN 'ok' ELSE 'not ok' END || ' ' || n || ' - ' || name FROM results ORDER BY n;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM results WHERE NOT ok) THEN
        RAISE EXCEPTION 'new_user_trigger tests failed';
    END IF;
END $$;

ROLLBACK;
