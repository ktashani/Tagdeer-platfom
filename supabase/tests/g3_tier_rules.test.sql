-- Integration tests for 20261220000100_g3_tier_rules.sql
-- Verifies:
--   1. VIP starts at 30,000 and the tier gates are in platform_config.
--   2. A tier needs its Gader AND its gate (verified phone, account age,
--      businesses voted at); a member who misses a gate stays a tier lower.
--   3. profiles.vip_tier follows balance and phone changes (after G1 caps),
--      and refresh_member_tiers() catches the account-age gate and old labels.
--   4. Votes earn by tier (10 / 7 / 5 / 3) and less for repeat votes at the
--      same business within 30 days (at most 3, then 0, with no ledger row).
--   5. Vote weight uses the tier, not raw Gader.
--   6. member_tier_status() lists what is left; only for yourself or staff.
--   7. Walk-in tier offers use the tier.
--   8. Tier advantages: higher caps per tier, more pool coupons a week,
--      and a 24-hour first look at new pool coupons for Gold and VIP.

\set ON_ERROR_STOP 1
BEGIN;

CREATE SCHEMA IF NOT EXISTS tests_g3;
GRANT USAGE ON SCHEMA tests_g3 TO authenticated, anon, service_role;

CREATE FUNCTION tests_g3.ok(p_cond boolean, p_msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    IF p_cond IS NOT TRUE THEN
        RAISE EXCEPTION 'ASSERTION FAILED: %', p_msg;
    END IF;
    RAISE NOTICE 'ok - %', p_msg;
END $$;

CREATE FUNCTION tests_g3.login(p_uid uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    PERFORM set_config('request.jwt.claim.sub', p_uid::text, true);
    PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
    PERFORM set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
    PERFORM set_config('role', 'authenticated', true);
END $$;

CREATE FUNCTION tests_g3.tier(p_uid uuid) RETURNS text LANGUAGE sql AS $$
    SELECT vip_tier FROM public.profiles WHERE id = p_uid;
$$;

-- Business n (1..90) for votes.
CREATE FUNCTION tests_g3.biz(n int) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
    SELECT ('00000000-0000-0000-0000-00000003' || lpad(n::text, 4, '0'))::uuid;
$$;

-- Record past votes at businesses 1..n for a member, two days ago.
CREATE FUNCTION tests_g3.voted_at(p_uid uuid, n int) RETURNS void LANGUAGE sql AS $$
    INSERT INTO public.logs (business_id, interaction_type, profile_id, weight, created_at)
    SELECT tests_g3.biz(i), 'recommend', p_uid, 1, now() - interval '40 days'
    FROM generate_series(1, n) i;
$$;

GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA tests_g3 TO authenticated, anon, service_role;

-- Caps out of the way; G1 has its own cap tests.
UPDATE public.platform_config SET value = '100000'::jsonb WHERE key IN ('gader_daily_earn_cap', 'gader_weekly_earn_cap');

-- Fixtures
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-000000003a01', 'g3admin@t.test'),
  ('00000000-0000-0000-0000-000000003c01', 'g3silver@t.test'),
  ('00000000-0000-0000-0000-000000003c02', 'g3new@t.test'),
  ('00000000-0000-0000-0000-000000003c03', 'g3bronze@t.test'),
  ('00000000-0000-0000-0000-000000003c04', 'g3high@t.test');
DELETE FROM public.profiles WHERE id IN (SELECT id FROM auth.users WHERE email LIKE 'g3%@t.test');

INSERT INTO public.businesses (id, name, region, category)
SELECT tests_g3.biz(i), 'G3 Place ' || i, 'Tripoli', 'Cafe' FROM generate_series(1, 90) i;

INSERT INTO public.profiles (id, full_name, role, phone_verified, gader_points, phone, status, created_at) VALUES
  ('00000000-0000-0000-0000-000000003a01', 'G3 Admin',  'admin', true,  0,    '+218910003001', 'Active', now() - interval '400 days'),
  ('00000000-0000-0000-0000-000000003c01', 'G3 Silver', 'user',  true,  1200, '+218910003002', 'Active', now() - interval '30 days'),
  ('00000000-0000-0000-0000-000000003c02', 'G3 New',    'user',  true,  1200, '+218910003003', 'Active', now() - interval '3 days'),
  ('00000000-0000-0000-0000-000000003c03', 'G3 Bronze', 'user',  true,  100,  '+218910003004', 'Active', now() - interval '30 days'),
  ('00000000-0000-0000-0000-000000003c04', 'G3 High',   'user',  true,  25000,'+218910003005', 'Active', now() - interval '400 days');

SELECT tests_g3.voted_at('00000000-0000-0000-0000-000000003c01', 5);
SELECT tests_g3.voted_at('00000000-0000-0000-0000-000000003c02', 5);
SELECT tests_g3.voted_at('00000000-0000-0000-0000-000000003c04', 80);
SELECT public.refresh_member_tiers();

-- ── 1. Settings ──────────────────────────────────────────────────────────────
SELECT tests_g3.ok((SELECT (value ->> 'vip')::numeric = 30000 FROM public.platform_config WHERE key = 'vip_thresholds'),
  'VIP starts at 30,000 Gader');
SELECT tests_g3.ok((SELECT (value #>> '{silver,businesses}')::int = 5 AND (value #>> '{silver,account_days}')::int = 14
                           AND (value #>> '{gold,businesses}')::int = 25 AND (value #>> '{vip,account_days}')::int = 180
                    FROM public.platform_config WHERE key = 'tier_gates'),
  'tier gates are settings: Silver 5 businesses and 14 days, Gold 25 businesses, VIP 180 days');

-- ── 2. Gates ─────────────────────────────────────────────────────────────────
SELECT tests_g3.ok(tests_g3.tier('00000000-0000-0000-0000-000000003c01') = 'Silver',
  '1,200 Gader, verified, 30 days, 5 businesses is Silver');
SELECT tests_g3.ok(tests_g3.tier('00000000-0000-0000-0000-000000003c02') = 'Bronze',
  'the same member with a 3-day-old account stays Bronze');
SELECT tests_g3.ok(tests_g3.tier('00000000-0000-0000-0000-000000003c04') = 'Gold',
  '25,000 Gader is Gold now that VIP starts at 30,000');
SELECT tests_g3.ok(public._compute_member_tier(1200, true, now() - interval '30 days', 4) = 'Bronze',
  'votes at only 4 businesses keep a member at Bronze');
SELECT tests_g3.ok(public._compute_member_tier(1200, false, now() - interval '30 days', 5) = 'Bronze',
  'an unverified phone keeps a member at Bronze');
SELECT tests_g3.ok(public._compute_member_tier(6000, true, now() - interval '30 days', 30) = 'Silver',
  'Gold Gader without the Gold account age is Silver, not Bronze');
SELECT tests_g3.ok(public._compute_member_tier(10, true, now() - interval '30 days', 0) = 'Guest',
  'under 20 Gader is Guest');

-- ── 3. vip_tier follows changes ──────────────────────────────────────────────
UPDATE public.profiles SET gader_points = 31000 WHERE id = '00000000-0000-0000-0000-000000003c04';
SELECT tests_g3.ok(tests_g3.tier('00000000-0000-0000-0000-000000003c04') = 'VIP',
  'reaching 30,000 with the VIP gate met makes a member VIP at once');
UPDATE public.profiles SET phone_verified = false WHERE id = '00000000-0000-0000-0000-000000003c01';
SELECT tests_g3.ok(tests_g3.tier('00000000-0000-0000-0000-000000003c01') = 'Bronze',
  'losing a verified phone drops the member below Silver');
UPDATE public.profiles SET phone_verified = true WHERE id = '00000000-0000-0000-0000-000000003c01';
SELECT tests_g3.ok(tests_g3.tier('00000000-0000-0000-0000-000000003c01') = 'Silver',
  'verifying the phone brings Silver back');

UPDATE public.profiles SET created_at = now() - interval '20 days' WHERE id = '00000000-0000-0000-0000-000000003c02';
UPDATE public.profiles SET vip_tier = 'Bronze Tier' WHERE id = '00000000-0000-0000-0000-000000003c03';
SELECT tests_g3.ok(public.refresh_member_tiers() >= 2, 'the daily refresh updates the members whose tier changed');
SELECT tests_g3.ok(tests_g3.tier('00000000-0000-0000-0000-000000003c02') = 'Silver',
  'the daily refresh promotes a member once the account is old enough');
SELECT tests_g3.ok(tests_g3.tier('00000000-0000-0000-0000-000000003c03') = 'Bronze',
  'old labels such as "Bronze Tier" are normalised');

-- ── 4 & 5. Votes earn by tier and less for repeats; weight by tier ───────────
-- Bronze member, first vote at a new place: +10, weight 1.0.
SELECT tests_g3.login('00000000-0000-0000-0000-000000003c03');
SELECT public.submit_vote(tests_g3.biz(60), 'recommend', 'good', '00000000-0000-0000-0000-000000003c03') AS b1 \gset
RESET ROLE;
SELECT tests_g3.ok((:'b1'::jsonb ->> 'gader_awarded')::numeric = 10 AND (:'b1'::jsonb ->> 'weight')::numeric = 1.0
                   AND (SELECT gader_points = 110 FROM public.profiles WHERE id = '00000000-0000-0000-0000-000000003c03'),
  'a Bronze first vote at a place earns 10 Gader with weight 1');

-- A second vote at the same place within 30 days (past the 24-hour cooldown): at most 3.
UPDATE public.logs SET created_at = now() - interval '2 days'
 WHERE profile_id = '00000000-0000-0000-0000-000000003c03' AND business_id = tests_g3.biz(60);
SELECT tests_g3.login('00000000-0000-0000-0000-000000003c03');
SELECT public.submit_vote(tests_g3.biz(60), 'recommend', 'again', '00000000-0000-0000-0000-000000003c03') AS b2 \gset
RESET ROLE;
SELECT tests_g3.ok((:'b2'::jsonb ->> 'gader_awarded')::numeric = 3
                   AND (SELECT gader_points = 113 FROM public.profiles WHERE id = '00000000-0000-0000-0000-000000003c03'),
  'the second vote at the same place within 30 days earns 3');

-- A third: 0 Gader, the vote still counts, no ledger row.
UPDATE public.logs SET created_at = now() - interval '3 days'
 WHERE profile_id = '00000000-0000-0000-0000-000000003c03' AND business_id = tests_g3.biz(60);
SELECT count(*) AS ledger_before FROM public.gader_ledger WHERE profile_id = '00000000-0000-0000-0000-000000003c03' \gset
SELECT tests_g3.login('00000000-0000-0000-0000-000000003c03');
SELECT public.submit_vote(tests_g3.biz(60), 'recommend', 'third', '00000000-0000-0000-0000-000000003c03') AS b3 \gset
RESET ROLE;
SELECT tests_g3.ok((:'b3'::jsonb ->> 'error') IS NULL AND (:'b3'::jsonb ->> 'gader_awarded')::numeric = 0
                   AND (:'b3'::jsonb ->> 'new_gader_total')::numeric = 113
                   AND (SELECT count(*) FROM public.gader_ledger WHERE profile_id = '00000000-0000-0000-0000-000000003c03') = :ledger_before,
  'the third vote at the same place is recorded but earns nothing and writes no ledger row');

-- Silver member: +7 and weight 1.5.
SELECT tests_g3.login('00000000-0000-0000-0000-000000003c01');
SELECT public.submit_vote(tests_g3.biz(61), 'recommend', 'nice', '00000000-0000-0000-0000-000000003c01') AS s1 \gset
RESET ROLE;
SELECT tests_g3.ok((:'s1'::jsonb ->> 'gader_awarded')::numeric = 7 AND (:'s1'::jsonb ->> 'weight')::numeric = 1.5
                   AND (:'s1'::jsonb ->> 'member_tier') = 'Silver',
  'a Silver vote earns 7 Gader and counts 1.5 times');

-- Silver Gader without the gate: Bronze earning and weight.
UPDATE public.profiles SET created_at = now() - interval '3 days' WHERE id = '00000000-0000-0000-0000-000000003c02';
SELECT tests_g3.login('00000000-0000-0000-0000-000000003c02');
SELECT public.submit_vote(tests_g3.biz(62), 'recommend', 'ok', '00000000-0000-0000-0000-000000003c02') AS n1 \gset
RESET ROLE;
SELECT tests_g3.ok((:'n1'::jsonb ->> 'gader_awarded')::numeric = 10 AND (:'n1'::jsonb ->> 'weight')::numeric = 1.0
                   AND (:'n1'::jsonb ->> 'member_tier') = 'Bronze',
  'Silver Gader without the gate earns and weighs as Bronze');

-- VIP: +3, weight 2.5.
SELECT tests_g3.login('00000000-0000-0000-0000-000000003c04');
SELECT public.submit_vote(tests_g3.biz(85), 'recommend', 'top', '00000000-0000-0000-0000-000000003c04') AS v1 \gset
RESET ROLE;
SELECT tests_g3.ok((:'v1'::jsonb ->> 'gader_awarded')::numeric = 3 AND (:'v1'::jsonb ->> 'weight')::numeric = 2.5,
  'a VIP vote earns 3 Gader and counts 2.5 times');

-- The rates are settings.
UPDATE public.platform_config SET value = '{"Guest": 10, "Bronze": 12, "Silver": 7, "Gold": 5, "VIP": 3}'::jsonb
 WHERE key = 'vote_gader_by_tier';
SELECT tests_g3.ok(public._vote_gader_for('Bronze', 0) = 12 AND public._vote_gader_for('Bronze', 1) = 3
                   AND public._vote_gader_for('VIP', 1) = 3 AND public._vote_gader_for('Silver', 5) = 0,
  'vote rates and repeat amounts come from settings');

-- ── 6. What is left ──────────────────────────────────────────────────────────
SELECT tests_g3.login('00000000-0000-0000-0000-000000003c02');
SELECT public.member_tier_status() AS st \gset
SELECT public.member_tier_status('00000000-0000-0000-0000-000000003c01') AS other \gset
RESET ROLE;
SELECT tests_g3.ok((:'st'::jsonb ->> 'tier') = 'Bronze' AND (:'st'::jsonb ->> 'next_tier') = 'Silver'
                   AND (:'st'::jsonb -> 'missing') @> '[{"kind": "account_days", "need": 14}]'::jsonb
                   AND NOT (:'st'::jsonb -> 'missing') @> '[{"kind": "gader"}]'::jsonb,
  'member_tier_status shows a member what is left: account age, not Gader');
SELECT tests_g3.ok((:'other'::jsonb ->> 'error') = 'unauthorized', 'a member cannot read another member''s status');

SELECT tests_g3.login('00000000-0000-0000-0000-000000003a01');
SELECT public.member_tier_status('00000000-0000-0000-0000-000000003c01') AS adm \gset
RESET ROLE;
SELECT tests_g3.ok((:'adm'::jsonb ->> 'tier') = 'Silver' AND (:'adm'::jsonb ->> 'next_tier') = 'Gold',
  'staff can read a member''s status');

-- ── 7. Walk-in tier offers ───────────────────────────────────────────────────
SELECT tests_g3.ok(public._meets_target_tier_for_profile('SILVER_ONLY', '00000000-0000-0000-0000-000000003c01')
                   AND NOT public._meets_target_tier_for_profile('SILVER_ONLY', '00000000-0000-0000-0000-000000003c02')
                   AND public._meets_target_tier_for_profile('BRONZE_ONLY', '00000000-0000-0000-0000-000000003c02')
                   AND public._meets_target_tier_for_profile('VIP_ONLY', '00000000-0000-0000-0000-000000003c04'),
  'walk-in tier offers follow the tier, gate included');

-- ── 8. Tier advantages ───────────────────────────────────────────────────────
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-000000003c05', 'g3capsilver@t.test'),
  ('00000000-0000-0000-0000-000000003c06', 'g3capbronze@t.test'),
  ('00000000-0000-0000-0000-000000003c07', 'g3poolsilver@t.test'),
  ('00000000-0000-0000-0000-000000003c08', 'g3poolbronze@t.test'),
  ('00000000-0000-0000-0000-000000003a02', 'g3merchant@t.test');
DELETE FROM public.profiles WHERE id IN ('00000000-0000-0000-0000-000000003c05', '00000000-0000-0000-0000-000000003c06',
  '00000000-0000-0000-0000-000000003c07', '00000000-0000-0000-0000-000000003c08', '00000000-0000-0000-0000-000000003a02');
INSERT INTO public.profiles (id, full_name, role, phone_verified, gader_points, phone, status, created_at,
                             weekly_log_count, coupon_difficulty_level, coupons_earned_this_week) VALUES
  ('00000000-0000-0000-0000-000000003c05', 'G3 Cap Silver', 'user', true, 1200, '+218910003006', 'Active', now() - interval '30 days', 0, 1, 0),
  ('00000000-0000-0000-0000-000000003c06', 'G3 Cap Bronze', 'user', true, 300,  '+218910003007', 'Active', now() - interval '30 days', 0, 1, 0),
  ('00000000-0000-0000-0000-000000003c07', 'G3 Pool Silver','user', true, 1200, '+218910003008', 'Active', now() - interval '30 days', 10, 1, 1),
  ('00000000-0000-0000-0000-000000003c08', 'G3 Pool Bronze','user', true, 300,  '+218910003009', 'Active', now() - interval '30 days', 10, 1, 1),
  ('00000000-0000-0000-0000-000000003a02', 'G3 Merchant',   'merchant', true, 0, '+218910003010', 'Active', now() - interval '30 days', 0, 1, 0);
SELECT tests_g3.voted_at('00000000-0000-0000-0000-000000003c05', 5);
SELECT tests_g3.voted_at('00000000-0000-0000-0000-000000003c07', 5);
SELECT public.refresh_member_tiers();
SELECT tests_g3.ok(tests_g3.tier('00000000-0000-0000-0000-000000003c05') = 'Silver' AND tests_g3.tier('00000000-0000-0000-0000-000000003c06') = 'Bronze',
  'advantage fixtures: one Silver, one Bronze');

-- Caps: Bronze keeps the base caps (80 a day), Silver gets 100.
UPDATE public.platform_config SET value = '80'::jsonb WHERE key = 'gader_daily_earn_cap';
UPDATE public.platform_config SET value = '300'::jsonb WHERE key = 'gader_weekly_earn_cap';
CREATE FUNCTION tests_g3.earn(p_uid uuid, p_amount numeric) RETURNS numeric LANGUAGE plpgsql AS $$
DECLARE v numeric;
BEGIN
    PERFORM set_config('tagdeer.gader_reason', 'vote', true);
    UPDATE public.profiles SET gader_points = gader_points + p_amount WHERE id = p_uid RETURNING gader_points INTO v;
    PERFORM set_config('tagdeer.gader_reason', '', true);
    RETURN v;
END $$;
SELECT tests_g3.ok(tests_g3.earn('00000000-0000-0000-0000-000000003c06', 150) = 380,
  'Bronze earns up to the base daily cap of 80');
SELECT tests_g3.ok(tests_g3.earn('00000000-0000-0000-0000-000000003c05', 150) = 1300,
  'Silver earns up to its own daily cap of 100');
SELECT tests_g3.ok((SELECT capped = 'daily_cap' AND amount = 100 FROM public.gader_ledger
                    WHERE profile_id = '00000000-0000-0000-0000-000000003c05' ORDER BY id DESC LIMIT 1),
  'the Silver cap is recorded in the ledger like any cap');

-- Pool coupons: a new coupon waits 24 hours for Silver; Silver gets 2 a week, Bronze 1.
INSERT INTO public.businesses (id, name, region, category, claimed_by) VALUES
  ('00000000-0000-0000-0000-000000003b01', 'G3 Partner', 'Tripoli', 'Cafe', '00000000-0000-0000-0000-000000003a02');
INSERT INTO public.subscriptions (profile_id, business_id, tier, status, expires_at)
VALUES ('00000000-0000-0000-0000-000000003a02', '00000000-0000-0000-0000-000000003b01', 'Enterprise', 'Active', now() + interval '30 days');
INSERT INTO public.merchant_coupons (id, business_id, created_by, offer_type, discount_value, item_name, initial_quantity, remaining_quantity,
                                     distribution_rule, status, title, validity_days, mechanic, rules, target_tier, expiry_date, created_at)
VALUES ('00000000-0000-0000-0000-000000003d01', '00000000-0000-0000-0000-000000003b01', '00000000-0000-0000-0000-000000003a02',
        'percentage', 10, NULL, 50, 50, 'PUBLIC_POOL', 'active', 'G3 pool 10%', 14, 'coupon', '{}', 'ALL', now() + interval '20 days', now());

SELECT tests_g3.ok(NOT public._pool_coupon_open_to(now(), 'Silver') AND public._pool_coupon_open_to(now(), 'Gold')
                   AND public._pool_coupon_open_to(now() - interval '25 hours', 'Bronze'),
  'a new pool coupon is open to Gold and VIP at once, to others after 24 hours');

SELECT tests_g3.login('00000000-0000-0000-0000-000000003c07');
SELECT public.submit_vote(tests_g3.biz(70), 'recommend', 'first look', '00000000-0000-0000-0000-000000003c07') AS p1 \gset
RESET ROLE;
SELECT tests_g3.ok((:'p1'::jsonb -> 'coupon_awarded') IS NULL OR jsonb_typeof(:'p1'::jsonb -> 'coupon_awarded') = 'null',
  'Silver does not get a pool coupon in its first 24 hours');

UPDATE public.merchant_coupons SET created_at = now() - interval '2 days' WHERE id = '00000000-0000-0000-0000-000000003d01';
SELECT tests_g3.login('00000000-0000-0000-0000-000000003c07');
SELECT public.submit_vote(tests_g3.biz(71), 'recommend', 'later', '00000000-0000-0000-0000-000000003c07') AS p2 \gset
RESET ROLE;
SELECT tests_g3.ok((:'p2'::jsonb -> 'coupon_awarded' ->> 'campaign_id') = '00000000-0000-0000-0000-000000003d01',
  'after 24 hours Silver gets it, as its second coupon of the week');

SELECT tests_g3.login('00000000-0000-0000-0000-000000003c08');
SELECT public.submit_vote(tests_g3.biz(72), 'recommend', 'bronze', '00000000-0000-0000-0000-000000003c08') AS p3 \gset
RESET ROLE;
SELECT tests_g3.ok((:'p3'::jsonb -> 'coupon_awarded') IS NULL OR jsonb_typeof(:'p3'::jsonb -> 'coupon_awarded') = 'null',
  'Bronze with one coupon this week gets no second one');

ROLLBACK;
