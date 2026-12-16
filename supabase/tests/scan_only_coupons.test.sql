-- Integration tests for 20270106000100_scan_only_coupons.sql
-- Run by supabase/tests/replay.sh against a throwaway local database.
-- Everything runs in one transaction that is rolled back at the end.

\set ON_ERROR_STOP 1
BEGIN;

CREATE SCHEMA tests_c;
GRANT USAGE ON SCHEMA tests_c TO authenticated, anon, service_role;

CREATE FUNCTION tests_c.ok(p_cond boolean, p_msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    IF p_cond IS NOT TRUE THEN
        RAISE EXCEPTION 'ASSERTION FAILED: %', p_msg;
    END IF;
    RAISE NOTICE 'ok - %', p_msg;
END $$;

CREATE FUNCTION tests_c.login(p_uid uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    PERFORM set_config('request.jwt.claim.sub', p_uid::text, true);
    PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
    PERFORM set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
    PERFORM set_config('role', 'authenticated', true);
END $$;

CREATE FUNCTION tests_c.logout() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    PERFORM set_config('request.jwt.claim.sub', '', true);
    PERFORM set_config('request.jwt.claim.role', '', true);
    PERFORM set_config('request.jwt.claims', '', true);
END $$;

GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA tests_c TO authenticated, anon, service_role;

-- The switch is on unless an admin turned it off.
INSERT INTO public.platform_config (key, value) VALUES ('coupon_redeem_needs_pass', 'true'::jsonb)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;

-- ── Fixtures ─────────────────────────────────────────────────────────────────
-- o owner (Enterprise) of b1, k cashier there, c customer, f friend, o2 owner of b2.
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-00000000c0a1', 'cowner@t.test'),
  ('00000000-0000-0000-0000-00000000c0a2', 'ccashier@t.test'),
  ('00000000-0000-0000-0000-00000000c0a3', 'cowner2@t.test'),
  ('00000000-0000-0000-0000-00000000c0c1', 'ccustomer@t.test'),
  ('00000000-0000-0000-0000-00000000c0c2', 'cfriend@t.test');
DELETE FROM public.profiles WHERE id IN (SELECT id FROM auth.users WHERE email LIKE 'c%@t.test' AND id::text LIKE '00000000-0000-0000-0000-00000000c0%');

INSERT INTO public.profiles (id, full_name, role, phone_verified, gader_points, phone, status) VALUES
  ('00000000-0000-0000-0000-00000000c0a1', 'C Owner', 'merchant', true, 0, '+218910031001', 'Active'),
  ('00000000-0000-0000-0000-00000000c0a2', 'C Cashier', 'user', true, 0, '+218910031002', 'Active'),
  ('00000000-0000-0000-0000-00000000c0a3', 'C Owner 2', 'merchant', true, 0, '+218910031003', 'Active'),
  ('00000000-0000-0000-0000-00000000c0c1', 'C Customer', 'user', true, 0, '+218910031004', 'Active'),
  ('00000000-0000-0000-0000-00000000c0c2', 'C Friend', 'user', true, 0, '+218910031005', 'Active')
ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, phone_verified = EXCLUDED.phone_verified,
    gader_points = EXCLUDED.gader_points, phone = EXCLUDED.phone, status = 'Active';

INSERT INTO public.businesses (id, name, region, category, claimed_by) VALUES
  ('00000000-0000-0000-0000-00000000c0b1', 'C Cafe', 'Tripoli', 'Cafe', '00000000-0000-0000-0000-00000000c0a1'),
  ('00000000-0000-0000-0000-00000000c0b2', 'C Shop', 'Tripoli', 'Shop', '00000000-0000-0000-0000-00000000c0a3');
INSERT INTO public.business_team_members (business_id, profile_id)
VALUES ('00000000-0000-0000-0000-00000000c0b1', '00000000-0000-0000-0000-00000000c0a2');
INSERT INTO public.subscriptions (profile_id, business_id, tier, status, expires_at) VALUES
  ('00000000-0000-0000-0000-00000000c0a1', '00000000-0000-0000-0000-00000000c0b1', 'Enterprise', 'Active', now() + interval '30 days'),
  ('00000000-0000-0000-0000-00000000c0a3', '00000000-0000-0000-0000-00000000c0b2', 'Enterprise', 'Active', now() + interval '30 days');

-- d1 walk-in coupon program, d2 pool program, d3 imported-code program (all at b1).
INSERT INTO public.merchant_coupons (id, business_id, created_by, offer_type, discount_value, initial_quantity, remaining_quantity,
                                     distribution_rule, status, title, expiry_date, validity_days) VALUES
  ('00000000-0000-0000-0000-00000000c0d1', '00000000-0000-0000-0000-00000000c0b1', '00000000-0000-0000-0000-00000000c0a1',
   'percentage', 10, 10, 10, 'VIP_SCAN', 'active', 'Walk-in 10%', now() + interval '30 days', 14),
  ('00000000-0000-0000-0000-00000000c0d2', '00000000-0000-0000-0000-00000000c0b1', '00000000-0000-0000-0000-00000000c0a1',
   'percentage', 15, 10, 10, 'PUBLIC_POOL', 'active', 'Pool 15%', now() + interval '30 days', 14),
  ('00000000-0000-0000-0000-00000000c0d3', '00000000-0000-0000-0000-00000000c0b1', '00000000-0000-0000-0000-00000000c0a1',
   'percentage', 20, 10, 10, 'PUBLIC_POOL', 'active', 'Imported 20%', now() + interval '30 days', 14);
INSERT INTO public.code_inventory (id, program_id, business_id, code, source, status)
VALUES ('00000000-0000-0000-0000-00000000c0e1', '00000000-0000-0000-0000-00000000c0d3', '00000000-0000-0000-0000-00000000c0b1', 'SHOP-IMP-1', 'imported', 'issued');

-- The customer holds u1 (walk-in), u2 (pool), u3 (imported) and u4 (pool, used later with the switch off).
INSERT INTO public.user_coupons (id, campaign_id, user_id, serial_code, source, status, valid_until, code_inventory_id) VALUES
  ('00000000-0000-0000-0000-00000000c0f1', '00000000-0000-0000-0000-00000000c0d1', '00000000-0000-0000-0000-00000000c0c1', 'TAG-C-000001', 'DIRECT', 'ACTIVE', now() + interval '10 days', NULL),
  ('00000000-0000-0000-0000-00000000c0f2', '00000000-0000-0000-0000-00000000c0d2', '00000000-0000-0000-0000-00000000c0c1', 'TAG-C-000002', 'POOL', 'ACTIVE', now() + interval '10 days', NULL),
  ('00000000-0000-0000-0000-00000000c0f3', '00000000-0000-0000-0000-00000000c0d3', '00000000-0000-0000-0000-00000000c0c1', 'SHOP-IMP-1', 'POOL', 'ACTIVE', now() + interval '10 days', '00000000-0000-0000-0000-00000000c0e1'),
  ('00000000-0000-0000-0000-00000000c0f4', '00000000-0000-0000-0000-00000000c0d2', '00000000-0000-0000-0000-00000000c0c1', 'TAG-C-000004', 'POOL', 'ACTIVE', now() + interval '10 days', NULL);

-- ── 1. Who can call what ────────────────────────────────────────────────────
SELECT tests_c.ok(public.coupon_scan_only_enabled(), 'the switch reads on');
SELECT tests_c.ok(has_function_privilege('anon', 'public.coupon_scan_only_enabled()', 'EXECUTE'), 'anyone can read the switch');
SELECT tests_c.ok(NOT has_function_privilege('anon', 'public.redeem_wallet_coupon(uuid, uuid, uuid, boolean, numeric)', 'EXECUTE')
   AND NOT has_function_privilege('authenticated', 'public._pass_scanned_recently(uuid, uuid)', 'EXECUTE'),
  'visitors cannot use coupons and members cannot call the scan helper');

-- ── 2. A copied code alone is not enough ────────────────────────────────────
SELECT tests_c.login('00000000-0000-0000-0000-00000000c0a2');
SELECT public.redeem_coupon('TAG-C-000001', '00000000-0000-0000-0000-00000000c0b1') AS r0 \gset
SELECT tests_c.ok(:'r0'::jsonb ->> 'error_code' = 'needs_pass_scan', 'a Tagdeer code without the owner''s pass scan is refused');
SELECT public.wallet_coupons_for_visit('00000000-0000-0000-0000-00000000c0b1', '00000000-0000-0000-0000-00000000c0c1') AS w0 \gset
SELECT tests_c.ok(:'w0'::jsonb ->> 'error_code' = 'no_recent_scan', 'no coupon list without a fresh scan');

-- An imported code is the merchant's own code and still works by itself.
SELECT public.redeem_coupon('SHOP-IMP-1', '00000000-0000-0000-0000-00000000c0b1') AS ri \gset
SELECT tests_c.ok((:'ri'::jsonb ->> 'success')::boolean, 'an imported code works without a scan');
RESET ROLE;

-- The friend's pass scan does not unlock the customer's coupons.
SELECT tests_c.login('00000000-0000-0000-0000-00000000c0c2');
SELECT public.issue_gader_pass_token('fp-c-f') ->> 'token' AS tokf \gset
RESET ROLE;
SELECT tests_c.login('00000000-0000-0000-0000-00000000c0a2');
SELECT public.scan_gader_pass(:'tokf', '00000000-0000-0000-0000-00000000c0b1') AS sf \gset
SELECT tests_c.ok((:'sf'::jsonb ->> 'success')::boolean, 'cashier scans the friend');
SELECT public.redeem_coupon('TAG-C-000001', '00000000-0000-0000-0000-00000000c0b1') AS r1 \gset
SELECT tests_c.ok(:'r1'::jsonb ->> 'error_code' = 'needs_pass_scan', 'someone else''s pass does not unlock the coupon');
RESET ROLE;

-- ── 3. The owner's scan, then the list ──────────────────────────────────────
SELECT tests_c.login('00000000-0000-0000-0000-00000000c0c1');
SELECT public.issue_gader_pass_token('fp-c-c') ->> 'token' AS tokc \gset
RESET ROLE;
SELECT tests_c.login('00000000-0000-0000-0000-00000000c0a2');
SELECT public.scan_gader_pass(:'tokc', '00000000-0000-0000-0000-00000000c0b1') AS sc \gset
SELECT tests_c.ok((:'sc'::jsonb ->> 'success')::boolean, 'cashier scans the customer');

SELECT public.wallet_coupons_for_visit('00000000-0000-0000-0000-00000000c0b1', '00000000-0000-0000-0000-00000000c0c1') AS w1 \gset
SELECT tests_c.ok((:'w1'::jsonb ->> 'success')::boolean AND jsonb_array_length(:'w1'::jsonb -> 'coupons') = 3,
  'staff see the customer''s 3 active coupons for this business');
SELECT tests_c.ok(NOT (:'w1'::jsonb::text LIKE '%TAG-C-%'), 'the list carries no codes');
RESET ROLE;

-- Another business's owner cannot use them.
SELECT tests_c.login('00000000-0000-0000-0000-00000000c0a3');
SELECT public.redeem_wallet_coupon('00000000-0000-0000-0000-00000000c0b1', '00000000-0000-0000-0000-00000000c0c1',
                                   '00000000-0000-0000-0000-00000000c0f1') AS x1 \gset
SELECT tests_c.ok(NOT (:'x1'::jsonb ->> 'success')::boolean, 'staff of another business cannot use the coupon');
RESET ROLE;

SELECT tests_c.login('00000000-0000-0000-0000-00000000c0a2');
SELECT public.redeem_wallet_coupon('00000000-0000-0000-0000-00000000c0b1', '00000000-0000-0000-0000-00000000c0c2',
                                   '00000000-0000-0000-0000-00000000c0f1') AS x2 \gset
SELECT tests_c.ok(NOT (:'x2'::jsonb ->> 'success')::boolean, 'a coupon cannot be used on someone else''s visit');

SELECT public.redeem_wallet_coupon('00000000-0000-0000-0000-00000000c0b1', '00000000-0000-0000-0000-00000000c0c1',
                                   '00000000-0000-0000-0000-00000000c0f1') AS u1 \gset
SELECT tests_c.ok((:'u1'::jsonb ->> 'success')::boolean, 'cashier uses the walk-in coupon from the list');
SELECT public.redeem_wallet_coupon('00000000-0000-0000-0000-00000000c0b1', '00000000-0000-0000-0000-00000000c0c1',
                                   '00000000-0000-0000-0000-00000000c0f2') AS u2 \gset
SELECT tests_c.ok((:'u2'::jsonb ->> 'success')::boolean AND (:'u2'::jsonb ->> 'points_awarded')::int > 0,
  'a pool coupon used this way still pays its Gader');
SELECT public.redeem_wallet_coupon('00000000-0000-0000-0000-00000000c0b1', '00000000-0000-0000-0000-00000000c0c1',
                                   '00000000-0000-0000-0000-00000000c0f1') AS u3 \gset
SELECT tests_c.ok(NOT (:'u3'::jsonb ->> 'success')::boolean, 'a used coupon cannot be used twice');
RESET ROLE;
SELECT tests_c.ok((SELECT status FROM public.user_coupons WHERE id = '00000000-0000-0000-0000-00000000c0f1') = 'REDEEMED',
  'the coupon is marked used');

-- ── 4. An old scan no longer counts ─────────────────────────────────────────
UPDATE public.business_interactions SET created_at = now() - interval '20 minutes'
 WHERE profile_id = '00000000-0000-0000-0000-00000000c0c1' AND business_id = '00000000-0000-0000-0000-00000000c0b1';
SELECT tests_c.login('00000000-0000-0000-0000-00000000c0a2');
SELECT public.redeem_coupon('TAG-C-000004', '00000000-0000-0000-0000-00000000c0b1') AS r4 \gset
SELECT tests_c.ok(:'r4'::jsonb ->> 'error_code' = 'needs_pass_scan', 'a scan older than 10 minutes does not count');
RESET ROLE;

-- ── 5. The admin switch ──────────────────────────────────────────────────────
UPDATE public.platform_config SET value = 'false'::jsonb WHERE key = 'coupon_redeem_needs_pass';
SELECT tests_c.ok(NOT public.coupon_scan_only_enabled(), 'admins can switch the rule off');
SELECT tests_c.login('00000000-0000-0000-0000-00000000c0a2');
SELECT public.redeem_coupon('TAG-C-000004', '00000000-0000-0000-0000-00000000c0b1') AS r5 \gset
SELECT tests_c.ok((:'r5'::jsonb ->> 'success')::boolean, 'with the rule off, the code works by itself again');
RESET ROLE;

SELECT tests_c.logout();
ROLLBACK;
