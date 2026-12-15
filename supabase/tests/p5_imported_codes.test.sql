-- Integration tests for 20261221000100_p5_imported_codes.sql
-- Run by supabase/tests/replay.sh against a throwaway local database.
-- Everything runs in one transaction that is rolled back at the end.

\set ON_ERROR_STOP 1
BEGIN;

CREATE SCHEMA tests_p5;
GRANT USAGE ON SCHEMA tests_p5 TO authenticated, anon, service_role;

CREATE FUNCTION tests_p5.ok(p_cond boolean, p_msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    IF p_cond IS NOT TRUE THEN
        RAISE EXCEPTION 'ASSERTION FAILED: %', p_msg;
    END IF;
    RAISE NOTICE 'ok - %', p_msg;
END $$;

CREATE FUNCTION tests_p5.login(p_uid uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    PERFORM set_config('request.jwt.claim.sub', p_uid::text, true);
    PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
    PERFORM set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
    PERFORM set_config('role', 'authenticated', true);
END $$;

CREATE FUNCTION tests_p5.as_service() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    PERFORM set_config('request.jwt.claim.sub', '', true);
    PERFORM set_config('request.jwt.claim.role', 'service_role', true);
    PERFORM set_config('request.jwt.claims', '{"role":"service_role"}', true);
END $$;

CREATE FUNCTION tests_p5.issue(p_program uuid) RETURNS jsonb LANGUAGE sql AS $$
    SELECT public._issue_coupon_from_campaign(p_program, '00000000-0000-0000-0000-0000000005c1', 'POOL', 'vote', NULL, NULL, 1.0);
$$;

GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA tests_p5 TO authenticated, anon, service_role;

-- ── Fixtures: Pro owner, Free owner, a customer ──────────────────────────────
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-0000000005a1', 'p5pro@t.test'),
  ('00000000-0000-0000-0000-0000000005a2', 'p5free@t.test'),
  ('00000000-0000-0000-0000-0000000005c1', 'p5cust@t.test');
DELETE FROM public.profiles WHERE id IN (SELECT id FROM auth.users WHERE email LIKE 'p5%@t.test');

INSERT INTO public.profiles (id, full_name, role, phone_verified, gader_points, phone, status) VALUES
  ('00000000-0000-0000-0000-0000000005a1', 'P5 Pro', 'merchant', true, 0, '+218910005001', 'Active'),
  ('00000000-0000-0000-0000-0000000005a2', 'P5 Free', 'merchant', true, 0, '+218910005002', 'Active'),
  ('00000000-0000-0000-0000-0000000005c1', 'P5 Customer', 'user', true, 300, '+218910005003', 'Active')
ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, phone_verified = true, phone = EXCLUDED.phone, status = 'Active';

INSERT INTO public.businesses (id, name, region, category, claimed_by) VALUES
  ('00000000-0000-0000-0000-0000000005b1', 'P5 Shop', 'Tripoli', 'Cafe', '00000000-0000-0000-0000-0000000005a1'),
  ('00000000-0000-0000-0000-0000000005b2', 'P5 Free Shop', 'Tripoli', 'Cafe', '00000000-0000-0000-0000-0000000005a2');

INSERT INTO public.subscriptions (profile_id, business_id, tier, status, expires_at)
VALUES ('00000000-0000-0000-0000-0000000005a1', '00000000-0000-0000-0000-0000000005b1', 'Pro', 'Active', now() + interval '30 days');

-- Small low-stock mark for the test: 10 %, at least 2.
UPDATE public.platform_config SET value = '{"percent": 10, "min": 2}'::jsonb WHERE key = 'imported_codes_low_stock';

-- A code the Free shop already gave out (as a Tagdeer coupon) is "already in use".
SELECT tests_p5.as_service();
INSERT INTO public.merchant_coupons (id, business_id, created_by, offer_type, discount_value, initial_quantity, remaining_quantity,
                                     distribution_rule, status, title)
VALUES ('00000000-0000-0000-0000-0000000005d9', '00000000-0000-0000-0000-0000000005b2', '00000000-0000-0000-0000-0000000005a2',
        'percentage', 5, 5, 5, 'PUBLIC_POOL', 'active', 'P5 free pool');
INSERT INTO public.user_coupons (campaign_id, user_id, serial_code, source, status, valid_until)
VALUES ('00000000-0000-0000-0000-0000000005d9', '00000000-0000-0000-0000-0000000005c1', 'TAKEN-1', 'POOL', 'ACTIVE', now() + interval '5 days');

-- ── 1. Free plan cannot start an imported campaign ───────────────────────────
SELECT tests_p5.login('00000000-0000-0000-0000-0000000005a2');
DO $$ BEGIN
  INSERT INTO public.merchant_coupons (business_id, created_by, offer_type, discount_value, initial_quantity, remaining_quantity,
                                       distribution_rule, status, title, source, imported_codes)
  VALUES ('00000000-0000-0000-0000-0000000005b2', '00000000-0000-0000-0000-0000000005a2', 'percentage', 5, 2, 2,
          'VIP_SCAN', 'active', 'P5 free import', 'merchant_import', '["F-1","F-2"]'::jsonb);
  RAISE EXCEPTION 'ASSERTION FAILED: Free plan imported codes';
EXCEPTION WHEN raise_exception THEN
  IF SQLERRM NOT LIKE '%Pro plan%' THEN RAISE; END IF;
  RAISE NOTICE 'ok - Free plan cannot start an imported campaign';
END $$;
RESET ROLE;

-- ── 2. Check before import: what would be left out, and why ──────────────────
SELECT tests_p5.login('00000000-0000-0000-0000-0000000005a1');
SELECT public.check_import_codes('00000000-0000-0000-0000-0000000005b1',
         ARRAY['A-1', ' A-2 ', 'A-1', '', repeat('x', 129), 'TAKEN-1', 'A-3', 'A-4', 'A-5', 'A-6']) AS chk \gset
SELECT tests_p5.ok((:'chk'::jsonb ->> 'ok_count')::int = 6 AND (:'chk'::jsonb ->> 'rejected_count')::int = 3,
  'check: 6 codes ok, 3 left out (repeat, too long, already in use); empty lines are ignored');
SELECT tests_p5.ok((SELECT array_agg(r ->> 'reason' ORDER BY r ->> 'reason') FROM jsonb_array_elements(:'chk'::jsonb -> 'rejected') r)
                   = ARRAY['already_in_use', 'duplicate_in_file', 'too_long'],
  'check gives the reason for each code left out');
RESET ROLE;

SELECT tests_p5.login('00000000-0000-0000-0000-0000000005a2');
SELECT tests_p5.ok((public.check_import_codes('00000000-0000-0000-0000-0000000005b1', ARRAY['A-1']) ->> 'success') = 'false',
  'another merchant cannot check codes for this shop');
RESET ROLE;

-- ── 3. Import: stock = the codes that can be used ────────────────────────────
SELECT tests_p5.login('00000000-0000-0000-0000-0000000005a1');
INSERT INTO public.merchant_coupons (id, business_id, created_by, offer_type, discount_value, initial_quantity, remaining_quantity,
                                     distribution_rule, status, title, validity_days, source, imported_codes)
VALUES ('00000000-0000-0000-0000-0000000005d1', '00000000-0000-0000-0000-0000000005b1', '00000000-0000-0000-0000-0000000005a1',
        'percentage', 15, 10, 10, 'PUBLIC_POOL', 'active', 'P5 imported', 10, 'merchant_import',
        to_jsonb(ARRAY['A-1', ' A-2 ', 'A-1', '', repeat('x', 129), 'TAKEN-1', 'A-3', 'A-4', 'A-5', 'A-6']));
RESET ROLE;
SELECT tests_p5.ok((SELECT initial_quantity = 6 AND remaining_quantity = 6 AND imported_codes = '[]'::jsonb
                    FROM public.merchant_coupons WHERE id = '00000000-0000-0000-0000-0000000005d1'),
  'campaign counts follow the 6 codes actually stocked, not the 10 sent');

SELECT tests_p5.login('00000000-0000-0000-0000-0000000005a1');
DO $$ BEGIN
  INSERT INTO public.merchant_coupons (business_id, created_by, offer_type, discount_value, initial_quantity, remaining_quantity,
                                       distribution_rule, status, title, source, imported_codes)
  VALUES ('00000000-0000-0000-0000-0000000005b1', '00000000-0000-0000-0000-0000000005a1', 'percentage', 5, 2, 2,
          'VIP_SCAN', 'active', 'P5 all bad', 'merchant_import', '["A-1","TAKEN-1"]'::jsonb);
  RAISE EXCEPTION 'ASSERTION FAILED: campaign with no usable codes';
EXCEPTION WHEN raise_exception THEN
  IF SQLERRM NOT LIKE '%None of these codes%' THEN RAISE; END IF;
  RAISE NOTICE 'ok - a campaign with no usable codes is refused';
END $$;
RESET ROLE;

-- ── 4. Running low, running out, and no Tagdeer codes ────────────────────────
SELECT tests_p5.as_service();
SELECT tests_p5.issue('00000000-0000-0000-0000-0000000005d1');
SELECT tests_p5.issue('00000000-0000-0000-0000-0000000005d1');
SELECT tests_p5.issue('00000000-0000-0000-0000-0000000005d1');
SELECT tests_p5.ok((SELECT count(*) FROM public.notifications WHERE profile_id = '00000000-0000-0000-0000-0000000005a1' AND type = 'codes_low_stock') = 0,
  'no warning while stock is above the low mark');
SELECT tests_p5.issue('00000000-0000-0000-0000-0000000005d1');
SELECT tests_p5.ok((SELECT count(*) FROM public.notifications WHERE profile_id = '00000000-0000-0000-0000-0000000005a1'
                    AND type = 'codes_low_stock' AND (metadata ->> 'codes_left')::int = 2) = 1,
  'one running-low warning when 2 codes are left');
SELECT tests_p5.issue('00000000-0000-0000-0000-0000000005d1');
SELECT tests_p5.ok((SELECT count(*) FROM public.notifications WHERE profile_id = '00000000-0000-0000-0000-0000000005a1' AND type = 'codes_low_stock') = 1,
  'no second warning while it keeps dropping');
SELECT tests_p5.issue('00000000-0000-0000-0000-0000000005d1') ->> 'serial' AS last_code \gset
SELECT tests_p5.issue('00000000-0000-0000-0000-0000000005d1') AS after_last \gset
SELECT tests_p5.ok(:'last_code' = 'A-6' AND (:'after_last'::jsonb ->> 'success') = 'false',
  'the last code is given out, then issuing stops');
SELECT tests_p5.ok(NOT EXISTS (SELECT 1 FROM public.user_coupons WHERE campaign_id = '00000000-0000-0000-0000-0000000005d1'
                               AND serial_code NOT LIKE 'A-%'),
  'no Tagdeer codes were made for the imported campaign');
SELECT tests_p5.ok((SELECT status = 'exhausted' AND remaining_quantity = 0 FROM public.merchant_coupons WHERE id = '00000000-0000-0000-0000-0000000005d1'),
  'the campaign is exhausted');
SELECT tests_p5.ok((SELECT count(*) FROM public.notifications WHERE profile_id = '00000000-0000-0000-0000-0000000005a1'
                    AND type = 'codes_low_stock' AND (metadata ->> 'codes_left')::int = 0) = 1,
  'one "ran out" notification');

-- ── 5. Top up: added, left out, and the campaign starts again ────────────────
SELECT tests_p5.login('00000000-0000-0000-0000-0000000005a1');
SELECT public.add_program_codes('00000000-0000-0000-0000-0000000005d1', ARRAY['B-1', 'B-2', 'B-2', 'A-1', 'B-3']) AS topup \gset
RESET ROLE;
SELECT tests_p5.ok((:'topup'::jsonb ->> 'added')::int = 3 AND (:'topup'::jsonb ->> 'rejected_count')::int = 2
                   AND (:'topup'::jsonb ->> 'resumed')::boolean AND (:'topup'::jsonb ->> 'codes_left')::int = 3,
  'top-up adds 3, leaves out the repeat and the code already imported, and resumes the campaign');
SELECT tests_p5.ok((SELECT status = 'active' AND initial_quantity = 9 AND remaining_quantity = 3
                    FROM public.merchant_coupons WHERE id = '00000000-0000-0000-0000-0000000005d1'),
  'campaign is active with 9 codes stocked, 3 left');

SELECT tests_p5.login('00000000-0000-0000-0000-0000000005a2');
SELECT tests_p5.ok((public.add_program_codes('00000000-0000-0000-0000-0000000005d1', ARRAY['Z-1']) ->> 'success') = 'false',
  'another merchant cannot add codes');
RESET ROLE;

-- ── 6. Expired codes come back only when the merchant chose that ─────────────
SELECT tests_p5.as_service();
SELECT tests_p5.issue('00000000-0000-0000-0000-0000000005d1') ->> 'coupon_id' AS c_keep \gset
UPDATE public.user_coupons SET valid_until = now() - interval '1 minute' WHERE id = :'c_keep';
SELECT public.expire_coupons_batch();
SELECT tests_p5.ok((SELECT status = 'issued' FROM public.code_inventory WHERE code = 'B-1'),
  'with the choice off, an expired coupon keeps its code');

UPDATE public.merchant_coupons SET return_expired_codes = true WHERE id = '00000000-0000-0000-0000-0000000005d1';
SELECT tests_p5.issue('00000000-0000-0000-0000-0000000005d1') ->> 'coupon_id' AS c_back \gset
SELECT tests_p5.ok((SELECT serial_code = 'B-2' FROM public.user_coupons WHERE id = :'c_back'), 'B-2 given out');
UPDATE public.user_coupons SET valid_until = now() - interval '1 minute' WHERE id = :'c_back';
SELECT public.expire_coupons_batch();
SELECT tests_p5.ok((SELECT status = 'available' AND entitlement_id IS NULL FROM public.code_inventory WHERE code = 'B-2'),
  'with the choice on, the expired coupon puts its code back in stock');
SELECT tests_p5.ok((SELECT status = 'EXPIRED' AND serial_code LIKE 'B-2-RET-%' FROM public.user_coupons WHERE id = :'c_back'),
  'the expired coupon keeps a marked copy of the code');
SELECT tests_p5.ok((SELECT remaining_quantity = 2 FROM public.merchant_coupons WHERE id = '00000000-0000-0000-0000-0000000005d1'),
  'stock went back up');
SELECT tests_p5.issue('00000000-0000-0000-0000-0000000005d1') ->> 'serial' AS again \gset
SELECT tests_p5.ok(:'again' = 'B-2', 'the returned code can be given out again');

-- ── 7. Codes used at the till ────────────────────────────────────────────────
-- Now: A-1..A-6 with the customer, B-1 expired but kept, B-2 with the customer, B-3 in stock.
DELETE FROM public.notifications WHERE profile_id = '00000000-0000-0000-0000-0000000005a1' AND type = 'coupon_redeemed';
SELECT tests_p5.login('00000000-0000-0000-0000-0000000005a1');
SELECT public.mark_codes_used_at_till('00000000-0000-0000-0000-0000000005b1',
         ARRAY['A-1', 'A-1', 'B-1', 'B-3', 'NOPE-9', ' A-2 ']) AS till \gset
RESET ROLE;
SELECT tests_p5.ok((:'till'::jsonb ->> 'redeemed')::int = 2 AND (:'till'::jsonb ->> 'used_after_expiry')::int = 1
                   AND (:'till'::jsonb ->> 'taken_out_of_stock')::int = 1 AND (:'till'::jsonb ->> 'not_found')::int = 1,
  'till report: 2 redeemed, 1 used after expiry, 1 taken out of stock, 1 not found');
SELECT tests_p5.ok((SELECT uc.status = 'REDEEMED' AND ci.status = 'struck' AND ci.struck_source = 'manual'
                    FROM public.code_inventory ci JOIN public.user_coupons uc ON uc.id = ci.entitlement_id WHERE ci.code = 'A-1'),
  'a code the customer held is now redeemed and struck');
SELECT tests_p5.ok(EXISTS (SELECT 1 FROM public.redemption_events re JOIN public.code_inventory ci ON ci.entitlement_id = re.entitlement_id
                           WHERE ci.code = 'A-1'),
  'the redemption is recorded');
SELECT tests_p5.ok((SELECT status = 'struck' FROM public.code_inventory WHERE code = 'B-3'), 'a code still in stock is taken out');
SELECT tests_p5.ok((SELECT remaining_quantity = 0 FROM public.merchant_coupons WHERE id = '00000000-0000-0000-0000-0000000005d1'),
  'stock recounted after the till upload');
SELECT tests_p5.ok((SELECT count(*) FROM public.notifications WHERE profile_id = '00000000-0000-0000-0000-0000000005a1' AND type = 'coupon_redeemed') = 0,
  'no "coupon used" notifications for codes the merchant reported');

SELECT tests_p5.login('00000000-0000-0000-0000-0000000005a1');
SELECT tests_p5.ok((public.mark_codes_used_at_till('00000000-0000-0000-0000-0000000005b1', ARRAY['A-1']) ->> 'already_used')::int = 1,
  'a second upload of the same code counts it as already used');
RESET ROLE;

SELECT tests_p5.login('00000000-0000-0000-0000-0000000005a2');
SELECT tests_p5.ok((public.mark_codes_used_at_till('00000000-0000-0000-0000-0000000005b1', ARRAY['A-3']) ->> 'success') = 'false',
  'another merchant cannot mark this shop''s codes');
RESET ROLE;

-- ── 8. Stock counts ──────────────────────────────────────────────────────────
SELECT tests_p5.login('00000000-0000-0000-0000-0000000005a1');
SELECT tests_p5.ok((SELECT in_stock = 0 AND with_customers = 5 AND used_count = 4 AND running_low
                    FROM public.program_code_stock('00000000-0000-0000-0000-0000000005b1')
                    WHERE program_id = '00000000-0000-0000-0000-0000000005d1'),
  'stock counts: 0 in stock, 5 with customers, 4 used, running low');
RESET ROLE;
SELECT tests_p5.login('00000000-0000-0000-0000-0000000005a2');
SELECT tests_p5.ok((SELECT count(*) FROM public.program_code_stock('00000000-0000-0000-0000-0000000005b1')) = 0,
  'another merchant sees no stock counts');
RESET ROLE;

-- ── 9. Helpers are not callable over the API ─────────────────────────────────
SELECT tests_p5.ok(NOT has_function_privilege('authenticated', 'public._sort_import_codes(uuid,text[])', 'EXECUTE')
                   AND NOT has_function_privilege('authenticated', 'public._import_code_problem(uuid,text)', 'EXECUTE')
                   AND NOT has_function_privilege('authenticated', 'public._try_resume_import_program(uuid)', 'EXECUTE')
                   AND NOT has_function_privilege('anon', 'public.add_program_codes(uuid,text[])', 'EXECUTE')
                   AND NOT has_function_privilege('anon', 'public.mark_codes_used_at_till(uuid,text[])', 'EXECUTE'),
  'P5 helpers are private, merchant functions need a signed-in user');

ROLLBACK;
