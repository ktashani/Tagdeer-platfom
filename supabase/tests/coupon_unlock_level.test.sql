-- Integration tests for 20261225000100_coupon_unlock_level.sql
-- Verifies:
--   1. The coupon level is a setting, 500 by default, and a bad value falls back to 500.
--   2. A member under the level gets no pool coupon; one over it does.
--   3. Changing the setting changes who gets coupons, with no code change.
--   4. pool_coupon_status() says whether the pool has a coupon to hand out,
--      and anyone can read it.
--   5. The fix 20261225000200 lifts an old, unsaved 200 row to 500 and
--      leaves any level an admin saved.

\set ON_ERROR_STOP 1
BEGIN;

CREATE SCHEMA IF NOT EXISTS tests_cul;
GRANT USAGE ON SCHEMA tests_cul TO authenticated, anon, service_role;

CREATE FUNCTION tests_cul.ok(p_cond boolean, p_msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    IF p_cond IS NOT TRUE THEN
        RAISE EXCEPTION 'ASSERTION FAILED: %', p_msg;
    END IF;
    RAISE NOTICE 'ok - %', p_msg;
END $$;

CREATE FUNCTION tests_cul.login(p_uid uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    PERFORM set_config('request.jwt.claim.sub', p_uid::text, true);
    PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
    PERFORM set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
    PERFORM set_config('role', 'authenticated', true);
END $$;

CREATE FUNCTION tests_cul.biz(n int) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
    SELECT ('00000000-0000-0000-0000-00000005' || lpad(n::text, 4, '0'))::uuid;
$$;

CREATE FUNCTION tests_cul.got_coupon(p jsonb) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
    SELECT p -> 'coupon_awarded' IS NOT NULL AND jsonb_typeof(p -> 'coupon_awarded') = 'object';
$$;

GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA tests_cul TO authenticated, anon, service_role;

UPDATE public.platform_config SET value = '100000'::jsonb WHERE key IN ('gader_daily_earn_cap', 'gader_weekly_earn_cap');

-- ── 1. Setting ────────────────────────────────────────────────────────────────
SELECT tests_cul.ok((SELECT value = '500'::jsonb FROM public.platform_config WHERE key = 'min_gader_for_rewards'),
  'the coupon level setting is stored as 500');
SELECT tests_cul.ok(public.min_gader_for_rewards() = 500, 'the reader returns 500');
UPDATE public.platform_config SET value = '"not a number"'::jsonb WHERE key = 'min_gader_for_rewards';
SELECT tests_cul.ok(public.min_gader_for_rewards() = 500, 'a bad value falls back to 500');
UPDATE public.platform_config SET value = '"350"'::jsonb WHERE key = 'min_gader_for_rewards';
SELECT tests_cul.ok(public.min_gader_for_rewards() = 350, 'a number stored as text is read');
UPDATE public.platform_config SET value = '500'::jsonb WHERE key = 'min_gader_for_rewards';

-- Fixtures: two Bronze members ready for a pool coupon, one pool campaign.
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-000000005c01', 'culunder@t.test'),
  ('00000000-0000-0000-0000-000000005c02', 'culover@t.test'),
  ('00000000-0000-0000-0000-000000005a01', 'culmerchant@t.test');
DELETE FROM public.profiles WHERE id IN (SELECT id FROM auth.users WHERE email LIKE 'cul%@t.test');
INSERT INTO public.profiles (id, full_name, role, phone_verified, gader_points, phone, status, created_at,
                             weekly_log_count, coupon_difficulty_level, coupons_earned_this_week) VALUES
  ('00000000-0000-0000-0000-000000005c01', 'CUL Under', 'user', true, 300, '+218910005001', 'Active', now() - interval '30 days', 10, 1, 0),
  ('00000000-0000-0000-0000-000000005c02', 'CUL Over',  'user', true, 600, '+218910005002', 'Active', now() - interval '30 days', 10, 1, 0),
  ('00000000-0000-0000-0000-000000005a01', 'CUL Merchant', 'merchant', true, 0, '+218910005003', 'Active', now() - interval '30 days', 0, 1, 0);

INSERT INTO public.businesses (id, name, region, category)
SELECT tests_cul.biz(i), 'CUL Place ' || i, 'Tripoli', 'Cafe' FROM generate_series(1, 5) i;
INSERT INTO public.businesses (id, name, region, category, claimed_by) VALUES
  ('00000000-0000-0000-0000-000000005b01', 'CUL Partner', 'Tripoli', 'Cafe', '00000000-0000-0000-0000-000000005a01');
INSERT INTO public.subscriptions (profile_id, business_id, tier, status, expires_at)
VALUES ('00000000-0000-0000-0000-000000005a01', '00000000-0000-0000-0000-000000005b01', 'Enterprise', 'Active', now() + interval '30 days');

-- ── 4a. Empty pool ────────────────────────────────────────────────────────────
DELETE FROM public.merchant_coupons WHERE distribution_rule = 'PUBLIC_POOL';
SET LOCAL ROLE anon;
SELECT public.pool_coupon_status() AS s0 \gset
RESET ROLE;
SELECT tests_cul.ok((:'s0'::jsonb ->> 'pool_open')::boolean = false AND (:'s0'::jsonb ->> 'min_gader')::int = 500,
  'with no pool coupons, the status says the pool is empty (readable without signing in)');

INSERT INTO public.merchant_coupons (id, business_id, created_by, offer_type, discount_value, item_name, initial_quantity, remaining_quantity,
                                     distribution_rule, status, title, validity_days, mechanic, rules, target_tier, expiry_date, created_at)
VALUES ('00000000-0000-0000-0000-000000005d01', '00000000-0000-0000-0000-000000005b01', '00000000-0000-0000-0000-000000005a01',
        'percentage', 10, NULL, 20, 20, 'PUBLIC_POOL', 'active', 'CUL pool 10%', 14, 'coupon', '{}', 'ALL',
        now() + interval '20 days', now() - interval '2 days');

SELECT tests_cul.login('00000000-0000-0000-0000-000000005c02');
SELECT public.pool_coupon_status() AS s1 \gset
RESET ROLE;
SELECT tests_cul.ok((:'s1'::jsonb ->> 'pool_open')::boolean = true AND NOT (:'s1'::jsonb ? 'campaign_id'),
  'with a pool coupon in stock, the status says open and names no campaign');

-- ── 2. Under and over the level ───────────────────────────────────────────────
SELECT tests_cul.login('00000000-0000-0000-0000-000000005c01');
SELECT public.submit_vote(tests_cul.biz(1), 'recommend', 'under', '00000000-0000-0000-0000-000000005c01') AS v1 \gset
RESET ROLE;
SELECT tests_cul.ok(NOT tests_cul.got_coupon(:'v1'::jsonb) AND (:'v1'::jsonb ->> 'new_gader_total')::int < 500,
  'a member under 500 Gader gets no pool coupon');

SELECT tests_cul.login('00000000-0000-0000-0000-000000005c02');
SELECT public.submit_vote(tests_cul.biz(2), 'recommend', 'over', '00000000-0000-0000-0000-000000005c02') AS v2 \gset
RESET ROLE;
SELECT tests_cul.ok(tests_cul.got_coupon(:'v2'::jsonb)
                    AND (:'v2'::jsonb -> 'coupon_awarded' ->> 'campaign_id') = '00000000-0000-0000-0000-000000005d01',
  'a member over 500 Gader gets the pool coupon');

-- ── 3. The setting moves the level ────────────────────────────────────────────
UPDATE public.platform_config SET value = '250'::jsonb WHERE key = 'min_gader_for_rewards';
SELECT tests_cul.login('00000000-0000-0000-0000-000000005c01');
SELECT public.submit_vote(tests_cul.biz(3), 'recommend', 'lower level', '00000000-0000-0000-0000-000000005c01') AS v3 \gset
RESET ROLE;
SELECT tests_cul.ok(tests_cul.got_coupon(:'v3'::jsonb),
  'after the admin lowers the level to 250, the same member gets a coupon');

-- ── 4b. Pool runs out ─────────────────────────────────────────────────────────
UPDATE public.merchant_coupons SET remaining_quantity = 0 WHERE id = '00000000-0000-0000-0000-000000005d01';
SELECT tests_cul.ok((public.pool_coupon_status() ->> 'pool_open')::boolean = false
                    AND (public.pool_coupon_status() ->> 'min_gader')::int = 250,
  'when the last pool coupon is gone, the status says empty and shows the current level');

-- ── 5. Old 200 row on hosted databases (fix 20261225000200) ─────────────────
RESET ROLE;
UPDATE public.platform_config SET value = '200'::jsonb, updated_by = NULL WHERE key = 'min_gader_for_rewards';
\i supabase/migrations/20261225000200_coupon_level_old_row.sql
SELECT tests_cul.ok(public.min_gader_for_rewards() = 500, 'an old 200 row nobody saved is lifted to 500');
UPDATE public.platform_config SET value = '200'::jsonb,
       updated_by = '00000000-0000-0000-0000-000000005a01' WHERE key = 'min_gader_for_rewards';
\i supabase/migrations/20261225000200_coupon_level_old_row.sql
SELECT tests_cul.ok(public.min_gader_for_rewards() = 200, 'a 200 an admin saved is left as it is');
UPDATE public.platform_config SET value = '350'::jsonb, updated_by = NULL WHERE key = 'min_gader_for_rewards';
\i supabase/migrations/20261225000200_coupon_level_old_row.sql
SELECT tests_cul.ok(public.min_gader_for_rewards() = 350, 'any other level is left as it is');

ROLLBACK;
