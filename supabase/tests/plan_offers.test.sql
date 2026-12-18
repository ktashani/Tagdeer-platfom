-- Integration tests for 20270113000100_plan_offers.sql (free-plan offers)
-- Run by supabase/tests/replay.sh against a throwaway local database.
-- Everything runs in one transaction that is rolled back at the end.

\set ON_ERROR_STOP 1
BEGIN;

CREATE SCHEMA tests_po;
GRANT USAGE ON SCHEMA tests_po TO authenticated, anon, service_role;

CREATE FUNCTION tests_po.ok(p_cond boolean, p_msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    IF p_cond IS NOT TRUE THEN
        RAISE EXCEPTION 'ASSERTION FAILED: %', p_msg;
    END IF;
    RAISE NOTICE 'ok - %', p_msg;
END $$;

CREATE FUNCTION tests_po.login(p_uid uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    PERFORM set_config('request.jwt.claim.sub', p_uid::text, true);
    PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
    PERFORM set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
    PERFORM set_config('role', 'authenticated', true);
END $$;

CREATE FUNCTION tests_po.anon() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    PERFORM set_config('request.jwt.claim.sub', '', true);
    PERFORM set_config('request.jwt.claim.role', 'anon', true);
    PERFORM set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
    PERFORM set_config('role', 'anon', true);
END $$;

CREATE FUNCTION tests_po.as_server() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    PERFORM set_config('request.jwt.claim.sub', '', true);
    PERFORM set_config('request.jwt.claim.role', 'service_role', true);
    PERFORM set_config('request.jwt.claims', json_build_object('role', 'service_role')::text, true);
    PERFORM set_config('role', 'service_role', true);
END $$;

CREATE FUNCTION tests_po.err(p_sql text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
    EXECUTE p_sql;
    RETURN NULL;
EXCEPTION WHEN OTHERS THEN
    RETURN SQLERRM;
END $$;

GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA tests_po TO authenticated, anon, service_role;

-- ── Fixtures ─────────────────────────────────────────────────────────────────
-- a1 new owner via public link; a2 new owner via claim link; a3 shares a2's phone;
-- a4 already owns a shop and pays for Pro; a5 already owns a shop on Free; ad admin; sp support agent.
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-0000000f0aa1', 'po1@t.test'),
  ('00000000-0000-0000-0000-0000000f0aa2', 'po2@t.test'),
  ('00000000-0000-0000-0000-0000000f0aa3', 'po3@t.test'),
  ('00000000-0000-0000-0000-0000000f0aa4', 'po4@t.test'),
  ('00000000-0000-0000-0000-0000000f0aa5', 'po5@t.test'),
  ('00000000-0000-0000-0000-0000000f0aad', 'poadmin@t.test'),
  ('00000000-0000-0000-0000-0000000f0aae', 'posupport@t.test');
DELETE FROM public.profiles WHERE id::text LIKE '00000000-0000-0000-0000-0000000f0aa%';
INSERT INTO public.profiles (id, full_name, role, phone, status, phone_verified) VALUES
  ('00000000-0000-0000-0000-0000000f0aa1', 'PO One', 'user', '+218910093001', 'Active', true),
  ('00000000-0000-0000-0000-0000000f0aa2', 'PO Two', 'user', '+218910093002', 'Active', true),
  ('00000000-0000-0000-0000-0000000f0aa3', 'PO Three', 'user', '+218910093002', 'Active', true),
  ('00000000-0000-0000-0000-0000000f0aa4', 'PO Four', 'merchant', '+218910093004', 'Active', true),
  ('00000000-0000-0000-0000-0000000f0aa5', 'PO Five', 'merchant', '+218910093005', 'Active', true),
  ('00000000-0000-0000-0000-0000000f0aad', 'PO Admin', 'admin', '+218910093009', 'Active', true),
  ('00000000-0000-0000-0000-0000000f0aae', 'PO Support', 'support_agent', '+218910093008', 'Active', true);

INSERT INTO public.businesses (id, name, region, category, claimed_by) VALUES
  ('00000000-0000-0000-0000-0000000f0bb1', 'PO Bakery', 'Tripoli', 'Bakery', NULL),
  ('00000000-0000-0000-0000-0000000f0bb2', 'PO Florist', 'Tripoli', 'Florist', NULL),
  ('00000000-0000-0000-0000-0000000f0bb3', 'PO Tailor', 'Tripoli', 'Tailor', NULL),
  ('00000000-0000-0000-0000-0000000f0bb4', 'PO Paid', 'Tripoli', 'Cafe', '00000000-0000-0000-0000-0000000f0aa4'),
  ('00000000-0000-0000-0000-0000000f0bb5', 'PO Free', 'Tripoli', 'Cafe', '00000000-0000-0000-0000-0000000f0aa5');

INSERT INTO public.subscriptions (business_id, profile_id, tier, status, expires_at, is_trial)
VALUES ('00000000-0000-0000-0000-0000000f0bb4', '00000000-0000-0000-0000-0000000f0aa4', 'Pro', 'Active', now() + interval '20 days', false);

CREATE TEMP TABLE t (k text PRIMARY KEY, v jsonb);
GRANT ALL ON t TO authenticated, anon, service_role;

-- ── 1. Making an offer ──────────────────────────────────────────────────────
SELECT tests_po.login('00000000-0000-0000-0000-0000000f0aad');
SELECT tests_po.ok(tests_po.err($q$SELECT public.admin_create_plan_offer('00000000-0000-0000-0000-0000000f0aad', 'x', 3, 5)$q$)
    LIKE '%permission denied%', 'a signed-in admin cannot make an offer from the browser; only the server can');
SELECT tests_po.ok(tests_po.err($q$SELECT count(*) FROM public.plan_offers$q$)
    LIKE '%permission denied%', 'nobody reads the offers table from the browser');

SELECT tests_po.as_server();
SELECT tests_po.ok(tests_po.err($q$SELECT public.admin_create_plan_offer('00000000-0000-0000-0000-0000000f0aae', 'x', 3, 5)$q$)
    LIKE 'NOT_ADMIN%', 'support agents cannot give away plans');
SELECT tests_po.ok(tests_po.err($q$SELECT public.admin_create_plan_offer('00000000-0000-0000-0000-0000000f0aad', 'x', 13, 5)$q$)
    LIKE 'BAD_MONTHS%', 'at most 12 free months');
SELECT tests_po.ok(tests_po.err($q$SELECT public.admin_create_plan_offer('00000000-0000-0000-0000-0000000f0aad', 'x', 3, 5, 30, 'Free')$q$)
    LIKE 'BAD_TIER%', 'only a paid plan can be given away');
INSERT INTO t VALUES ('o1', public.admin_create_plan_offer('00000000-0000-0000-0000-0000000f0aad', 'Ramadan shops', 3, 2));
INSERT INTO t VALUES ('o2', public.admin_create_plan_offer('00000000-0000-0000-0000-0000000f0aad', 'Florists', 6, 10, 30, 'Enterprise'));
SELECT tests_po.ok((SELECT v->>'token' ~ '^[0-9a-f]{40}$' FROM t WHERE k = 'o1'), 'the offer has a 40-character link token');

-- ── 2. Opening the public link ──────────────────────────────────────────────
SELECT tests_po.anon();
SELECT tests_po.ok((SELECT r->>'status' = 'open' AND (r->>'months')::int = 3 AND r->>'tier' = 'Pro'
                    FROM (SELECT public.plan_offer_info((SELECT v->>'token' FROM t WHERE k = 'o1')) r) x),
    'a visitor sees the plan and the number of free months');
SELECT tests_po.ok((public.plan_offer_info((SELECT v->>'token' FROM t WHERE k = 'o1'), false)->>'status') = 'open',
    'a link preview reads it without counting');
SELECT tests_po.ok((public.plan_offer_info('0000000000000000000000000000000000000000')->>'status') = 'not_found',
    'a made-up token finds nothing');
SELECT tests_po.ok(tests_po.err($q$SELECT public.reserve_plan_offer('x')$q$)
    LIKE '%permission denied%', 'saving an offer needs a signed-in account');
RESET role;
SELECT tests_po.ok((SELECT open_count = 1 FROM public.plan_offers WHERE id = (SELECT (v->>'offer_id')::uuid FROM t WHERE k = 'o1')),
    'the opening is counted once');

-- ── 3. Public link: saved at sign-up, started on approval ───────────────────
SELECT tests_po.login('00000000-0000-0000-0000-0000000f0aa1');
SELECT tests_po.ok((public.reserve_plan_offer((SELECT v->>'token' FROM t WHERE k = 'o1'))->>'status') = 'saved',
    'a new shop owner saves the offer when they sign up');
SELECT tests_po.ok((SELECT count(*) = 1 FROM public.offer_redemptions WHERE profile_id = '00000000-0000-0000-0000-0000000f0aa1'),
    'they can read their own saved offer');
RESET role;
SELECT tests_po.ok((SELECT uses_count = 0 FROM public.plan_offers WHERE id = (SELECT (v->>'offer_id')::uuid FROM t WHERE k = 'o1')),
    'saving does not use a place');

INSERT INTO public.business_claims (business_id, user_id, status, source)
VALUES ('00000000-0000-0000-0000-0000000f0bb1', '00000000-0000-0000-0000-0000000f0aa1', 'pending', 'self');
SELECT public.admin_decide_claim((SELECT id FROM public.business_claims WHERE user_id = '00000000-0000-0000-0000-0000000f0aa1'),
                                 'approved', 'ok', '00000000-0000-0000-0000-0000000f0aad');
SELECT tests_po.ok((SELECT tier = 'Pro' AND status = 'Active' AND is_trial AND trial_months = 3
                           AND expires_at BETWEEN now() + interval '89 days' AND now() + interval '93 days'
                    FROM public.subscriptions WHERE profile_id = '00000000-0000-0000-0000-0000000f0aa1'),
    'approval starts free Pro for 3 months');
SELECT tests_po.ok((SELECT status = 'started' AND business_id = '00000000-0000-0000-0000-0000000f0bb1' AND phone = '+218910093001' AND tier = 'Pro'
                    FROM public.offer_redemptions WHERE profile_id = '00000000-0000-0000-0000-0000000f0aa1'),
    'the record shows the business, phone and plan it was used for');
SELECT tests_po.ok((SELECT uses_count = 1 FROM public.plan_offers WHERE id = (SELECT (v->>'offer_id')::uuid FROM t WHERE k = 'o1')),
    'the place is counted when the plan starts');

-- ── 4. Claim link carrying an offer ─────────────────────────────────────────
SELECT tests_po.as_server();
INSERT INTO t VALUES ('c1', public.admin_create_claim_invite('00000000-0000-0000-0000-0000000f0bb2', 'remote', '00000000-0000-0000-0000-0000000f0aad'));
SELECT tests_po.ok(tests_po.err(format($q$SELECT public.admin_set_claim_invite_offer(%L, %L, '00000000-0000-0000-0000-0000000f0aae')$q$,
        (SELECT v->>'invite_id' FROM t WHERE k = 'c1'), (SELECT v->>'offer_id' FROM t WHERE k = 'o2')))
    LIKE 'NOT_ADMIN%', 'support agents cannot attach a free plan to a claim link');
SELECT public.admin_set_claim_invite_offer((SELECT (v->>'invite_id')::uuid FROM t WHERE k = 'c1'),
                                           (SELECT (v->>'offer_id')::uuid FROM t WHERE k = 'o2'),
                                           '00000000-0000-0000-0000-0000000f0aad');
SELECT tests_po.anon();
SELECT tests_po.ok((public.claim_invite_info((SELECT v->>'token' FROM t WHERE k = 'c1'), false)->'offer'->>'months') = '6',
    'the claim page shows the free plan that comes with the link');

SELECT tests_po.login('00000000-0000-0000-0000-0000000f0aa2');
SELECT public.redeem_claim_invite((SELECT v->>'token' FROM t WHERE k = 'c1'), 'merchant_documents/lic.jpg', 1000, 'image/jpeg', 'licence');
RESET role;
SELECT tests_po.ok((SELECT status = 'reserved' AND source = 'claim_link' FROM public.offer_redemptions
                    WHERE profile_id = '00000000-0000-0000-0000-0000000f0aa2'),
    'the claim saves the offer while the claim waits for review');
SELECT public.admin_decide_claim((SELECT id FROM public.business_claims WHERE user_id = '00000000-0000-0000-0000-0000000f0aa2'),
                                 'approved', 'ok', '00000000-0000-0000-0000-0000000f0aad');
SELECT tests_po.ok((SELECT tier = 'Enterprise' AND is_trial AND trial_months = 6
                    FROM public.subscriptions WHERE profile_id = '00000000-0000-0000-0000-0000000f0aa2'),
    'approval starts the free Business plan from the claim link');

-- ── 5. Abuse rules ──────────────────────────────────────────────────────────
-- Same phone as a2, another business: turned away.
SELECT tests_po.login('00000000-0000-0000-0000-0000000f0aa3');
SELECT tests_po.ok((public.reserve_plan_offer((SELECT v->>'token' FROM t WHERE k = 'o2'))->>'status') = 'saved',
    'a second account can save the offer');
RESET role;
INSERT INTO public.business_claims (business_id, user_id, status, source)
VALUES ('00000000-0000-0000-0000-0000000f0bb3', '00000000-0000-0000-0000-0000000f0aa3', 'pending', 'self');
SELECT public.admin_decide_claim((SELECT id FROM public.business_claims WHERE user_id = '00000000-0000-0000-0000-0000000f0aa3'),
                                 'approved', 'ok', '00000000-0000-0000-0000-0000000f0aad');
SELECT tests_po.ok((SELECT status = 'void' AND void_reason = 'phone_used' FROM public.offer_redemptions
                    WHERE profile_id = '00000000-0000-0000-0000-0000000f0aa3'),
    'one free plan per phone number');
SELECT tests_po.ok(NOT EXISTS (SELECT 1 FROM public.subscriptions WHERE profile_id = '00000000-0000-0000-0000-0000000f0aa3' AND is_trial),
    'and no free plan was started for them');

-- A paying shop is never moved to a free plan.
SELECT tests_po.login('00000000-0000-0000-0000-0000000f0aa4');
SELECT tests_po.ok((public.reserve_plan_offer((SELECT v->>'token' FROM t WHERE k = 'o2'))->>'status') = 'paid_plan',
    'a shop already paying keeps its paid plan');
RESET role;
SELECT tests_po.ok((SELECT tier = 'Pro' AND NOT is_trial FROM public.subscriptions WHERE profile_id = '00000000-0000-0000-0000-0000000f0aa4'),
    'its paid plan is untouched');

-- The same account cannot have a second free plan.
SELECT tests_po.login('00000000-0000-0000-0000-0000000f0aa1');
SELECT tests_po.ok((public.reserve_plan_offer((SELECT v->>'token' FROM t WHERE k = 'o2'))->>'status') = 'account_used',
    'one free plan per account');

-- Exact count: o1 has 2 places, one used. An owner on Free takes the last one at once.
SELECT tests_po.login('00000000-0000-0000-0000-0000000f0aa5');
SELECT tests_po.ok((public.reserve_plan_offer((SELECT v->>'token' FROM t WHERE k = 'o1'))->>'status') = 'started',
    'someone who already owns an approved shop starts right away');
SELECT tests_po.anon();
SELECT tests_po.ok((public.plan_offer_info((SELECT v->>'token' FROM t WHERE k = 'o1'), false)->>'status') = 'full',
    'after the last place the link says the offer is full');
RESET role;
SELECT tests_po.ok((SELECT uses_count = max_uses FROM public.plan_offers WHERE id = (SELECT (v->>'offer_id')::uuid FROM t WHERE k = 'o1')),
    'the count never goes past the number of places');

-- ── 6. Pause and cancel ─────────────────────────────────────────────────────
SELECT tests_po.as_server();
SELECT public.admin_set_plan_offer_status((SELECT (v->>'offer_id')::uuid FROM t WHERE k = 'o2'), 'paused', '00000000-0000-0000-0000-0000000f0aad');
SELECT tests_po.anon();
SELECT tests_po.ok((public.plan_offer_info((SELECT v->>'token' FROM t WHERE k = 'o2'), false)->>'status') = 'paused',
    'a paused offer takes nobody new');
SELECT tests_po.as_server();
SELECT tests_po.ok((public.admin_set_plan_offer_status((SELECT (v->>'offer_id')::uuid FROM t WHERE k = 'o2'), 'cancelled', '00000000-0000-0000-0000-0000000f0aad')->>'status') = 'cancelled',
    'the admin cancels an offer');
SELECT tests_po.ok(tests_po.err(format($q$SELECT public.admin_set_plan_offer_status(%L, 'active', '00000000-0000-0000-0000-0000000f0aad')$q$,
        (SELECT v->>'offer_id' FROM t WHERE k = 'o2')))
    LIKE 'CANCELLED%', 'a cancelled offer stays cancelled');
RESET role;
SELECT tests_po.ok((SELECT is_trial AND status = 'Active' FROM public.subscriptions WHERE profile_id = '00000000-0000-0000-0000-0000000f0aa2'),
    'a free plan already running is not cut short');

-- ── 7. Funnel ───────────────────────────────────────────────────────────────
SELECT tests_po.as_server();
INSERT INTO t VALUES ('f', public.admin_plan_offers('00000000-0000-0000-0000-0000000f0aad'));
SELECT tests_po.ok((SELECT (e->>'opened')::int = 1 AND (e->>'joined')::int = 2 AND (e->>'started')::int = 2 AND (e->>'paid')::int = 0
                    FROM t, jsonb_array_elements(t.v) e WHERE t.k = 'f' AND e->>'name' = 'Ramadan shops'),
    'the funnel shows opened, joined, started and paid');
RESET role;

-- ── 8. Paid after the free plan ─────────────────────────────────────────────
UPDATE public.subscriptions SET is_trial = false, expires_at = now() + interval '30 days'
WHERE profile_id = '00000000-0000-0000-0000-0000000f0aa5';
SELECT tests_po.ok((SELECT paid_at IS NOT NULL FROM public.offer_redemptions
                    WHERE profile_id = '00000000-0000-0000-0000-0000000f0aa5' AND status = 'started'),
    'a shop that starts paying is counted as paid');

-- ── 9. Reminders and the end ────────────────────────────────────────────────
INSERT INTO public.business_ribbons (business_id, ribbon_type, label, is_active, source)
VALUES ('00000000-0000-0000-0000-0000000f0bb1', 'custom', 'New', true, 'merchant');
INSERT INTO public.merchant_coupons (business_id, created_by, offer_type, discount_value, initial_quantity, remaining_quantity, distribution_rule, status, title, expiry_date)
VALUES ('00000000-0000-0000-0000-0000000f0bb1', '00000000-0000-0000-0000-0000000f0aa1', 'percentage', 10, 10, 10, 'VIP_SCAN', 'active', 'Ten off', now() + interval '60 days');

UPDATE public.offer_redemptions SET ends_at = now() + interval '6 days'
WHERE profile_id = '00000000-0000-0000-0000-0000000f0aa1';
SELECT public.plan_offers_daily();
SELECT tests_po.ok((SELECT count(*) = 1 FROM public.notifications
                    WHERE profile_id = '00000000-0000-0000-0000-0000000f0aa1' AND type = 'subscription_expiring' AND title LIKE '%7 days%'),
    'a reminder goes out 7 days before the end');
SELECT public.plan_offers_daily();
SELECT tests_po.ok((SELECT count(*) = 1 FROM public.notifications
                    WHERE profile_id = '00000000-0000-0000-0000-0000000f0aa1' AND type = 'subscription_expiring'),
    'the reminder is sent once');
UPDATE public.offer_redemptions SET ends_at = now() + interval '20 hours'
WHERE profile_id = '00000000-0000-0000-0000-0000000f0aa1';
SELECT public.plan_offers_daily();
SELECT tests_po.ok((SELECT count(*) = 1 FROM public.notifications
                    WHERE profile_id = '00000000-0000-0000-0000-0000000f0aa1' AND title LIKE '%tomorrow%'),
    'and again the day before');

UPDATE public.offer_redemptions SET ends_at = now() - interval '1 minute'
WHERE profile_id IN ('00000000-0000-0000-0000-0000000f0aa1', '00000000-0000-0000-0000-0000000f0aa5');
SELECT public.plan_offers_daily();
SELECT tests_po.ok((SELECT status = 'Expired' FROM public.subscriptions WHERE profile_id = '00000000-0000-0000-0000-0000000f0aa1'),
    'at the end the shop is back on Free');
SELECT tests_po.ok((SELECT status = 'paused' FROM public.merchant_coupons WHERE title = 'Ten off'
                    AND business_id = '00000000-0000-0000-0000-0000000f0bb1'),
    'its campaigns pause');
SELECT tests_po.ok((SELECT NOT is_active FROM public.business_ribbons WHERE business_id = '00000000-0000-0000-0000-0000000f0bb1'),
    'its ribbon pauses (Free has none)');
SELECT tests_po.ok((SELECT count(*) = 1 FROM public.business_ribbons WHERE business_id = '00000000-0000-0000-0000-0000000f0bb1')
               AND (SELECT count(*) = 1 FROM public.merchant_coupons WHERE business_id = '00000000-0000-0000-0000-0000000f0bb1'),
    'nothing is deleted');
SELECT tests_po.ok((SELECT count(*) = 1 FROM public.notifications
                    WHERE profile_id = '00000000-0000-0000-0000-0000000f0aa1' AND type = 'subscription_expired'),
    'the owner is told the plan ended and nothing was charged');
SELECT tests_po.ok((SELECT status = 'ended' FROM public.offer_redemptions WHERE profile_id = '00000000-0000-0000-0000-0000000f0aa1'),
    'the free plan is marked as ended');
SELECT tests_po.ok((SELECT status = 'Active' AND NOT is_trial FROM public.subscriptions WHERE profile_id = '00000000-0000-0000-0000-0000000f0aa5'),
    'a shop that already pays keeps its paid plan when the free months end');
SELECT tests_po.ok(NOT EXISTS (SELECT 1 FROM public.notifications
                    WHERE profile_id = '00000000-0000-0000-0000-0000000f0aa5' AND type = 'subscription_expired'),
    'and gets no "plan ended" message');

ROLLBACK;
