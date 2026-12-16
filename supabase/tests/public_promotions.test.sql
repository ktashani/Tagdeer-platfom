-- Integration tests for 20270105000100_public_promotions.sql (F2 public promotion codes).
-- Run by supabase/tests/replay.sh against a throwaway local database.
-- Everything runs in one transaction that is rolled back at the end.

\set ON_ERROR_STOP 1
BEGIN;

CREATE SCHEMA tests_f2;
GRANT USAGE ON SCHEMA tests_f2 TO authenticated, anon, service_role;

CREATE FUNCTION tests_f2.ok(p_cond boolean, p_msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    IF p_cond IS NOT TRUE THEN
        RAISE EXCEPTION 'ASSERTION FAILED: %', p_msg;
    END IF;
    RAISE NOTICE 'ok - %', p_msg;
END $$;

CREATE FUNCTION tests_f2.login(p_uid uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    PERFORM set_config('request.jwt.claim.sub', p_uid::text, true);
    PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
    PERFORM set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
    PERFORM set_config('role', 'authenticated', true);
END $$;

CREATE FUNCTION tests_f2.logout() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    PERFORM set_config('request.jwt.claim.sub', '', true);
    PERFORM set_config('request.jwt.claim.role', '', true);
    PERFORM set_config('request.jwt.claims', '', true);
END $$;

GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA tests_f2 TO authenticated, anon, service_role;

-- ── Fixtures ─────────────────────────────────────────────────────────────────
-- o owner (Enterprise) of a cafe (b1), k cashier there, m member,
-- o2 owner of a second business (b2).
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-0000000f2a01', 'f2owner@t.test'),
  ('00000000-0000-0000-0000-0000000f2a02', 'f2cashier@t.test'),
  ('00000000-0000-0000-0000-0000000f2a03', 'f2owner2@t.test'),
  ('00000000-0000-0000-0000-0000000f2c01', 'f2member@t.test');
DELETE FROM public.profiles WHERE id IN (SELECT id FROM auth.users WHERE email LIKE 'f2%@t.test');

INSERT INTO public.profiles (id, full_name, role, phone_verified, gader_points, phone, status) VALUES
  ('00000000-0000-0000-0000-0000000f2a01', 'F2 Owner', 'merchant', true, 0, '+218910017001', 'Active'),
  ('00000000-0000-0000-0000-0000000f2a02', 'F2 Cashier', 'user', true, 0, '+218910017002', 'Active'),
  ('00000000-0000-0000-0000-0000000f2a03', 'F2 Owner 2', 'merchant', true, 0, '+218910017003', 'Active'),
  ('00000000-0000-0000-0000-0000000f2c01', 'F2 Member', 'user', true, 0, '+218910017004', 'Active')
ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, phone_verified = EXCLUDED.phone_verified,
    gader_points = EXCLUDED.gader_points, phone = EXCLUDED.phone, status = 'Active';

INSERT INTO public.businesses (id, name, region, category, claimed_by) VALUES
  ('00000000-0000-0000-0000-0000000f2b01', 'F2 Cafe', 'Tripoli', 'Cafe', '00000000-0000-0000-0000-0000000f2a01'),
  ('00000000-0000-0000-0000-0000000f2b02', 'F2 Shop', 'Tripoli', 'Shop', '00000000-0000-0000-0000-0000000f2a03');
INSERT INTO public.business_team_members (business_id, profile_id)
VALUES ('00000000-0000-0000-0000-0000000f2b01', '00000000-0000-0000-0000-0000000f2a02');
INSERT INTO public.subscriptions (profile_id, business_id, tier, status, expires_at) VALUES
  ('00000000-0000-0000-0000-0000000f2a01', '00000000-0000-0000-0000-0000000f2b01', 'Enterprise', 'Active', now() + interval '30 days'),
  ('00000000-0000-0000-0000-0000000f2a03', '00000000-0000-0000-0000-0000000f2b02', 'Enterprise', 'Active', now() + interval '30 days');

SELECT tests_f2.login('00000000-0000-0000-0000-0000000f2a01');
INSERT INTO public.merchant_coupons (id, business_id, created_by, offer_type, discount_value, initial_quantity,
                                     remaining_quantity, distribution_rule, status, title, mechanic, rules, target_tier, expiry_date) VALUES
  -- d1 walk-in promotion, 10 uses
  ('00000000-0000-0000-0000-0000000f2d01', '00000000-0000-0000-0000-0000000f2b01', '00000000-0000-0000-0000-0000000f2a01',
   'percentage', 20, 10, 10, 'VIP_SCAN', 'active', 'Summer 20%', 'promotion', '{"per_person_limit": 1}', 'ALL', now() + interval '30 days'),
  -- d2 welcome offer: no public code
  ('00000000-0000-0000-0000-0000000f2d02', '00000000-0000-0000-0000-0000000f2b01', '00000000-0000-0000-0000-0000000f2a01',
   'percentage', 10, 10, 10, 'VIP_SCAN', 'active', 'Welcome 10%', 'promotion', '{"per_person_limit": 1, "first_visit_only": true}', 'ALL', now() + interval '30 days'),
  -- d3 stamp card: no public code
  ('00000000-0000-0000-0000-0000000f2d03', '00000000-0000-0000-0000-0000000f2b01', '00000000-0000-0000-0000-0000000f2a01',
   'free_item', NULL, 10, 10, 'VIP_SCAN', 'active', 'Coffee card', 'stamp_card',
   '{"stamps_required": 8, "card_validity_days": 60}', 'ALL', now() + interval '30 days'),
  -- d4 quiet-hours promotion (its hours are set below)
  ('00000000-0000-0000-0000-0000000f2d04', '00000000-0000-0000-0000-0000000f2b01', '00000000-0000-0000-0000-0000000f2a01',
   'percentage', 15, 5, 5, 'VIP_SCAN', 'active', 'Quiet 15%', 'promotion',
   -- runs only during the hour 12 hours away from now (Libya time)
   jsonb_build_object('per_person_limit', 1, 'hours', jsonb_build_object(
        'from', (extract(hour FROM now() AT TIME ZONE 'Africa/Tripoli')::int + 12) % 24,
        'to',   (extract(hour FROM now() AT TIME ZONE 'Africa/Tripoli')::int + 13) % 24)),
   'ALL', now() + interval '30 days'),
  -- d5 promotion for Gold members only: no public code
  ('00000000-0000-0000-0000-0000000f2d05', '00000000-0000-0000-0000-0000000f2b01', '00000000-0000-0000-0000-0000000f2a01',
   'percentage', 25, 10, 10, 'VIP_SCAN', 'active', 'Gold 25%', 'promotion', '{"per_person_limit": 1}', 'GOLD_ONLY', now() + interval '30 days');
RESET ROLE;
SELECT tests_f2.logout();

-- ── 1. Who can call what ────────────────────────────────────────────────────
SELECT tests_f2.ok(NOT has_table_privilege('anon', 'public.promotion_codes', 'SELECT')
   AND NOT has_table_privilege('authenticated', 'public.promotion_codes', 'SELECT'),
  'nobody reads the code table directly');
SELECT tests_f2.ok(NOT has_function_privilege('anon', 'public.use_promotion_code(uuid, text)', 'EXECUTE'), 'visitors cannot use codes');
SELECT tests_f2.ok(has_function_privilege('anon', 'public.get_business_promotions(uuid)', 'EXECUTE'), 'visitors can see promotion cards');

-- ── 2. Setting codes ────────────────────────────────────────────────────────
SELECT tests_f2.login('00000000-0000-0000-0000-0000000f2a01');
SELECT tests_f2.ok((public.set_promotion_code('00000000-0000-0000-0000-0000000f2d01', ' summer20 ') ->> 'code') = 'SUMMER20',
  'the owner sets a code; spaces go and letters are capitalised');
SELECT tests_f2.ok((public.set_promotion_code('00000000-0000-0000-0000-0000000f2d02', 'HELLO10') ->> 'error_code') = 'welcome_offer',
  'a welcome offer cannot have a public code');
SELECT tests_f2.ok((public.set_promotion_code('00000000-0000-0000-0000-0000000f2d05', 'GOLD25') ->> 'error_code') = 'tier_only',
  'a promotion for one member level cannot have a public code');
SELECT tests_f2.ok((public.set_promotion_code('00000000-0000-0000-0000-0000000f2d03', 'STAMP1') ->> 'error_code') = 'not_promotion',
  'a stamp card cannot have a public code');
SELECT tests_f2.ok((public.set_promotion_code('00000000-0000-0000-0000-0000000f2d04', 'SUMMER20') ->> 'error_code') = 'code_taken',
  'two promotions of one business cannot share a code');
SELECT tests_f2.ok((public.set_promotion_code('00000000-0000-0000-0000-0000000f2d04', 'A!') ->> 'error_code') = 'bad_code',
  'bad characters are refused');
SELECT tests_f2.ok((public.set_promotion_code('00000000-0000-0000-0000-0000000f2d04', 'TAG-1234') ->> 'error_code') = 'bad_code',
  'TAG- is kept for Tagdeer coupons');
SELECT tests_f2.ok((public.set_promotion_code('00000000-0000-0000-0000-0000000f2d04', 'QUIET15') ->> 'success')::boolean,
  'the quiet-hours promotion gets its own code');
SELECT tests_f2.ok(jsonb_array_length(public.promotion_codes_for_business('00000000-0000-0000-0000-0000000f2b01')) = 2,
  'the studio lists the codes');
RESET ROLE;

SELECT tests_f2.login('00000000-0000-0000-0000-0000000f2a03');
SELECT tests_f2.ok(NOT (public.set_promotion_code('00000000-0000-0000-0000-0000000f2d01', 'MINE') ->> 'success')::boolean,
  'another business''s owner cannot change the code');
SELECT tests_f2.ok(jsonb_array_length(public.promotion_codes_for_business('00000000-0000-0000-0000-0000000f2b01')) = 0,
  'another business''s owner cannot list the codes');
RESET ROLE;
SELECT tests_f2.logout();

-- ── 3. Cards on the business page ───────────────────────────────────────────
SET LOCAL role anon;
SELECT public.get_business_promotions('00000000-0000-0000-0000-0000000f2b01') AS anon_cards \gset
RESET ROLE;
SELECT tests_f2.ok(jsonb_array_length(:'anon_cards'::jsonb) = 2, 'both coded promotions show as cards');
SELECT tests_f2.ok((:'anon_cards'::jsonb -> 0 -> 'code') = 'null'::jsonb AND (:'anon_cards'::jsonb -> 0 ->> 'code_hidden')::boolean,
  'a visitor sees the card but not the code');

SELECT tests_f2.login('00000000-0000-0000-0000-0000000f2c01');
SELECT tests_f2.ok(EXISTS (SELECT 1 FROM jsonb_array_elements(public.get_business_promotions('00000000-0000-0000-0000-0000000f2b01')) e
                           WHERE e ->> 'code' = 'SUMMER20' AND (e ->> 'uses')::int = 0 AND (e ->> 'uses_left')::int = 10),
  'a signed-in member sees the code, uses so far and uses left');
SELECT tests_f2.ok('00000000-0000-0000-0000-0000000f2b01'::uuid IN (SELECT public.businesses_with_public_promotions()),
  'Discover marks the cafe');
SELECT tests_f2.ok('00000000-0000-0000-0000-0000000f2b02'::uuid NOT IN (SELECT public.businesses_with_public_promotions()),
  'a business without a coded promotion is not marked');
SELECT tests_f2.ok(NOT (public.use_promotion_code('00000000-0000-0000-0000-0000000f2b01', 'SUMMER20') ->> 'success')::boolean,
  'a member cannot use a code on their own');
RESET ROLE;
SELECT tests_f2.logout();

-- ── 4. At the till ──────────────────────────────────────────────────────────
SELECT tests_f2.login('00000000-0000-0000-0000-0000000f2a02');
SELECT public.use_promotion_code('00000000-0000-0000-0000-0000000f2b01', 'summer20') AS used \gset
SELECT tests_f2.ok((:'used'::jsonb ->> 'success')::boolean AND (:'used'::jsonb ->> 'uses_left')::int = 9,
  'the cashier types the code and one use is taken');
SELECT tests_f2.ok((public.use_promotion_code('00000000-0000-0000-0000-0000000f2b01', 'NOPE') ->> 'error_code') = 'unknown_code',
  'an unknown code is refused');
SELECT tests_f2.ok((public.use_promotion_code('00000000-0000-0000-0000-0000000f2b01', 'QUIET15') ->> 'error_code') = 'outside_hours',
  'a quiet-hours promotion is refused outside its hours');
SELECT tests_f2.ok((public.use_promotion_code('00000000-0000-0000-0000-0000000f2b02', 'SUMMER20') ->> 'success')::boolean = false,
  'the code does not work at another business');
RESET ROLE;
SELECT tests_f2.logout();

SELECT tests_f2.ok((SELECT count(*) FROM public.promotion_code_uses WHERE program_id = '00000000-0000-0000-0000-0000000f2d01') = 1,
  'the use is recorded, with no member attached');
SELECT tests_f2.ok((SELECT COALESCE(sum(amount), 0) FROM public.gader_ledger WHERE profile_id IN ('00000000-0000-0000-0000-0000000f2c01', '00000000-0000-0000-0000-0000000f2a02')) = 0,
  'no Gader moves for a promotion code');

-- Use 7 more: 2 left of 10, which is the heads-up point (a fifth).
SELECT tests_f2.login('00000000-0000-0000-0000-0000000f2a02');
SELECT public.use_promotion_code('00000000-0000-0000-0000-0000000f2b01', 'SUMMER20') FROM generate_series(1, 7);
RESET ROLE;
SELECT tests_f2.logout();
SELECT tests_f2.ok((SELECT count(*) FROM public.notifications WHERE profile_id = '00000000-0000-0000-0000-0000000f2a01'
                     AND type = 'codes_low_stock' AND metadata ->> 'kind' = 'promotion_uses') = 1,
  'the owner gets one heads-up when a fifth of the uses is left');

SELECT tests_f2.login('00000000-0000-0000-0000-0000000f2a02');
SELECT public.use_promotion_code('00000000-0000-0000-0000-0000000f2b01', 'SUMMER20') FROM generate_series(1, 2);
SELECT tests_f2.ok((public.use_promotion_code('00000000-0000-0000-0000-0000000f2b01', 'SUMMER20') ->> 'error_code') = 'not_active',
  'once the uses run out the code stops');
RESET ROLE;
SELECT tests_f2.logout();
SELECT tests_f2.ok((SELECT status FROM public.merchant_coupons WHERE id = '00000000-0000-0000-0000-0000000f2d01') = 'exhausted',
  'the promotion ends by itself');
SELECT tests_f2.ok((SELECT count(*) FROM public.notifications WHERE profile_id = '00000000-0000-0000-0000-0000000f2a01'
                     AND type = 'codes_low_stock' AND metadata ->> 'kind' = 'promotion_uses') = 1,
  'still only one heads-up');
SELECT tests_f2.ok('00000000-0000-0000-0000-0000000f2b01'::uuid IN (SELECT public.businesses_with_public_promotions()),
  'the quiet-hours promotion still marks the cafe');

-- Ended by date.
UPDATE public.merchant_coupons SET expiry_date = now() - interval '1 minute' WHERE id = '00000000-0000-0000-0000-0000000f2d04';
SELECT tests_f2.ok(NOT ('00000000-0000-0000-0000-0000000f2b01'::uuid IN (SELECT public.businesses_with_public_promotions())),
  'no mark once every coded promotion has ended');
SELECT tests_f2.ok(jsonb_array_length(public.get_business_promotions('00000000-0000-0000-0000-0000000f2b01')) = 0,
  'no cards once they have ended');

-- Clearing a code makes it Gader Pass only again.
UPDATE public.merchant_coupons SET expiry_date = now() + interval '5 days' WHERE id = '00000000-0000-0000-0000-0000000f2d04';
SELECT tests_f2.login('00000000-0000-0000-0000-0000000f2a01');
SELECT tests_f2.ok((public.set_promotion_code('00000000-0000-0000-0000-0000000f2d04', '') ->> 'success')::boolean, 'the owner clears the code');
RESET ROLE;
SELECT tests_f2.logout();
SELECT tests_f2.ok(NOT EXISTS (SELECT 1 FROM public.promotion_codes WHERE program_id = '00000000-0000-0000-0000-0000000f2d04'),
  'the code is gone');

ROLLBACK;
