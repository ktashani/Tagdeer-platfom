-- Integration tests for 20261226000100_comment_bonus.sql
-- Verifies:
--   1. The setting is stored; bad values fall back, big ones are held to limits.
--   2. A real comment from a verified phone: +5 Gader on the first vote at a
--      business and the vote weighs 1.25 times; the vote is marked.
--   3. No bonus for: a copy of the member's own earlier comment, a copy of a
--      comment at that business, a short comment, one word repeated, a word
--      from the filter list, a member without a verified phone, no comment.
--   4. A repeat vote at the same business gets the weight but not the Gader.
--   5. The daily cap still limits the bonus Gader.
--   6. The admin setting changes the numbers with no code change.
--   7. Members cannot call the checks directly.

\set ON_ERROR_STOP 1
BEGIN;

CREATE SCHEMA IF NOT EXISTS tests_cb;
GRANT USAGE ON SCHEMA tests_cb TO authenticated, anon, service_role;

CREATE FUNCTION tests_cb.ok(p_cond boolean, p_msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    IF p_cond IS NOT TRUE THEN
        RAISE EXCEPTION 'ASSERTION FAILED: %', p_msg;
    END IF;
    RAISE NOTICE 'ok - %', p_msg;
END $$;

CREATE FUNCTION tests_cb.login(p_uid uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    PERFORM set_config('request.jwt.claim.sub', p_uid::text, true);
    PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
    PERFORM set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
    PERFORM set_config('role', 'authenticated', true);
END $$;

CREATE FUNCTION tests_cb.biz(n int) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
    SELECT ('00000000-0000-0000-0000-00000006' || lpad(n::text, 4, '0'))::uuid;
$$;
CREATE FUNCTION tests_cb.m(n int) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
    SELECT ('00000000-0000-0000-0000-000000006c' || lpad(n::text, 2, '0'))::uuid;
$$;

-- Votes as the member; returns the result.
CREATE FUNCTION tests_cb.vote(p_member int, p_biz int, p_text text, p_type text DEFAULT 'recommend') RETURNS jsonb
LANGUAGE plpgsql AS $$
DECLARE r jsonb;
BEGIN
    PERFORM tests_cb.login(tests_cb.m(p_member));
    r := public.submit_vote(tests_cb.biz(p_biz), p_type, p_text, tests_cb.m(p_member));
    PERFORM set_config('role', 'none', true);
    RETURN r;
END $$;

GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA tests_cb TO authenticated, anon, service_role;

-- No coupons in the way, no caps unless a test sets one.
UPDATE public.platform_config SET value = '100000'::jsonb WHERE key IN ('gader_daily_earn_cap', 'gader_weekly_earn_cap', 'min_gader_for_rewards');
UPDATE public.platform_config SET value = '{}'::jsonb WHERE key = 'gader_earn_caps_by_tier';

-- ── 1. Setting ────────────────────────────────────────────────────────────────
SELECT tests_cb.ok((SELECT value = '{"gader": 5, "weight": 1.25, "min_chars": 30}'::jsonb
                    FROM public.platform_config WHERE key = 'comment_bonus'),
  'the comment bonus setting is stored with 5 Gader, 1.25 weight, 30 characters');
SELECT tests_cb.ok(public._comment_bonus_number('weight', 1.25, 1, 3) = 1.25, 'the weight reads 1.25');
UPDATE public.platform_config SET value = '{"gader": 5, "weight": "abc", "min_chars": 30}'::jsonb WHERE key = 'comment_bonus';
SELECT tests_cb.ok(public._comment_bonus_number('weight', 1.25, 1, 3) = 1.25, 'a bad weight falls back to 1.25');
UPDATE public.platform_config SET value = '{"gader": 500, "weight": 99, "min_chars": 30}'::jsonb WHERE key = 'comment_bonus';
SELECT tests_cb.ok(public._comment_bonus_number('weight', 1.25, 1, 3) = 3
                   AND public._comment_bonus_number('gader', 5, 0, 100) = 100,
  'a weight over 3 is held at 3 and Gader over 100 at 100');
UPDATE public.platform_config SET value = '{"gader": 5, "weight": 1.25, "min_chars": 30}'::jsonb WHERE key = 'comment_bonus';
SELECT tests_cb.ok(public._normalize_comment('  تعامل  مُمتاز، جــدًا!!  Good ') = 'تعامل ممتاز جدا good',
  'normalizing drops Arabic marks, tatweel, punctuation and extra spaces');

-- Fixtures: four Bronze members (three with a verified phone), ten places.
INSERT INTO auth.users (id, email)
SELECT tests_cb.m(i), 'cbm' || i || '@t.test' FROM generate_series(1, 4) i;
DELETE FROM public.profiles WHERE id IN (SELECT tests_cb.m(i) FROM generate_series(1, 4) i);
INSERT INTO public.profiles (id, full_name, role, phone_verified, gader_points, phone, status, created_at,
                             weekly_log_count, coupon_difficulty_level, coupons_earned_this_week)
SELECT tests_cb.m(i), 'CB ' || i, 'user', i <> 3, 100, '+21891000600' || i, 'Active', now() - interval '30 days', 0, 1, 0
FROM generate_series(1, 4) i;
INSERT INTO public.businesses (id, name, region, category)
SELECT tests_cb.biz(i), 'CB Place ' || i, 'Tripoli', 'Cafe' FROM generate_series(1, 10) i;
INSERT INTO public.content_filter_words (word, language, severity) VALUES ('zzcbfilter', 'en', 'flag')
ON CONFLICT (word) DO NOTHING;

\set real1 'الخدمة كانت سريعة والموظفين محترمين والأسعار معقولة'
\set real2 'المكان نظيف والقهوة ممتازة لكن الانتظار كان طويلا قليلا'

-- ── 2. Real comment ───────────────────────────────────────────────────────────
SELECT tests_cb.vote(1, 1, 'تعامل ممتاز') AS plain \gset
SELECT tests_cb.vote(1, 2, :'real1') AS v1 \gset
SELECT tests_cb.ok((:'v1'::jsonb ->> 'comment_bonus')::boolean
                   AND (:'v1'::jsonb ->> 'gader_awarded')::numeric = (:'plain'::jsonb ->> 'gader_awarded')::numeric + 5,
  'a real comment on a first vote earns 5 more Gader than a short one');
SELECT tests_cb.ok((:'v1'::jsonb ->> 'weight')::numeric = (:'plain'::jsonb ->> 'weight')::numeric * 1.25,
  'a real comment makes the vote weigh 1.25 times');
SELECT tests_cb.ok((SELECT comment_bonus FROM public.logs WHERE id = (:'v1'::jsonb ->> 'log_id')::bigint),
  'the vote is marked as having the comment bonus');
SELECT tests_cb.ok((SELECT amount FROM public.gader_ledger WHERE profile_id = tests_cb.m(1)
                    ORDER BY created_at DESC, id DESC LIMIT 1) = (:'v1'::jsonb ->> 'gader_awarded')::numeric,
  'the ledger records the full amount when no cap is hit');

-- ── 3. No bonus ───────────────────────────────────────────────────────────────

SELECT tests_cb.ok(NOT (tests_cb.vote(1, 4, 'الخدمة كانت سريعه والموظفين محترمين، والأسعار معقولة.') ->> 'comment_bonus')::boolean,
  'no bonus for a copy of the member''s own earlier comment (spacing, punctuation, ta marbuta ignored)');
SELECT tests_cb.ok(NOT (tests_cb.vote(2, 2, :'real1') ->> 'comment_bonus')::boolean,
  'no bonus for a copy of another member''s comment at that business');
SELECT tests_cb.ok(NOT (tests_cb.vote(2, 5, 'تعامل ممتاز') ->> 'comment_bonus')::boolean,
  'no bonus for a short comment');
SELECT tests_cb.ok(NOT (tests_cb.vote(2, 6, 'جيد جيد جيد جيد جيد جيد جيد جيد جيد جيد') ->> 'comment_bonus')::boolean,
  'no bonus for one word repeated');
SELECT tests_cb.ok(NOT (tests_cb.vote(2, 7, 'the staff here were zzcbfilter and slow with every order') ->> 'comment_bonus')::boolean,
  'no bonus for a comment with a word from the filter list');
SELECT tests_cb.ok(NOT (tests_cb.vote(3, 1, 'الأسعار مرتفعة قليلا لكن الجودة تستحق التجربة فعلا') ->> 'comment_bonus')::boolean,
  'no bonus for a member without a verified phone');
SELECT tests_cb.ok(NOT (tests_cb.vote(2, 8, NULL) ->> 'comment_bonus')::boolean,
  'no bonus for a vote with no comment');
SELECT tests_cb.ok(NOT (SELECT bool_or(comment_bonus) FROM public.logs
                        WHERE profile_id IN (tests_cb.m(2), tests_cb.m(3))),
  'none of those votes is marked');

-- A complaint with a real comment gets the bonus too.
SELECT tests_cb.ok((tests_cb.vote(2, 9, 'وصل الطلب متأخر ساعة كاملة والأكل كان باردا جدا', 'complain') ->> 'comment_bonus')::boolean,
  'a complaint with a real comment gets the bonus');

-- ── 4. Repeat vote at the same business ───────────────────────────────────────
UPDATE public.logs SET created_at = now() - interval '2 days' WHERE profile_id = tests_cb.m(1) AND business_id = tests_cb.biz(2);
SELECT tests_cb.vote(1, 2, :'real2') AS rep \gset
SELECT tests_cb.ok((:'rep'::jsonb ->> 'comment_bonus')::boolean
                   AND (:'rep'::jsonb ->> 'past_vote_count')::int = 1
                   AND (:'rep'::jsonb ->> 'gader_awarded')::numeric = 3,
  'a second vote at the same place with a real comment earns only the usual 3 Gader');
SELECT tests_cb.ok((:'rep'::jsonb ->> 'weight')::numeric = (:'plain'::jsonb ->> 'weight')::numeric * 0.5 * 1.25,
  'but its weight still gets the 1.25');

-- ── 5. Caps still apply ───────────────────────────────────────────────────────
UPDATE public.platform_config SET value = '12'::jsonb WHERE key = 'gader_daily_earn_cap';
SELECT tests_cb.vote(4, 1, :'real2') AS capped \gset
SELECT tests_cb.ok((:'capped'::jsonb ->> 'comment_bonus')::boolean
                   AND (SELECT amount = 12 AND capped = 'daily_cap' FROM public.gader_ledger WHERE profile_id = tests_cb.m(4)
                        ORDER BY created_at DESC, id DESC LIMIT 1),
  'with a daily cap of 12, the 15 Gader asked for is cut to 12');
UPDATE public.platform_config SET value = '100000'::jsonb WHERE key = 'gader_daily_earn_cap';

-- ── 6. The setting moves the numbers ──────────────────────────────────────────
UPDATE public.platform_config SET value = '{"gader": 8, "weight": 2, "min_chars": 10}'::jsonb WHERE key = 'comment_bonus';
SELECT tests_cb.vote(4, 10, 'good tea, kind staff') AS v6 \gset
SELECT tests_cb.ok((:'v6'::jsonb ->> 'comment_bonus')::boolean
                   AND (:'v6'::jsonb ->> 'gader_awarded')::numeric = (:'plain'::jsonb ->> 'gader_awarded')::numeric + 8
                   AND (:'v6'::jsonb ->> 'weight')::numeric = (:'plain'::jsonb ->> 'weight')::numeric * 2,
  'after the admin sets 8 Gader, weight 2 and 10 characters, a short real comment earns 8 more and weighs double');

-- ── 7. Members cannot call the checks ─────────────────────────────────────────
SELECT tests_cb.ok(NOT has_function_privilege('authenticated', 'public._is_real_comment(text, uuid, uuid)', 'EXECUTE')
                   AND NOT has_function_privilege('anon', 'public._is_real_comment(text, uuid, uuid)', 'EXECUTE')
                   AND NOT has_function_privilege('authenticated', 'public._comment_bonus_number(text, numeric, numeric, numeric)', 'EXECUTE'),
  'signed-in members and visitors cannot run the comment checks');

ROLLBACK;
