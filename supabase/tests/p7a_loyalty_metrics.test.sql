-- Integration tests for 20261224000100_p7a_loyalty_metrics.sql
-- Run by supabase/tests/replay.sh against a throwaway local database.
-- Everything runs in one transaction that is rolled back at the end.

\set ON_ERROR_STOP 1
BEGIN;

CREATE SCHEMA tests_p7a;
GRANT USAGE ON SCHEMA tests_p7a TO authenticated, anon, service_role;

CREATE FUNCTION tests_p7a.ok(p_cond boolean, p_msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    IF p_cond IS NOT TRUE THEN
        RAISE EXCEPTION 'ASSERTION FAILED: %', p_msg;
    END IF;
    RAISE NOTICE 'ok - %', p_msg;
END $$;

CREATE FUNCTION tests_p7a.login(p_uid uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    PERFORM set_config('request.jwt.claim.sub', p_uid::text, true);
    PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
    PERFORM set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
    PERFORM set_config('role', 'authenticated', true);
END $$;

-- Value of one metric for a day (0 when there is no row).
CREATE FUNCTION tests_p7a.v(p_day date, p_metric text, p_dim text DEFAULT 'all') RETURNS numeric LANGUAGE sql AS $$
    SELECT COALESCE((SELECT value FROM public.loyalty_daily_metrics
                     WHERE day = p_day AND metric = p_metric AND dim = p_dim), 0);
$$;

-- Noon, Libya time, on a given day.
CREATE FUNCTION tests_p7a.at(p_day date, p_hour int DEFAULT 12) RETURNS timestamptz LANGUAGE sql AS $$
    SELECT ((p_day::timestamp + make_interval(hours => p_hour)) AT TIME ZONE 'Africa/Tripoli');
$$;

GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA tests_p7a TO authenticated, anon, service_role;

-- ── Fixtures ────────────────────────────────────────────────────────────────
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-0000000007a1', 'p7admin@t.test'),
  ('00000000-0000-0000-0000-0000000007a2', 'p7support@t.test'),
  ('00000000-0000-0000-0000-0000000007a3', 'p7owner@t.test'),
  ('00000000-0000-0000-0000-0000000007c1', 'p7cust1@t.test'),
  ('00000000-0000-0000-0000-0000000007c2', 'p7cust2@t.test');
DELETE FROM public.profiles WHERE id IN (SELECT id FROM auth.users WHERE email LIKE 'p7%@t.test');
INSERT INTO public.profiles (id, full_name, role, phone_verified, gader_points, status) VALUES
  ('00000000-0000-0000-0000-0000000007a1', 'P7 Admin', 'admin', true, 0, 'Active'),
  ('00000000-0000-0000-0000-0000000007a2', 'P7 Support', 'support_agent', true, 0, 'Active'),
  ('00000000-0000-0000-0000-0000000007a3', 'P7 Owner', 'merchant', true, 0, 'Active'),
  ('00000000-0000-0000-0000-0000000007c1', 'P7 Customer 1', 'user', true, 40, 'Active'),
  ('00000000-0000-0000-0000-0000000007c2', 'P7 Customer 2', 'user', true, 25, 'Active');

INSERT INTO public.businesses (id, name, region, category, claimed_by) VALUES
  ('00000000-0000-0000-0000-0000000007b1', 'P7 Shop', 'Tripoli', 'Cafe', '00000000-0000-0000-0000-0000000007a3');

INSERT INTO public.merchant_coupons (id, business_id, created_by, offer_type, discount_value, initial_quantity, remaining_quantity,
                                     distribution_rule, status, title) VALUES
  ('00000000-0000-0000-0000-0000000007d1', '00000000-0000-0000-0000-0000000007b1', '00000000-0000-0000-0000-0000000007a3',
   'percentage', 10, 20, 20, 'PUBLIC_POOL', 'active', 'P7 pool'),
  ('00000000-0000-0000-0000-0000000007d2', '00000000-0000-0000-0000-0000000007b1', '00000000-0000-0000-0000-0000000007a3',
   'percentage', 10, 20, 20, 'VIP_SCAN', 'active', 'P7 walk-in');

-- Yesterday (Libya time) is the day under test.
CREATE TEMP TABLE p7_day AS SELECT ((now() AT TIME ZONE 'Africa/Tripoli')::date - 1) AS d;
GRANT SELECT ON p7_day TO authenticated, anon, service_role;

-- Coupons: 2 pool + 1 walk-in yesterday, 1 pool the day before.
INSERT INTO public.user_coupons (id, campaign_id, user_id, serial_code, source, status, valid_until, generated_at, created_at)
SELECT x.id, x.camp, x.uid, x.code, x.src, 'ACTIVE', now() + interval '5 days', x.ts, x.ts
FROM p7_day, LATERAL (VALUES
  ('00000000-0000-0000-0000-0000000007e1'::uuid, '00000000-0000-0000-0000-0000000007d1'::uuid, '00000000-0000-0000-0000-0000000007c1'::uuid, 'P7-1', 'POOL', tests_p7a.at(p7_day.d)),
  ('00000000-0000-0000-0000-0000000007e2', '00000000-0000-0000-0000-0000000007d1', '00000000-0000-0000-0000-0000000007c2', 'P7-2', 'POOL', tests_p7a.at(p7_day.d, 23)),
  ('00000000-0000-0000-0000-0000000007e3', '00000000-0000-0000-0000-0000000007d2', '00000000-0000-0000-0000-0000000007c1', 'P7-3', 'VIP_SCAN', tests_p7a.at(p7_day.d, 1)),
  ('00000000-0000-0000-0000-0000000007e4', '00000000-0000-0000-0000-0000000007d1', '00000000-0000-0000-0000-0000000007c1', 'P7-4', 'POOL', tests_p7a.at(p7_day.d - 1))
) AS x(id, camp, uid, code, src, ts);

-- One pool coupon redeemed yesterday. The redemption event is written by hand
-- with yesterday's time (the trigger would stamp it now; rolled back anyway).
ALTER TABLE public.user_coupons DISABLE TRIGGER trg_record_entitlement_status_change;
UPDATE public.user_coupons SET status = 'REDEEMED', redeemed_at = tests_p7a.at((SELECT d FROM p7_day), 14)
WHERE id = '00000000-0000-0000-0000-0000000007e1';
ALTER TABLE public.user_coupons ENABLE TRIGGER trg_record_entitlement_status_change;
INSERT INTO public.redemption_events (entitlement_id, program_id, business_id, channel, source, redeemed_at)
SELECT '00000000-0000-0000-0000-0000000007e1', '00000000-0000-0000-0000-0000000007d1', '00000000-0000-0000-0000-0000000007b1',
       'pool', 'manual', tests_p7a.at(d, 14)
FROM p7_day;

-- Gader: two earnings and a cap hit yesterday, an earning the day before.
INSERT INTO public.gader_ledger (profile_id, asset, amount, requested, balance_after, reason, capped, created_at)
SELECT x.uid, 'GADER', x.amt, x.req, 0, x.reason, x.capped, x.ts
FROM p7_day, LATERAL (VALUES
  ('00000000-0000-0000-0000-0000000007c1'::uuid, 10::numeric, 10::numeric, 'vote', NULL::text, tests_p7a.at(p7_day.d)),
  ('00000000-0000-0000-0000-0000000007c2', 5, 5, 'walk_in_scan', NULL, tests_p7a.at(p7_day.d)),
  ('00000000-0000-0000-0000-0000000007c1', 0, 10, 'vote', 'daily_cap', tests_p7a.at(p7_day.d, 20)),
  ('00000000-0000-0000-0000-0000000007c1', 4, 10, 'vote', 'daily_cap', tests_p7a.at(p7_day.d, 19)),
  ('00000000-0000-0000-0000-0000000007c2', -3, -3, 'fraud_reversal', NULL, tests_p7a.at(p7_day.d, 21)),
  ('00000000-0000-0000-0000-0000000007c2', 7, 7, 'vote', NULL, tests_p7a.at(p7_day.d - 1))
) AS x(uid, amt, req, reason, capped, ts);

-- ── 1. Compute yesterday ────────────────────────────────────────────────────
SELECT public.compute_loyalty_metrics((SELECT d FROM p7_day), true);

SELECT tests_p7a.ok(tests_p7a.v(d, 'coupons_issued', 'pool') = 2, 'two pool coupons counted yesterday') FROM p7_day;
SELECT tests_p7a.ok(tests_p7a.v(d, 'coupons_issued', 'walk_in') = 1, 'one walk-in coupon counted (01:00 Libya time is still yesterday)') FROM p7_day;
SELECT tests_p7a.ok(tests_p7a.v(d - 1, 'coupons_issued', 'pool') = 0, 'the day before is not computed yet') FROM p7_day;
SELECT tests_p7a.ok(tests_p7a.v(d, 'coupons_redeemed', 'pool') = 1, 'one pool redemption counted') FROM p7_day;
SELECT tests_p7a.ok(tests_p7a.v(d, 'gader_earned', 'vote') = 14 AND tests_p7a.v(d, 'gader_earned', 'walk_in_scan') = 5,
                    'Gader earned is split by reason') FROM p7_day;
SELECT tests_p7a.ok(tests_p7a.v(d, 'gader_removed', 'fraud_reversal') = 3, 'Gader taken back counted as a positive amount') FROM p7_day;
SELECT tests_p7a.ok(tests_p7a.v(d, 'members_hit_cap', 'daily_cap') = 1, 'one member hit the daily cap (twice, counted once)') FROM p7_day;
SELECT tests_p7a.ok(tests_p7a.v(d, 'gader_capped_away', 'daily_cap') = 16, 'Gader held back by the cap: 10 + 6') FROM p7_day;
SELECT tests_p7a.ok(tests_p7a.v(d, 'active_earners') = 2, 'two members earned Gader') FROM p7_day;
SELECT tests_p7a.ok(tests_p7a.v(d, 'pool_coupons_by_tier', COALESCE((SELECT vip_tier FROM public.profiles WHERE id = '00000000-0000-0000-0000-0000000007c1'), 'Guest')) >= 1,
                    'pool coupons are counted by tier') FROM p7_day;
SELECT tests_p7a.ok(tests_p7a.v(d, 'open_coupons', 'pool') >= 2, 'open pool coupons snapshot taken') FROM p7_day;
SELECT tests_p7a.ok(tests_p7a.v(d, 'gader_outstanding') >= 65, 'unspent Gader snapshot taken') FROM p7_day;

-- ── 2. Re-running replaces, never doubles ───────────────────────────────────
SELECT public.compute_loyalty_metrics((SELECT d FROM p7_day), true);
SELECT tests_p7a.ok(tests_p7a.v(d, 'coupons_issued', 'pool') = 2, 'a second run gives the same count') FROM p7_day;

-- ── 3. Past days: flows only, snapshots kept out ────────────────────────────
SELECT public.compute_loyalty_metrics((SELECT d - 1 FROM p7_day), true);
SELECT tests_p7a.ok(tests_p7a.v(d - 1, 'coupons_issued', 'pool') = 1, 'the day before: one pool coupon') FROM p7_day;
SELECT tests_p7a.ok(tests_p7a.v(d - 1, 'gader_earned', 'vote') = 7, 'the day before: its own Gader only') FROM p7_day;
SELECT tests_p7a.ok(NOT EXISTS (SELECT 1 FROM public.loyalty_daily_metrics WHERE day = d - 1 AND metric = 'gader_outstanding'),
                    'no "now" snapshot is written for an older day') FROM p7_day;

-- A flow-only run keeps an earlier snapshot.
SELECT public.compute_loyalty_metrics((SELECT d FROM p7_day), false);
SELECT tests_p7a.ok(EXISTS (SELECT 1 FROM public.loyalty_daily_metrics, p7_day WHERE day = d AND metric = 'gader_outstanding'),
                    'a flow-only run keeps the snapshot') FROM p7_day;

DO $$ BEGIN
  PERFORM public.compute_loyalty_metrics((now() AT TIME ZONE 'Africa/Tripoli')::date + 1, true);
  RAISE EXCEPTION 'ASSERTION FAILED: future day accepted';
EXCEPTION WHEN raise_exception THEN
  IF SQLERRM LIKE 'ASSERTION FAILED%' THEN RAISE; END IF;
  RAISE NOTICE 'ok - a future day is refused';
END $$;

-- ── 4. No member identity is stored ─────────────────────────────────────────
SELECT tests_p7a.ok(NOT EXISTS (
    SELECT 1 FROM public.loyalty_daily_metrics m
    WHERE m.dim IN (SELECT id::text FROM public.profiles)),
  'no profile id appears in the numbers');

-- ── 5. Who can read and refresh ─────────────────────────────────────────────
SELECT tests_p7a.ok(NOT has_table_privilege('authenticated', 'public.loyalty_daily_metrics', 'select'), 'signed-in users cannot read the table');
SELECT tests_p7a.ok(NOT has_table_privilege('anon', 'public.loyalty_daily_metrics', 'select'), 'visitors cannot read the table');
SELECT tests_p7a.ok(NOT has_function_privilege('authenticated', 'public.compute_loyalty_metrics(date, boolean)', 'execute'),
                    'signed-in users cannot run the nightly job');
SELECT tests_p7a.ok(NOT has_function_privilege('anon', 'public.admin_loyalty_health(integer)', 'execute'),
                    'visitors cannot call the admin read');

SELECT tests_p7a.login('00000000-0000-0000-0000-0000000007c1');
SELECT tests_p7a.ok(public.admin_loyalty_health(30) ->> 'error' = 'unauthorized', 'a member is refused');
SELECT tests_p7a.ok((public.admin_refresh_loyalty_metrics() ->> 'success')::boolean IS FALSE, 'a member cannot refresh');
RESET role;

SELECT tests_p7a.login('00000000-0000-0000-0000-0000000007a2');
SELECT tests_p7a.ok(jsonb_array_length(public.admin_loyalty_health(30) -> 'rows') > 0, 'support staff can read the page');
SELECT tests_p7a.ok((public.admin_refresh_loyalty_metrics() ->> 'success')::boolean IS FALSE, 'support staff cannot refresh');
RESET role;

SELECT tests_p7a.login('00000000-0000-0000-0000-0000000007a1');
SELECT tests_p7a.ok((public.admin_refresh_loyalty_metrics() ->> 'success')::boolean, 'an admin can refresh today');
SELECT tests_p7a.ok((public.admin_loyalty_health(7) -> 'settings') ? 'gader_daily_earn_cap', 'the read includes the cap settings');
SELECT tests_p7a.ok(NOT EXISTS (
    SELECT 1 FROM jsonb_array_elements(public.admin_loyalty_health(7) -> 'rows') r, p7_day
    WHERE (r ->> 'day')::date < d - 6),
  'the read keeps to the asked range') ;
RESET role;

-- ── 6. Schedule ─────────────────────────────────────────────────────────────
SELECT tests_p7a.ok(EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'loyalty_daily_metrics' AND schedule = '5 22 * * *'),
                    'nightly job runs at 00:05 Libya time');

ROLLBACK;
