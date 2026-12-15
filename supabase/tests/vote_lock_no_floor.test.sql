-- Integration tests for 20261228000100_vote_lock_no_floor.sql
-- Verifies:
--   1. A member can't add a vote directly; a visitor can't either.
--   2. A vote through submit_vote still works.
--   3. A member can't edit or delete their own vote directly.
--   4. A platform admin can still flag a vote.
--   5. Unclaimed businesses have no 30% floor but are still held at 70.
--   6. Unclaiming a business with many complaints shows its low score.

\set ON_ERROR_STOP 1
BEGIN;

CREATE SCHEMA IF NOT EXISTS tests_vl;
GRANT USAGE ON SCHEMA tests_vl TO authenticated, anon, service_role;

CREATE FUNCTION tests_vl.ok(p_cond boolean, p_msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    IF p_cond IS NOT TRUE THEN
        RAISE EXCEPTION 'ASSERTION FAILED: %', p_msg;
    END IF;
    RAISE NOTICE 'ok - %', p_msg;
END $$;

CREATE FUNCTION tests_vl.login(p_uid uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    PERFORM set_config('request.jwt.claim.sub', p_uid::text, true);
    PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
    PERFORM set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
    PERFORM set_config('role', 'authenticated', true);
END $$;

CREATE FUNCTION tests_vl.biz(n int) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
    SELECT ('00000000-0000-0000-0000-00000008' || lpad(n::text, 4, '0'))::uuid;
$$;
CREATE FUNCTION tests_vl.m(n int) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
    SELECT ('00000000-0000-0000-0000-000000008c' || lpad(n::text, 2, '0'))::uuid;
$$;

CREATE FUNCTION tests_vl.votes(p_biz int, p_n int, p_type text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO public.logs (business_id, interaction_type, weight, fingerprint)
    SELECT tests_vl.biz(p_biz), p_type, 1, 'vl-' || p_biz || '-' || p_type || '-' || g
    FROM generate_series(1, p_n) g;
END $$;

CREATE FUNCTION tests_vl.score(p_biz int) RETURNS integer LANGUAGE sql AS $$
    SELECT display_score::integer FROM public.businesses WHERE id = tests_vl.biz(p_biz);
$$;

-- Tries a direct insert as the current role; true if it was refused.
CREATE FUNCTION tests_vl.insert_refused(p_biz uuid, p_profile uuid) RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO public.logs (business_id, interaction_type, weight, profile_id, fingerprint)
    VALUES (p_biz, 'recommend', 10, p_profile, 'vl-direct');
    RETURN false;
EXCEPTION WHEN insufficient_privilege THEN
    RETURN true;
END $$;

GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA tests_vl TO authenticated, anon, service_role;

INSERT INTO auth.users (id, email)
SELECT tests_vl.m(i), 'vlm' || i || '@t.test' FROM generate_series(1, 3) i;
DELETE FROM public.profiles WHERE id IN (SELECT tests_vl.m(i) FROM generate_series(1, 3) i);
-- 1, 2: verified members; 3: admin.
INSERT INTO public.profiles (id, full_name, role, phone_verified, gader_points, phone, status, created_at,
                             weekly_log_count, coupon_difficulty_level, coupons_earned_this_week)
SELECT tests_vl.m(i), 'VL ' || i, (CASE WHEN i = 3 THEN 'admin' ELSE 'user' END)::public.user_role, true, 100,
       '+21891000800' || i, 'Active', now() - interval '30 days', 0, 1, 0
FROM generate_series(1, 3) i;
INSERT INTO public.businesses (id, name, region, category)
SELECT tests_vl.biz(i), 'VL Place ' || i, 'Tripoli', 'Cafe' FROM generate_series(1, 6) i;
UPDATE public.platform_config SET value = '100000'::jsonb WHERE key IN ('gader_daily_earn_cap', 'gader_weekly_earn_cap', 'min_gader_for_rewards');
UPDATE public.platform_config SET value = '5'::jsonb WHERE key = 'score_smoothing_votes';

-- ── 1. No direct votes ──────────────────────────────────────────────────────────
SELECT tests_vl.login(tests_vl.m(1));
SELECT tests_vl.ok(tests_vl.insert_refused(tests_vl.biz(1), tests_vl.m(1)),
  'a member cannot add a vote directly');
RESET role;
SET LOCAL role = 'anon';
SELECT tests_vl.ok(tests_vl.insert_refused(tests_vl.biz(1), NULL),
  'a visitor cannot add a vote directly');
RESET role;
SELECT tests_vl.ok((SELECT count(*) = 0 FROM public.logs WHERE business_id = tests_vl.biz(1)),
  'no vote was stored');

-- ── 2. submit_vote still works ────────────────────────────────────────────────────
SELECT tests_vl.login(tests_vl.m(1));
SELECT public.submit_vote(tests_vl.biz(2), 'complain', NULL, tests_vl.m(1));
RESET role;
SELECT tests_vl.ok((SELECT total_votes = 1 AND complains = 1 FROM public.businesses WHERE id = tests_vl.biz(2)),
  'a vote through submit_vote is stored and counted');

-- ── 3. No editing or deleting own votes ─────────────────────────────────────────
CREATE TEMP TABLE vl_before AS
SELECT id, interaction_type, weight, is_flagged FROM public.logs
WHERE business_id = tests_vl.biz(2) AND profile_id = tests_vl.m(1);
GRANT SELECT ON vl_before TO authenticated;
SELECT tests_vl.login(tests_vl.m(1));
UPDATE public.logs SET interaction_type = 'recommend', weight = 10, is_flagged = false
WHERE profile_id = tests_vl.m(1);
DELETE FROM public.logs WHERE profile_id = tests_vl.m(1);
RESET role;
SELECT tests_vl.ok((SELECT count(*) = 1 FROM public.logs l JOIN vl_before b USING (id)
                    WHERE l.interaction_type = b.interaction_type AND l.weight = b.weight
                      AND l.is_flagged IS NOT DISTINCT FROM b.is_flagged),
  'a member cannot change or delete their own vote');
SELECT tests_vl.ok((SELECT complains = 1 AND recommends = 0 FROM public.businesses WHERE id = tests_vl.biz(2)),
  'the business still counts one complaint');
SELECT tests_vl.login(tests_vl.m(1));
SELECT tests_vl.ok((SELECT count(*) = 1 FROM public.logs WHERE profile_id = tests_vl.m(1)),
  'a member can still read their own votes');
RESET role;

-- ── 4. Admins can still moderate ──────────────────────────────────────────────────
SELECT tests_vl.login(tests_vl.m(3));
UPDATE public.logs SET is_flagged = true WHERE business_id = tests_vl.biz(2);
RESET role;
SELECT tests_vl.ok((SELECT bool_and(is_flagged) FROM public.logs WHERE business_id = tests_vl.biz(2)),
  'a platform admin can still flag a vote');

-- ── 5. No floor, still a cap ──────────────────────────────────────────────────────
SELECT tests_vl.votes(3, 20, 'complain');
SELECT tests_vl.votes(4, 1, 'complain');
SELECT tests_vl.votes(5, 20, 'recommend');
SELECT tests_vl.ok(tests_vl.score(3) = 10, '20 complaints on an unclaimed business show 10, not 30');
SELECT tests_vl.ok(tests_vl.score(4) = 42, 'one complaint shows 42');
SELECT tests_vl.ok(tests_vl.score(5) = 70, '20 recommends on an unclaimed business are still held at 70');

-- ── 6. Claim and unclaim ──────────────────────────────────────────────────────────
UPDATE public.businesses SET claimed_by = tests_vl.m(2) WHERE id = tests_vl.biz(3);
SELECT tests_vl.ok(tests_vl.score(3) = 10, 'claiming a low business shows the same low score');
UPDATE public.businesses SET claimed_by = NULL WHERE id = tests_vl.biz(3);
SELECT tests_vl.ok(tests_vl.score(3) = 10, 'unclaiming it keeps the low score (no floor)');
UPDATE public.businesses SET claimed_by = tests_vl.m(2) WHERE id = tests_vl.biz(5);
SELECT tests_vl.ok(tests_vl.score(5) = 90, 'claiming a well-liked business shows 90');
UPDATE public.businesses SET claimed_by = NULL WHERE id = tests_vl.biz(5);
SELECT tests_vl.ok(tests_vl.score(5) = 70, 'unclaiming it holds it at 70 again');

-- ── 7. Policies ───────────────────────────────────────────────────────────────────
SELECT tests_vl.ok(NOT EXISTS (SELECT 1 FROM pg_policy WHERE polrelid = 'public.logs'::regclass
                               AND polcmd IN ('a', 'w', 'd', '*') AND polname <> 'admin_read_all_logs'),
  'no policy but the admin one lets anyone add, change or delete votes');

ROLLBACK;
