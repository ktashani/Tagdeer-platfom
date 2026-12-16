-- Integration tests for 20270107000100_gift_vouchers.sql
-- Run by supabase/tests/replay.sh against a throwaway local database.
-- Everything runs in one transaction that is rolled back at the end.

\set ON_ERROR_STOP 1
BEGIN;

CREATE SCHEMA tests_gv;
GRANT USAGE ON SCHEMA tests_gv TO authenticated, anon, service_role;

CREATE FUNCTION tests_gv.ok(p_cond boolean, p_msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    IF p_cond IS NOT TRUE THEN
        RAISE EXCEPTION 'ASSERTION FAILED: %', p_msg;
    END IF;
    RAISE NOTICE 'ok - %', p_msg;
END $$;

CREATE FUNCTION tests_gv.login(p_uid uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    PERFORM set_config('request.jwt.claim.sub', p_uid::text, true);
    PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
    PERFORM set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
    PERFORM set_config('role', 'authenticated', true);
END $$;

-- Returns the error text of a statement, or NULL when it worked.
CREATE FUNCTION tests_gv.err(p_sql text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
    EXECUTE p_sql;
    RETURN NULL;
EXCEPTION WHEN OTHERS THEN
    RETURN SQLERRM;
END $$;

GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA tests_gv TO authenticated, anon, service_role;

INSERT INTO public.platform_config (key, value) VALUES ('coupon_redeem_needs_pass', 'true'::jsonb)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;

-- ── Fixtures ─────────────────────────────────────────────────────────────────
-- o owner (Free plan) of b1, k cashier there, c customer.
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-00000000a7a1', 'gvowner@t.test'),
  ('00000000-0000-0000-0000-00000000a7a2', 'gvcashier@t.test'),
  ('00000000-0000-0000-0000-00000000a7c1', 'gvcustomer@t.test');
DELETE FROM public.profiles WHERE id IN ('00000000-0000-0000-0000-00000000a7a1', '00000000-0000-0000-0000-00000000a7a2',
                                          '00000000-0000-0000-0000-00000000a7c1');

INSERT INTO public.profiles (id, full_name, role, phone_verified, gader_points, phone, status) VALUES
  ('00000000-0000-0000-0000-00000000a7a1', 'GV Owner', 'merchant', true, 0, '+218910071001', 'Active'),
  ('00000000-0000-0000-0000-00000000a7a2', 'GV Cashier', 'user', true, 0, '+218910071002', 'Active'),
  ('00000000-0000-0000-0000-00000000a7c1', 'GV Customer', 'user', true, 0, '+218910071003', 'Active')
ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, phone_verified = EXCLUDED.phone_verified,
    gader_points = EXCLUDED.gader_points, phone = EXCLUDED.phone, status = 'Active';

INSERT INTO public.businesses (id, name, region, category, claimed_by) VALUES
  ('00000000-0000-0000-0000-00000000a7b1', 'GV Cafe', 'Tripoli', 'Cafe', '00000000-0000-0000-0000-00000000a7a1');
INSERT INTO public.business_team_members (business_id, profile_id)
VALUES ('00000000-0000-0000-0000-00000000a7b1', '00000000-0000-0000-0000-00000000a7a2');

-- ── 1. What a gift voucher may be ───────────────────────────────────────────
-- d1: a 50 LYD walk-in voucher; d2: a 30 LYD pool voucher (both on the Free plan).
SELECT tests_gv.login('00000000-0000-0000-0000-00000000a7a1');
INSERT INTO public.merchant_coupons (id, business_id, created_by, offer_type, discount_value, initial_quantity, remaining_quantity,
                                     distribution_rule, status, title, expiry_date, validity_days, mechanic, rules) VALUES
  ('00000000-0000-0000-0000-00000000a7d1', '00000000-0000-0000-0000-00000000a7b1', '00000000-0000-0000-0000-00000000a7a1',
   'fixed', 50, 10, 10, 'VIP_SCAN', 'active', 'Gift 50', now() + interval '90 days', 60, 'coupon', '{"gift_voucher": true}'),
  ('00000000-0000-0000-0000-00000000a7d2', '00000000-0000-0000-0000-00000000a7b1', '00000000-0000-0000-0000-00000000a7a1',
   'fixed', 30, 10, 10, 'PUBLIC_POOL', 'active', 'Gift 30', now() + interval '90 days', 60, 'coupon', '{"gift_voucher": true}');
SELECT tests_gv.ok(true, 'a business on the Free plan can create walk-in and pool gift vouchers');
RESET ROLE;

SELECT tests_gv.ok(tests_gv.err($q$
  INSERT INTO public.merchant_coupons (business_id, created_by, offer_type, discount_value, initial_quantity, remaining_quantity,
       distribution_rule, status, title, expiry_date, validity_days, mechanic, rules)
  VALUES ('00000000-0000-0000-0000-00000000a7b1', '00000000-0000-0000-0000-00000000a7a1', 'percentage', 20, 5, 5,
       'VIP_SCAN', 'paused', 'Bad', now() + interval '30 days', 60, 'coupon', '{"gift_voucher": true}')$q$)
  LIKE '%merchant_coupons_gift_voucher_check%', 'a gift voucher must have a fixed LYD value');
SELECT tests_gv.ok(tests_gv.err($q$
  INSERT INTO public.merchant_coupons (business_id, created_by, offer_type, discount_value, initial_quantity, remaining_quantity,
       distribution_rule, status, title, expiry_date, validity_days, mechanic, rules)
  VALUES ('00000000-0000-0000-0000-00000000a7b1', '00000000-0000-0000-0000-00000000a7a1', 'fixed', 5000, 5, 5,
       'VIP_SCAN', 'paused', 'Bad', now() + interval '30 days', 60, 'coupon', '{"gift_voucher": true}')$q$)
  LIKE '%merchant_coupons_gift_voucher_check%', 'a gift voucher is worth at most 1000 LYD');
SELECT tests_gv.ok(tests_gv.err($q$
  INSERT INTO public.merchant_coupons (business_id, created_by, offer_type, discount_value, initial_quantity, remaining_quantity,
       distribution_rule, status, title, expiry_date, validity_days, mechanic, rules)
  VALUES ('00000000-0000-0000-0000-00000000a7b1', '00000000-0000-0000-0000-00000000a7a1', 'fixed', 20, 5, 5,
       'VIP_SCAN', 'paused', 'Bad', now() + interval '30 days', 60, 'coupon', '{"gift_voucher": "yes"}')$q$)
  LIKE '%merchant_coupons_gift_voucher_check%', 'the gift voucher mark must be yes or no');
-- Imported-code programs need codes at insert time, so read the rule itself.
SELECT tests_gv.ok((SELECT pg_get_constraintdef(oid) FROM pg_constraint
                     WHERE conname = 'merchant_coupons_gift_voucher_check') LIKE '%merchant_import%',
  'imported codes cannot be gift vouchers');

-- ── 2. Who can call what ────────────────────────────────────────────────────
SELECT tests_gv.ok(NOT has_function_privilege('anon', 'public.redeem_coupon(text, uuid, boolean, numeric)', 'EXECUTE')
   AND has_function_privilege('authenticated', 'public.redeem_coupon(text, uuid, boolean, numeric)', 'EXECUTE')
   AND NOT has_function_privilege('anon', 'public.redeem_wallet_coupon(uuid, uuid, uuid, boolean, numeric)', 'EXECUTE'),
  'visitors cannot use vouchers; signed-in staff can');
SELECT tests_gv.ok(
    (SELECT array_agg(pronargs) FROM pg_proc WHERE proname = 'redeem_coupon' AND pronamespace = 'public'::regnamespace) = ARRAY[4::smallint]
    AND (SELECT array_agg(pronargs) FROM pg_proc WHERE proname = 'redeem_wallet_coupon' AND pronamespace = 'public'::regnamespace) = ARRAY[5::smallint],
  'the old signatures are gone, so plain calls are not ambiguous');

-- ── 3. At the till ───────────────────────────────────────────────────────────
-- The customer's pass is scanned, then the cashier grants the walk-in voucher.
SELECT tests_gv.login('00000000-0000-0000-0000-00000000a7c1');
SELECT public.issue_gader_pass_token('fp-gv-c') ->> 'token' AS tokc \gset
RESET ROLE;
SELECT tests_gv.login('00000000-0000-0000-0000-00000000a7a2');
SELECT public.scan_gader_pass(:'tokc', '00000000-0000-0000-0000-00000000a7b1') AS sc \gset
SELECT tests_gv.ok((:'sc'::jsonb ->> 'success')::boolean, 'cashier scans the customer');
SELECT public.grant_direct_coupon('00000000-0000-0000-0000-00000000a7d1', '00000000-0000-0000-0000-00000000a7c1',
                                  '00000000-0000-0000-0000-00000000a7a2') AS g1 \gset
SELECT tests_gv.ok((:'g1'::jsonb ->> 'success')::boolean, 'the cashier gives the walk-in gift voucher');
RESET ROLE;

-- And the customer holds a 30 LYD pool voucher too (as the pool would issue it).
INSERT INTO public.user_coupons (id, campaign_id, user_id, serial_code, source, status, valid_until) VALUES
  ('00000000-0000-0000-0000-00000000a7f2', '00000000-0000-0000-0000-00000000a7d2', '00000000-0000-0000-0000-00000000a7c1',
   'TAG-GV-000002', 'POOL', 'ACTIVE', now() + interval '60 days');

SELECT id AS u1 FROM public.user_coupons
 WHERE campaign_id = '00000000-0000-0000-0000-00000000a7d1' AND user_id = '00000000-0000-0000-0000-00000000a7c1' \gset

SELECT tests_gv.login('00000000-0000-0000-0000-00000000a7a2');
SELECT public.wallet_coupons_for_visit('00000000-0000-0000-0000-00000000a7b1', '00000000-0000-0000-0000-00000000a7c1') AS w1 \gset
SELECT tests_gv.ok(jsonb_array_length(:'w1'::jsonb -> 'coupons') = 2
   AND (SELECT bool_and((c -> 'rules' ->> 'gift_voucher')::boolean) FROM jsonb_array_elements(:'w1'::jsonb -> 'coupons') c),
  'both vouchers show in the scanner list, marked as gift vouchers');

-- No bill, no use.
SELECT public.redeem_wallet_coupon('00000000-0000-0000-0000-00000000a7b1', '00000000-0000-0000-0000-00000000a7c1', :'u1') AS r0 \gset
SELECT tests_gv.ok(:'r0'::jsonb ->> 'error_code' = 'bill_amount_required', 'staff must enter the bill');
SELECT public.redeem_wallet_coupon('00000000-0000-0000-0000-00000000a7b1', '00000000-0000-0000-0000-00000000a7c1', :'u1', false, 0) AS r0b \gset
SELECT tests_gv.ok(:'r0b'::jsonb ->> 'error_code' = 'bill_amount_required', 'a zero bill is refused');
RESET ROLE;
SELECT tests_gv.ok((SELECT status FROM public.user_coupons WHERE id = :'u1') = 'ACTIVE', 'the voucher is still unused');
SELECT tests_gv.login('00000000-0000-0000-0000-00000000a7a2');

-- A 35 LYD bill on a 50 LYD voucher: 35 used, 15 lost, no Gader (walk-in).
SELECT public.redeem_wallet_coupon('00000000-0000-0000-0000-00000000a7b1', '00000000-0000-0000-0000-00000000a7c1', :'u1', false, 35) AS r1 \gset
SELECT tests_gv.ok((:'r1'::jsonb ->> 'success')::boolean
   AND (:'r1'::jsonb ->> 'value_used')::numeric = 35
   AND (:'r1'::jsonb ->> 'value_unused')::numeric = 15
   AND (:'r1'::jsonb ->> 'points_awarded')::int = 0,
  'a 35 LYD bill uses 35 of 50 and the rest is lost, with no Gader');
SELECT public.redeem_wallet_coupon('00000000-0000-0000-0000-00000000a7b1', '00000000-0000-0000-0000-00000000a7c1', :'u1', false, 15) AS r2 \gset
SELECT tests_gv.ok(NOT (:'r2'::jsonb ->> 'success')::boolean, 'the rest cannot be used on a second visit');

-- An 80 LYD bill on the 30 LYD pool voucher: 30 used, the customer pays 50; pool pays Gader.
SELECT public.redeem_coupon('TAG-GV-000002', '00000000-0000-0000-0000-00000000a7b1', false, 80) AS r3 \gset
SELECT tests_gv.ok((:'r3'::jsonb ->> 'success')::boolean
   AND (:'r3'::jsonb ->> 'value_used')::numeric = 30
   AND (:'r3'::jsonb ->> 'value_unused')::numeric = 0
   AND (:'r3'::jsonb ->> 'points_awarded')::int > 0,
  'an 80 LYD bill uses the full 30, and a pool voucher still pays its Gader');
RESET ROLE;

-- The record keeps the bill and the split.
SELECT tests_gv.ok((SELECT (metadata ->> 'bill_amount')::numeric = 35 AND (metadata ->> 'value_unused')::numeric = 15
                      AND (metadata ->> 'gift_voucher')::boolean
                      FROM public.redemption_events
                     WHERE entitlement_id = :'u1'),
  'the redemption record keeps the bill, the part used and the part lost');

-- ── 4. Ordinary coupons are unchanged ────────────────────────────────────────
-- (The Free plan has one walk-in slot, so the voucher program is paused first.)
UPDATE public.merchant_coupons SET status = 'paused' WHERE id = '00000000-0000-0000-0000-00000000a7d1';
INSERT INTO public.merchant_coupons (id, business_id, created_by, offer_type, discount_value, initial_quantity, remaining_quantity,
                                     distribution_rule, status, title, expiry_date, validity_days)
VALUES ('00000000-0000-0000-0000-00000000a7d3', '00000000-0000-0000-0000-00000000a7b1', '00000000-0000-0000-0000-00000000a7a1',
        'fixed', 10, 5, 5, 'VIP_SCAN', 'active', '10 off', now() + interval '30 days', 14);
INSERT INTO public.user_coupons (id, campaign_id, user_id, serial_code, source, status, valid_until) VALUES
  ('00000000-0000-0000-0000-00000000a7f3', '00000000-0000-0000-0000-00000000a7d3', '00000000-0000-0000-0000-00000000a7c1',
   'TAG-GV-000003', 'DIRECT', 'ACTIVE', now() + interval '10 days');
SELECT tests_gv.login('00000000-0000-0000-0000-00000000a7a2');
SELECT public.redeem_coupon('TAG-GV-000003', '00000000-0000-0000-0000-00000000a7b1') AS r4 \gset
SELECT tests_gv.ok((:'r4'::jsonb ->> 'success')::boolean AND NOT (:'r4'::jsonb ->> 'gift_voucher')::boolean,
  'an ordinary 10 LYD coupon needs no bill');
RESET ROLE;

ROLLBACK;
