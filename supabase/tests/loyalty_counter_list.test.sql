-- Integration tests for 20270103000100_loyalty_counter_list.sql
-- Run by supabase/tests/replay.sh against a throwaway local database.
-- Everything runs in one transaction that is rolled back at the end.

\set ON_ERROR_STOP 1
BEGIN;

CREATE SCHEMA tests_l1g;
GRANT USAGE ON SCHEMA tests_l1g TO authenticated, anon, service_role;

CREATE FUNCTION tests_l1g.ok(p_cond boolean, p_msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    IF p_cond IS NOT TRUE THEN
        RAISE EXCEPTION 'ASSERTION FAILED: %', p_msg;
    END IF;
    RAISE NOTICE 'ok - %', p_msg;
END $$;

CREATE FUNCTION tests_l1g.login(p_uid uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    PERFORM set_config('request.jwt.claim.sub', p_uid::text, true);
    PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
    PERFORM set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
    PERFORM set_config('role', 'authenticated', true);
END $$;

CREATE FUNCTION tests_l1g.logout() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    PERFORM set_config('request.jwt.claim.sub', '', true);
    PERFORM set_config('request.jwt.claim.role', '', true);
    PERFORM set_config('request.jwt.claims', '', true);
END $$;

-- The state of one program in a list result.
CREATE FUNCTION tests_l1g.state_of(p_list jsonb, p_id uuid) RETURNS text LANGUAGE sql AS $$
    SELECT o ->> 'state' FROM jsonb_array_elements(p_list -> 'offers') o WHERE (o ->> 'id')::uuid = p_id;
$$;
CREATE FUNCTION tests_l1g.reason_of(p_list jsonb, p_id uuid) RETURNS text LANGUAGE sql AS $$
    SELECT o ->> 'reason_code' FROM jsonb_array_elements(p_list -> 'offers') o WHERE (o ->> 'id')::uuid = p_id;
$$;

GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA tests_l1g TO authenticated, anon, service_role;

-- ── Fixtures ─────────────────────────────────────────────────────────────────
-- o owner (Enterprise) of b, k cashier, c customer, u unverified customer, x outsider.
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-00000000e1a1', 'l1gowner@t.test'),
  ('00000000-0000-0000-0000-00000000e1a2', 'l1gcashier@t.test'),
  ('00000000-0000-0000-0000-00000000e1c1', 'l1gcustomer@t.test'),
  ('00000000-0000-0000-0000-00000000e1c2', 'l1gunverified@t.test'),
  ('00000000-0000-0000-0000-00000000e1c3', 'l1goutsider@t.test');
DELETE FROM public.profiles WHERE id IN (SELECT id FROM auth.users WHERE email LIKE 'l1g%@t.test');

INSERT INTO public.profiles (id, full_name, role, phone_verified, gader_points, phone, status) VALUES
  ('00000000-0000-0000-0000-00000000e1a1', 'L1g Owner', 'merchant', true, 0, '+218910022001', 'Active'),
  ('00000000-0000-0000-0000-00000000e1a2', 'L1g Cashier', 'user', true, 0, '+218910022002', 'Active'),
  ('00000000-0000-0000-0000-00000000e1c1', 'L1g Customer', 'user', true, 0, '+218910022003', 'Active'),
  ('00000000-0000-0000-0000-00000000e1c2', 'L1g Unverified', 'user', false, 0, '+218910022004', 'Active'),
  ('00000000-0000-0000-0000-00000000e1c3', 'L1g Outsider', 'user', true, 0, '+218910022005', 'Active')
ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, phone_verified = EXCLUDED.phone_verified,
    gader_points = EXCLUDED.gader_points, phone = EXCLUDED.phone, status = 'Active';

INSERT INTO public.businesses (id, name, region, category, claimed_by) VALUES
  ('00000000-0000-0000-0000-00000000e1b1', 'L1g Cafe', 'Tripoli', 'Cafe', '00000000-0000-0000-0000-00000000e1a1');
INSERT INTO public.business_team_members (business_id, profile_id)
VALUES ('00000000-0000-0000-0000-00000000e1b1', '00000000-0000-0000-0000-00000000e1a2');
INSERT INTO public.subscriptions (profile_id, business_id, tier, status, expires_at)
VALUES ('00000000-0000-0000-0000-00000000e1a1', '00000000-0000-0000-0000-00000000e1b1', 'Enterprise', 'Active', now() + interval '30 days');

-- Programs: d1 welcome, d2 walk-in coupon, d3 quiet hours (closed now), d4 Gold perk,
-- d5 stamp card, d6 pool coupon, d7 walk-in promotion with nothing left.
SELECT extract(hour FROM now() AT TIME ZONE 'Africa/Tripoli')::int AS h \gset
SELECT tests_l1g.login('00000000-0000-0000-0000-00000000e1a1');
INSERT INTO public.merchant_coupons (id, business_id, created_by, offer_type, discount_value, initial_quantity, remaining_quantity,
                                     distribution_rule, status, title, mechanic, rules, target_tier, expiry_date, validity_days) VALUES
  ('00000000-0000-0000-0000-00000000e1d1', '00000000-0000-0000-0000-00000000e1b1', '00000000-0000-0000-0000-00000000e1a1',
   'percentage', 20, 50, 50, 'VIP_SCAN', 'active', 'Welcome 20%', 'promotion', '{"per_person_limit":1,"first_visit_only":true}', 'ALL', now() + interval '30 days', 14),
  ('00000000-0000-0000-0000-00000000e1d2', '00000000-0000-0000-0000-00000000e1b1', '00000000-0000-0000-0000-00000000e1a1',
   'percentage', 10, 50, 50, 'VIP_SCAN', 'active', 'Walk-in 10%', 'coupon', '{}', 'ALL', now() + interval '30 days', 14),
  ('00000000-0000-0000-0000-00000000e1d3', '00000000-0000-0000-0000-00000000e1b1', '00000000-0000-0000-0000-00000000e1a1',
   'percentage', 10, 50, 50, 'VIP_SCAN', 'active', 'Quiet hours closed', 'promotion',
   jsonb_build_object('per_person_limit', 5, 'hours', jsonb_build_object('from', (:h + 1) % 24, 'to', (:h + 2) % 24)), 'ALL', now() + interval '30 days', 14),
  ('00000000-0000-0000-0000-00000000e1d4', '00000000-0000-0000-0000-00000000e1b1', '00000000-0000-0000-0000-00000000e1a1',
   'percentage', 10, 50, 50, 'VIP_SCAN', 'active', 'Gold 10%', 'tier_perk', '{}', 'GOLD_ONLY', NULL, 14),
  ('00000000-0000-0000-0000-00000000e1d6', '00000000-0000-0000-0000-00000000e1b1', '00000000-0000-0000-0000-00000000e1a1',
   'percentage', 15, 20, 20, 'PUBLIC_POOL', 'active', 'Pool 15%', 'coupon', '{}', 'ALL', now() + interval '30 days', 14),
  ('00000000-0000-0000-0000-00000000e1d7', '00000000-0000-0000-0000-00000000e1b1', '00000000-0000-0000-0000-00000000e1a1',
   'percentage', 5, 5, 0, 'VIP_SCAN', 'active', 'All gone', 'promotion', '{"per_person_limit":1}', 'ALL', now() + interval '30 days', 14);
INSERT INTO public.merchant_coupons (id, business_id, created_by, offer_type, discount_value, item_name, initial_quantity, remaining_quantity,
                                     distribution_rule, status, title, mechanic, rules, target_tier, expiry_date, validity_days) VALUES
  ('00000000-0000-0000-0000-00000000e1d5', '00000000-0000-0000-0000-00000000e1b1', '00000000-0000-0000-0000-00000000e1a1',
   'free_item', NULL, 'Coffee', 50, 50, 'VIP_SCAN', 'active', 'Coffee card', 'stamp_card', '{"stamps_required":8,"card_validity_days":60}', 'ALL', NULL, 14);
RESET ROLE;
SELECT tests_l1g.logout();

-- ── 1. Before a scan ─────────────────────────────────────────────────────────
SELECT tests_l1g.login('00000000-0000-0000-0000-00000000e1a2');
SELECT public.counter_offers_for_visit('00000000-0000-0000-0000-00000000e1b1', '00000000-0000-0000-0000-00000000e1c1') AS l0 \gset
SELECT tests_l1g.ok(:'l0'::jsonb ->> 'error_code' = 'no_recent_scan', 'no list without a fresh scan of the customer');
RESET ROLE;

-- ── 2. One scan, one list ────────────────────────────────────────────────────
SELECT tests_l1g.login('00000000-0000-0000-0000-00000000e1c1');
SELECT public.issue_gader_pass_token('fp-l1g-c') ->> 'token' AS tokc \gset
RESET ROLE;
SELECT tests_l1g.login('00000000-0000-0000-0000-00000000e1a2');
SELECT public.scan_gader_pass(:'tokc', '00000000-0000-0000-0000-00000000e1b1') AS sc \gset
SELECT tests_l1g.ok((:'sc'::jsonb ->> 'success')::boolean, 'cashier scans the customer');

SELECT public.counter_offers_for_visit('00000000-0000-0000-0000-00000000e1b1', '00000000-0000-0000-0000-00000000e1c1') AS l1 \gset
SELECT tests_l1g.ok((:'l1'::jsonb ->> 'success')::boolean AND (:'l1'::jsonb ->> 'visit_id')::uuid = (:'sc'::jsonb ->> 'visit_id')::uuid,
  'the list belongs to this visit');
SELECT tests_l1g.ok(jsonb_array_length(:'l1'::jsonb -> 'offers') = 4, 'four walk-in programs are listed');
SELECT tests_l1g.ok(tests_l1g.state_of(:'l1', '00000000-0000-0000-0000-00000000e1d5') IS NULL
  AND tests_l1g.state_of(:'l1', '00000000-0000-0000-0000-00000000e1d6') IS NULL
  AND tests_l1g.state_of(:'l1', '00000000-0000-0000-0000-00000000e1d7') IS NULL,
  'stamp cards, pool coupons and programs with nothing left are not listed');
SELECT tests_l1g.ok(tests_l1g.state_of(:'l1', '00000000-0000-0000-0000-00000000e1d1') = 'ready', 'the welcome offer is ready on a first visit');
SELECT tests_l1g.ok(tests_l1g.state_of(:'l1', '00000000-0000-0000-0000-00000000e1d2') = 'ready'
  AND (SELECT o ->> 'action' FROM jsonb_array_elements(:'l1'::jsonb -> 'offers') o WHERE o ->> 'id' = '00000000-0000-0000-0000-00000000e1d2') = 'give',
  'the walk-in coupon is ready to give');
SELECT tests_l1g.ok(tests_l1g.reason_of(:'l1', '00000000-0000-0000-0000-00000000e1d3') = 'outside_hours'
  AND (SELECT o ->> 'reason' FROM jsonb_array_elements(:'l1'::jsonb -> 'offers') o WHERE o ->> 'id' = '00000000-0000-0000-0000-00000000e1d3') LIKE '%Libya time%',
  'the quiet-hours offer is blocked outside its hours, with the hours');
SELECT tests_l1g.ok(tests_l1g.reason_of(:'l1', '00000000-0000-0000-0000-00000000e1d4') = 'tier_not_met', 'the Gold perk is blocked for a Bronze member');
SELECT tests_l1g.ok((:'l1'::jsonb -> 'offers' -> 0 ->> 'state') = 'ready' AND (:'l1'::jsonb -> 'offers' -> 1 ->> 'state') = 'ready'
  AND (:'l1'::jsonb -> 'offers' -> 3 ->> 'state') = 'blocked', 'ready offers come first');

-- Staff use the existing functions; the list then shows both as done.
SELECT public.apply_walk_in_offer('00000000-0000-0000-0000-00000000e1d1', '00000000-0000-0000-0000-00000000e1c1') AS a1 \gset
SELECT public.grant_direct_coupon('00000000-0000-0000-0000-00000000e1d2', '00000000-0000-0000-0000-00000000e1c1', '00000000-0000-0000-0000-00000000e1a2') AS g1 \gset
SELECT tests_l1g.ok((:'a1'::jsonb ->> 'success')::boolean AND (:'g1'::jsonb ->> 'success')::boolean, 'cashier applies the welcome offer and gives the coupon');
SELECT public.counter_offers_for_visit('00000000-0000-0000-0000-00000000e1b1', '00000000-0000-0000-0000-00000000e1c1') AS l2 \gset
SELECT tests_l1g.ok(tests_l1g.state_of(:'l2', '00000000-0000-0000-0000-00000000e1d1') = 'done'
  AND tests_l1g.state_of(:'l2', '00000000-0000-0000-0000-00000000e1d2') = 'done',
  'applied and given offers show as done for this visit');
RESET ROLE;

-- Next visit: the welcome offer is no longer for them, the coupon is still unused.
INSERT INTO public.business_interactions (business_id, profile_id, interaction_type, scanned_by, pass_token_id, earned_points, gader_awarded, created_at)
SELECT business_id, profile_id, 'scan', scanned_by, pass_token_id, false, 0, created_at + interval '1 millisecond'
FROM public.business_interactions WHERE id = (:'sc'::jsonb ->> 'visit_id')::uuid;
SELECT tests_l1g.login('00000000-0000-0000-0000-00000000e1a2');
SELECT public.counter_offers_for_visit('00000000-0000-0000-0000-00000000e1b1', '00000000-0000-0000-0000-00000000e1c1') AS l3 \gset
SELECT tests_l1g.ok(tests_l1g.reason_of(:'l3', '00000000-0000-0000-0000-00000000e1d1') = 'per_person_limit'
  OR tests_l1g.reason_of(:'l3', '00000000-0000-0000-0000-00000000e1d1') = 'not_first_visit',
  'the welcome offer is blocked on the next visit');
SELECT tests_l1g.ok(tests_l1g.reason_of(:'l3', '00000000-0000-0000-0000-00000000e1d2') = 'has_active',
  'the coupon they have not used yet is not given twice');
SELECT public.grant_direct_coupon('00000000-0000-0000-0000-00000000e1d2', '00000000-0000-0000-0000-00000000e1c1', '00000000-0000-0000-0000-00000000e1a2') AS g2 \gset
SELECT tests_l1g.ok(NOT (:'g2'::jsonb ->> 'success')::boolean, 'and grant_direct_coupon agrees');
RESET ROLE;

-- ── 3. Who can ask ───────────────────────────────────────────────────────────
SELECT tests_l1g.login('00000000-0000-0000-0000-00000000e1c3');
SELECT tests_l1g.ok((public.counter_offers_for_visit('00000000-0000-0000-0000-00000000e1b1', '00000000-0000-0000-0000-00000000e1c1') ->> 'success')::boolean = false,
  'someone outside the business cannot see the list');
RESET ROLE;

SELECT tests_l1g.login('00000000-0000-0000-0000-00000000e1c2');
SELECT public.issue_gader_pass_token('fp-l1g-u') ->> 'token' AS toku \gset
RESET ROLE;
SELECT tests_l1g.login('00000000-0000-0000-0000-00000000e1a2');
SELECT public.scan_gader_pass(:'toku', '00000000-0000-0000-0000-00000000e1b1') AS su \gset
SELECT tests_l1g.ok(public.counter_offers_for_visit('00000000-0000-0000-0000-00000000e1b1', '00000000-0000-0000-0000-00000000e1c2') ->> 'error_code' = 'not_verified',
  'an unverified customer gets the verify-phone message');
SELECT tests_l1g.ok(public.counter_offers_for_visit('00000000-0000-0000-0000-00000000e1b1', '00000000-0000-0000-0000-00000000e1a1') ->> 'error_code' = 'staff',
  'staff cannot list offers for staff');
RESET ROLE;
SELECT tests_l1g.logout();

SELECT tests_l1g.ok(NOT has_function_privilege('anon', 'public.counter_offers_for_visit(uuid, uuid)', 'EXECUTE'),
  'anon cannot read counter lists');

ROLLBACK;
