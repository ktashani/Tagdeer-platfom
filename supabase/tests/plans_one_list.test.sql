-- Integration tests for 20270111000100_plans_one_list.sql
-- Run by supabase/tests/replay.sh against a throwaway local database.
-- Everything runs in one transaction that is rolled back at the end.

\set ON_ERROR_STOP 1
BEGIN;

CREATE SCHEMA tests_pl;
GRANT USAGE ON SCHEMA tests_pl TO authenticated, anon, service_role;

CREATE FUNCTION tests_pl.ok(p_cond boolean, p_msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    IF p_cond IS NOT TRUE THEN
        RAISE EXCEPTION 'ASSERTION FAILED: %', p_msg;
    END IF;
    RAISE NOTICE 'ok - %', p_msg;
END $$;

CREATE FUNCTION tests_pl.login(p_uid uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    PERFORM set_config('request.jwt.claim.sub', p_uid::text, true);
    PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
    PERFORM set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
    PERFORM set_config('role', 'authenticated', true);
END $$;

CREATE FUNCTION tests_pl.reset() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    PERFORM set_config('request.jwt.claim.sub', '', true);
    PERFORM set_config('request.jwt.claim.role', '', true);
    PERFORM set_config('request.jwt.claims', '{}', true);
    PERFORM set_config('role', 'postgres', true);
END $$;

CREATE FUNCTION tests_pl.err(p_sql text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
    EXECUTE p_sql;
    RETURN NULL;
EXCEPTION WHEN OTHERS THEN
    RETURN SQLERRM;
END $$;

GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA tests_pl TO authenticated, anon, service_role;

-- ── Fixtures ─────────────────────────────────────────────────────────────────
-- fr = Free owner, pr = Pro owner, ad = admin
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-0000000091a1', 'plfree@t.test'),
  ('00000000-0000-0000-0000-0000000091a2', 'plpro@t.test'),
  ('00000000-0000-0000-0000-0000000091a3', 'plstaff@t.test'),
  ('00000000-0000-0000-0000-0000000091ad', 'pladmin@t.test');
DELETE FROM public.profiles WHERE id IN ('00000000-0000-0000-0000-0000000091a1', '00000000-0000-0000-0000-0000000091a2',
    '00000000-0000-0000-0000-0000000091a3', '00000000-0000-0000-0000-0000000091ad');
INSERT INTO public.profiles (id, full_name, role, phone, status, phone_verified) VALUES
  ('00000000-0000-0000-0000-0000000091a1', 'PL Free', 'merchant', '+218910091001', 'Active', true),
  ('00000000-0000-0000-0000-0000000091a2', 'PL Pro', 'merchant', '+218910091002', 'Active', true),
  ('00000000-0000-0000-0000-0000000091a3', 'PL Staff', 'user', '+218910091003', 'Active', true),
  ('00000000-0000-0000-0000-0000000091ad', 'PL Admin', 'admin', '+218910091004', 'Active', true);

INSERT INTO public.businesses (id, name, region, category, claimed_by) VALUES
  ('00000000-0000-0000-0000-0000000091b1', 'PL Free Cafe', 'Tripoli', 'Cafe', '00000000-0000-0000-0000-0000000091a1'),
  ('00000000-0000-0000-0000-0000000091b2', 'PL Spare', 'Tripoli', 'Cafe', NULL),
  ('00000000-0000-0000-0000-0000000091b3', 'PL Pro One', 'Tripoli', 'Barber', NULL),
  ('00000000-0000-0000-0000-0000000091b4', 'PL Pro Two', 'Tripoli', 'Barber', NULL);

-- ── 1. One plan list ─────────────────────────────────────────────────────────
SELECT tests_pl.ok(
    (SELECT jsonb_array_length(value) FROM public.platform_config WHERE key = 'tier_pricing') = 3,
    'the plan list has Free, Pro and Business');
SELECT tests_pl.ok(
    (SELECT value->2->>'label' FROM public.platform_config WHERE key = 'tier_pricing') = 'Business'
    AND (SELECT value->2->>'name' FROM public.platform_config WHERE key = 'tier_pricing') = 'Enterprise',
    'Enterprise is shown as Business and keeps its internal name');
SELECT tests_pl.ok(
    (SELECT (value->1->>'price_yearly')::int FROM public.platform_config WHERE key = 'tier_pricing') = 990,
    'Pro yearly is 10 months of 99');
SELECT tests_pl.ok(
    EXISTS (SELECT 1 FROM public.subscription_tiers WHERE name = 'Pro' AND is_active AND price = 99)
    AND NOT EXISTS (SELECT 1 FROM public.subscription_tiers WHERE is_active AND name NOT IN ('Free', 'Pro', 'Enterprise')),
    'subscription_tiers mirrors the list and old plans (Growth) are switched off');
SELECT tests_pl.ok(
    NOT EXISTS (
        SELECT 1 FROM public.platform_config, jsonb_array_elements(value) e
        WHERE key = 'tier_pricing' AND (e->'allocations'->>'max_shields')::int <> 0),
    'no plan sells shields');

-- ── 2. Quotas follow the plan ────────────────────────────────────────────────
INSERT INTO public.subscriptions (profile_id, tier, status, expires_at, quotas)
VALUES ('00000000-0000-0000-0000-0000000091a2', 'Pro', 'Active', now() + interval '20 days', '{"max_locations": 99}');
SELECT tests_pl.ok(
    (SELECT quotas->>'max_locations' FROM public.subscriptions WHERE profile_id = '00000000-0000-0000-0000-0000000091a2') = '3'
    AND (SELECT quotas->>'max_team' FROM public.subscriptions WHERE profile_id = '00000000-0000-0000-0000-0000000091a2') = '5',
    'a new Pro subscription gets the Pro limits, whatever the caller sent');

UPDATE public.platform_config
SET value = jsonb_set(value, '{1,allocations,max_locations}', '4')
WHERE key = 'tier_pricing';
SELECT tests_pl.ok(
    (SELECT quotas->>'max_locations' FROM public.subscriptions WHERE profile_id = '00000000-0000-0000-0000-0000000091a2') = '4',
    'changing the plan list updates live subscriptions');
UPDATE public.platform_config
SET value = jsonb_set(value, '{1,allocations,max_locations}', '3')
WHERE key = 'tier_pricing';

-- ── 3. Branch limit = plan + add-ons ─────────────────────────────────────────
SELECT tests_pl.ok(public.owner_quota('00000000-0000-0000-0000-0000000091a1', 'max_locations') = 1,
    'a shop with no subscription gets the Free limits');
SELECT tests_pl.ok(
    tests_pl.err($q$UPDATE public.businesses SET claimed_by = '00000000-0000-0000-0000-0000000091a1' WHERE id = '00000000-0000-0000-0000-0000000091b2'$q$)
    LIKE '%Location quota exceeded%',
    'Free allows one branch');
INSERT INTO public.merchant_addons (profile_id, addon_type, quantity, status, expires_at)
VALUES ('00000000-0000-0000-0000-0000000091a1', 'location', 1, 'active', now() + interval '30 days');
SELECT tests_pl.ok(public.owner_quota('00000000-0000-0000-0000-0000000091a1', 'max_locations') = 2,
    'an extra-branch add-on adds one branch');
UPDATE public.businesses SET claimed_by = '00000000-0000-0000-0000-0000000091a1' WHERE id = '00000000-0000-0000-0000-0000000091b2';
SELECT tests_pl.ok(true, 'with the add-on the second branch can be added');
UPDATE public.businesses SET claimed_by = '00000000-0000-0000-0000-0000000091a2'
WHERE id IN ('00000000-0000-0000-0000-0000000091b3', '00000000-0000-0000-0000-0000000091b4');

-- ── 4. Campaign limit = plan + add-ons ───────────────────────────────────────
SELECT tests_pl.ok(
    (public.enforce_subscription_campaign_limits('00000000-0000-0000-0000-0000000091b1'::uuid, NULL::integer)->>'max_campaigns')::int = 1,
    'Free has one campaign per channel');
INSERT INTO public.merchant_addons (profile_id, addon_type, quantity, status, expires_at)
VALUES ('00000000-0000-0000-0000-0000000091a1', 'campaign', 1, 'active', now() + interval '30 days');
SELECT tests_pl.ok(
    (public.enforce_subscription_campaign_limits('00000000-0000-0000-0000-0000000091b1'::uuid, NULL::integer)->>'max_campaigns')::int = 2,
    'an extra-campaign add-on adds one');
SELECT tests_pl.ok(
    (public.enforce_subscription_campaign_limits('00000000-0000-0000-0000-0000000091b3'::uuid, NULL::integer)->>'max_campaigns')::int = 3,
    'Pro has three per channel');

-- ── 5. Ribbons: Free 0, Pro 1 ────────────────────────────────────────────────
SELECT tests_pl.login('00000000-0000-0000-0000-0000000091a1');
SELECT tests_pl.ok(
    tests_pl.err($q$INSERT INTO public.business_ribbons (business_id, label, source) VALUES ('00000000-0000-0000-0000-0000000091b1', 'Sale', 'merchant')$q$)
    LIKE '%RIBBON_LIMIT%',
    'Free has no ribbon');
SELECT tests_pl.login('00000000-0000-0000-0000-0000000091a2');
INSERT INTO public.business_ribbons (business_id, label, source) VALUES ('00000000-0000-0000-0000-0000000091b3', 'New', 'merchant');
SELECT tests_pl.ok(true, 'Pro can show one ribbon');
SELECT tests_pl.ok(
    tests_pl.err($q$INSERT INTO public.business_ribbons (business_id, label, source) VALUES ('00000000-0000-0000-0000-0000000091b4', 'Two', 'merchant')$q$)
    LIKE '%RIBBON_LIMIT%',
    'Pro cannot show a second ribbon on another branch');

-- ── 6. Team: Free 0 ──────────────────────────────────────────────────────────
SELECT tests_pl.reset();
SELECT tests_pl.login('00000000-0000-0000-0000-0000000091a1');
SELECT tests_pl.ok(
    COALESCE(tests_pl.err($q$INSERT INTO public.business_team_members (business_id, profile_id, role) VALUES ('00000000-0000-0000-0000-0000000091b1', '00000000-0000-0000-0000-0000000091a3', 'cashier')$q$), '')
    ~ '(TEAM_LIMIT|row-level security)',
    'Free cannot add team members');
SELECT tests_pl.reset();
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000091a1', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000091a1","role":"authenticated"}', true);
SELECT tests_pl.ok(
    tests_pl.err($q$INSERT INTO public.business_team_members (business_id, profile_id, role) VALUES ('00000000-0000-0000-0000-0000000091b1', '00000000-0000-0000-0000-0000000091a3', 'cashier')$q$)
    LIKE '%TEAM_LIMIT%',
    'the team limit holds even where row security would allow the insert');

-- ── 7. Payment confirmation ──────────────────────────────────────────────────
SELECT tests_pl.reset();
INSERT INTO public.transactions (id, owner_id, business_id, requested_tier, amount, status, duration, payment_method) VALUES
  ('00000000-0000-0000-0000-0000000091c1', '00000000-0000-0000-0000-0000000091a2', '00000000-0000-0000-0000-0000000091b3', 'Ribbon Addon', 0, 'pending', '1 Month', 'contact_request'),
  ('00000000-0000-0000-0000-0000000091c2', '00000000-0000-0000-0000-0000000091a2', '00000000-0000-0000-0000-0000000091b3', 'Pro', 990, 'pending', 'Year 1', 'contact_request'),
  ('00000000-0000-0000-0000-0000000091c3', '00000000-0000-0000-0000-0000000091a1', '00000000-0000-0000-0000-0000000091b1', 'Enterprise', 299, 'pending', '1 Month', 'contact_request');

SELECT tests_pl.login('00000000-0000-0000-0000-0000000091ad');
SELECT public.admin_confirm_payment('00000000-0000-0000-0000-0000000091c1');
SELECT tests_pl.reset();
SELECT tests_pl.ok(
    (SELECT tier FROM public.subscriptions WHERE profile_id = '00000000-0000-0000-0000-0000000091a2') = 'Pro',
    'confirming an add-on keeps the plan');
SELECT tests_pl.ok(
    EXISTS (SELECT 1 FROM public.merchant_addons WHERE profile_id = '00000000-0000-0000-0000-0000000091a2' AND addon_type = 'ribbon' AND status = 'active'),
    'confirming an add-on records the add-on');
SELECT tests_pl.ok(public.owner_quota('00000000-0000-0000-0000-0000000091a2', 'max_ribbons') = 2,
    'the ribbon add-on raises the ribbon limit');

SELECT tests_pl.login('00000000-0000-0000-0000-0000000091ad');
SELECT public.admin_confirm_payment('00000000-0000-0000-0000-0000000091c2');
SELECT tests_pl.reset();
SELECT tests_pl.ok(
    (SELECT expires_at FROM public.subscriptions WHERE profile_id = '00000000-0000-0000-0000-0000000091a2')
        BETWEEN now() + interval '384 days' AND now() + interval '386 days',
    'a yearly renewal adds 365 days to the 20 days left');

SELECT tests_pl.login('00000000-0000-0000-0000-0000000091ad');
SELECT public.admin_confirm_payment('00000000-0000-0000-0000-0000000091c3');
SELECT tests_pl.reset();
SELECT tests_pl.ok(
    (SELECT quotas->>'max_locations' FROM public.subscriptions WHERE profile_id = '00000000-0000-0000-0000-0000000091a1') = '-1'
    AND (SELECT expires_at FROM public.subscriptions WHERE profile_id = '00000000-0000-0000-0000-0000000091a1')
        BETWEEN now() + interval '29 days' AND now() + interval '31 days',
    'a new Business plan starts now with its own limits');

SELECT tests_pl.login('00000000-0000-0000-0000-0000000091a2');
SELECT tests_pl.ok(
    tests_pl.err($q$SELECT public.admin_confirm_payment('00000000-0000-0000-0000-0000000091c3')$q$) IS NOT NULL,
    'a shop owner cannot confirm a payment');
SELECT tests_pl.ok(
    tests_pl.err($q$SELECT public.owner_quota('00000000-0000-0000-0000-0000000091a1', 'max_locations')$q$) IS NULL,
    'signed-in users can read a limit (claim checks run as them)');

-- ── 8. Expiry falls back to Free limits ──────────────────────────────────────
SELECT tests_pl.reset();
UPDATE public.subscriptions SET tier = 'Free', status = 'Expired', quotas = '{}'::jsonb
WHERE profile_id = '00000000-0000-0000-0000-0000000091a1';
SELECT tests_pl.ok(
    (SELECT quotas->>'max_locations' FROM public.subscriptions WHERE profile_id = '00000000-0000-0000-0000-0000000091a1') = '1',
    'moving a shop to Free gives it the Free limits');

ROLLBACK;
