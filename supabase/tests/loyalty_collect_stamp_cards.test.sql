-- Integration tests for 20261231000100_loyalty_collect_stamp_cards.sql
-- Run by supabase/tests/replay.sh against a throwaway local database.
-- Everything runs in one transaction that is rolled back at the end.

\set ON_ERROR_STOP 1
BEGIN;

CREATE SCHEMA tests_l1c;
GRANT USAGE ON SCHEMA tests_l1c TO authenticated, anon, service_role;

CREATE FUNCTION tests_l1c.ok(p_cond boolean, p_msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    IF p_cond IS NOT TRUE THEN
        RAISE EXCEPTION 'ASSERTION FAILED: %', p_msg;
    END IF;
    RAISE NOTICE 'ok - %', p_msg;
END $$;

CREATE FUNCTION tests_l1c.login(p_uid uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    PERFORM set_config('request.jwt.claim.sub', p_uid::text, true);
    PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
    PERFORM set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
    PERFORM set_config('role', 'authenticated', true);
END $$;

CREATE FUNCTION tests_l1c.logout() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    PERFORM set_config('request.jwt.claim.sub', '', true);
    PERFORM set_config('request.jwt.claim.role', '', true);
    PERFORM set_config('request.jwt.claims', '', true);
END $$;

CREATE FUNCTION tests_l1c.refused(p_rules jsonb, p_mechanic text DEFAULT 'stamp_card') RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO public.merchant_coupons (business_id, created_by, offer_type, item_name, initial_quantity, remaining_quantity,
                                         distribution_rule, status, title, mechanic, rules, expiry_date)
    VALUES ('00000000-0000-0000-0000-00000000c1b1', '00000000-0000-0000-0000-00000000c1a1', 'free_item', 'Tea', 5, 5,
            'VIP_SCAN', 'active', 'x', p_mechanic, p_rules, now() + interval '30 days');
    RETURN false;
EXCEPTION WHEN check_violation THEN
    RETURN true;
END $$;

GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA tests_l1c TO authenticated, anon, service_role;

-- ── Fixtures ─────────────────────────────────────────────────────────────────
-- o owner (Enterprise) of b, k cashier, m member, u unverified member.
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-00000000c1a1', 'l1cowner@t.test'),
  ('00000000-0000-0000-0000-00000000c1a2', 'l1ccashier@t.test'),
  ('00000000-0000-0000-0000-00000000c1c1', 'l1cmember@t.test'),
  ('00000000-0000-0000-0000-00000000c1c2', 'l1cother@t.test');
DELETE FROM public.profiles WHERE id IN (SELECT id FROM auth.users WHERE email LIKE 'l1c%@t.test');

INSERT INTO public.profiles (id, full_name, role, phone_verified, gader_points, phone, status) VALUES
  ('00000000-0000-0000-0000-00000000c1a1', 'L1c Owner', 'merchant', true, 0, '+218910012001', 'Active'),
  ('00000000-0000-0000-0000-00000000c1a2', 'L1c Cashier', 'user', true, 0, '+218910012002', 'Active'),
  ('00000000-0000-0000-0000-00000000c1c1', 'L1c Member', 'user', true, 0, '+218910012003', 'Active'),
  ('00000000-0000-0000-0000-00000000c1c2', 'L1c Other', 'user', true, 0, '+218910012004', 'Active')
ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, phone_verified = EXCLUDED.phone_verified,
    gader_points = EXCLUDED.gader_points, phone = EXCLUDED.phone, status = 'Active';

INSERT INTO public.businesses (id, name, region, category, claimed_by) VALUES
  ('00000000-0000-0000-0000-00000000c1b1', 'L1c Juice Bar', 'Tripoli', 'Cafe', '00000000-0000-0000-0000-00000000c1a1');
INSERT INTO public.business_team_members (business_id, profile_id)
VALUES ('00000000-0000-0000-0000-00000000c1b1', '00000000-0000-0000-0000-00000000c1a2');
INSERT INTO public.subscriptions (profile_id, business_id, tier, status, expires_at)
VALUES ('00000000-0000-0000-0000-00000000c1a1', '00000000-0000-0000-0000-00000000c1b1', 'Enterprise', 'Active', now() + interval '30 days');
INSERT INTO public.storefronts (business_id, slug, logo_url)
VALUES ('00000000-0000-0000-0000-00000000c1b1', 'l1c-juice-bar', 'https://example.test/logo.png')
ON CONFLICT (business_id) DO UPDATE SET logo_url = EXCLUDED.logo_url;

-- ── 1. Starter stamps ────────────────────────────────────────────────────────
SELECT tests_l1c.ok(public._starter_stamps('{"starter_stamps": 1}') = 1 AND public._starter_stamps('{}') = 0
   AND public._starter_stamps('{"starter_stamps": 5}') = 0, 'starter stamps read 0 to 2, else 0');

SELECT tests_l1c.login('00000000-0000-0000-0000-00000000c1a1');
SELECT tests_l1c.ok(tests_l1c.refused('{"stamps_required": 5, "card_validity_days": 30, "starter_stamps": 3}'), 'starter stamps stop at 2');
SELECT tests_l1c.ok(tests_l1c.refused('{"stamps_required": 3, "card_validity_days": 30, "starter_stamps": 2}'), 'at least 2 stamps are left to earn');
SELECT tests_l1c.ok(tests_l1c.refused('{"per_person_limit": 1, "starter_stamps": 1}', 'promotion'), 'only stamp cards take starter stamps');

INSERT INTO public.merchant_coupons (id, business_id, created_by, offer_type, item_name, initial_quantity, remaining_quantity,
                                     distribution_rule, status, title, mechanic, rules) VALUES
  ('00000000-0000-0000-0000-00000000c1d1', '00000000-0000-0000-0000-00000000c1b1', '00000000-0000-0000-0000-00000000c1a1',
   'free_item', 'Juice', 10, 10, 'VIP_SCAN', 'active', 'Juice card', 'stamp_card',
   '{"stamps_required": 6, "card_validity_days": 60, "starter_stamps": 1}'),
  ('00000000-0000-0000-0000-00000000c1d2', '00000000-0000-0000-0000-00000000c1b1', '00000000-0000-0000-0000-00000000c1a1',
   'free_item', 'Cake', 1, 0, 'VIP_SCAN', 'exhausted', 'Cake card', 'stamp_card',
   '{"stamps_required": 5, "card_validity_days": 60}');
SELECT tests_l1c.ok((SELECT count(*) FROM public.merchant_coupons WHERE id = '00000000-0000-0000-0000-00000000c1d1') = 1,
  'a stamp card with one starter stamp is accepted');
RESET ROLE;
SELECT tests_l1c.logout();

-- ── 2. The business page shows the cards it offers ──────────────────────────
SET LOCAL role anon;
SELECT public.get_business_stamp_programs('00000000-0000-0000-0000-00000000c1b1') AS pub \gset
RESET ROLE;
SELECT tests_l1c.ok(jsonb_array_length(:'pub'::jsonb) = 1
   AND :'pub'::jsonb -> 0 ->> 'title' = 'Juice card'
   AND (:'pub'::jsonb -> 0 ->> 'starter_stamps')::int = 1
   AND :'pub'::jsonb -> 0 -> 'my_state' = 'null'::jsonb,
  'visitors see open stamp cards only, with their starter stamps');

-- ── 3. Saving before a visit ────────────────────────────────────────────────
SELECT tests_l1c.login('00000000-0000-0000-0000-00000000c1a2');
SELECT tests_l1c.ok(NOT (public.collect_stamp_card('00000000-0000-0000-0000-00000000c1d1') ->> 'success')::boolean,
  'staff cannot collect their own business''s card');
RESET ROLE;

SELECT tests_l1c.login('00000000-0000-0000-0000-00000000c1c1');
SELECT tests_l1c.ok(NOT (public.collect_stamp_card('00000000-0000-0000-0000-00000000c1d2') ->> 'success')::boolean,
  'a card with no rewards left cannot be saved');
SELECT public.collect_stamp_card('00000000-0000-0000-0000-00000000c1d1') AS c1 \gset
SELECT tests_l1c.ok((:'c1'::jsonb ->> 'success')::boolean AND :'c1'::jsonb ->> 'state' = 'saved', 'a member saves the card before visiting');
SELECT tests_l1c.ok((public.collect_stamp_card('00000000-0000-0000-0000-00000000c1d1') ->> 'state') = 'saved', 'saving twice is harmless');
SELECT public.get_my_stamp_cards() AS w1 \gset
SELECT tests_l1c.ok(jsonb_array_length(:'w1'::jsonb) = 1
   AND :'w1'::jsonb -> 0 ->> 'status' = 'saved'
   AND (:'w1'::jsonb -> 0 ->> 'stamps_count')::int = 1
   AND (:'w1'::jsonb -> 0 ->> 'stamps_required')::int = 6
   AND :'w1'::jsonb -> 0 ->> 'business_logo_url' = 'https://example.test/logo.png',
  'the wallet shows the saved card with its starter stamp and the business logo');
SELECT public.get_business_stamp_programs('00000000-0000-0000-0000-00000000c1b1') AS pub2 \gset
SELECT tests_l1c.ok(:'pub2'::jsonb -> 0 ->> 'my_state' = 'saved', 'the business page shows the card as saved');
DO $$ BEGIN
  INSERT INTO public.saved_stamp_programs (user_id, program_id) VALUES ('00000000-0000-0000-0000-00000000c1c1', '00000000-0000-0000-0000-00000000c1d2');
  RAISE EXCEPTION 'ASSERTION FAILED: member wrote saved_stamp_programs';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'ok - members save cards only through collect_stamp_card';
END $$;
SELECT public.issue_gader_pass_token('fp-l1c-m') ->> 'token' AS tokm \gset
RESET ROLE;

SELECT tests_l1c.ok((SELECT remaining_quantity FROM public.merchant_coupons WHERE id = '00000000-0000-0000-0000-00000000c1d1') = 10,
  'saving a card reserves no reward');

SELECT tests_l1c.login('00000000-0000-0000-0000-00000000c1c2');
SELECT tests_l1c.ok((SELECT count(*) FROM public.saved_stamp_programs) = 0, 'members see only their own saved cards');
SELECT public.collect_stamp_card('00000000-0000-0000-0000-00000000c1d1') AS c2 \gset
SELECT tests_l1c.ok(jsonb_array_length(public.get_my_stamp_cards()) = 1, 'a second member saves the card too');
SELECT tests_l1c.ok((public.remove_saved_stamp_card('00000000-0000-0000-0000-00000000c1d1') ->> 'success')::boolean, 'a member removes a saved card');
SELECT tests_l1c.ok(jsonb_array_length(public.get_my_stamp_cards()) = 0, 'a removed card leaves the wallet');
RESET ROLE;

-- ── 4. The first visit starts the real card ─────────────────────────────────
SELECT tests_l1c.login('00000000-0000-0000-0000-00000000c1a2');
SELECT public.scan_gader_pass(:'tokm', '00000000-0000-0000-0000-00000000c1b1') AS s1 \gset
SELECT tests_l1c.ok((:'s1'::jsonb ->> 'success')::boolean
   AND (:'s1'::jsonb -> 'stamps' -> 0 ->> 'stamps_count')::int = 2,
  'the first scan starts the card with the starter stamp plus this visit');
RESET ROLE;

SELECT tests_l1c.ok(NOT EXISTS (SELECT 1 FROM public.saved_stamp_programs WHERE user_id = '00000000-0000-0000-0000-00000000c1c1'),
  'the saved card becomes the real card');
SELECT tests_l1c.ok((SELECT remaining_quantity FROM public.merchant_coupons WHERE id = '00000000-0000-0000-0000-00000000c1d1') = 9,
  'the real card reserves one reward as before');
SELECT tests_l1c.ok((SELECT count(*) FROM public.stamp_ledger sl JOIN public.stamp_cards sc ON sc.id = sl.card_id
                     WHERE sc.user_id = '00000000-0000-0000-0000-00000000c1c1') = 1,
  'the stamp ledger holds the real visit only');

SELECT tests_l1c.login('00000000-0000-0000-0000-00000000c1c1');
SELECT public.get_my_stamp_cards() AS w2 \gset
SELECT tests_l1c.ok(jsonb_array_length(:'w2'::jsonb) = 1 AND :'w2'::jsonb -> 0 ->> 'status' = 'active'
   AND (:'w2'::jsonb -> 0 ->> 'stamps_count')::int = 2,
  'the wallet now shows one active card, not a saved one too');
SELECT tests_l1c.ok((public.collect_stamp_card('00000000-0000-0000-0000-00000000c1d1') ->> 'state') = 'active',
  'saving a card already in use says it is active');
SELECT tests_l1c.ok(public.get_business_stamp_programs('00000000-0000-0000-0000-00000000c1b1') -> 0 ->> 'my_state' = 'active',
  'the business page shows the card as active');
RESET ROLE;
SELECT tests_l1c.logout();

-- ── 5. Grants ────────────────────────────────────────────────────────────────
SELECT tests_l1c.ok(NOT has_function_privilege('anon', 'public.collect_stamp_card(uuid)', 'EXECUTE'), 'visitors must sign in to save a card');
SELECT tests_l1c.ok(NOT has_function_privilege('authenticated', 'public._stamp_program_open(uuid)', 'EXECUTE'), 'the helper stays internal');

ROLLBACK;
