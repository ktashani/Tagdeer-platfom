-- Integration tests for 20261212000100_loyalty_p0_scan_integrity_and_channels.sql
-- Run by supabase/tests/replay.sh against a throwaway local database.
-- Everything runs in one transaction that is rolled back at the end.

\set ON_ERROR_STOP 1
BEGIN;

CREATE SCHEMA tests;
GRANT USAGE ON SCHEMA tests TO authenticated, anon, service_role;

CREATE FUNCTION tests.ok(p_cond boolean, p_msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    IF p_cond IS NOT TRUE THEN
        RAISE EXCEPTION 'ASSERTION FAILED: %', p_msg;
    END IF;
    RAISE NOTICE 'ok - %', p_msg;
END $$;

-- Act as a signed-in user (both claim styles: local image and hosted auth.uid()).
CREATE FUNCTION tests.login(p_uid uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    PERFORM set_config('request.jwt.claim.sub', p_uid::text, true);
    PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
    PERFORM set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
    PERFORM set_config('role', 'authenticated', true);
END $$;

CREATE FUNCTION tests.logout() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    PERFORM set_config('request.jwt.claim.sub', '', true);
    PERFORM set_config('request.jwt.claim.role', '', true);
    PERFORM set_config('request.jwt.claims', '', true);
END $$;

GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA tests TO authenticated, anon, service_role;

-- C (20270106000100) needs a recent Gader Pass scan to use a coupon by its code; this file tests the rest of redemption.
INSERT INTO public.platform_config (key, value) VALUES ('coupon_redeem_needs_pass', 'false'::jsonb)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;

-- ── Fixtures ────────────────────────────────────────────────────────────────
-- owner (Pro), cashier (team member), customer (verified), unverified customer,
-- stranger, and 4 "farm" accounts.
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-0000000000a1', 'owner@t.test'),
  ('00000000-0000-0000-0000-0000000000a2', 'cashier@t.test'),
  ('00000000-0000-0000-0000-0000000000c1', 'cust@t.test'),
  ('00000000-0000-0000-0000-0000000000c2', 'unverified@t.test'),
  ('00000000-0000-0000-0000-0000000000c3', 'stranger@t.test'),
  ('00000000-0000-0000-0000-0000000000f1', 'f1@t.test'),
  ('00000000-0000-0000-0000-0000000000f2', 'f2@t.test'),
  ('00000000-0000-0000-0000-0000000000f3', 'f3@t.test'),
  ('00000000-0000-0000-0000-0000000000f4', 'f4@t.test');
-- on_auth_user_created already made default profiles; the fixtures below define their own.
DELETE FROM public.profiles WHERE id IN (SELECT id FROM auth.users WHERE email LIKE '%@t.test');

INSERT INTO public.profiles (id, full_name, role, phone_verified, gader_points, phone, status) VALUES
  ('00000000-0000-0000-0000-0000000000a1', 'Owner', 'merchant', true, 0, '+218910000001', 'Active'),
  ('00000000-0000-0000-0000-0000000000a2', 'Cashier', 'user', true, 0, '+218910000002', 'Active'),
  ('00000000-0000-0000-0000-0000000000c1', 'Customer', 'user', true, 100, '+218910000003', 'Active'),
  ('00000000-0000-0000-0000-0000000000c2', 'Unverified', 'user', false, 0, NULL, 'Active'),
  ('00000000-0000-0000-0000-0000000000c3', 'Stranger', 'merchant', true, 0, NULL, 'Active'),
  ('00000000-0000-0000-0000-0000000000f1', 'F1', 'user', true, 0, NULL, 'Active'),
  ('00000000-0000-0000-0000-0000000000f2', 'F2', 'user', true, 0, NULL, 'Active'),
  ('00000000-0000-0000-0000-0000000000f3', 'F3', 'user', true, 0, NULL, 'Active'),
  ('00000000-0000-0000-0000-0000000000f4', 'F4', 'user', true, 0, NULL, 'Active');

INSERT INTO public.businesses (id, name, region, category, claimed_by) VALUES
  ('00000000-0000-0000-0000-0000000000b1', 'Cafe Test', 'Tripoli', 'Cafe', '00000000-0000-0000-0000-0000000000a1'),
  ('00000000-0000-0000-0000-0000000000b2', 'Other Shop', 'Tripoli', 'Cafe', '00000000-0000-0000-0000-0000000000c3');

INSERT INTO public.business_team_members (business_id, profile_id)
VALUES ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a2');

INSERT INTO public.subscriptions (profile_id, business_id, tier, status, expires_at)
VALUES ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'Pro', 'Active', now() + interval '30 days');

-- Campaigns: one per channel (service_role bypasses plan trigger for fixtures)
SELECT set_config('request.jwt.claim.role', 'service_role', true);
INSERT INTO public.merchant_coupons (id, business_id, created_by, offer_type, discount_value, initial_quantity, remaining_quantity, distribution_rule, status, title, validity_days) VALUES
  ('00000000-0000-0000-0000-00000000d001', '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a1', 'percentage', 10, 10, 10, 'VIP_SCAN', 'active', 'Walk-in 10%', 7),
  ('00000000-0000-0000-0000-00000000d002', '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a1', 'fixed', 5, 10, 10, 'RESOLUTION_ONLY', 'active', 'Sorry 5 LYD', 21),
  ('00000000-0000-0000-0000-00000000d003', '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a1', 'free_item', NULL, 10, 10, 'PUBLIC_POOL', 'active', 'Free coffee', 14);
SELECT tests.logout();

-- ── 1. Gader Pass issuance ──────────────────────────────────────────────────
SELECT tests.login('00000000-0000-0000-0000-0000000000c1');
SELECT public.issue_gader_pass_token('fp-customer') AS r \gset
SELECT tests.ok((:'r'::jsonb ->> 'success')::boolean, 'customer can issue a Gader Pass');
SELECT tests.ok(length(:'r'::jsonb ->> 'token') >= 30, 'token is long and random');
SELECT tests.ok((:'r'::jsonb ->> 'short_code') ~ '^[A-HJ-NP-Z2-9]{6}$', 'short code is 6 unambiguous characters');
SELECT :'r'::jsonb ->> 'token' AS tok, :'r'::jsonb ->> 'short_code' AS code \gset

-- Customers cannot read the token table directly.
DO $$ BEGIN
  PERFORM 1 FROM public.gader_pass_tokens;
  RAISE EXCEPTION 'ASSERTION FAILED: token table readable by authenticated';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'ok - token table not readable by users';
END $$;

-- Customers cannot write their own visits any more.
DO $$ BEGIN
  INSERT INTO public.business_interactions (business_id, profile_id, interaction_type)
  VALUES ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000c1', 'scan');
  RAISE EXCEPTION 'ASSERTION FAILED: user could insert a visit';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'ok - users cannot insert visits';
END $$;

-- Legacy award_scan_points can no longer be self-called.
SELECT tests.ok(NOT (public.award_scan_points('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000b1') ->> 'success')::boolean,
  'customer cannot award themselves scan Gader via award_scan_points');

-- A customer cannot scan their own pass at a business they do not staff.
SELECT tests.ok(NOT (public.scan_gader_pass(:'tok', '00000000-0000-0000-0000-0000000000b1') ->> 'success')::boolean,
  'non-staff cannot scan a pass');
RESET ROLE;

-- ── 2. Walk-in scan by staff ────────────────────────────────────────────────
SELECT tests.login('00000000-0000-0000-0000-0000000000c3');
SELECT tests.ok(NOT (public.scan_gader_pass(:'tok', '00000000-0000-0000-0000-0000000000b1') ->> 'success')::boolean,
  'owner of another business cannot scan for this business');
RESET ROLE;

SELECT tests.login('00000000-0000-0000-0000-0000000000a2');
SELECT public.scan_gader_pass('https://tagdeer.app/verify-user/p-' || :'tok', '00000000-0000-0000-0000-0000000000b1') AS s \gset
SELECT tests.ok((:'s'::jsonb ->> 'success')::boolean, 'team member scans a full pass URL');
SELECT tests.ok((:'s'::jsonb ->> 'points_awarded')::int = 15, 'Pro business pays 15 Gader for first visit');
SELECT tests.ok((:'s'::jsonb -> 'customer' ->> 'phone_verified')::boolean, 'card exposes phone_verified');
SELECT tests.ok(NOT ((:'s'::jsonb -> 'customer') ? 'phone') AND NOT ((:'s'::jsonb -> 'customer') ? 'email'), 'card never exposes phone or email');

-- Replay by same scanner within the window: idempotent, no new points.
SELECT public.scan_gader_pass(:'tok', '00000000-0000-0000-0000-0000000000b1') AS s2 \gset
SELECT tests.ok((:'s2'::jsonb ->> 'replay')::boolean AND (:'s2'::jsonb ->> 'points_awarded')::int = 0, 'same scanner re-opening pass is a no-points replay');
RESET ROLE;

SELECT tests.ok((SELECT gader_points FROM public.profiles WHERE id = '00000000-0000-0000-0000-0000000000c1') = 115, 'customer Gader credited once (100 + 15)');
SELECT tests.ok((SELECT count(*) FROM public.business_interactions WHERE profile_id = '00000000-0000-0000-0000-0000000000c1') = 1, 'exactly one visit recorded');

-- Another staffer cannot reuse the pass.
SELECT tests.login('00000000-0000-0000-0000-0000000000a1');
SELECT tests.ok(NOT (public.scan_gader_pass(:'tok', '00000000-0000-0000-0000-0000000000b1') ->> 'success')::boolean, 'a used pass cannot be reused by another scanner');
RESET ROLE;

-- ── 3. Walk-in grant: channel + window ──────────────────────────────────────
SELECT tests.login('00000000-0000-0000-0000-0000000000a1');
SELECT tests.ok(NOT (public.grant_direct_coupon('00000000-0000-0000-0000-00000000d003', '00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a1') ->> 'success')::boolean,
  'pool campaign cannot be granted at the counter');
SELECT tests.ok(NOT (public.grant_direct_coupon('00000000-0000-0000-0000-00000000d002', '00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a1') ->> 'success')::boolean,
  'apology campaign cannot be granted at the counter');
SELECT tests.ok(NOT (public.grant_direct_coupon('00000000-0000-0000-0000-00000000d001', '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1') ->> 'success')::boolean,
  'walk-in coupon refused for a customer who was not scanned');
SELECT public.grant_direct_coupon('00000000-0000-0000-0000-00000000d001', '00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a1') AS g \gset
SELECT tests.ok((:'g'::jsonb ->> 'success')::boolean, 'walk-in coupon granted inside the scan window');
RESET ROLE;

SELECT tests.ok((SELECT anchor_visit_id IS NOT NULL AND source = 'DIRECT'
                   AND valid_until BETWEEN now() + interval '7 days' - interval '1 minute' AND now() + interval '7 days' + interval '1 minute'
                 FROM public.user_coupons WHERE serial_code = :'g'::jsonb ->> 'serial'),
  'walk-in coupon is anchored to the visit and uses the campaign validity (7 days)');

-- Window closes after 10 minutes.
UPDATE public.user_coupons SET status = 'REDEEMED' WHERE serial_code = :'g'::jsonb ->> 'serial';
UPDATE public.business_interactions SET created_at = now() - interval '11 minutes' WHERE profile_id = '00000000-0000-0000-0000-0000000000c1';
SELECT tests.login('00000000-0000-0000-0000-0000000000a1');
SELECT tests.ok(NOT (public.grant_direct_coupon('00000000-0000-0000-0000-00000000d001', '00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a1') ->> 'success')::boolean,
  'walk-in grant refused after the 10-minute window');
RESET ROLE;
UPDATE public.user_coupons SET status = 'ACTIVE' WHERE serial_code = :'g'::jsonb ->> 'serial';

-- ── 4. Redemption: no Gader for walk-in coupons ─────────────────────────────
SELECT tests.login('00000000-0000-0000-0000-0000000000a2');
SELECT public.redeem_coupon(:'g'::jsonb ->> 'serial', '00000000-0000-0000-0000-0000000000a1') AS rd \gset
SELECT tests.ok((:'rd'::jsonb ->> 'success')::boolean AND (:'rd'::jsonb ->> 'points_awarded')::int = 0, 'walk-in redemption pays 0 Gader');
RESET ROLE;
SELECT tests.ok((SELECT gader_points FROM public.profiles WHERE id = '00000000-0000-0000-0000-0000000000c1') = 115, 'customer Gader unchanged by walk-in redemption');

-- Pool coupons still pay Gader on redemption.
SELECT set_config('request.jwt.claim.role', 'service_role', true);
SELECT public._issue_coupon_from_campaign('00000000-0000-0000-0000-00000000d003', '00000000-0000-0000-0000-0000000000c1', 'POOL', 'vote', NULL, NULL, 1.0) AS pool \gset
SELECT tests.logout();
SELECT tests.login('00000000-0000-0000-0000-0000000000a1');
SELECT public.redeem_coupon(:'pool'::jsonb ->> 'serial', '00000000-0000-0000-0000-0000000000a1') AS rp \gset
SELECT tests.ok((:'rp'::jsonb ->> 'points_awarded')::int = 15, 'hot pool redemption pays 15 Gader');
RESET ROLE;

-- ── 5. Apology: verified complainer, one per complaint ──────────────────────
INSERT INTO public.logs (id, profile_id, business_id, interaction_type) VALUES
  (990001, '00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000b1', 'complain'),
  (990002, '00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000b1', 'complain');
INSERT INTO public.resolution_threads (id, log_id, business_id, merchant_id, consumer_id, status) VALUES
  ('00000000-0000-0000-0000-0000000e0001', 990001, '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c1', 'open'),
  ('00000000-0000-0000-0000-0000000e0002', 990002, '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c2', 'open');

SELECT tests.login('00000000-0000-0000-0000-0000000000a1');
SELECT tests.ok(NOT (public.grant_resolution_coupon('00000000-0000-0000-0000-0000000e0001', '00000000-0000-0000-0000-00000000d001') ->> 'success')::boolean,
  'walk-in campaign cannot be sent as an apology');
SELECT tests.ok(NOT (public.grant_resolution_coupon('00000000-0000-0000-0000-0000000e0002', '00000000-0000-0000-0000-00000000d002') ->> 'success')::boolean,
  'unverified complainer cannot receive an apology coupon');
SELECT public.grant_resolution_coupon('00000000-0000-0000-0000-0000000e0001', '00000000-0000-0000-0000-00000000d002') AS ap \gset
SELECT tests.ok((:'ap'::jsonb ->> 'success')::boolean, 'verified complainer receives an apology coupon');
SELECT tests.ok(NOT (public.grant_resolution_coupon('00000000-0000-0000-0000-0000000e0001', '00000000-0000-0000-0000-00000000d002') ->> 'success')::boolean,
  'second apology on the same complaint is refused');
SELECT public.redeem_coupon(:'ap'::jsonb ->> 'serial', '00000000-0000-0000-0000-0000000000a1') AS ra \gset
SELECT tests.ok((:'ra'::jsonb ->> 'success')::boolean AND (:'ra'::jsonb ->> 'points_awarded')::int = 0, 'apology redemption pays 0 Gader');
RESET ROLE;
SELECT tests.ok((SELECT anchor_thread_id = '00000000-0000-0000-0000-0000000e0001' FROM public.user_coupons WHERE serial_code = :'ap'::jsonb ->> 'serial'),
  'apology coupon anchored to its complaint thread');

-- ── 6. Anti-farm: limited scans still record visits, without Gader ──────────
-- Same business within 7 days → visit recorded, 0 Gader.
SELECT tests.login('00000000-0000-0000-0000-0000000000c1');
SELECT public.issue_gader_pass_token('fp-customer') ->> 'short_code' AS code2 \gset
RESET ROLE;
SELECT tests.login('00000000-0000-0000-0000-0000000000a2');
SELECT public.scan_gader_pass(lower(:'code2'), '00000000-0000-0000-0000-0000000000b1') AS s3 \gset
SELECT tests.ok((:'s3'::jsonb ->> 'success')::boolean AND (:'s3'::jsonb ->> 'points_awarded')::int = 0
                AND :'s3'::jsonb ->> 'points_skipped_reason' = 'same_business_7_days',
  'short code works (case-insensitive); repeat visit within 7 days records a visit without Gader');
RESET ROLE;

-- Device sybil: 3 other accounts already earned on this device in 24h → the 4th earns nothing.
INSERT INTO public.business_interactions (business_id, profile_id, interaction_type, device_fingerprint, earned_points, gader_awarded, created_at)
SELECT '00000000-0000-0000-0000-0000000000b2', p, 'scan', 'fp-farm', true, 5, now() - interval '2 hours'
FROM unnest(ARRAY['00000000-0000-0000-0000-0000000000f1','00000000-0000-0000-0000-0000000000f2','00000000-0000-0000-0000-0000000000f3']::uuid[]) p;
SELECT tests.login('00000000-0000-0000-0000-0000000000f4');
SELECT public.issue_gader_pass_token('fp-farm') ->> 'token' AS tok4 \gset
RESET ROLE;
SELECT tests.login('00000000-0000-0000-0000-0000000000a2');
SELECT public.scan_gader_pass(:'tok4', '00000000-0000-0000-0000-0000000000b1') AS s4 \gset
SELECT tests.ok((:'s4'::jsonb ->> 'points_skipped_reason') = 'device_account_limit', 'fourth account on one device earns no scan Gader');
RESET ROLE;

-- Expired pass refused.
SELECT tests.login('00000000-0000-0000-0000-0000000000f1');
SELECT public.issue_gader_pass_token(NULL) ->> 'token' AS tok5 \gset
RESET ROLE;
UPDATE public.gader_pass_tokens SET expires_at = now() - interval '1 second' WHERE token = :'tok5';
SELECT tests.login('00000000-0000-0000-0000-0000000000a2');
SELECT tests.ok(NOT (public.scan_gader_pass(:'tok5', '00000000-0000-0000-0000-0000000000b1') ->> 'success')::boolean, 'expired pass is refused');
-- Staff cannot scan themselves.
RESET ROLE;
SELECT tests.login('00000000-0000-0000-0000-0000000000a2');
SELECT public.issue_gader_pass_token(NULL) ->> 'token' AS tok6 \gset
SELECT tests.ok(NOT (public.scan_gader_pass(:'tok6', '00000000-0000-0000-0000-0000000000b1') ->> 'success')::boolean, 'staff cannot scan their own pass');
RESET ROLE;

-- ── 7. Campaign lifecycle: validity bounds, archive, delete guard ───────────
DO $$ BEGIN
  UPDATE public.merchant_coupons SET validity_days = 2 WHERE id = '00000000-0000-0000-0000-00000000d003';
  RAISE EXCEPTION 'ASSERTION FAILED: validity_days 2 accepted';
EXCEPTION WHEN check_violation THEN RAISE NOTICE 'ok - validity_days below 3 rejected';
END $$;
DO $$ BEGIN
  UPDATE public.merchant_coupons SET validity_days = 91 WHERE id = '00000000-0000-0000-0000-00000000d003';
  RAISE EXCEPTION 'ASSERTION FAILED: validity_days 91 accepted';
EXCEPTION WHEN check_violation THEN RAISE NOTICE 'ok - validity_days above 90 rejected';
END $$;
SELECT tests.ok((SELECT column_default FROM information_schema.columns WHERE table_name = 'merchant_coupons' AND column_name = 'validity_days') = '14',
  'new campaigns default to 14-day coupon validity');

SELECT tests.login('00000000-0000-0000-0000-0000000000a1');
DO $$ BEGIN
  DELETE FROM public.merchant_coupons WHERE id = '00000000-0000-0000-0000-00000000d001';
  RAISE EXCEPTION 'ASSERTION FAILED: campaign with issued coupons was deleted';
EXCEPTION WHEN raise_exception THEN
  IF SQLERRM LIKE 'ASSERTION FAILED%' THEN RAISE; END IF;
  RAISE NOTICE 'ok - campaign with issued coupons cannot be deleted';
END $$;
UPDATE public.merchant_coupons SET status = 'archived' WHERE id = '00000000-0000-0000-0000-00000000d001';
RESET ROLE;
SELECT tests.ok((SELECT status = 'archived' AND archived_at IS NOT NULL FROM public.merchant_coupons WHERE id = '00000000-0000-0000-0000-00000000d001'),
  'merchant can archive a campaign (archived_at stamped)');
SELECT tests.ok((SELECT count(*) FROM public.user_coupons WHERE campaign_id = '00000000-0000-0000-0000-00000000d001') = 1,
  'archived campaign keeps customer wallet coupons');

-- ── 8. Plan limits per channel ──────────────────────────────────────────────
-- Pro: 3 per channel; apology never counted.
SELECT tests.login('00000000-0000-0000-0000-0000000000a1');
SELECT tests.ok((public.enforce_subscription_campaign_limits('00000000-0000-0000-0000-0000000000b1', 10, 'ALL', 'VIP_SCAN') ->> 'success')::boolean,
  'Pro: walk-in slot free after archiving');
INSERT INTO public.merchant_coupons (business_id, created_by, offer_type, discount_value, initial_quantity, remaining_quantity, distribution_rule, status, title)
SELECT '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a1', 'percentage', 5, 5, 5, 'PUBLIC_POOL', 'active', 'pool ' || g
FROM generate_series(1, 2) g;
SELECT tests.ok(NOT (public.enforce_subscription_campaign_limits('00000000-0000-0000-0000-0000000000b1', 10, 'ALL', 'PUBLIC_POOL') ->> 'success')::boolean,
  'Pro: 4th active pool campaign refused');
SELECT tests.ok((public.enforce_subscription_campaign_limits('00000000-0000-0000-0000-0000000000b1', 10, 'ALL', 'VIP_SCAN') ->> 'success')::boolean,
  'Pro: walk-in campaigns counted separately from pool');
SELECT tests.ok((public.enforce_subscription_campaign_limits('00000000-0000-0000-0000-0000000000b1', 10, 'ALL', 'RESOLUTION_ONLY') ->> 'success')::boolean,
  'apology campaigns are never counted');
DO $$ BEGIN
  INSERT INTO public.merchant_coupons (business_id, created_by, offer_type, discount_value, initial_quantity, remaining_quantity, distribution_rule, status, title)
  VALUES ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a1', 'percentage', 5, 5, 5, 'PUBLIC_POOL', 'active', 'pool 4');
  RAISE EXCEPTION 'ASSERTION FAILED: 4th pool campaign inserted';
EXCEPTION WHEN raise_exception THEN
  IF SQLERRM LIKE 'ASSERTION FAILED%' THEN RAISE; END IF;
  RAISE NOTICE 'ok - trigger blocks a 4th active pool campaign on Pro';
END $$;
RESET ROLE;

-- ── 9. Expiry reminders ─────────────────────────────────────────────────────
SELECT set_config('request.jwt.claim.role', 'service_role', true);
SELECT public._issue_coupon_from_campaign('00000000-0000-0000-0000-00000000d003', '00000000-0000-0000-0000-0000000000f2', 'POOL', 'vote', NULL, NULL, 1.0) ->> 'serial' AS s_rem \gset
SELECT tests.logout();
UPDATE public.user_coupons SET valid_until = now() + interval '2 days' WHERE serial_code = :'s_rem';
SELECT public.notify_expiring_coupons() AS n1 \gset
SELECT public.notify_expiring_coupons() AS n2 \gset
SELECT tests.ok((:'n1'::json ->> 'reminded_3_days')::int >= 1 AND (:'n2'::json ->> 'reminded_3_days')::int = 0, '3-day reminder sent once');
UPDATE public.user_coupons SET valid_until = now() + interval '12 hours' WHERE serial_code = :'s_rem';
SELECT public.notify_expiring_coupons() AS n3 \gset
SELECT tests.ok((:'n3'::json ->> 'reminded_1_day')::int >= 1, '1-day reminder sent');
SELECT tests.ok((SELECT count(*) FROM public.notifications WHERE profile_id = '00000000-0000-0000-0000-0000000000f2' AND type = 'coupon_expiring') = 2,
  'customer got exactly two expiry reminders');

-- ── 10. Users cannot self-verify ────────────────────────────────────────────
SELECT tests.login('00000000-0000-0000-0000-0000000000c2');
DO $$ BEGIN
  UPDATE public.profiles SET phone_verified = true WHERE id = '00000000-0000-0000-0000-0000000000c2';
  RAISE EXCEPTION 'ASSERTION FAILED: user self-verified phone';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'ok - users cannot set phone_verified on themselves';
END $$;
UPDATE public.profiles SET full_name = 'Renamed' WHERE id = '00000000-0000-0000-0000-0000000000c2';
RESET ROLE;
SELECT tests.ok((SELECT full_name = 'Renamed' AND NOT phone_verified FROM public.profiles WHERE id = '00000000-0000-0000-0000-0000000000c2'),
  'normal profile edits still work');


-- ── 11. Free plan: 1 pool + 1 walk-in; legacy award_scan_points staff path ──
SELECT tests.login('00000000-0000-0000-0000-0000000000c3');
INSERT INTO public.merchant_coupons (business_id, created_by, offer_type, discount_value, initial_quantity, remaining_quantity, distribution_rule, status, title)
VALUES ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000c3', 'percentage', 5, 25, 25, 'PUBLIC_POOL', 'active', 'free pool');
SELECT tests.ok(NOT (public.enforce_subscription_campaign_limits('00000000-0000-0000-0000-0000000000b2', 10, 'ALL', 'PUBLIC_POOL') ->> 'success')::boolean,
  'Free: second pool campaign refused');
SELECT tests.ok((public.enforce_subscription_campaign_limits('00000000-0000-0000-0000-0000000000b2', 10, 'ALL', 'VIP_SCAN') ->> 'success')::boolean,
  'Free: one walk-in campaign allowed alongside the pool');
SELECT tests.ok(NOT (public.enforce_subscription_campaign_limits('00000000-0000-0000-0000-0000000000b2', 26, 'ALL', 'VIP_SCAN') ->> 'success')::boolean,
  'Free: campaigns capped at 25 coupons');
SELECT public.award_scan_points('00000000-0000-0000-0000-0000000000f4', '00000000-0000-0000-0000-0000000000b2', 'fp-x', '10.0.0.9') AS leg \gset
RESET ROLE;
SELECT tests.ok((:'leg'::jsonb ->> 'success')::boolean AND (:'leg'::jsonb ->> 'points_awarded')::int = 5,
  'legacy award_scan_points still works for staff (Free pays 5)');

ROLLBACK;
