-- Integration tests for 20261215000200_vote_audit_p3b.sql (auto-confirm D-03, Gader clawback D-17)
-- Run by supabase/tests/replay.sh against a throwaway local database; rolled back at the end.

\set ON_ERROR_STOP 1
BEGIN;

CREATE SCHEMA tests_p3b;
GRANT USAGE ON SCHEMA tests_p3b TO authenticated, anon, service_role;

CREATE FUNCTION tests_p3b.ok(p_cond boolean, p_msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    IF p_cond IS NOT TRUE THEN
        RAISE EXCEPTION 'ASSERTION FAILED: %', p_msg;
    END IF;
    RAISE NOTICE 'ok - %', p_msg;
END $$;

CREATE FUNCTION tests_p3b.login(p_uid uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    PERFORM set_config('request.jwt.claim.sub', p_uid::text, true);
    PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
    PERFORM set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
    PERFORM set_config('role', 'authenticated', true);
END $$;

CREATE FUNCTION tests_p3b.as_service() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    PERFORM set_config('role', 'none', true);
    PERFORM set_config('request.jwt.claim.sub', '', true);
    PERFORM set_config('request.jwt.claim.role', 'service_role', true);
    PERFORM set_config('request.jwt.claims', '{"role":"service_role"}', true);
END $$;

CREATE FUNCTION tests_p3b.case_of(p_profile uuid) RETURNS uuid LANGUAGE sql AS $$
    SELECT id FROM public.vote_audit_cases WHERE profile_id = p_profile ORDER BY opened_at DESC LIMIT 1;
$$;

GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA tests_p3b TO authenticated, anon, service_role;

SELECT tests_p3b.ok(
  (SELECT lower(trim(BOTH '"' FROM value::text)) = 'true' FROM public.platform_config WHERE key = 'vote_audit_auto_confirm'),
  'auto-confirm is on by default');

-- ── Fixtures ─────────────────────────────────────────────────────────────────
-- a admin · c owner · e fraudster · f1/f2 sock accounts · g support agent with a fraud pattern
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-00000000b3a1', 'p3badmin@t.test'),
  ('00000000-0000-0000-0000-00000000b3c1', 'p3bowner@t.test'),
  ('00000000-0000-0000-0000-00000000b3c2', 'p3bowner2@t.test'),
  ('00000000-0000-0000-0000-00000000b3e1', 'p3bfraud@t.test'),
  ('00000000-0000-0000-0000-00000000b3f1', 'p3bsock1@t.test'),
  ('00000000-0000-0000-0000-00000000b3f2', 'p3bsock2@t.test'),
  ('00000000-0000-0000-0000-00000000b3a9', 'p3bstaff@t.test'),
  ('00000000-0000-0000-0000-00000000b3e2', 'p3blate@t.test');
DELETE FROM public.profiles WHERE id IN (SELECT id FROM auth.users WHERE email LIKE 'p3b%@t.test');
INSERT INTO public.profiles (id, full_name, role, status, gader_points) VALUES
  ('00000000-0000-0000-0000-00000000b3a1', 'Admin', 'admin', 'Active', 0),
  ('00000000-0000-0000-0000-00000000b3c1', 'Owner', 'merchant', 'Active', 0),
  ('00000000-0000-0000-0000-00000000b3c2', 'Owner 2', 'merchant', 'Active', 0),
  ('00000000-0000-0000-0000-00000000b3e1', 'Fraud', 'user', 'Active', 1000),
  ('00000000-0000-0000-0000-00000000b3f1', 'Sock 1', 'user', 'Active', 3),
  ('00000000-0000-0000-0000-00000000b3f2', 'Sock 2', 'user', 'Active', 0),
  ('00000000-0000-0000-0000-00000000b3a9', 'Staff', 'support_agent', 'Active', 0),
  ('00000000-0000-0000-0000-00000000b3e2', 'Late', 'user', 'Active', 0);

INSERT INTO public.businesses (id, name, region, category, claimed_by) VALUES
  ('00000000-0000-0000-0000-00000000b3b0', 'P3b Cafe', 'Tripoli', 'Cafe', '00000000-0000-0000-0000-00000000b3c1'),
  ('00000000-0000-0000-0000-00000000b3b1', 'P3b Bakery', 'Tripoli', 'Bakery', '00000000-0000-0000-0000-00000000b3c2'),
  ('00000000-0000-0000-0000-00000000b3b9', 'P3b Shop', 'Tripoli', 'Retail', NULL);

SELECT set_config('request.jwt.claim.role', 'service_role', true);
INSERT INTO public.merchant_coupons (id, business_id, created_by, offer_type, discount_value, initial_quantity, remaining_quantity, distribution_rule, status, title, validity_days) VALUES
  ('00000000-0000-0000-0000-00000000b3d0', '00000000-0000-0000-0000-00000000b3b0', '00000000-0000-0000-0000-00000000b3c1', 'percentage', 10, 10, 9, 'VIP_SCAN', 'active', 'P3b walk-in', 14),
  ('00000000-0000-0000-0000-00000000b3d1', '00000000-0000-0000-0000-00000000b3b1', '00000000-0000-0000-0000-00000000b3c2', 'percentage', 10, 10, 9, 'PUBLIC_POOL', 'active', 'P3b pool', 14);
SELECT set_config('request.jwt.claim.role', '', true);

-- Fraudster: walk-in coupon from the cafe, then three Tagdeer for it from a shared device.
INSERT INTO public.user_coupons (id, campaign_id, user_id, serial_code, source, status, valid_until, generated_at) VALUES
  ('00000000-0000-0000-0000-00000000b3c7', '00000000-0000-0000-0000-00000000b3d0', '00000000-0000-0000-0000-00000000b3e1', 'P3B-WALKIN', 'VIP_SCAN', 'ACTIVE', now() + interval '10 days', now() - interval '2 days'),
  ('00000000-0000-0000-0000-00000000b3c8', '00000000-0000-0000-0000-00000000b3d1', '00000000-0000-0000-0000-00000000b3e1', 'P3B-POOL', 'POOL', 'ACTIVE', now() + interval '10 days', now() - interval '5 days');
-- The pool coupon was redeemed and paid 15 Gader (recorded by the redemption trigger).
UPDATE public.user_coupons
SET status = 'REDEEMED', redeemed_at = now() - interval '4 days', redemption_metadata = '{"points_awarded": 15}'::jsonb
WHERE id = '00000000-0000-0000-0000-00000000b3c8';

INSERT INTO public.logs (id, business_id, profile_id, fingerprint, interaction_type, weight, created_at) VALUES
  (930001, '00000000-0000-0000-0000-00000000b3b0', '00000000-0000-0000-0000-00000000b3e1', 'dev-y', 'recommend', 1,    now() - interval '1 day'),
  (930002, '00000000-0000-0000-0000-00000000b3b0', '00000000-0000-0000-0000-00000000b3e1', 'dev-y', 'recommend', 0.5,  now() - interval '20 hours'),
  (930003, '00000000-0000-0000-0000-00000000b3b0', '00000000-0000-0000-0000-00000000b3e1', 'dev-y', 'recommend', 0.25, now() - interval '10 hours'),
  (930004, '00000000-0000-0000-0000-00000000b3b9', '00000000-0000-0000-0000-00000000b3f1', 'dev-y', 'recommend', 1,    now() - interval '9 hours'),
  (930005, '00000000-0000-0000-0000-00000000b3b9', '00000000-0000-0000-0000-00000000b3f2', 'dev-y', 'recommend', 1,    now() - interval '8 hours');
-- Staff account: five Tagdeer on one shop within an hour, same device (repeat + burst + device).
INSERT INTO public.logs (business_id, profile_id, fingerprint, interaction_type, weight, created_at)
SELECT '00000000-0000-0000-0000-00000000b3b9', '00000000-0000-0000-0000-00000000b3a9', 'dev-y', 'complain', 1, now() - interval '3 hours' + (g || ' minutes')::interval
FROM generate_series(1, 5) g;

-- Sock 1 marks two of the fraudster's Tagdeer as helpful: +0.25 each to the fraudster.
INSERT INTO public.log_votes (log_id, profile_id, vote_type) VALUES
  (930001, '00000000-0000-0000-0000-00000000b3f1', 'up'),
  (930002, '00000000-0000-0000-0000-00000000b3f1', 'up');
SELECT tests_p3b.ok((SELECT gader_points = 1000.5 FROM public.profiles WHERE id = '00000000-0000-0000-0000-00000000b3e1'),
  'fixture: helpful votes paid the fraudster 0.5 Gader');

SELECT tests_p3b.ok(public._vote_fraud_gader_earned('00000000-0000-0000-0000-00000000b3e1') = 45.5,
  'earned = 3 Tagdeer x 10 + 2 helpful votes x 0.25 + 15 from the pool redemption = 45.5');

-- ── 1. The nightly audit auto-confirms only the D-03 case ──────────────────────
SELECT tests_p3b.as_service();
SELECT public.run_vote_audit(30) AS audit1 \gset
SELECT tests_p3b.ok((:'audit1'::jsonb ->> 'auto_confirmed')::int = 1, 'one case auto-confirmed');

SELECT tests_p3b.ok((SELECT status = 'confirmed' AND decided_automatically AND decided_by IS NULL
                           AND decision_note LIKE 'Auto-confirmed%'
                     FROM public.vote_audit_cases WHERE id = tests_p3b.case_of('00000000-0000-0000-0000-00000000b3e1')),
  'fraudster: confirmed automatically, no human actor, note says why');
SELECT tests_p3b.ok((SELECT status = 'Banned' AND gader_points = 955 FROM public.profiles WHERE id = '00000000-0000-0000-0000-00000000b3e1'),
  'fraudster suspended and 45.5 Gader taken back (1000.5 -> 955)');
SELECT tests_p3b.ok((SELECT bool_and(weight = 0) FROM public.logs WHERE profile_id = '00000000-0000-0000-0000-00000000b3e1'),
  'fraudster Tagdeer at weight 0');
SELECT tests_p3b.ok((SELECT bool_and(status = 'VOID') FROM public.user_coupons WHERE user_id = '00000000-0000-0000-0000-00000000b3e1'),
  'all fraudster coupons voided, the redeemed one too');
SELECT tests_p3b.ok((SELECT (details ->> 'gader_taken')::numeric = 45.5 AND (details ->> 'automatic')::boolean AND actor_id IS NULL
                     FROM public.vote_audit_actions WHERE case_id = tests_p3b.case_of('00000000-0000-0000-0000-00000000b3e1')),
  'action log records the automatic decision and the Gader taken');

SELECT tests_p3b.ok((SELECT status = 'open' AND meets_auto_ban_rule FROM public.vote_audit_cases
                     WHERE id = tests_p3b.case_of('00000000-0000-0000-0000-00000000b3a9')),
  'platform staff meeting the rule are left open for a human');
SELECT tests_p3b.ok((SELECT status = 'open' AND NOT meets_auto_ban_rule FROM public.vote_audit_cases
                     WHERE id = tests_p3b.case_of('00000000-0000-0000-0000-00000000b3f1')),
  'shared device alone stays open for review');

SELECT tests_p3b.ok((public.run_vote_audit(30) ->> 'auto_confirmed')::int = 0, 'a second run confirms nothing more');

-- ── 2. Manual confirm never takes the balance below zero ───────────────────────
SELECT tests_p3b.login('00000000-0000-0000-0000-00000000b3a1');
SELECT tests_p3b.ok((public.admin_confirm_vote_fraud(tests_p3b.case_of('00000000-0000-0000-0000-00000000b3f1'), 'sock') ->> 'gader_taken')::numeric = 3,
  'sock 1 earned 10 but held 3: only 3 taken');
RESET ROLE;
SELECT tests_p3b.ok((SELECT gader_points = 0 AND status = 'Banned' FROM public.profiles WHERE id = '00000000-0000-0000-0000-00000000b3f1'),
  'sock 1 balance is 0, not negative');
SELECT tests_p3b.ok((SELECT NOT decided_automatically AND decided_by = '00000000-0000-0000-0000-00000000b3a1'
                     FROM public.vote_audit_cases WHERE id = tests_p3b.case_of('00000000-0000-0000-0000-00000000b3f1')),
  'manual decision is recorded as the admin''s');

-- ── 3. Reverse gives back exactly what was taken ──────────────────────────────
SELECT tests_p3b.login('00000000-0000-0000-0000-00000000b3a1');
SELECT tests_p3b.ok((public.admin_reverse_vote_fraud(tests_p3b.case_of('00000000-0000-0000-0000-00000000b3e1'), 'family device') ->> 'gader_restored')::numeric = 45.5,
  'reversing the automatic decision restores 45.5 Gader');
SELECT tests_p3b.ok((public.admin_reverse_vote_fraud(tests_p3b.case_of('00000000-0000-0000-0000-00000000b3f1'), 'ok') ->> 'gader_restored')::numeric = 3,
  'reversing the sock decision restores 3 Gader');
RESET ROLE;
SELECT tests_p3b.ok((SELECT gader_points = 1000.5 AND status = 'Active' FROM public.profiles WHERE id = '00000000-0000-0000-0000-00000000b3e1'),
  'fraudster balance and status back to before');
SELECT tests_p3b.ok((SELECT gader_points = 3 FROM public.profiles WHERE id = '00000000-0000-0000-0000-00000000b3f1'),
  'sock 1 balance back to 3');
SELECT tests_p3b.ok((SELECT string_agg(weight::text, ',' ORDER BY id) = '1,0.5,0.25' FROM public.logs WHERE profile_id = '00000000-0000-0000-0000-00000000b3e1'),
  'weights restored exactly');

SELECT tests_p3b.as_service();
SELECT tests_p3b.ok((public.run_vote_audit(30) ->> 'auto_confirmed')::int = 0,
  'a reversed account is not re-banned on the same evidence');

-- ── 4. The switch ─────────────────────────────────────────────────────────────
RESET ROLE;
-- A new account shows the same pattern (repeat + burst + shared device).
INSERT INTO public.logs (business_id, profile_id, fingerprint, interaction_type, weight, created_at)
SELECT '00000000-0000-0000-0000-00000000b3b9', '00000000-0000-0000-0000-00000000b3e2', 'dev-y', 'recommend', 1, now() - interval '2 hours' + (g || ' minutes')::interval
FROM generate_series(1, 5) g;
UPDATE public.platform_config SET value = 'false'::jsonb WHERE key = 'vote_audit_auto_confirm';
SELECT tests_p3b.as_service();
SELECT tests_p3b.ok((public.run_vote_audit(30) ->> 'auto_confirmed')::int = 0, 'switched off: nothing auto-confirmed');
RESET ROLE;
SELECT tests_p3b.ok((SELECT status = 'open' AND meets_auto_ban_rule FROM public.vote_audit_cases WHERE id = tests_p3b.case_of('00000000-0000-0000-0000-00000000b3e2')),
  'switched off: the D-03 case waits for a human');
UPDATE public.platform_config SET value = '"on"'::jsonb WHERE key = 'vote_audit_auto_confirm';
SELECT tests_p3b.as_service();
SELECT tests_p3b.ok((public.run_vote_audit(30) ->> 'auto_confirmed')::int = 1, 'switched back on: the case is confirmed');

-- ── 5. Lock-down ──────────────────────────────────────────────────────────────
RESET ROLE;
SELECT tests_p3b.ok(NOT has_function_privilege('authenticated', 'public._confirm_vote_fraud(uuid,uuid,text,boolean)', 'EXECUTE')
                    AND NOT has_function_privilege('authenticated', 'public._vote_fraud_gader_earned(uuid)', 'EXECUTE')
                    AND NOT has_function_privilege('anon', 'public._confirm_vote_fraud(uuid,uuid,text,boolean)', 'EXECUTE'),
  'internal confirm and Gader helpers are not callable by users');

ROLLBACK;
