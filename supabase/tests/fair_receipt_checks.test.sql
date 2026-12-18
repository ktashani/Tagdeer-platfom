-- Integration tests for 20270112000100_fair_receipt_checks.sql
-- Verifies:
--   1. Receipt checks apply the same way to praise and complaints.
--   2. Level 1 needs a signed-in member with a verified phone.
--   3. Level 2 needs a receipt photo; the key is kept private and the public
--      review only says "attached"; bad keys are refused.
--   4. Owners set the level for free; others cannot; bad levels are refused.

\set ON_ERROR_STOP 1
BEGIN;

CREATE SCHEMA IF NOT EXISTS tests_rc;
GRANT USAGE ON SCHEMA tests_rc TO authenticated, anon, service_role;

CREATE FUNCTION tests_rc.ok(p_cond boolean, p_msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    IF p_cond IS NOT TRUE THEN
        RAISE EXCEPTION 'ASSERTION FAILED: %', p_msg;
    END IF;
    RAISE NOTICE 'ok - %', p_msg;
END $$;

CREATE FUNCTION tests_rc.login(p_uid uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    PERFORM set_config('request.jwt.claim.sub', p_uid::text, true);
    PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
    PERFORM set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
    PERFORM set_config('role', 'authenticated', true);
END $$;

CREATE FUNCTION tests_rc.reset() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    PERFORM set_config('request.jwt.claim.sub', '', true);
    PERFORM set_config('request.jwt.claims', '{}', true);
    PERFORM set_config('role', 'postgres', true);
END $$;

-- Members: 1 verified, 2 not verified. Owner o, other owner x.
CREATE FUNCTION tests_rc.u(p text) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
    SELECT ('00000000-0000-0000-0000-0000000092' || p)::uuid;
$$;
CREATE FUNCTION tests_rc.biz(n int) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
    SELECT ('00000000-0000-0000-0000-0000000092b' || n)::uuid;
$$;

CREATE FUNCTION tests_rc.vote(p_member uuid, p_biz int, p_type text, p_receipt text DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql AS $$
DECLARE r jsonb;
BEGIN
    IF p_member IS NULL THEN
        PERFORM tests_rc.reset();
        PERFORM set_config('role', 'anon', true);
        r := public.submit_vote(tests_rc.biz(p_biz), p_type, NULL, NULL, 'fp-rc-' || p_biz || p_type, false, p_receipt);
    ELSE
        PERFORM tests_rc.login(p_member);
        r := public.submit_vote(tests_rc.biz(p_biz), p_type, NULL, p_member, NULL, false, p_receipt);
    END IF;
    PERFORM tests_rc.reset();
    RETURN r;
END $$;

GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA tests_rc TO authenticated, anon, service_role;

UPDATE public.platform_config SET value = '100000'::jsonb WHERE key IN ('gader_daily_earn_cap', 'gader_weekly_earn_cap', 'min_gader_for_rewards');

INSERT INTO auth.users (id, email) VALUES
  (tests_rc.u('a1'), 'rc1@t.test'), (tests_rc.u('a2'), 'rc2@t.test'),
  (tests_rc.u('a3'), 'rc3@t.test'),
  (tests_rc.u('0a'), 'rco@t.test'), (tests_rc.u('0b'), 'rcx@t.test');
DELETE FROM public.profiles WHERE id IN (tests_rc.u('a1'), tests_rc.u('a2'), tests_rc.u('a3'), tests_rc.u('0a'), tests_rc.u('0b'));
INSERT INTO public.profiles (id, full_name, role, phone_verified, gader_points, phone, status, created_at, tos_accepted_at) VALUES
  (tests_rc.u('a1'), 'RC 1', 'user', true,  100, '+218910092001', 'Active', now() - interval '30 days', now()),
  (tests_rc.u('a2'), 'RC 2', 'user', false, 100, '+218910092002', 'Active', now() - interval '30 days', now()),
  (tests_rc.u('a3'), 'RC 3', 'user', true,  100, '+218910092003', 'Active', now() - interval '30 days', now()),
  (tests_rc.u('0a'), 'RC Owner', 'merchant', true, 0, '+218910092004', 'Active', now(), now()),
  (tests_rc.u('0b'), 'RC Other', 'merchant', true, 0, '+218910092005', 'Active', now(), now());
INSERT INTO public.businesses (id, name, region, category) VALUES
  (tests_rc.biz(1), 'RC Place 1', 'Tripoli', 'Cafe'),
  (tests_rc.biz(2), 'RC Place 2', 'Tripoli', 'Cafe'),
  (tests_rc.biz(3), 'RC Place 3', 'Tripoli', 'Cafe');
INSERT INTO public.subscriptions (profile_id, tier, status, expires_at)
VALUES (tests_rc.u('0a'), 'Pro', 'Active', now() + interval '30 days');
UPDATE public.businesses SET claimed_by = tests_rc.u('0a') WHERE id IN (tests_rc.biz(1), tests_rc.biz(2), tests_rc.biz(3));

-- ── 4. Owners set the level, free ─────────────────────────────────────────────
SELECT tests_rc.login(tests_rc.u('0a'));
SELECT tests_rc.ok((public.set_receipt_check(tests_rc.biz(1), 1) ->> 'success')::boolean, 'the owner turns on phone checks');
SELECT tests_rc.ok((public.set_receipt_check(tests_rc.biz(2), 2) ->> 'success')::boolean, 'the owner turns on receipt checks');
SELECT tests_rc.ok(public.set_receipt_check(tests_rc.biz(3), 5) ->> 'error' = 'invalid_level', 'a level other than 0, 1, 2 is refused');
SELECT tests_rc.reset();
SELECT tests_rc.login(tests_rc.u('0b'));
SELECT tests_rc.ok(public.set_receipt_check(tests_rc.biz(3), 2) ->> 'error' = 'not_owner', 'another shop owner cannot change it');
SELECT tests_rc.reset();
SELECT tests_rc.ok((SELECT shield_level = 2 AND is_shielded FROM public.businesses WHERE id = tests_rc.biz(2)),
  'the business row shows level 2 and is marked checked');
SELECT tests_rc.ok((SELECT shield_level = 0 FROM public.businesses WHERE id = tests_rc.biz(3)), 'place 3 is unchanged');

-- ── 1 + 2. Level 1: same rule for praise and complaints ───────────────────────
SELECT tests_rc.ok(tests_rc.vote(NULL, 1, 'recommend') ->> 'error' = 'shield_requires_verification',
  'level 1: an anonymous recommend is refused');
SELECT tests_rc.ok(tests_rc.vote(NULL, 1, 'complain') ->> 'error' = 'shield_requires_verification',
  'level 1: an anonymous complaint is refused');
SELECT tests_rc.ok(tests_rc.vote(tests_rc.u('a2'), 1, 'recommend') ->> 'error' = 'shield_requires_verification',
  'level 1: a recommend from an unverified phone is refused');
SELECT tests_rc.ok(tests_rc.vote(tests_rc.u('a1'), 1, 'recommend') ->> 'error' IS NULL,
  'level 1: a verified member can recommend');
SELECT tests_rc.ok(tests_rc.vote(tests_rc.u('a3'), 1, 'complain') ->> 'error' IS NULL,
  'level 1: a verified member can complain');

-- ── 3. Level 2: receipt photo for both ────────────────────────────────────────
SELECT tests_rc.ok(tests_rc.vote(tests_rc.u('a1'), 2, 'recommend') ->> 'error' = 'shield_requires_receipt',
  'level 2: a recommend without a receipt is refused');
SELECT tests_rc.ok(tests_rc.vote(tests_rc.u('a3'), 2, 'complain') ->> 'error' = 'shield_requires_receipt',
  'level 2: a complaint without a receipt is refused');
SELECT tests_rc.ok(tests_rc.vote(tests_rc.u('a1'), 2, 'recommend', 'https://evil.test/x.jpg') ->> 'error' = 'invalid_receipt',
  'a receipt that is not an uploaded review photo is refused');
SELECT tests_rc.vote(tests_rc.u('a1'), 2, 'recommend', 'review_receipts/11111111-2222-4333-8444-555555555555.jpg') AS v2 \gset
SELECT tests_rc.ok(:'v2'::jsonb ->> 'error' IS NULL, 'level 2: a recommend with a receipt photo is counted');
SELECT tests_rc.ok((SELECT receipt_url = 'attached' FROM public.logs WHERE id = (:'v2'::jsonb ->> 'log_id')::bigint),
  'the public review only says a receipt is attached');
SELECT tests_rc.ok((SELECT object_key = 'review_receipts/11111111-2222-4333-8444-555555555555.jpg'
                    FROM public.review_receipts WHERE log_id = (:'v2'::jsonb ->> 'log_id')::bigint),
  'the photo key is kept in the private table');

-- Privacy: members and owners cannot read receipt photos.
SELECT tests_rc.login(tests_rc.u('0a'));
SELECT tests_rc.ok((SELECT count(*) FROM public.review_receipts) = 0, 'the shop owner cannot read receipt photos');
SELECT tests_rc.reset();
SELECT tests_rc.login(tests_rc.u('a1'));
SELECT tests_rc.ok((SELECT count(*) FROM public.review_receipts) = 0, 'the member cannot read receipt photos through the table');
SELECT tests_rc.reset();

-- Level 0: no checks.
SELECT tests_rc.ok(tests_rc.vote(NULL, 3, 'complain') ->> 'error' IS NULL, 'level 0: an anonymous complaint still counts');

ROLLBACK;
