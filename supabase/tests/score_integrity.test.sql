-- Integration tests for 20261227000100_score_integrity.sql
-- Verifies:
--   1. The smoothing setting is stored; bad values fall back to 5.
--   2. One recommend shows 58, not 100; the true score is kept privately.
--   3. Unclaimed businesses are held at 70 or below (no floor since 20261228000100).
--   4. A member adding a business can't set its score or claim it.
--   5. A claimed owner can edit their business but not its score or owner.
--   6. Claiming shows the smoothed score; unclaiming puts the veil back.
--   7. Only admins and the owner can read the true score.
--   8. A platform admin can still set a score directly.
--   9. The setting moves the numbers.
--  10. A vote through submit_vote still updates the score.
--  11. Members cannot run the helpers.

\set ON_ERROR_STOP 1
BEGIN;

CREATE SCHEMA IF NOT EXISTS tests_si;
GRANT USAGE ON SCHEMA tests_si TO authenticated, anon, service_role;

CREATE FUNCTION tests_si.ok(p_cond boolean, p_msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    IF p_cond IS NOT TRUE THEN
        RAISE EXCEPTION 'ASSERTION FAILED: %', p_msg;
    END IF;
    RAISE NOTICE 'ok - %', p_msg;
END $$;

CREATE FUNCTION tests_si.login(p_uid uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    PERFORM set_config('request.jwt.claim.sub', p_uid::text, true);
    PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
    PERFORM set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
    PERFORM set_config('role', 'authenticated', true);
END $$;

CREATE FUNCTION tests_si.biz(n int) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
    SELECT ('00000000-0000-0000-0000-00000007' || lpad(n::text, 4, '0'))::uuid;
$$;
CREATE FUNCTION tests_si.m(n int) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
    SELECT ('00000000-0000-0000-0000-000000007c' || lpad(n::text, 2, '0'))::uuid;
$$;

-- p_n votes of one kind, weight 1, as the database owner.
CREATE FUNCTION tests_si.votes(p_biz int, p_n int, p_type text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO public.logs (business_id, interaction_type, weight, fingerprint)
    SELECT tests_si.biz(p_biz), p_type, 1, 'si-' || p_biz || '-' || p_type || '-' || g
    FROM generate_series(1, p_n) g;
END $$;

CREATE FUNCTION tests_si.score(p_biz int) RETURNS integer LANGUAGE sql AS $$
    SELECT display_score::integer FROM public.businesses WHERE id = tests_si.biz(p_biz);
$$;

GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA tests_si TO authenticated, anon, service_role;

INSERT INTO auth.users (id, email)
SELECT tests_si.m(i), 'sim' || i || '@t.test' FROM generate_series(1, 4) i;
DELETE FROM public.profiles WHERE id IN (SELECT tests_si.m(i) FROM generate_series(1, 4) i);
-- 1, 2: members; 3: admin; 4: verified member who votes.
INSERT INTO public.profiles (id, full_name, role, phone_verified, gader_points, phone, status, created_at,
                             weekly_log_count, coupon_difficulty_level, coupons_earned_this_week)
SELECT tests_si.m(i), 'SI ' || i, (CASE WHEN i = 3 THEN 'admin' ELSE 'user' END)::public.user_role, true, 100,
       '+21891000700' || i, 'Active', now() - interval '30 days', 0, 1, 0
FROM generate_series(1, 4) i;
INSERT INTO public.businesses (id, name, region, category)
SELECT tests_si.biz(i), 'SI Place ' || i, 'Tripoli', 'Cafe' FROM generate_series(1, 8) i;
UPDATE public.platform_config SET value = '100000'::jsonb WHERE key IN ('gader_daily_earn_cap', 'gader_weekly_earn_cap', 'min_gader_for_rewards');

-- ── 1. Setting ────────────────────────────────────────────────────────────────
SELECT tests_si.ok((SELECT value = '5'::jsonb FROM public.platform_config WHERE key = 'score_smoothing_votes')
                   AND public._score_smoothing_votes() = 5,
  'score_smoothing_votes is stored as 5');
UPDATE public.platform_config SET value = '"lots"'::jsonb WHERE key = 'score_smoothing_votes';
SELECT tests_si.ok(public._score_smoothing_votes() = 5, 'a value that is not a number falls back to 5');
UPDATE public.platform_config SET value = '900'::jsonb WHERE key = 'score_smoothing_votes';
SELECT tests_si.ok(public._score_smoothing_votes() = 50, 'a huge value is held to 50');
UPDATE public.platform_config SET value = '5'::jsonb WHERE key = 'score_smoothing_votes';

-- ── 2. One recommend ──────────────────────────────────────────────────────────
SELECT tests_si.votes(1, 1, 'recommend');
SELECT tests_si.ok(tests_si.score(1) = 58
                   AND (SELECT shadow_score = 58 FROM public.businesses WHERE id = tests_si.biz(1)),
  'one recommend shows 58, not 100, and shadow_score shows the same public value');
SELECT tests_si.ok((SELECT raw_score = 100 AND smoothed_score = 58 FROM public.business_true_scores WHERE business_id = tests_si.biz(1)),
  'the true score (100) and the smoothed score (58) are kept privately');

-- ── 3. The veil still holds ───────────────────────────────────────────────────
SELECT tests_si.votes(2, 20, 'recommend');
SELECT tests_si.votes(3, 20, 'complain');
SELECT tests_si.ok(tests_si.score(2) = 70
                   AND (SELECT smoothed_score = 90 FROM public.business_true_scores WHERE business_id = tests_si.biz(2)),
  '20 recommends on an unclaimed business show 70 (smoothed 90 kept privately)');
SELECT tests_si.ok(tests_si.score(3) = 10, '20 complaints on an unclaimed business show 10 (no 30 floor)');

-- ── 4. A member adding a business can't set its score or claim it ─────────────────
SELECT tests_si.login(tests_si.m(1));
INSERT INTO public.businesses (id, name, region, category, display_score, shadow_score, recommends, complains, total_votes, claimed_by, created_by)
VALUES (tests_si.biz(9), 'SI Fake', 'Tripoli', 'Cafe', 100, 100, 50, 0, 50, tests_si.m(1), tests_si.m(1));
RESET role;
SELECT tests_si.ok((SELECT display_score = 0 AND shadow_score = 0 AND recommends = 0 AND complains = 0
                           AND total_votes = 0 AND claimed_by IS NULL
                    FROM public.businesses WHERE id = tests_si.biz(9)),
  'a member adding a business with score 100 and themselves as owner gets score 0 and no owner');

-- ── 5. A claimed owner can edit, but not the score or owner ──────────────────────────
UPDATE public.businesses SET claimed_by = tests_si.m(1) WHERE id = tests_si.biz(2);
SELECT tests_si.ok(tests_si.score(2) = 90, 'claiming shows the smoothed score, 90');
SELECT tests_si.login(tests_si.m(1));
UPDATE public.businesses
SET description = 'si owner edit', display_score = 100, shadow_score = 100, recommends = 999,
    total_votes = 999, claimed_by = tests_si.m(2)
WHERE id = tests_si.biz(2);
RESET role;
SELECT tests_si.ok((SELECT description = 'si owner edit' AND display_score = 90 AND shadow_score = 90
                           AND recommends = 20 AND total_votes = 20 AND claimed_by = tests_si.m(1)
                    FROM public.businesses WHERE id = tests_si.biz(2)),
  'the owner can change the description but not the score, the counts or the owner');

-- ── 6. Unclaiming puts the veil back ───────────────────────────────────────────
UPDATE public.businesses SET claimed_by = NULL WHERE id = tests_si.biz(2);
SELECT tests_si.ok(tests_si.score(2) = 70, 'unclaiming puts the score back to 70');
UPDATE public.businesses SET claimed_by = tests_si.m(1) WHERE id = tests_si.biz(2);

-- ── 7. Who can read the true score ───────────────────────────────────────────
SELECT tests_si.login(tests_si.m(1));
SELECT tests_si.ok((SELECT count(*) = 1 FROM public.business_true_scores WHERE business_id IN (tests_si.biz(1), tests_si.biz(2))),
  'the owner sees only their own business''s true score');
SELECT tests_si.login(tests_si.m(2));
SELECT tests_si.ok((SELECT count(*) = 0 FROM public.business_true_scores),
  'another member sees no true scores');
SELECT tests_si.login(tests_si.m(3));
SELECT tests_si.ok((SELECT count(*) >= 3 FROM public.business_true_scores),
  'an admin sees the true scores');
RESET role;
SELECT tests_si.ok(NOT has_table_privilege('anon', 'public.business_true_scores', 'SELECT')
                   AND NOT has_table_privilege('authenticated', 'public.business_true_scores', 'INSERT')
                   AND NOT has_table_privilege('authenticated', 'public.business_true_scores', 'UPDATE'),
  'visitors cannot read the true scores and members cannot write them');

-- ── 8. An admin can still set a score directly ─────────────────────────────────
SELECT tests_si.login(tests_si.m(3));
UPDATE public.businesses SET display_score = 77 WHERE id = tests_si.biz(4);
RESET role;
SELECT tests_si.ok(tests_si.score(4) = 77, 'a platform admin can still set a score directly');

-- ── 9. The setting moves the numbers ─────────────────────────────────────────
UPDATE public.platform_config SET value = '0'::jsonb WHERE key = 'score_smoothing_votes';
SELECT public.refresh_business_gader_index(tests_si.biz(2));
SELECT public.refresh_business_gader_index(tests_si.biz(1));
SELECT tests_si.ok(tests_si.score(2) = 100 AND tests_si.score(1) = 70,
  'with smoothing 0, the claimed business shows 100 and the unclaimed one is held to 70');
UPDATE public.platform_config SET value = '20'::jsonb WHERE key = 'score_smoothing_votes';
SELECT public.refresh_business_gader_index(tests_si.biz(2));
SELECT tests_si.ok(tests_si.score(2) = 75, 'with smoothing 20, 20 recommends show 75');
UPDATE public.platform_config SET value = '5'::jsonb WHERE key = 'score_smoothing_votes';

-- ── 10. submit_vote still moves the score ──────────────────────────────────────
SELECT tests_si.login(tests_si.m(4));
SELECT public.submit_vote(tests_si.biz(5), 'recommend', NULL, tests_si.m(4));
RESET role;
SELECT tests_si.ok((SELECT total_votes = 1 AND recommends = 1 AND display_score BETWEEN 51 AND 70
                    FROM public.businesses WHERE id = tests_si.biz(5)),
  'a vote through submit_vote still updates the counts and the score');

-- ── 11. Privileges ──────────────────────────────────────────────────────────
SELECT tests_si.ok(NOT has_function_privilege('authenticated', 'public._score_smoothing_votes()', 'EXECUTE')
                   AND NOT has_function_privilege('anon', 'public._score_smoothing_votes()', 'EXECUTE')
                   AND NOT has_function_privilege('authenticated', 'public.refresh_business_gader_index(uuid)', 'EXECUTE'),
  'members and visitors cannot run the helpers');

ROLLBACK;
