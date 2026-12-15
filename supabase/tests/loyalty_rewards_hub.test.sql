-- Integration tests for 20270101000100_loyalty_rewards_hub.sql (L1d Near me).
-- Run by supabase/tests/replay.sh against a throwaway local database.
-- Everything runs in one transaction that is rolled back at the end.

\set ON_ERROR_STOP 1
BEGIN;

CREATE SCHEMA tests_l1d;
GRANT USAGE ON SCHEMA tests_l1d TO authenticated, anon, service_role;

CREATE FUNCTION tests_l1d.ok(p_cond boolean, p_msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    IF p_cond IS NOT TRUE THEN
        RAISE EXCEPTION 'ASSERTION FAILED: %', p_msg;
    END IF;
    RAISE NOTICE 'ok - %', p_msg;
END $$;

CREATE FUNCTION tests_l1d.login(p_uid uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    PERFORM set_config('request.jwt.claim.sub', p_uid::text, true);
    PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
    PERFORM set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
    PERFORM set_config('role', 'authenticated', true);
END $$;

CREATE FUNCTION tests_l1d.logout() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    PERFORM set_config('request.jwt.claim.sub', '', true);
    PERFORM set_config('request.jwt.claim.role', '', true);
    PERFORM set_config('request.jwt.claims', '', true);
END $$;

-- Program ids in an offer list, in order.
CREATE FUNCTION tests_l1d.ids(p_list jsonb) RETURNS text[] LANGUAGE sql AS $$
    SELECT COALESCE(array_agg(e ->> 'program_id' ORDER BY n), '{}')
    FROM jsonb_array_elements(p_list) WITH ORDINALITY AS t(e, n);
$$;

CREATE FUNCTION tests_l1d.offer(p_list jsonb, p_id text) RETURNS jsonb LANGUAGE sql AS $$
    SELECT e FROM jsonb_array_elements(p_list) e WHERE e ->> 'program_id' = p_id;
$$;

GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA tests_l1d TO authenticated, anon, service_role;

-- ── Fixtures ─────────────────────────────────────────────────────────────────
-- o owner (Enterprise) of a Tripoli cafe (b1), o2 owner of a Benghazi
-- shop (b2), k cashier at b1, m member.
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-00000000d1a1', 'l1downer@t.test'),
  ('00000000-0000-0000-0000-00000000d1a2', 'l1dcashier@t.test'),
  ('00000000-0000-0000-0000-00000000d1a3', 'l1downer2@t.test'),
  ('00000000-0000-0000-0000-00000000d1c1', 'l1dmember@t.test');
DELETE FROM public.profiles WHERE id IN (SELECT id FROM auth.users WHERE email LIKE 'l1d%@t.test');

INSERT INTO public.profiles (id, full_name, role, phone_verified, gader_points, phone, status) VALUES
  ('00000000-0000-0000-0000-00000000d1a1', 'L1d Owner', 'merchant', true, 0, '+218910013001', 'Active'),
  ('00000000-0000-0000-0000-00000000d1a2', 'L1d Cashier', 'user', true, 0, '+218910013002', 'Active'),
  ('00000000-0000-0000-0000-00000000d1a3', 'L1d Owner 2', 'merchant', true, 0, '+218910013004', 'Active'),
  ('00000000-0000-0000-0000-00000000d1c1', 'L1d Member', 'user', true, 0, '+218910013003', 'Active')
ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, phone_verified = EXCLUDED.phone_verified,
    gader_points = EXCLUDED.gader_points, phone = EXCLUDED.phone, status = 'Active';

INSERT INTO public.businesses (id, name, region, category, claimed_by) VALUES
  ('00000000-0000-0000-0000-00000000d1b1', 'L1d Cafe', 'Tripoli', 'Cafe', '00000000-0000-0000-0000-00000000d1a1'),
  ('00000000-0000-0000-0000-00000000d1b2', 'L1d Shop', 'Benghazi', 'Shop', '00000000-0000-0000-0000-00000000d1a3');
INSERT INTO public.business_team_members (business_id, profile_id)
VALUES ('00000000-0000-0000-0000-00000000d1b1', '00000000-0000-0000-0000-00000000d1a2');
INSERT INTO public.subscriptions (profile_id, business_id, tier, status, expires_at) VALUES
  ('00000000-0000-0000-0000-00000000d1a1', '00000000-0000-0000-0000-00000000d1b1', 'Enterprise', 'Active', now() + interval '30 days'),
  ('00000000-0000-0000-0000-00000000d1a3', '00000000-0000-0000-0000-00000000d1b2', 'Enterprise', 'Active', now() + interval '30 days');
INSERT INTO public.storefronts (business_id, slug, logo_url, status)
VALUES ('00000000-0000-0000-0000-00000000d1b1', 'l1d-cafe', 'https://example.test/cafe.png', 'published')
ON CONFLICT (business_id) DO UPDATE SET slug = EXCLUDED.slug, logo_url = EXCLUDED.logo_url, status = EXCLUDED.status;
INSERT INTO public.storefronts (business_id, slug, status)
VALUES ('00000000-0000-0000-0000-00000000d1b2', 'l1d-shop', 'draft')
ON CONFLICT (business_id) DO UPDATE SET slug = EXCLUDED.slug, status = EXCLUDED.status;

SELECT tests_l1d.login('00000000-0000-0000-0000-00000000d1a1');
INSERT INTO public.merchant_coupons (id, business_id, created_by, offer_type, discount_value, item_name, initial_quantity,
                                     remaining_quantity, distribution_rule, status, title, mechanic, rules, target_tier, expiry_date) VALUES
  -- d1 counter promotion at the cafe
  ('00000000-0000-0000-0000-00000000d1d1', '00000000-0000-0000-0000-00000000d1b1', '00000000-0000-0000-0000-00000000d1a1',
   'percentage', 20, NULL, 20, 20, 'VIP_SCAN', 'active', 'Lunch 20%', 'promotion', '{"per_person_limit": 1}', 'ALL', now() + interval '30 days'),
  -- d2 stamp card at the cafe
  ('00000000-0000-0000-0000-00000000d1d2', '00000000-0000-0000-0000-00000000d1b1', '00000000-0000-0000-0000-00000000d1a1',
   'free_item', NULL, 'Coffee', 10, 10, 'VIP_SCAN', 'active', 'Coffee card', 'stamp_card',
   '{"stamps_required": 8, "card_validity_days": 60}', 'ALL', now() + interval '30 days'),
  -- d3 Silver perk at the cafe
  ('00000000-0000-0000-0000-00000000d1d3', '00000000-0000-0000-0000-00000000d1b1', '00000000-0000-0000-0000-00000000d1a1',
   'percentage', 10, NULL, 50, 50, 'VIP_SCAN', 'active', 'Silver 10%', 'tier_perk', '{}', 'SILVER_ONLY', now() + interval '30 days'),
  -- d5 pool promotion: not a counter offer
  ('00000000-0000-0000-0000-00000000d1d5', '00000000-0000-0000-0000-00000000d1b1', '00000000-0000-0000-0000-00000000d1a1',
   'percentage', 15, NULL, 20, 20, 'PUBLIC_POOL', 'active', 'Pool 15%', 'promotion', '{"per_person_limit": 1}', 'ALL', now() + interval '30 days'),
  -- d6 counter promotion with no stock left
  ('00000000-0000-0000-0000-00000000d1d6', '00000000-0000-0000-0000-00000000d1b1', '00000000-0000-0000-0000-00000000d1a1',
   'percentage', 30, NULL, 1, 0, 'VIP_SCAN', 'exhausted', 'Gone 30%', 'promotion', '{"per_person_limit": 1}', 'ALL', now() + interval '30 days');
RESET ROLE;

SELECT tests_l1d.login('00000000-0000-0000-0000-00000000d1a3');
INSERT INTO public.merchant_coupons (id, business_id, created_by, offer_type, item_name, initial_quantity,
                                     remaining_quantity, distribution_rule, status, title, mechanic, rules, expiry_date) VALUES
  -- d4 Buy X get Y at the Benghazi shop
  ('00000000-0000-0000-0000-00000000d1d4', '00000000-0000-0000-0000-00000000d1b2', '00000000-0000-0000-0000-00000000d1a3',
   'free_item', 'Sock', 5, 5, 'VIP_SCAN', 'active', 'Buy 2 get 1', 'buy_x_get_y',
   '{"buy_quantity": 2, "buy_item": "Shirt", "get_quantity": 1, "get_item": "Sock"}', now() + interval '30 days');
RESET ROLE;
SELECT tests_l1d.logout();

-- ── 1. Who can read it ──────────────────────────────────────────────────────
SELECT tests_l1d.ok(NOT has_function_privilege('anon', 'public.get_offers_near_me(text)', 'EXECUTE'), 'visitors must sign in');
SELECT tests_l1d.ok(has_function_privilege('authenticated', 'public.get_offers_near_me(text)', 'EXECUTE'), 'members can read it');

-- ── 2. What a member sees ───────────────────────────────────────────────────
SELECT tests_l1d.login('00000000-0000-0000-0000-00000000d1c1');
SELECT public.get_offers_near_me() AS all_offers \gset
SELECT tests_l1d.ok(tests_l1d.ids(:'all_offers'::jsonb) = ARRAY[
    '00000000-0000-0000-0000-00000000d1d1', '00000000-0000-0000-0000-00000000d1d4',
    '00000000-0000-0000-0000-00000000d1d2', '00000000-0000-0000-0000-00000000d1d3'],
  'live counter offers only, offers first, then Buy X get Y, stamp cards, perks');
SELECT tests_l1d.ok(tests_l1d.offer(:'all_offers'::jsonb, '00000000-0000-0000-0000-00000000d1d1') ->> 'slug' = 'l1d-cafe'
   AND tests_l1d.offer(:'all_offers'::jsonb, '00000000-0000-0000-0000-00000000d1d1') ->> 'logo_url' = 'https://example.test/cafe.png',
  'an offer links to a published business page with its logo');
SELECT tests_l1d.ok(tests_l1d.offer(:'all_offers'::jsonb, '00000000-0000-0000-0000-00000000d1d4') -> 'slug' = 'null'::jsonb,
  'no link to a business page that is not published');
SELECT tests_l1d.ok(NOT (tests_l1d.offer(:'all_offers'::jsonb, '00000000-0000-0000-0000-00000000d1d1') ? 'remaining_quantity'),
  'stock counts stay private');
SELECT tests_l1d.ok((tests_l1d.offer(:'all_offers'::jsonb, '00000000-0000-0000-0000-00000000d1d4') -> 'rules' ->> 'buy_item') = 'Shirt'
   AND (tests_l1d.offer(:'all_offers'::jsonb, '00000000-0000-0000-0000-00000000d1d2') -> 'rules' ->> 'stamps_required')::int = 8,
  'the offer rules a member needs are included');
SELECT tests_l1d.ok(NOT (tests_l1d.offer(:'all_offers'::jsonb, '00000000-0000-0000-0000-00000000d1d3') ->> 'tier_ok')::boolean
   AND (tests_l1d.offer(:'all_offers'::jsonb, '00000000-0000-0000-0000-00000000d1d1') ->> 'tier_ok')::boolean,
  'a Silver perk shows as out of reach for a newer member');
SELECT tests_l1d.ok(NOT (tests_l1d.offer(:'all_offers'::jsonb, '00000000-0000-0000-0000-00000000d1d1') ->> 'visited_before')::boolean,
  'no visit yet');

SELECT tests_l1d.ok(tests_l1d.ids(public.get_offers_near_me('Benghazi')) = ARRAY['00000000-0000-0000-0000-00000000d1d4'],
  'a city shows only offers there');
SELECT tests_l1d.ok(jsonb_array_length(public.get_offers_near_me('tripoli')) = 3, 'the city match ignores letter case');
SELECT tests_l1d.ok(jsonb_array_length(public.get_offers_near_me('  ')) = 4, 'a blank city shows every city');
SELECT public.issue_gader_pass_token('fp-l1d-m') ->> 'token' AS tokm \gset
RESET ROLE;

-- ── 3. After a visit, the member's visit shows ──────────────────────────────
SELECT tests_l1d.login('00000000-0000-0000-0000-00000000d1a2');
SELECT tests_l1d.ok((public.scan_gader_pass(:'tokm', '00000000-0000-0000-0000-00000000d1b1') ->> 'success')::boolean,
  'the cashier scans the member''s pass');
SELECT tests_l1d.ok(jsonb_array_length(public.get_offers_near_me()) = 1, 'staff don''t see their own business''s offers');
RESET ROLE;

SELECT tests_l1d.login('00000000-0000-0000-0000-00000000d1c1');
SELECT public.get_offers_near_me() AS after_visit \gset
SELECT tests_l1d.ok((tests_l1d.offer(:'after_visit'::jsonb, '00000000-0000-0000-0000-00000000d1d1') ->> 'visited_before')::boolean
   AND NOT (tests_l1d.offer(:'after_visit'::jsonb, '00000000-0000-0000-0000-00000000d1d4') ->> 'visited_before')::boolean,
  'a visit at the cafe shows on the cafe''s offers only');
RESET ROLE;
SELECT tests_l1d.logout();

-- ── 4. Expired offers drop out ──────────────────────────────────────────────
UPDATE public.merchant_coupons SET expiry_date = now() - interval '1 minute'
WHERE id = '00000000-0000-0000-0000-00000000d1d4';
SELECT tests_l1d.login('00000000-0000-0000-0000-00000000d1c1');
SELECT tests_l1d.ok(jsonb_array_length(public.get_offers_near_me('Benghazi')) = 0, 'an ended offer is not listed');
RESET ROLE;
SELECT tests_l1d.logout();

SET LOCAL role anon;
DO $$ BEGIN
  PERFORM public.get_offers_near_me();
  RAISE EXCEPTION 'ASSERTION FAILED: anon read offers';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'ok - visitors are refused';
END $$;
RESET ROLE;

ROLLBACK;
