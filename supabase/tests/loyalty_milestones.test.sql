-- Tests for 20261229000100_loyalty_milestones.sql
--   1. Table, setting and function exist; helpers locked down.
--   2. A verified phone pays +25 once, recorded as reason 'milestone'.
--   3. A complete profile and 5 places pay; 15 and 30 do not yet.
--   4. Calling again pays nothing more.
--   5. The stop switch pays nothing and marks nothing; it pays after.
--   6. A member sees only their own milestone rows.
--   7. Signed-out callers get not_signed_in.

\set ON_ERROR_STOP 1
BEGIN;

CREATE SCHEMA IF NOT EXISTS tests_ms;
GRANT USAGE ON SCHEMA tests_ms TO authenticated, anon, service_role;

CREATE FUNCTION tests_ms.ok(p_cond boolean, p_msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    IF p_cond IS NOT TRUE THEN
        RAISE EXCEPTION 'ASSERTION FAILED: %', p_msg;
    END IF;
    RAISE NOTICE 'ok - %', p_msg;
END $$;

CREATE FUNCTION tests_ms.login(p_uid uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    PERFORM set_config('request.jwt.claim.sub', p_uid::text, true);
    PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
    PERFORM set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
    PERFORM set_config('role', 'authenticated', true);
END $$;

CREATE FUNCTION tests_ms.biz(n int) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
    SELECT ('00000000-0000-0000-0000-00000009' || lpad(n::text, 4, '0'))::uuid;
$$;

CREATE FUNCTION tests_ms.gader(p_uid uuid) RETURNS numeric LANGUAGE sql AS $$
    SELECT COALESCE(gader_points, 0) FROM public.profiles WHERE id = p_uid;
$$;

GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA tests_ms TO authenticated, anon, service_role;

-- Fixtures
INSERT INTO auth.users (id, email) VALUES
  ('99999999-0000-4000-8000-000000000001', 'ms-a@t.test'),
  ('99999999-0000-4000-8000-000000000002', 'ms-b@t.test');

DELETE FROM public.profiles WHERE id IN ('99999999-0000-4000-8000-000000000001', '99999999-0000-4000-8000-000000000002');
INSERT INTO public.profiles (id, full_name, role, status, gader_points, vip_tier, phone_verified, city, gender) VALUES
  ('99999999-0000-4000-8000-000000000001', 'Milestone A', 'user', 'Active', 100, 'Bronze', true, 'Tripoli', 'female'),
  ('99999999-0000-4000-8000-000000000002', 'Milestone B', 'user', 'Active', 100, 'Bronze', true, NULL, NULL);

INSERT INTO public.businesses (id, name, region, category)
SELECT tests_ms.biz(i), 'MS Place ' || i, 'Tripoli', 'Cafe' FROM generate_series(1, 6) i;
INSERT INTO public.logs (business_id, interaction_type, profile_id, weight, created_at)
SELECT tests_ms.biz(i), 'recommend', '99999999-0000-4000-8000-000000000001', 1, now() - interval '3 days'
FROM generate_series(1, 6) i;

-- 1. Objects
SELECT tests_ms.ok(to_regclass('public.member_milestones') IS NOT NULL, 'member_milestones table exists');
SELECT tests_ms.ok(EXISTS (SELECT 1 FROM public.platform_config WHERE key = 'profile_milestone_bonuses'),
  'profile_milestone_bonuses setting exists');
SELECT tests_ms.ok(NOT has_function_privilege('anon', 'public.claim_profile_milestones()', 'EXECUTE'),
  'anon cannot call claim_profile_milestones');
SELECT tests_ms.ok(NOT has_table_privilege('authenticated', 'public.member_milestones', 'INSERT'),
  'members cannot write milestone rows directly');

-- 7. Signed out
SELECT tests_ms.ok(public.claim_profile_milestones() ->> 'error' = 'not_signed_in', 'signed-out call returns not_signed_in');

-- 2 + 3. Member A: phone, profile, 5 places = 25 + 10 + 5
SELECT tests_ms.login('99999999-0000-4000-8000-000000000001');
SELECT public.claim_profile_milestones() AS r1 \gset
RESET ROLE;
SELECT tests_ms.ok(tests_ms.gader('99999999-0000-4000-8000-000000000001') = 140, 'A got 25 + 10 + 5 = 40 Gader');
SELECT tests_ms.ok(jsonb_array_length((:'r1'::jsonb) -> 'newly_paid') = 3, 'three milestones newly paid');
SELECT tests_ms.ok(
  (SELECT count(*) FROM public.gader_ledger
    WHERE profile_id = '99999999-0000-4000-8000-000000000001' AND reason = 'milestone') = 3,
  'each payment is a ledger row with reason milestone');
SELECT tests_ms.ok(
  EXISTS (SELECT 1 FROM public.gader_ledger
           WHERE profile_id = '99999999-0000-4000-8000-000000000001' AND reason = 'milestone'
             AND note = 'milestone:phone_verified' AND amount = 25),
  'phone milestone note and amount recorded');
SELECT tests_ms.ok(
  NOT EXISTS (SELECT 1 FROM public.member_milestones
               WHERE profile_id = '99999999-0000-4000-8000-000000000001' AND milestone_key IN ('places_15', 'places_30')),
  '15 and 30 places not paid with 6 places');

-- 4. Again: nothing more
SELECT tests_ms.login('99999999-0000-4000-8000-000000000001');
SELECT public.claim_profile_milestones() AS r2 \gset
RESET ROLE;
SELECT tests_ms.ok(tests_ms.gader('99999999-0000-4000-8000-000000000001') = 140, 'second call pays nothing');
SELECT tests_ms.ok(jsonb_array_length((:'r2'::jsonb) -> 'newly_paid') = 0, 'second call reports nothing new');

-- 5. Stop switch: member B (phone only) gets nothing while paused, then 25
INSERT INTO public.platform_config (key, value) VALUES ('gader_earning_paused', 'true'::jsonb)
ON CONFLICT (key) DO UPDATE SET value = 'true'::jsonb;
SELECT tests_ms.login('99999999-0000-4000-8000-000000000002');
SELECT public.claim_profile_milestones() AS r3 \gset
RESET ROLE;
SELECT tests_ms.ok(tests_ms.gader('99999999-0000-4000-8000-000000000002') = 100, 'paused: nothing paid');
SELECT tests_ms.ok((SELECT count(*) FROM public.member_milestones WHERE profile_id = '99999999-0000-4000-8000-000000000002') = 0,
  'paused: nothing marked paid');
UPDATE public.platform_config SET value = 'false'::jsonb WHERE key = 'gader_earning_paused';
SELECT tests_ms.login('99999999-0000-4000-8000-000000000002');
SELECT public.claim_profile_milestones() AS r4 \gset
RESET ROLE;
SELECT tests_ms.ok(tests_ms.gader('99999999-0000-4000-8000-000000000002') = 125, 'after the stop: phone +25 paid, incomplete profile not');

-- 6. RLS: B sees only B's rows
SELECT tests_ms.login('99999999-0000-4000-8000-000000000002');
SELECT tests_ms.ok((SELECT count(*) FROM public.member_milestones) = 1, 'member sees only own milestone rows');
RESET ROLE;

ROLLBACK;
