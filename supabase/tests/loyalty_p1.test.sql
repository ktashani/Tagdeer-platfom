-- Integration tests for 20261214000100_loyalty_p1_program_model.sql
-- Run by supabase/tests/replay.sh against a throwaway local database.
-- Everything runs in one transaction that is rolled back at the end.

\set ON_ERROR_STOP 1
BEGIN;

CREATE SCHEMA tests_p1;
GRANT USAGE ON SCHEMA tests_p1 TO authenticated, anon, service_role;

CREATE FUNCTION tests_p1.ok(p_cond boolean, p_msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    IF p_cond IS NOT TRUE THEN
        RAISE EXCEPTION 'ASSERTION FAILED: %', p_msg;
    END IF;
    RAISE NOTICE 'ok - %', p_msg;
END $$;

CREATE FUNCTION tests_p1.login(p_uid uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    PERFORM set_config('request.jwt.claim.sub', p_uid::text, true);
    PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
    PERFORM set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
    PERFORM set_config('role', 'authenticated', true);
END $$;

CREATE FUNCTION tests_p1.as_service() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    PERFORM set_config('request.jwt.claim.sub', '', true);
    PERFORM set_config('request.jwt.claim.role', 'service_role', true);
    PERFORM set_config('request.jwt.claims', '{"role":"service_role"}', true);
END $$;

GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA tests_p1 TO authenticated, anon, service_role;

-- C (20270106000100) needs a recent Gader Pass scan to use a coupon by its code; this file tests the rest of redemption.
INSERT INTO public.platform_config (key, value) VALUES ('coupon_redeem_needs_pass', 'false'::jsonb)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;

-- ── Fixtures: Pro owner, a customer, a stranger merchant ─────────────────────
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-0000000001a1', 'p1owner@t.test'),
  ('00000000-0000-0000-0000-0000000001c1', 'p1cust@t.test'),
  ('00000000-0000-0000-0000-0000000001c3', 'p1stranger@t.test');
-- on_auth_user_created already made default profiles; the fixtures below define their own.
DELETE FROM public.profiles WHERE id IN (SELECT id FROM auth.users WHERE email LIKE '%@t.test');

INSERT INTO public.profiles (id, full_name, role, phone_verified, gader_points, phone, status) VALUES
  ('00000000-0000-0000-0000-0000000001a1', 'P1 Owner', 'merchant', true, 0, '+218910001001', 'Active'),
  ('00000000-0000-0000-0000-0000000001c1', 'P1 Customer', 'user', true, 300, '+218910001002', 'Active'),
  ('00000000-0000-0000-0000-0000000001c3', 'P1 Stranger', 'merchant', true, 0, '+218910001003', 'Active')
ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, phone_verified = true, phone = EXCLUDED.phone, status = 'Active';

INSERT INTO public.businesses (id, name, region, category, claimed_by) VALUES
  ('00000000-0000-0000-0000-0000000001b1', 'P1 Cafe', 'Tripoli', 'Cafe', '00000000-0000-0000-0000-0000000001a1'),
  ('00000000-0000-0000-0000-0000000001b2', 'P1 Other', 'Tripoli', 'Cafe', '00000000-0000-0000-0000-0000000001c3');

INSERT INTO public.subscriptions (profile_id, business_id, tier, status, expires_at)
VALUES ('00000000-0000-0000-0000-0000000001a1', '00000000-0000-0000-0000-0000000001b1', 'Pro', 'Active', now() + interval '30 days');

-- ── 1. Programs: channel derived from the old rule, mechanic defaults ─────────
SELECT tests_p1.as_service();
INSERT INTO public.merchant_coupons (id, business_id, created_by, offer_type, discount_value, initial_quantity, remaining_quantity, distribution_rule, status, title, validity_days) VALUES
  ('00000000-0000-0000-0000-0000000001d1', '00000000-0000-0000-0000-0000000001b1', '00000000-0000-0000-0000-0000000001a1', 'percentage', 10, 10, 10, 'VIP_SCAN', 'active', 'P1 walk-in', 7),
  ('00000000-0000-0000-0000-0000000001d2', '00000000-0000-0000-0000-0000000001b1', '00000000-0000-0000-0000-0000000001a1', 'fixed', 5, 10, 10, 'RESOLUTION_ONLY', 'active', 'P1 sorry', 21);

SELECT tests_p1.ok((SELECT channel FROM public.merchant_coupons WHERE id = '00000000-0000-0000-0000-0000000001d1') = 'walk_in', 'VIP_SCAN maps to channel walk_in');
SELECT tests_p1.ok((SELECT channel FROM public.merchant_coupons WHERE id = '00000000-0000-0000-0000-0000000001d2') = 'apology', 'RESOLUTION_ONLY maps to channel apology');
SELECT tests_p1.ok((SELECT mechanic = 'coupon' AND rules = '{}'::jsonb FROM public.merchant_coupons WHERE id = '00000000-0000-0000-0000-0000000001d1'),
  'mechanic defaults to coupon, rules to {}');

DO $$ BEGIN
  UPDATE public.merchant_coupons SET mechanic = 'points_ledger' WHERE id = '00000000-0000-0000-0000-0000000001d1';
  RAISE EXCEPTION 'ASSERTION FAILED: unknown mechanic accepted';
EXCEPTION WHEN check_violation THEN RAISE NOTICE 'ok - unknown mechanics are refused (P4 added the built ones)';
END $$;

-- ── 2. Imported codes go to the inventory, never stay in the public column ────
SELECT tests_p1.login('00000000-0000-0000-0000-0000000001a1');
INSERT INTO public.merchant_coupons (id, business_id, created_by, offer_type, discount_value, initial_quantity, remaining_quantity,
                                     distribution_rule, status, title, validity_days, source, imported_codes)
VALUES ('00000000-0000-0000-0000-0000000001d3', '00000000-0000-0000-0000-0000000001b1', '00000000-0000-0000-0000-0000000001a1',
        'percentage', 15, 5, 5, 'PUBLIC_POOL', 'active', 'P1 imported pool', 10, 'merchant_import',
        '["POS-A1", "POS-A2", " POS-A1 ", "", "POS-A3"]'::jsonb);
RESET ROLE;

SELECT tests_p1.ok((SELECT channel = 'pool' AND imported_codes = '[]'::jsonb FROM public.merchant_coupons WHERE id = '00000000-0000-0000-0000-0000000001d3'),
  'merchant insert keeps codes out of merchant_coupons.imported_codes');
SELECT tests_p1.ok((SELECT string_agg(code, ',' ORDER BY seq) FROM public.code_inventory WHERE program_id = '00000000-0000-0000-0000-0000000001d3') = 'POS-A1,POS-A2,POS-A3',
  'inventory holds each code once, trimmed, in upload order');
SELECT tests_p1.ok((SELECT bool_and(status = 'available' AND business_id = '00000000-0000-0000-0000-0000000001b1')
                    FROM public.code_inventory WHERE program_id = '00000000-0000-0000-0000-0000000001d3'),
  'new codes are available and tagged with the business');

-- Who can see the codes
SELECT tests_p1.login('00000000-0000-0000-0000-0000000001a1');
SELECT tests_p1.ok((SELECT count(*) FROM public.code_inventory) = 3, 'owner sees their 3 codes');
RESET ROLE;
SELECT tests_p1.login('00000000-0000-0000-0000-0000000001c3');
SELECT tests_p1.ok((SELECT count(*) FROM public.code_inventory WHERE program_id = '00000000-0000-0000-0000-0000000001d3') = 0,
  'another merchant sees none of them');
RESET ROLE;
SELECT tests_p1.login('00000000-0000-0000-0000-0000000001c1');
SELECT tests_p1.ok((SELECT count(*) FROM public.code_inventory WHERE program_id = '00000000-0000-0000-0000-0000000001d3') = 0,
  'customers see none of them');
DO $$ BEGIN
  INSERT INTO public.code_inventory (program_id, business_id, code) VALUES ('00000000-0000-0000-0000-0000000001d3', '00000000-0000-0000-0000-0000000001b1', 'FAKE');
  RAISE EXCEPTION 'ASSERTION FAILED: user inserted a code';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'ok - users cannot write code inventory';
END $$;
RESET ROLE;
SET LOCAL ROLE anon;
SELECT tests_p1.ok((SELECT bool_and(imported_codes = '[]'::jsonb) FROM public.merchant_coupons WHERE status = 'active'),
  'the public can no longer read imported codes from active campaigns');
SELECT tests_p1.ok((SELECT count(*) FROM public.loyalty_programs WHERE id = '00000000-0000-0000-0000-0000000001d3' AND code_source = 'imported') = 1,
  'loyalty_programs view exposes active programs with their code source');
RESET ROLE;

-- ── 3. Issuing draws imported codes from the inventory in order ───────────────
SELECT tests_p1.as_service();
SELECT public._issue_coupon_from_campaign('00000000-0000-0000-0000-0000000001d3', '00000000-0000-0000-0000-0000000001c1', 'POOL', 'vote', NULL, NULL, 1.0) ->> 'serial' AS s1 \gset
SELECT public._issue_coupon_from_campaign('00000000-0000-0000-0000-0000000001d3', '00000000-0000-0000-0000-0000000001c3', 'POOL', 'vote', NULL, NULL, 1.0) ->> 'serial' AS s2 \gset
SELECT tests_p1.ok(:'s1' = 'POS-A1' AND :'s2' = 'POS-A2', 'codes are issued first-in, first-out');
SELECT tests_p1.ok((SELECT ci.status = 'issued' AND ci.entitlement_id = uc.id AND uc.code_inventory_id = ci.id
                    FROM public.code_inventory ci JOIN public.user_coupons uc ON uc.serial_code = ci.code
                    WHERE ci.code = 'POS-A1' AND ci.program_id = '00000000-0000-0000-0000-0000000001d3'),
  'issued code is linked both ways to the wallet coupon');
SELECT tests_p1.ok((SELECT round(extract(epoch FROM valid_until - created_at) / 86400) = 10 FROM public.user_coupons WHERE serial_code = 'POS-A1'),
  'validity still comes from the program (10 days)');

-- ── 4. Redemption writes exactly one event and strikes the code ───────────────
SELECT tests_p1.login('00000000-0000-0000-0000-0000000001a1');
SELECT public.redeem_coupon('POS-A1', '00000000-0000-0000-0000-0000000001a1') AS r1 \gset
SELECT public.redeem_coupon('POS-A1', '00000000-0000-0000-0000-0000000001a1') AS r2 \gset
RESET ROLE;
SELECT tests_p1.ok((:'r1'::jsonb ->> 'success')::boolean AND NOT (:'r2'::jsonb ->> 'success')::boolean, 'redeem works once, second try refused');
SELECT tests_p1.ok((SELECT count(*) FROM public.redemption_events re JOIN public.user_coupons uc ON uc.id = re.entitlement_id WHERE uc.serial_code = 'POS-A1') = 1,
  'exactly one redemption event');
SELECT tests_p1.ok((SELECT re.channel = 'pool' AND re.source = 'tagdeer_scan' AND re.gader_awarded = 15
                           AND re.attested_by = '00000000-0000-0000-0000-0000000001a1' AND re.business_id = '00000000-0000-0000-0000-0000000001b1'
                    FROM public.redemption_events re JOIN public.user_coupons uc ON uc.id = re.entitlement_id WHERE uc.serial_code = 'POS-A1'),
  'pool redemption event: scanner, business, 15 Gader (hot coupon)');
SELECT tests_p1.ok((SELECT status = 'struck' AND struck_source = 'tagdeer_scan' AND struck_at IS NOT NULL FROM public.code_inventory WHERE code = 'POS-A1'),
  'redeemed code is struck in the inventory');

-- Walk-in redemption records 0 Gader (D-06)
SELECT tests_p1.as_service();
SELECT public._issue_coupon_from_campaign('00000000-0000-0000-0000-0000000001d1', '00000000-0000-0000-0000-0000000001c1', 'DIRECT', 'merchant_direct', NULL, NULL, 1.0) ->> 'serial' AS sw \gset
SELECT tests_p1.login('00000000-0000-0000-0000-0000000001a1');
SELECT public.redeem_coupon(:'sw', '00000000-0000-0000-0000-0000000001a1') AS rw \gset
RESET ROLE;
SELECT tests_p1.ok((SELECT re.channel = 'walk_in' AND re.gader_awarded = 0 FROM public.redemption_events re JOIN public.user_coupons uc ON uc.id = re.entitlement_id WHERE uc.serial_code = :'sw'),
  'walk-in redemption event records 0 Gader');
SELECT tests_p1.ok((SELECT code_inventory_id IS NULL FROM public.user_coupons WHERE serial_code = :'sw'),
  'Tagdeer-generated codes have no inventory row');

-- Events are append-only
DO $$ BEGIN
  UPDATE public.redemption_events SET gader_awarded = 999;
  RAISE EXCEPTION 'ASSERTION FAILED: redemption event edited';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'ok - redemption events cannot be edited';
END $$;

-- Who can read events
SELECT tests_p1.login('00000000-0000-0000-0000-0000000001c1');
SELECT tests_p1.ok((SELECT count(*) FROM public.redemption_events) = 2, 'customer sees their own 2 redemptions');
SELECT tests_p1.ok((SELECT count(*) FROM public.entitlements WHERE channel IN ('pool', 'walk_in')) = 2
                   AND (SELECT anchor_type FROM public.entitlements WHERE code = 'POS-A1') = 'pool_meter',
  'entitlements view shows the customer''s wallet with channel and anchor');
RESET ROLE;
SELECT tests_p1.login('00000000-0000-0000-0000-0000000001c3');
SELECT tests_p1.ok((SELECT count(*) FROM public.redemption_events WHERE business_id = '00000000-0000-0000-0000-0000000001b1') = 0,
  'another merchant sees none of this business''s redemptions');
RESET ROLE;

-- ── 5. Void releases nothing but marks the code void ─────────────────────────
UPDATE public.user_coupons SET status = 'VOID', void_reason = 'test', voided_at = now() WHERE serial_code = 'POS-A2';
SELECT tests_p1.ok((SELECT status = 'void' FROM public.code_inventory WHERE code = 'POS-A2'), 'voided coupon voids its code');

-- ── 6. Out of imported codes: P5 stops instead of making a Tagdeer code ───────
SELECT tests_p1.as_service();
SELECT public._issue_coupon_from_campaign('00000000-0000-0000-0000-0000000001d3', '00000000-0000-0000-0000-0000000001c1', 'POOL', 'vote', NULL, NULL, 1.0) ->> 'serial' AS s3 \gset
SELECT public._issue_coupon_from_campaign('00000000-0000-0000-0000-0000000001d3', '00000000-0000-0000-0000-0000000001c3', 'POOL', 'vote', NULL, NULL, 1.0) AS r4 \gset
SELECT tests_p1.ok(:'s3' = 'POS-A3' AND (:'r4'::jsonb ->> 'success') = 'false', 'after the last code, issuing stops (P5)');
SELECT tests_p1.ok((SELECT remaining_quantity = 0 AND initial_quantity = 3 AND claimed_count = 3 AND status = 'exhausted'
                    FROM public.merchant_coupons WHERE id = '00000000-0000-0000-0000-0000000001d3'),
  'program stock follows the codes and the program is exhausted');

-- ── 7. Merchant adds codes later: stocked, column stays empty ────────────────
SELECT tests_p1.login('00000000-0000-0000-0000-0000000001a1');
UPDATE public.merchant_coupons SET imported_codes = '["POS-B1"]'::jsonb WHERE id = '00000000-0000-0000-0000-0000000001d3';
RESET ROLE;
SELECT tests_p1.ok((SELECT imported_codes = '[]'::jsonb FROM public.merchant_coupons WHERE id = '00000000-0000-0000-0000-0000000001d3')
                   AND EXISTS (SELECT 1 FROM public.code_inventory WHERE code = 'POS-B1' AND status = 'available'),
  'codes added on update are stocked too');

-- ── 8. Trigger and helper functions are not callable over the API ─────────────
SELECT tests_p1.ok(NOT has_function_privilege('authenticated', 'public.stock_imported_codes()', 'EXECUTE')
                   AND NOT has_function_privilege('authenticated', 'public.record_entitlement_status_change()', 'EXECUTE')
                   AND NOT has_function_privilege('anon', 'public._issue_coupon_from_campaign(uuid,uuid,text,text,uuid,integer,numeric)', 'EXECUTE'),
  'P1 trigger functions are not API-callable');

-- ── 9. Pro → Free downgrade: running campaigns keep issuing; merchant edits are judged ──
SELECT tests_p1.as_service();
INSERT INTO public.merchant_coupons (id, business_id, created_by, offer_type, discount_value, initial_quantity, remaining_quantity, distribution_rule, status, title, target_tier) VALUES
  ('00000000-0000-0000-0000-0000000001d4', '00000000-0000-0000-0000-0000000001b1', '00000000-0000-0000-0000-0000000001a1', 'percentage', 10, 60, 60, 'PUBLIC_POOL', 'active', 'Big Pro pool', 'GOLD_ONLY');
UPDATE public.merchant_coupons SET status = 'paused' WHERE id = '00000000-0000-0000-0000-0000000001d3';
-- Admin suspension (unlike expiry) leaves campaigns active, so the plan falls to Free.
UPDATE public.subscriptions SET status = 'Suspended' WHERE business_id = '00000000-0000-0000-0000-0000000001b1';

-- The issue path runs with the voter's authenticated context (as inside submit_vote).
SELECT set_config('request.jwt.claim.role', 'authenticated', true),
       set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000001c1","role":"authenticated"}', true),
       set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000001c1', true);
SELECT tests_p1.ok((public._issue_coupon_from_campaign('00000000-0000-0000-0000-0000000001d4', '00000000-0000-0000-0000-0000000001c1', 'POOL', 'vote', NULL, NULL, 1.0) ->> 'success')::boolean,
  'after a suspension to Free, a running 60-coupon Gold campaign still issues (votes no longer fail)');

SELECT tests_p1.login('00000000-0000-0000-0000-0000000001a1');
DO $$ BEGIN
  UPDATE public.merchant_coupons SET initial_quantity = 80, remaining_quantity = 79 WHERE id = '00000000-0000-0000-0000-0000000001d4';
  RAISE EXCEPTION 'ASSERTION FAILED: Free merchant raised quantity above 25';
EXCEPTION WHEN raise_exception THEN
  IF SQLERRM LIKE 'ASSERTION FAILED%' THEN RAISE; END IF;
  RAISE NOTICE 'ok - Free merchant still cannot raise a campaign above 25 coupons';
END $$;
UPDATE public.merchant_coupons SET status = 'paused' WHERE id = '00000000-0000-0000-0000-0000000001d4';
DO $$ BEGIN
  UPDATE public.merchant_coupons SET status = 'active' WHERE id = '00000000-0000-0000-0000-0000000001d4';
  RAISE EXCEPTION 'ASSERTION FAILED: oversized campaign re-activated on Free';
EXCEPTION WHEN raise_exception THEN
  IF SQLERRM LIKE 'ASSERTION FAILED%' THEN RAISE; END IF;
  RAISE NOTICE 'ok - re-activating an oversized campaign on Free is refused';
END $$;
UPDATE public.merchant_coupons SET title = 'renamed' WHERE id = '00000000-0000-0000-0000-0000000001d1';
SELECT tests_p1.ok((SELECT title = 'renamed' FROM public.merchant_coupons WHERE id = '00000000-0000-0000-0000-0000000001d1'),
  'ordinary edits to an active campaign still work');
RESET ROLE;

ROLLBACK;
