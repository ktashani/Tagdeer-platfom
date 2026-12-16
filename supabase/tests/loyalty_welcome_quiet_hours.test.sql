-- Integration tests for 20261230000100_loyalty_welcome_quiet_hours.sql
-- Run by supabase/tests/replay.sh against a throwaway local database.
-- Everything runs in one transaction that is rolled back at the end.

\set ON_ERROR_STOP 1
BEGIN;

CREATE SCHEMA tests_l1b;
GRANT USAGE ON SCHEMA tests_l1b TO authenticated, anon, service_role;

CREATE FUNCTION tests_l1b.ok(p_cond boolean, p_msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    IF p_cond IS NOT TRUE THEN
        RAISE EXCEPTION 'ASSERTION FAILED: %', p_msg;
    END IF;
    RAISE NOTICE 'ok - %', p_msg;
END $$;

CREATE FUNCTION tests_l1b.login(p_uid uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    PERFORM set_config('request.jwt.claim.sub', p_uid::text, true);
    PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
    PERFORM set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
    PERFORM set_config('role', 'authenticated', true);
END $$;

CREATE FUNCTION tests_l1b.logout() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    PERFORM set_config('request.jwt.claim.sub', '', true);
    PERFORM set_config('request.jwt.claim.role', '', true);
    PERFORM set_config('request.jwt.claims', '', true);
END $$;

-- Inserts a program as the owner and reports whether validation refused it.
CREATE FUNCTION tests_l1b.refused(p_rule text, p_mechanic text, p_rules jsonb) RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO public.merchant_coupons (business_id, created_by, offer_type, discount_value, initial_quantity, remaining_quantity,
                                         distribution_rule, status, title, mechanic, rules, expiry_date)
    VALUES ('00000000-0000-0000-0000-00000000b1b1', '00000000-0000-0000-0000-00000000b1a1', 'percentage', 5, 5, 5,
            p_rule, 'active', 'x', p_mechanic, p_rules, now() + interval '5 days');
    RETURN false;
EXCEPTION WHEN check_violation THEN
    RETURN true;
END $$;

GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA tests_l1b TO authenticated, anon, service_role;

-- ── 1. Hours helper ──────────────────────────────────────────────────────────
SELECT tests_l1b.ok(public._offer_hours_open('{}'::jsonb), 'no hours rule means always open');
SELECT tests_l1b.ok(public._offer_hours_open('{"hours":{"from":14,"to":17}}', '2027-01-04 16:59+02'), '14 to 17 is open at 16:59 Libya time');
SELECT tests_l1b.ok(NOT public._offer_hours_open('{"hours":{"from":14,"to":17}}', '2027-01-04 17:00+02'), '14 to 17 is closed at 17:00');
SELECT tests_l1b.ok(NOT public._offer_hours_open('{"hours":{"from":14,"to":17}}', '2027-01-04 13:59+02'), '14 to 17 is closed at 13:59');
SELECT tests_l1b.ok(public._offer_hours_open('{"hours":{"from":22,"to":2}}', '2027-01-04 23:30+02'), 'a window past midnight is open at 23:30');
SELECT tests_l1b.ok(public._offer_hours_open('{"hours":{"from":22,"to":2}}', '2027-01-04 01:15+02'), 'a window past midnight is open at 01:15');
SELECT tests_l1b.ok(NOT public._offer_hours_open('{"hours":{"from":22,"to":2}}', '2027-01-04 03:00+02'), 'a window past midnight is closed at 03:00');
SELECT tests_l1b.ok(public._offer_hours_open('{"hours":{"from":14,"to":17}}', '2027-01-04 13:30+00'), 'hours follow Libya time, not UTC');

-- ── Fixtures ─────────────────────────────────────────────────────────────────
-- o owner (Enterprise) of b, k cashier, n new customer, r returning customer.
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-00000000b1a1', 'l1bowner@t.test'),
  ('00000000-0000-0000-0000-00000000b1a2', 'l1bcashier@t.test'),
  ('00000000-0000-0000-0000-00000000b1c1', 'l1bnew@t.test'),
  ('00000000-0000-0000-0000-00000000b1c2', 'l1breturning@t.test');
DELETE FROM public.profiles WHERE id IN (SELECT id FROM auth.users WHERE email LIKE 'l1b%@t.test');

INSERT INTO public.profiles (id, full_name, role, phone_verified, gader_points, phone, status) VALUES
  ('00000000-0000-0000-0000-00000000b1a1', 'L1b Owner', 'merchant', true, 0, '+218910011001', 'Active'),
  ('00000000-0000-0000-0000-00000000b1a2', 'L1b Cashier', 'user', true, 0, '+218910011002', 'Active'),
  ('00000000-0000-0000-0000-00000000b1c1', 'L1b New', 'user', true, 0, '+218910011003', 'Active'),
  ('00000000-0000-0000-0000-00000000b1c2', 'L1b Returning', 'user', true, 0, '+218910011004', 'Active')
ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, phone_verified = EXCLUDED.phone_verified,
    gader_points = EXCLUDED.gader_points, phone = EXCLUDED.phone, status = 'Active';

INSERT INTO public.businesses (id, name, region, category, claimed_by) VALUES
  ('00000000-0000-0000-0000-00000000b1b1', 'L1b Bakery', 'Tripoli', 'Cafe', '00000000-0000-0000-0000-00000000b1a1');
INSERT INTO public.business_team_members (business_id, profile_id)
VALUES ('00000000-0000-0000-0000-00000000b1b1', '00000000-0000-0000-0000-00000000b1a2');
INSERT INTO public.subscriptions (profile_id, business_id, tier, status, expires_at)
VALUES ('00000000-0000-0000-0000-00000000b1a1', '00000000-0000-0000-0000-00000000b1b1', 'Enterprise', 'Active', now() + interval '30 days');

-- ── 2. Validation ────────────────────────────────────────────────────────────
SELECT tests_l1b.login('00000000-0000-0000-0000-00000000b1a1');
SELECT tests_l1b.ok(tests_l1b.refused('PUBLIC_POOL', 'promotion', '{"per_person_limit":1,"hours":{"from":14,"to":17}}'),
  'pool promotions cannot have offer hours');
SELECT tests_l1b.ok(tests_l1b.refused('VIP_SCAN', 'stamp_card', '{"stamps_required":5,"card_validity_days":30,"first_visit_only":true}'),
  'stamp cards cannot be welcome offers');
SELECT tests_l1b.ok(tests_l1b.refused('VIP_SCAN', 'promotion', '{"per_person_limit":1,"first_visit_only":"yes"}'),
  'first visit only must be true or false');
SELECT tests_l1b.ok(tests_l1b.refused('VIP_SCAN', 'promotion', '{"per_person_limit":1,"hours":{"from":14,"to":14}}'),
  'offer hours cannot start and end at the same hour');
SELECT tests_l1b.ok(tests_l1b.refused('VIP_SCAN', 'promotion', '{"per_person_limit":1,"hours":{"from":14,"to":24}}'),
  'offer hours stop at 23');
SELECT tests_l1b.ok(tests_l1b.refused('VIP_SCAN', 'promotion', '{"per_person_limit":1,"hours":{"from":14}}'),
  'offer hours need an end');
SELECT tests_l1b.ok(NOT tests_l1b.refused('VIP_SCAN', 'buy_x_get_y', '{"buy_quantity":2,"buy_item":"Tea","get_quantity":1,"hours":{"from":22,"to":2}}'),
  'walk-in Buy X get Y can run past midnight');

-- Programs used below. Open and closed windows are worked out from the hour now.
SELECT extract(hour FROM now() AT TIME ZONE 'Africa/Tripoli')::int AS h \gset
INSERT INTO public.merchant_coupons (id, business_id, created_by, offer_type, discount_value, initial_quantity, remaining_quantity,
                                     distribution_rule, status, title, mechanic, rules, expiry_date) VALUES
  ('00000000-0000-0000-0000-00000000b1d1', '00000000-0000-0000-0000-00000000b1b1', '00000000-0000-0000-0000-00000000b1a1',
   'percentage', 20, 50, 50, 'VIP_SCAN', 'active', 'Welcome 20%', 'promotion', '{"per_person_limit":1,"first_visit_only":true}', now() + interval '30 days'),
  ('00000000-0000-0000-0000-00000000b1d2', '00000000-0000-0000-0000-00000000b1b1', '00000000-0000-0000-0000-00000000b1a1',
   'percentage', 10, 50, 50, 'VIP_SCAN', 'active', 'Quiet hours open', 'promotion',
   jsonb_build_object('per_person_limit', 5, 'hours', jsonb_build_object('from', :h, 'to', (:h + 1) % 24)), now() + interval '30 days'),
  ('00000000-0000-0000-0000-00000000b1d3', '00000000-0000-0000-0000-00000000b1b1', '00000000-0000-0000-0000-00000000b1a1',
   'percentage', 10, 50, 50, 'VIP_SCAN', 'active', 'Quiet hours closed', 'promotion',
   jsonb_build_object('per_person_limit', 5, 'hours', jsonb_build_object('from', (:h + 1) % 24, 'to', (:h + 2) % 24)), now() + interval '30 days');
SELECT tests_l1b.ok((SELECT count(*) FROM public.merchant_coupons WHERE business_id = '00000000-0000-0000-0000-00000000b1b1' AND title <> 'x') = 3,
  'the owner creates a welcome offer and two quiet-hours offers');
RESET ROLE;
SELECT tests_l1b.logout();

-- ── 3. Counter checks ────────────────────────────────────────────────────────
SELECT tests_l1b.login('00000000-0000-0000-0000-00000000b1c1');
SELECT public.issue_gader_pass_token('fp-l1b-n') ->> 'token' AS tokn \gset
RESET ROLE;
SELECT tests_l1b.login('00000000-0000-0000-0000-00000000b1c2');
SELECT public.issue_gader_pass_token('fp-l1b-r') ->> 'token' AS tokr \gset
RESET ROLE;

SELECT tests_l1b.login('00000000-0000-0000-0000-00000000b1a2');
SELECT public.scan_gader_pass(:'tokn', '00000000-0000-0000-0000-00000000b1b1') AS sn \gset
SELECT public.scan_gader_pass(:'tokr', '00000000-0000-0000-0000-00000000b1b1') AS sr \gset
SELECT tests_l1b.ok((:'sn'::jsonb ->> 'success')::boolean AND (:'sr'::jsonb ->> 'success')::boolean, 'cashier scans both customers');
RESET ROLE;

-- The returning customer also came in three days ago.
INSERT INTO public.business_interactions (business_id, profile_id, interaction_type, scanned_by, pass_token_id, earned_points, gader_awarded, created_at)
SELECT business_id, profile_id, 'scan', scanned_by, pass_token_id, false, 0, created_at - interval '3 days'
FROM public.business_interactions WHERE id = (:'sr'::jsonb ->> 'visit_id')::uuid;

SELECT tests_l1b.ok(NOT public._is_returning_customer('00000000-0000-0000-0000-00000000b1c1', '00000000-0000-0000-0000-00000000b1b1', (:'sn'::jsonb ->> 'visit_id')::uuid),
  'a first scan does not make a returning customer');
SELECT tests_l1b.ok(public._is_returning_customer('00000000-0000-0000-0000-00000000b1c2', '00000000-0000-0000-0000-00000000b1b1', (:'sr'::jsonb ->> 'visit_id')::uuid),
  'an earlier scan makes a returning customer');

SELECT tests_l1b.login('00000000-0000-0000-0000-00000000b1a2');
SELECT public.apply_walk_in_offer('00000000-0000-0000-0000-00000000b1d1', '00000000-0000-0000-0000-00000000b1c2') AS wr \gset
SELECT tests_l1b.ok(:'wr'::jsonb ->> 'error_code' = 'not_first_visit', 'the welcome offer is refused on a return visit');
SELECT public.apply_walk_in_offer('00000000-0000-0000-0000-00000000b1d1', '00000000-0000-0000-0000-00000000b1c1') AS wn \gset
SELECT tests_l1b.ok((:'wn'::jsonb ->> 'success')::boolean, 'the welcome offer is applied on a first visit');

SELECT public.apply_walk_in_offer('00000000-0000-0000-0000-00000000b1d2', '00000000-0000-0000-0000-00000000b1c2') AS qo \gset
SELECT tests_l1b.ok((:'qo'::jsonb ->> 'success')::boolean, 'a quiet-hours offer is applied inside its hours');
SELECT public.apply_walk_in_offer('00000000-0000-0000-0000-00000000b1d3', '00000000-0000-0000-0000-00000000b1c2') AS qc \gset
SELECT tests_l1b.ok(:'qc'::jsonb ->> 'error_code' = 'outside_hours' AND :'qc'::jsonb ->> 'error' LIKE '%Libya time%',
  'a quiet-hours offer is refused outside its hours');
RESET ROLE;

-- The new customer comes back later: the welcome offer is not given again.
INSERT INTO public.business_interactions (business_id, profile_id, interaction_type, scanned_by, pass_token_id, earned_points, gader_awarded, created_at)
SELECT business_id, profile_id, 'scan', scanned_by, pass_token_id, false, 0, created_at + interval '1 millisecond'
FROM public.business_interactions WHERE id = (:'sn'::jsonb ->> 'visit_id')::uuid;
SELECT tests_l1b.login('00000000-0000-0000-0000-00000000b1a2');
SELECT public.apply_walk_in_offer('00000000-0000-0000-0000-00000000b1d1', '00000000-0000-0000-0000-00000000b1c1') AS wn2 \gset
SELECT tests_l1b.ok(:'wn2'::jsonb ->> 'error_code' = 'not_first_visit', 'the welcome offer is given once');
RESET ROLE;
SELECT tests_l1b.logout();

-- ── 4. Grants ────────────────────────────────────────────────────────────────
SELECT tests_l1b.ok(NOT has_function_privilege('authenticated', 'public._is_returning_customer(uuid, uuid, uuid)', 'EXECUTE'),
  'members cannot ask whether someone visited a business');
SELECT tests_l1b.ok(NOT has_function_privilege('anon', 'public.apply_walk_in_offer(uuid, uuid, boolean)', 'EXECUTE'),
  'anon cannot apply counter offers');

ROLLBACK;
