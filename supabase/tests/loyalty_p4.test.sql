-- Integration tests for 20261217000100_loyalty_p4_mechanics.sql
-- Run by supabase/tests/replay.sh against a throwaway local database.
-- Everything runs in one transaction that is rolled back at the end.

\set ON_ERROR_STOP 1
BEGIN;

CREATE SCHEMA tests_p4;
GRANT USAGE ON SCHEMA tests_p4 TO authenticated, anon, service_role;

CREATE FUNCTION tests_p4.ok(p_cond boolean, p_msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    IF p_cond IS NOT TRUE THEN
        RAISE EXCEPTION 'ASSERTION FAILED: %', p_msg;
    END IF;
    RAISE NOTICE 'ok - %', p_msg;
END $$;

CREATE FUNCTION tests_p4.login(p_uid uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    PERFORM set_config('request.jwt.claim.sub', p_uid::text, true);
    PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
    PERFORM set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
    PERFORM set_config('role', 'authenticated', true);
END $$;

CREATE FUNCTION tests_p4.as_service() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    PERFORM set_config('request.jwt.claim.sub', '', true);
    PERFORM set_config('request.jwt.claim.role', 'service_role', true);
    PERFORM set_config('request.jwt.claims', '{"role":"service_role"}', true);
END $$;

CREATE FUNCTION tests_p4.logout() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    PERFORM set_config('request.jwt.claim.sub', '', true);
    PERFORM set_config('request.jwt.claim.role', '', true);
    PERFORM set_config('request.jwt.claims', '', true);
END $$;

GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA tests_p4 TO authenticated, anon, service_role;

-- C (20270106000100) needs a recent Gader Pass scan to use a coupon by its code; this file tests the rest of redemption.
INSERT INTO public.platform_config (key, value) VALUES ('coupon_redeem_needs_pass', 'false'::jsonb)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;

-- ── Fixtures ─────────────────────────────────────────────────────────────────
-- a1 Enterprise owner of b1 (unlimited programs), a2 cashier at b1,
-- c1 verified Bronze customer, c2 verified Gold customer, c3 unverified,
-- f1 Free owner of b2.
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-0000000004a1', 'p4owner@t.test'),
  ('00000000-0000-0000-0000-0000000004a2', 'p4cashier@t.test'),
  ('00000000-0000-0000-0000-0000000004c1', 'p4cust@t.test'),
  ('00000000-0000-0000-0000-0000000004c2', 'p4gold@t.test'),
  ('00000000-0000-0000-0000-0000000004c3', 'p4unverified@t.test'),
  ('00000000-0000-0000-0000-0000000004f1', 'p4free@t.test');
DELETE FROM public.profiles WHERE id IN (SELECT id FROM auth.users WHERE email LIKE 'p4%@t.test');

INSERT INTO public.profiles (id, full_name, role, phone_verified, gader_points, phone, status) VALUES
  ('00000000-0000-0000-0000-0000000004a1', 'P4 Owner', 'merchant', true, 0, '+218910004001', 'Active'),
  ('00000000-0000-0000-0000-0000000004a2', 'P4 Cashier', 'user', true, 0, '+218910004002', 'Active'),
  ('00000000-0000-0000-0000-0000000004c1', 'P4 Customer', 'user', true, 300, '+218910004003', 'Active'),
  ('00000000-0000-0000-0000-0000000004c2', 'P4 Gold', 'user', true, 6000, '+218910004004', 'Active'),
  ('00000000-0000-0000-0000-0000000004c3', 'P4 Unverified', 'user', false, 0, NULL, 'Active'),
  ('00000000-0000-0000-0000-0000000004f1', 'P4 Free', 'merchant', true, 0, '+218910004006', 'Active')
ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, phone_verified = EXCLUDED.phone_verified,
    gader_points = EXCLUDED.gader_points, phone = EXCLUDED.phone, status = 'Active';

-- G3 (20261220000100) adds tier gates (account age, businesses voted at).
-- They have their own tests in g3_tier_rules.test.sql; here tiers follow Gader only.
UPDATE public.platform_config SET value = '{}'::jsonb WHERE key = 'tier_gates';

INSERT INTO public.businesses (id, name, region, category, claimed_by) VALUES
  ('00000000-0000-0000-0000-0000000004b1', 'P4 Cafe', 'Tripoli', 'Cafe', '00000000-0000-0000-0000-0000000004a1'),
  ('00000000-0000-0000-0000-0000000004b2', 'P4 Free Shop', 'Tripoli', 'Cafe', '00000000-0000-0000-0000-0000000004f1');

INSERT INTO public.business_team_members (business_id, profile_id)
VALUES ('00000000-0000-0000-0000-0000000004b1', '00000000-0000-0000-0000-0000000004a2');

INSERT INTO public.subscriptions (profile_id, business_id, tier, status, expires_at)
VALUES ('00000000-0000-0000-0000-0000000004a1', '00000000-0000-0000-0000-0000000004b1', 'Enterprise', 'Active', now() + interval '30 days');

-- ── 1. Programs: matrix, rules, plans ────────────────────────────────────────
SELECT tests_p4.login('00000000-0000-0000-0000-0000000004a1');

INSERT INTO public.merchant_coupons (id, business_id, created_by, offer_type, discount_value, item_name, initial_quantity, remaining_quantity,
                                     distribution_rule, status, title, validity_days, mechanic, rules, target_tier, expiry_date) VALUES
  -- pool promotion, one use per person
  ('00000000-0000-0000-0000-0000000004d1', '00000000-0000-0000-0000-0000000004b1', '00000000-0000-0000-0000-0000000004a1',
   'percentage', 15, NULL, 20, 20, 'PUBLIC_POOL', 'active', 'Ramadan 15%', 14, 'promotion', '{"per_person_limit": 1}', 'ALL', now() + interval '20 days'),
  -- walk-in stamp card: 3 stamps, reward a free coffee
  ('00000000-0000-0000-0000-0000000004d2', '00000000-0000-0000-0000-0000000004b1', '00000000-0000-0000-0000-0000000004a1',
   'free_item', NULL, 'Coffee', 10, 10, 'VIP_SCAN', 'active', 'Coffee card', 14, 'stamp_card', '{"stamps_required": 3, "card_validity_days": 60}', 'ALL', NULL),
  -- walk-in tier perk for Gold and above
  ('00000000-0000-0000-0000-0000000004d3', '00000000-0000-0000-0000-0000000004b1', '00000000-0000-0000-0000-0000000004a1',
   'percentage', 10, NULL, 100, 100, 'VIP_SCAN', 'active', 'Gold 10%', 14, 'tier_perk', '{}', 'GOLD_ONLY', NULL),
  -- walk-in buy 2 get 1
  ('00000000-0000-0000-0000-0000000004d4', '00000000-0000-0000-0000-0000000004b1', '00000000-0000-0000-0000-0000000004a1',
   'free_item', NULL, 'Croissant', 50, 50, 'VIP_SCAN', 'active', 'Buy 2 croissants', 14, 'buy_x_get_y',
   '{"buy_quantity": 2, "buy_item": "Croissant", "get_quantity": 1, "get_item": "Croissant"}', 'ALL', NULL),
  -- walk-in promotion
  ('00000000-0000-0000-0000-0000000004d5', '00000000-0000-0000-0000-0000000004b1', '00000000-0000-0000-0000-0000000004a1',
   'fixed', 5, NULL, 50, 50, 'VIP_SCAN', 'active', 'Weekend 5 LYD', 14, 'promotion', '{"per_person_limit": 2}', 'ALL', now() + interval '5 days'),
  -- pool buy 2 get 1
  ('00000000-0000-0000-0000-0000000004d6', '00000000-0000-0000-0000-0000000004b1', '00000000-0000-0000-0000-0000000004a1',
   'free_item', NULL, 'Juice', 20, 20, 'PUBLIC_POOL', 'active', 'Buy 2 juices', 14, 'buy_x_get_y',
   '{"buy_quantity": 2, "buy_item": "Juice", "get_quantity": 1}', 'ALL', NULL);
SELECT tests_p4.ok((SELECT count(*) FROM public.loyalty_programs WHERE business_id = '00000000-0000-0000-0000-0000000004b1') = 6,
  'Enterprise owner creates one program of each new mechanic');

DO $$ BEGIN
  INSERT INTO public.merchant_coupons (business_id, created_by, offer_type, discount_value, initial_quantity, remaining_quantity, distribution_rule, status, title, mechanic, rules)
  VALUES ('00000000-0000-0000-0000-0000000004b1', '00000000-0000-0000-0000-0000000004a1', 'percentage', 5, 5, 5, 'PUBLIC_POOL', 'active', 'x', 'promotion', '{}');
  RAISE EXCEPTION 'ASSERTION FAILED: promotion without end date accepted';
EXCEPTION WHEN check_violation THEN RAISE NOTICE 'ok - a promotion needs an end date';
END $$;

DO $$ BEGIN
  INSERT INTO public.merchant_coupons (business_id, created_by, offer_type, discount_value, initial_quantity, remaining_quantity, distribution_rule, status, title, mechanic, rules)
  VALUES ('00000000-0000-0000-0000-0000000004b1', '00000000-0000-0000-0000-0000000004a1', 'percentage', 5, 5, 5, 'PUBLIC_POOL', 'active', 'x', 'stamp_card', '{"stamps_required": 5, "card_validity_days": 30}');
  RAISE EXCEPTION 'ASSERTION FAILED: pool stamp card accepted';
EXCEPTION WHEN check_violation THEN RAISE NOTICE 'ok - stamp cards are walk-in only';
END $$;

DO $$ BEGIN
  INSERT INTO public.merchant_coupons (business_id, created_by, offer_type, discount_value, initial_quantity, remaining_quantity, distribution_rule, status, title, mechanic, rules)
  VALUES ('00000000-0000-0000-0000-0000000004b1', '00000000-0000-0000-0000-0000000004a1', 'percentage', 5, 5, 5, 'RESOLUTION_ONLY', 'active', 'x', 'buy_x_get_y', '{"buy_quantity": 2, "buy_item": "Tea", "get_quantity": 1}');
  RAISE EXCEPTION 'ASSERTION FAILED: apology buy-x-get-y accepted';
EXCEPTION WHEN check_violation THEN RAISE NOTICE 'ok - apology programs stay plain coupons';
END $$;

DO $$ BEGIN
  INSERT INTO public.merchant_coupons (business_id, created_by, offer_type, discount_value, initial_quantity, remaining_quantity, distribution_rule, status, title, mechanic, rules, target_tier)
  VALUES ('00000000-0000-0000-0000-0000000004b1', '00000000-0000-0000-0000-0000000004a1', 'percentage', 5, 5, 5, 'VIP_SCAN', 'active', 'x', 'tier_perk', '{}', 'ALL');
  RAISE EXCEPTION 'ASSERTION FAILED: tier perk for everyone accepted';
EXCEPTION WHEN check_violation THEN RAISE NOTICE 'ok - a tier perk targets Silver, Gold or VIP';
END $$;

DO $$ BEGIN
  INSERT INTO public.merchant_coupons (business_id, created_by, offer_type, discount_value, initial_quantity, remaining_quantity, distribution_rule, status, title, mechanic, rules)
  VALUES ('00000000-0000-0000-0000-0000000004b1', '00000000-0000-0000-0000-0000000004a1', 'percentage', 5, 5, 5, 'VIP_SCAN', 'active', 'x', 'buy_x_get_y', '{"buy_quantity": 2.5, "buy_item": "Tea", "get_quantity": 1}');
  RAISE EXCEPTION 'ASSERTION FAILED: fractional buy quantity accepted';
EXCEPTION WHEN check_violation THEN RAISE NOTICE 'ok - Buy X get Y quantities are whole numbers';
END $$;

DO $$ BEGIN
  UPDATE public.merchant_coupons SET rules = '{"per_person_limit": 3}' WHERE id = '00000000-0000-0000-0000-0000000004d1';
  RAISE EXCEPTION 'ASSERTION FAILED: rules of a live program changed';
EXCEPTION WHEN raise_exception THEN RAISE NOTICE 'ok - rules of a live program are frozen';
END $$;

SELECT tests_p4.ok((public.enforce_subscription_campaign_limits(
    p_business_id => '00000000-0000-0000-0000-0000000004b1', p_quantity => 10, p_target_tier => 'ALL',
    p_distribution_rule => 'VIP_SCAN', p_mechanic => 'stamp_card') ->> 'success')::boolean,
  'pre-check accepts a walk-in stamp card on Enterprise');
SELECT tests_p4.ok(NOT (public.enforce_subscription_campaign_limits(
    p_business_id => '00000000-0000-0000-0000-0000000004b1', p_distribution_rule => 'PUBLIC_POOL', p_mechanic => 'tier_perk') ->> 'success')::boolean,
  'pre-check refuses a pool tier perk');
SELECT tests_p4.ok((public.enforce_subscription_campaign_limits('00000000-0000-0000-0000-0000000004b1', 10, 'ALL', 'PUBLIC_POOL') ->> 'success')::boolean,
  'pre-check still answers the four-argument call');
RESET ROLE;

SELECT tests_p4.login('00000000-0000-0000-0000-0000000004f1');
SELECT tests_p4.ok(NOT (public.enforce_subscription_campaign_limits(
    p_business_id => '00000000-0000-0000-0000-0000000004b2', p_quantity => 10, p_target_tier => 'ALL',
    p_distribution_rule => 'VIP_SCAN', p_mechanic => 'promotion') ->> 'success')::boolean,
  'Free: pre-check refuses the new mechanics');
DO $$ BEGIN
  INSERT INTO public.merchant_coupons (business_id, created_by, offer_type, discount_value, initial_quantity, remaining_quantity, distribution_rule, status, title, mechanic, rules)
  VALUES ('00000000-0000-0000-0000-0000000004b2', '00000000-0000-0000-0000-0000000004f1', 'percentage', 5, 5, 5, 'VIP_SCAN', 'active', 'x', 'stamp_card', '{"stamps_required": 5, "card_validity_days": 30}');
  RAISE EXCEPTION 'ASSERTION FAILED: Free plan created a stamp card';
EXCEPTION WHEN raise_exception THEN RAISE NOTICE 'ok - Free plan cannot create stamp cards';
END $$;
INSERT INTO public.merchant_coupons (business_id, created_by, offer_type, discount_value, initial_quantity, remaining_quantity, distribution_rule, status, title)
VALUES ('00000000-0000-0000-0000-0000000004b2', '00000000-0000-0000-0000-0000000004f1', 'percentage', 5, 5, 5, 'VIP_SCAN', 'active', 'Free coupon');
SELECT tests_p4.ok(true, 'Free plan still creates coupons');
RESET ROLE;
SELECT tests_p4.logout();

-- ── 2. Issue path and pool ───────────────────────────────────────────────────
SELECT public._issue_coupon_from_campaign('00000000-0000-0000-0000-0000000004d1', '00000000-0000-0000-0000-0000000004c1', 'POOL', 'vote_reward', NULL, NULL, 1.0) AS promo \gset
SELECT tests_p4.ok((:'promo'::jsonb ->> 'success')::boolean AND :'promo'::jsonb ->> 'mechanic' = 'promotion', 'a pool promotion reaches a wallet');
SELECT tests_p4.ok(public._program_person_limit_reached('00000000-0000-0000-0000-0000000004d1', '00000000-0000-0000-0000-0000000004c1'),
  'the per-person limit is now reached');
SELECT public._issue_coupon_from_campaign('00000000-0000-0000-0000-0000000004d1', '00000000-0000-0000-0000-0000000004c1', 'POOL', 'vote_reward', NULL, NULL, 1.0) AS promo2 \gset
SELECT tests_p4.ok(:'promo2'::jsonb ->> 'error_code' = 'per_person_limit', 'a second copy of the promotion is refused');
SELECT tests_p4.ok(NOT (public._issue_coupon_from_campaign('00000000-0000-0000-0000-0000000004d2', '00000000-0000-0000-0000-0000000004c1', 'DIRECT', 'merchant_direct', NULL, NULL, 1.0) ->> 'success')::boolean,
  'stamp cards are not issued as plain coupons');
SELECT tests_p4.ok(NOT (public._issue_coupon_from_campaign('00000000-0000-0000-0000-0000000004d3', '00000000-0000-0000-0000-0000000004c2', 'DIRECT', 'merchant_direct', NULL, NULL, 1.0) ->> 'success')::boolean,
  'tier perks are not issued to wallets');

-- ── 3. Walk-in: scans stamp cards ────────────────────────────────────────────
SELECT tests_p4.login('00000000-0000-0000-0000-0000000004c1');
SELECT public.issue_gader_pass_token('fp-p4-c1') ->> 'token' AS tok1 \gset
RESET ROLE;
SELECT tests_p4.login('00000000-0000-0000-0000-0000000004c2');
SELECT public.issue_gader_pass_token('fp-p4-c2') ->> 'token' AS tok2 \gset
RESET ROLE;

-- c2 already holds a card with 2 of 3 stamps from earlier days.
INSERT INTO public.stamp_cards (id, program_id, business_id, user_id, stamps_count, stamps_required, expires_at)
VALUES ('00000000-0000-0000-0000-0000000004e2', '00000000-0000-0000-0000-0000000004d2', '00000000-0000-0000-0000-0000000004b1',
        '00000000-0000-0000-0000-0000000004c2', 2, 3, now() + interval '30 days');

SELECT tests_p4.login('00000000-0000-0000-0000-0000000004a2');
SELECT public.grant_direct_coupon('00000000-0000-0000-0000-0000000004d2', '00000000-0000-0000-0000-0000000004c1', '00000000-0000-0000-0000-0000000004a2') AS gd \gset
SELECT tests_p4.ok(NOT (:'gd'::jsonb ->> 'success')::boolean AND :'gd'::jsonb ->> 'error' LIKE 'Stamp cards fill up%',
  'walk-in grant points stamp cards to the scan');

SELECT public.scan_gader_pass(:'tok1', '00000000-0000-0000-0000-0000000004b1') AS s1 \gset
SELECT tests_p4.ok((:'s1'::jsonb ->> 'success')::boolean, 'cashier scans the customer');
SELECT tests_p4.ok(jsonb_array_length(:'s1'::jsonb -> 'stamps') = 1
   AND (:'s1'::jsonb -> 'stamps' -> 0 ->> 'stamps_count')::int = 1
   AND (:'s1'::jsonb -> 'stamps' -> 0 ->> 'stamped_this_visit')::boolean,
  'first scan starts a card with one stamp and the scanner sees it');

SELECT public.scan_gader_pass(:'tok1', '00000000-0000-0000-0000-0000000004b1') AS s1r \gset
SELECT tests_p4.ok((:'s1r'::jsonb ->> 'replay')::boolean AND (:'s1r'::jsonb -> 'stamps' -> 0 ->> 'stamps_count')::int = 1,
  'a replayed scan shows the card without a second stamp');

SELECT public.scan_gader_pass(:'tok2', '00000000-0000-0000-0000-0000000004b1') AS s2 \gset
SELECT tests_p4.ok((:'s2'::jsonb -> 'stamps' -> 0 ->> 'status') = 'completed'
   AND (:'s2'::jsonb -> 'stamps' -> 0 ->> 'reward_serial') IS NOT NULL,
  'the third stamp fills the card and the scanner sees the reward');
RESET ROLE;
SELECT tests_p4.logout();

SELECT tests_p4.ok((SELECT remaining_quantity FROM public.merchant_coupons WHERE id = '00000000-0000-0000-0000-0000000004d2') = 9,
  'starting a card reserves one reward; filling it takes no more stock');
SELECT tests_p4.ok((SELECT claimed_count FROM public.merchant_coupons WHERE id = '00000000-0000-0000-0000-0000000004d2') = 1,
  'the reward counts as claimed');
SELECT tests_p4.ok((SELECT uc.source = 'DIRECT' AND uc.status = 'ACTIVE' AND uc.anchor_visit_id IS NOT NULL
                    FROM public.stamp_cards sc JOIN public.user_coupons uc ON uc.id = sc.reward_entitlement_id
                    WHERE sc.id = '00000000-0000-0000-0000-0000000004e2'),
  'the reward is an active wallet coupon anchored to the visit');
SELECT tests_p4.ok((SELECT count(*) FROM public.stamp_ledger sl JOIN public.stamp_cards sc ON sc.id = sl.card_id
                    WHERE sc.user_id = '00000000-0000-0000-0000-0000000004c1') = 1,
  'the ledger holds one stamp for the first customer');

-- A second signed visit the same day adds no stamp.
INSERT INTO public.business_interactions (business_id, profile_id, interaction_type, scanned_by, pass_token_id, earned_points, gader_awarded, created_at)
SELECT business_id, profile_id, 'scan', scanned_by, pass_token_id, false, 0, created_at + interval '1 millisecond'
FROM public.business_interactions WHERE id = (:'s1'::jsonb ->> 'visit_id')::uuid
RETURNING id AS v1b \gset
SELECT public._stamp_walk_in_visit(:'v1b');
SELECT public._stamp_summary_for_visit(:'v1b') AS sum1b \gset
SELECT tests_p4.ok((:'sum1b'::jsonb -> 0 ->> 'stamps_count')::int = 1 AND NOT (:'sum1b'::jsonb -> 0 ->> 'stamped_this_visit')::boolean,
  'a second visit the same day adds no stamp');

DO $$ BEGIN
  UPDATE public.stamp_ledger SET stamp_day = stamp_day - 1;
  RAISE EXCEPTION 'ASSERTION FAILED: ledger updated';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'ok - the stamp ledger is append-only';
END $$;

-- Unverified customers collect no stamps.
INSERT INTO public.business_interactions (business_id, profile_id, interaction_type, scanned_by, pass_token_id, earned_points, gader_awarded)
SELECT '00000000-0000-0000-0000-0000000004b1', '00000000-0000-0000-0000-0000000004c3', 'scan', '00000000-0000-0000-0000-0000000004a2', id, false, 0
FROM public.gader_pass_tokens LIMIT 1
RETURNING id AS v3 \gset
SELECT public._stamp_walk_in_visit(:'v3');
SELECT tests_p4.ok(NOT EXISTS (SELECT 1 FROM public.stamp_cards WHERE user_id = '00000000-0000-0000-0000-0000000004c3'),
  'unverified customers collect no stamps');

-- Customers see their own cards only.
SELECT tests_p4.login('00000000-0000-0000-0000-0000000004c1');
SELECT tests_p4.ok((SELECT count(*) FROM public.stamp_cards) = 1, 'a customer sees only their own card');
SELECT public.get_my_stamp_cards() AS mine \gset
SELECT tests_p4.ok(jsonb_array_length(:'mine'::jsonb) = 1 AND :'mine'::jsonb -> 0 ->> 'business_name' = 'P4 Cafe',
  'the wallet read model names the business');
DO $$ BEGIN
  INSERT INTO public.stamp_cards (program_id, business_id, user_id, stamps_required, expires_at)
  VALUES ('00000000-0000-0000-0000-0000000004d2', '00000000-0000-0000-0000-0000000004b1', '00000000-0000-0000-0000-0000000004c1', 3, now());
  RAISE EXCEPTION 'ASSERTION FAILED: customer wrote a stamp card';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'ok - customers cannot write stamp cards';
END $$;
RESET ROLE;
SELECT tests_p4.logout();

-- ── 4. Counter offers ────────────────────────────────────────────────────────
SELECT tests_p4.login('00000000-0000-0000-0000-0000000004c1');
SELECT tests_p4.ok(NOT (public.apply_walk_in_offer('00000000-0000-0000-0000-0000000004d5', '00000000-0000-0000-0000-0000000004c2') ->> 'success')::boolean,
  'customers cannot apply counter offers');
RESET ROLE;

SELECT tests_p4.login('00000000-0000-0000-0000-0000000004a2');
SELECT public.apply_walk_in_offer('00000000-0000-0000-0000-0000000004d3', '00000000-0000-0000-0000-0000000004c1') AS perk_low \gset
SELECT tests_p4.ok(:'perk_low'::jsonb ->> 'error_code' = 'tier_not_met', 'a Gold perk is refused to a Bronze member');
SELECT public.apply_walk_in_offer('00000000-0000-0000-0000-0000000004d3', '00000000-0000-0000-0000-0000000004c2') AS perk \gset
SELECT tests_p4.ok((:'perk'::jsonb ->> 'success')::boolean, 'a Gold perk is applied to a Gold member');
SELECT tests_p4.ok(NOT (public.apply_walk_in_offer('00000000-0000-0000-0000-0000000004d3', '00000000-0000-0000-0000-0000000004c2') ->> 'success')::boolean,
  'a perk is applied once per visit');

SELECT public.apply_walk_in_offer('00000000-0000-0000-0000-0000000004d4', '00000000-0000-0000-0000-0000000004c1') AS bx0 \gset
SELECT tests_p4.ok(:'bx0'::jsonb ->> 'error_code' = 'basket_confirmation_required', 'Buy X get Y waits for the basket');
SELECT public.apply_walk_in_offer('00000000-0000-0000-0000-0000000004d4', '00000000-0000-0000-0000-0000000004c1', true) AS bx1 \gset
SELECT tests_p4.ok((:'bx1'::jsonb ->> 'success')::boolean, 'Buy X get Y is applied once the basket is confirmed');

SELECT public.apply_walk_in_offer('00000000-0000-0000-0000-0000000004d5', '00000000-0000-0000-0000-0000000004c1') AS pr \gset
SELECT tests_p4.ok((:'pr'::jsonb ->> 'success')::boolean, 'a walk-in promotion is applied at the counter');
SELECT tests_p4.ok(NOT (public.apply_walk_in_offer('00000000-0000-0000-0000-0000000004d2', '00000000-0000-0000-0000-0000000004c1') ->> 'success')::boolean,
  'stamp cards are not applied at the counter');
SELECT tests_p4.ok(NOT (public.apply_walk_in_offer('00000000-0000-0000-0000-0000000004d5', '00000000-0000-0000-0000-0000000004c3') ->> 'success')::boolean,
  'unverified customers get no counter offers');
RESET ROLE;
SELECT tests_p4.logout();

SELECT tests_p4.ok((SELECT uc.status = 'REDEEMED' AND uc.source = 'COUNTER' AND uc.anchor_visit_id IS NOT NULL
                    FROM public.user_coupons uc WHERE uc.id = (:'perk'::jsonb ->> 'entitlement_id')::uuid),
  'a counter offer is issued and redeemed in one step');
SELECT tests_p4.ok((SELECT count(*) FROM public.redemption_events re
                    WHERE re.program_id IN ('00000000-0000-0000-0000-0000000004d3', '00000000-0000-0000-0000-0000000004d4', '00000000-0000-0000-0000-0000000004d5')
                      AND re.gader_awarded = 0 AND re.attested_by = '00000000-0000-0000-0000-0000000004a2') = 3,
  'each counter offer is a redemption event attested by the cashier, with no Gader');
SELECT tests_p4.ok(NOT EXISTS (SELECT 1 FROM public.notifications WHERE profile_id = '00000000-0000-0000-0000-0000000004a1' AND type = 'coupon_redeemed'),
  'counter offers send the owner no "coupon used" notification');
SELECT tests_p4.ok(NOT EXISTS (SELECT 1 FROM public.notifications
                               WHERE profile_id IN ('00000000-0000-0000-0000-0000000004c1', '00000000-0000-0000-0000-0000000004c2')
                                 AND (metadata ->> 'campaign_id') IN ('00000000-0000-0000-0000-0000000004d3', '00000000-0000-0000-0000-0000000004d5')),
  'counter offers send the customer no wallet notification');

-- ── 5. Redeeming a pool Buy X get Y ──────────────────────────────────────────
SELECT public._issue_coupon_from_campaign('00000000-0000-0000-0000-0000000004d6', '00000000-0000-0000-0000-0000000004c2', 'POOL', 'vote_reward', NULL, NULL, 1.0) ->> 'serial' AS bxs \gset
SELECT gader_points AS g_before FROM public.profiles WHERE id = '00000000-0000-0000-0000-0000000004c2' \gset
SELECT tests_p4.login('00000000-0000-0000-0000-0000000004a2');
SELECT public.redeem_coupon(:'bxs', '00000000-0000-0000-0000-0000000004b1') AS rd0 \gset
SELECT tests_p4.ok(:'rd0'::jsonb ->> 'error_code' = 'basket_confirmation_required', 'redeeming Buy X get Y waits for the basket');
SELECT public.redeem_coupon(:'bxs', '00000000-0000-0000-0000-0000000004b1', true) AS rd1 \gset
SELECT tests_p4.ok((:'rd1'::jsonb ->> 'success')::boolean AND (:'rd1'::jsonb ->> 'points_awarded')::int = 15,
  'with the basket confirmed it redeems and pays the pool Gader');
RESET ROLE;
SELECT tests_p4.logout();
SELECT tests_p4.ok((SELECT gader_points FROM public.profiles WHERE id = '00000000-0000-0000-0000-0000000004c2') = :g_before + 15,
  'Gader credited once');

-- ── 6. Expiry returns reserved stock ─────────────────────────────────────────
UPDATE public.stamp_cards SET expires_at = now() - interval '1 minute'
WHERE user_id = '00000000-0000-0000-0000-0000000004c1' AND status = 'active';
SELECT tests_p4.as_service();
SELECT tests_p4.ok(public.expire_stamp_cards() = 1, 'the expiry job ends one unfilled card');
SELECT tests_p4.ok(current_setting('request.jwt.claim.role', true) = 'service_role', 'the job restores the caller role');
SELECT tests_p4.logout();
SELECT tests_p4.ok((SELECT remaining_quantity FROM public.merchant_coupons WHERE id = '00000000-0000-0000-0000-0000000004d2') = 10,
  'its reserved reward goes back into stock');

-- ── 7. Privileges ────────────────────────────────────────────────────────────
SELECT tests_p4.ok(NOT has_function_privilege('anon', 'public.apply_walk_in_offer(uuid, uuid, boolean)', 'EXECUTE'), 'anon cannot apply counter offers');
SELECT tests_p4.ok(NOT has_function_privilege('authenticated', 'public._stamp_walk_in_visit(uuid)', 'EXECUTE'), 'users cannot stamp directly');
SELECT tests_p4.ok(NOT has_function_privilege('authenticated', 'public.expire_stamp_cards()', 'EXECUTE'), 'users cannot run the expiry job');
SELECT tests_p4.ok(NOT has_function_privilege('authenticated', 'public._issue_stamp_reward(uuid, uuid)', 'EXECUTE'), 'users cannot issue rewards');
SELECT tests_p4.ok(NOT EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'redeem_coupon' AND pronargs = 2), 'one redeem_coupon remains');

ROLLBACK;
