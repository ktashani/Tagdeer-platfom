-- Integration tests for 20261215000100_vote_audit_p3a.sql
-- Run by supabase/tests/replay.sh against a throwaway local database; rolled back at the end.

\set ON_ERROR_STOP 1
BEGIN;

CREATE SCHEMA tests_p3;
GRANT USAGE ON SCHEMA tests_p3 TO authenticated, anon, service_role;

CREATE FUNCTION tests_p3.ok(p_cond boolean, p_msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    IF p_cond IS NOT TRUE THEN
        RAISE EXCEPTION 'ASSERTION FAILED: %', p_msg;
    END IF;
    RAISE NOTICE 'ok - %', p_msg;
END $$;

CREATE FUNCTION tests_p3.login(p_uid uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    PERFORM set_config('request.jwt.claim.sub', p_uid::text, true);
    PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
    PERFORM set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
    PERFORM set_config('role', 'authenticated', true);
END $$;

CREATE FUNCTION tests_p3.as_service() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    PERFORM set_config('role', 'none', true);
    PERFORM set_config('request.jwt.claim.sub', '', true);
    PERFORM set_config('request.jwt.claim.role', 'service_role', true);
    PERFORM set_config('request.jwt.claims', '{"role":"service_role"}', true);
END $$;

GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA tests_p3 TO authenticated, anon, service_role;

-- ── Fixtures ─────────────────────────────────────────────────────────────────
-- 3a admin, 3b support agent, 3c owner, 3d honest, 3e fraudster, 3f/3g sock accounts
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-0000000003a1', 'p3admin@t.test'),
  ('00000000-0000-0000-0000-0000000003b1', 'p3support@t.test'),
  ('00000000-0000-0000-0000-0000000003c1', 'p3owner@t.test'),
  ('00000000-0000-0000-0000-0000000003d1', 'p3honest@t.test'),
  ('00000000-0000-0000-0000-0000000003e1', 'p3fraud@t.test'),
  ('00000000-0000-0000-0000-0000000003f1', 'p3sock1@t.test'),
  ('00000000-0000-0000-0000-0000000003f2', 'p3sock2@t.test');
DELETE FROM public.profiles WHERE id IN (SELECT id FROM auth.users WHERE email LIKE 'p3%@t.test');
INSERT INTO public.profiles (id, full_name, role, status, gader_points) VALUES
  ('00000000-0000-0000-0000-0000000003a1', 'Admin', 'admin', 'Active', 0),
  ('00000000-0000-0000-0000-0000000003b1', 'Support', 'support_agent', 'Active', 0),
  ('00000000-0000-0000-0000-0000000003c1', 'Owner', 'merchant', 'Active', 0),
  ('00000000-0000-0000-0000-0000000003d1', 'Honest', 'user', 'Active', 500),
  ('00000000-0000-0000-0000-0000000003e1', 'Fraud', 'user', 'Active', 500),
  ('00000000-0000-0000-0000-0000000003f1', 'Sock 1', 'user', 'Active', 0),
  ('00000000-0000-0000-0000-0000000003f2', 'Sock 2', 'user', 'Active', 0);

INSERT INTO public.businesses (id, name, region, category, claimed_by) VALUES
  ('00000000-0000-0000-0000-0000000003b0', 'P3 Claimed', 'Tripoli', 'Cafe', '00000000-0000-0000-0000-0000000003c1'),
  ('00000000-0000-0000-0000-0000000003b9', 'P3 Unclaimed', 'Tripoli', 'Cafe', NULL);
-- These checks are about weights and flags, so score smoothing (20261227000100) is off here.
UPDATE public.platform_config SET value = '0'::jsonb WHERE key = 'score_smoothing_votes';

SELECT set_config('request.jwt.claim.role', 'service_role', true);
INSERT INTO public.merchant_coupons (id, business_id, created_by, offer_type, discount_value, initial_quantity, remaining_quantity, distribution_rule, status, title, validity_days) VALUES
  ('00000000-0000-0000-0000-0000000003d0', '00000000-0000-0000-0000-0000000003b0', '00000000-0000-0000-0000-0000000003c1', 'percentage', 10, 10, 8, 'VIP_SCAN', 'active', 'P3 walk-in', 14);
SELECT set_config('request.jwt.claim.role', '', true);

-- ── 1. One Gader Index calculation ──────────────────────────────────────────
SELECT tests_p3.ok((SELECT count(*) FROM pg_trigger WHERE tgrelid = 'public.logs'::regclass
                    AND tgname IN ('trg_update_business_score', 'trg_recalculate_scores')) = 1,
  'exactly one score trigger on logs');

INSERT INTO public.logs (business_id, profile_id, interaction_type, weight, created_at) VALUES
  ('00000000-0000-0000-0000-0000000003b0', '00000000-0000-0000-0000-0000000003d1', 'recommend', 1, now() - interval '20 days'),
  ('00000000-0000-0000-0000-0000000003b0', NULL, 'complain', 0.25, now() - interval '20 days');
SELECT tests_p3.ok((SELECT display_score = 80 AND shadow_score = 80 AND recommends = 1 AND complains = 1 AND total_votes = 2
                    FROM public.businesses WHERE id = '00000000-0000-0000-0000-0000000003b0'),
  'weights count: 1 recommend vs 0.25 complain gives 80, not 50');

UPDATE public.logs SET is_flagged = true
WHERE business_id = '00000000-0000-0000-0000-0000000003b0' AND interaction_type = 'complain';
SELECT tests_p3.ok((SELECT display_score = 100 AND complains = 0 FROM public.businesses WHERE id = '00000000-0000-0000-0000-0000000003b0'),
  'a flagged vote stops counting');
UPDATE public.logs SET is_flagged = false
WHERE business_id = '00000000-0000-0000-0000-0000000003b0' AND interaction_type = 'complain';

INSERT INTO public.logs (business_id, profile_id, interaction_type, weight)
VALUES ('00000000-0000-0000-0000-0000000003b9', '00000000-0000-0000-0000-0000000003d1', 'recommend', 1);
SELECT tests_p3.ok((SELECT b.display_score = 70 AND t.raw_score = 100
                    FROM public.businesses b JOIN public.business_true_scores t ON t.business_id = b.id
                    WHERE b.id = '00000000-0000-0000-0000-0000000003b9'),
  'the veil still caps an unclaimed business at 70');

-- ── 2. Build a fraud pattern ────────────────────────────────────────────────
-- The fraudster got a walk-in coupon from P3 Claimed, then praised it the next day, three times;
-- two sock accounts voted from the same device.
INSERT INTO public.user_coupons (id, campaign_id, user_id, serial_code, source, status, valid_until, generated_at) VALUES
  ('00000000-0000-0000-0000-0000000003c7', '00000000-0000-0000-0000-0000000003d0', '00000000-0000-0000-0000-0000000003e1', 'P3-ACTIVE', 'VIP_SCAN', 'ACTIVE', now() + interval '10 days', now() - interval '2 days'),
  ('00000000-0000-0000-0000-0000000003c8', '00000000-0000-0000-0000-0000000003d0', '00000000-0000-0000-0000-0000000003e1', 'P3-USED', 'VIP_SCAN', 'ACTIVE', now() + interval '10 days', now() - interval '3 days');
UPDATE public.user_coupons SET status = 'REDEEMED', redeemed_at = now() - interval '1 day'
WHERE id = '00000000-0000-0000-0000-0000000003c8';

INSERT INTO public.logs (business_id, profile_id, fingerprint, interaction_type, weight, created_at) VALUES
  ('00000000-0000-0000-0000-0000000003b0', '00000000-0000-0000-0000-0000000003e1', 'dev-x', 'recommend', 1,    now() - interval '1 day'),
  ('00000000-0000-0000-0000-0000000003b0', '00000000-0000-0000-0000-0000000003e1', 'dev-x', 'recommend', 0.5,  now() - interval '20 hours'),
  ('00000000-0000-0000-0000-0000000003b0', '00000000-0000-0000-0000-0000000003e1', 'dev-x', 'recommend', 0.25, now() - interval '10 hours'),
  ('00000000-0000-0000-0000-0000000003b0', '00000000-0000-0000-0000-0000000003f1', 'dev-x', 'recommend', 1,    now() - interval '9 hours'),
  ('00000000-0000-0000-0000-0000000003b9', '00000000-0000-0000-0000-0000000003f2', 'dev-x', 'recommend', 1,    now() - interval '8 hours');

SELECT tests_p3.ok((SELECT recommends = 5 FROM public.businesses WHERE id = '00000000-0000-0000-0000-0000000003b0'),
  'before the audit the fraudulent votes count');

-- ── 3. Detection ────────────────────────────────────────────────────────────
-- These checks cover the manual review flow, so automatic confirmation (P3b) is switched off
-- here; supabase/tests/vote_audit_p3b.test.sql covers it.
INSERT INTO public.platform_config (key, value) VALUES ('vote_audit_auto_confirm', 'false'::jsonb)
ON CONFLICT (key) DO UPDATE SET value = 'false'::jsonb;
SELECT tests_p3.as_service();
SELECT tests_p3.ok((public.run_vote_audit(30) ->> 'cases_opened')::int = 3, 'the audit opens 3 cases (fraudster + 2 sock accounts)');
SELECT tests_p3.ok((public.run_vote_audit(30) ->> 'new_signals')::int = 0, 'running it again adds no duplicate signals');

SELECT tests_p3.ok((SELECT signal_types = ARRAY['coupon_then_vote', 'repeat_votes', 'shared_device'] AND risk_score = 95 AND meets_auto_ban_rule
                    FROM public.vote_audit_cases WHERE profile_id = '00000000-0000-0000-0000-0000000003e1'),
  'fraudster: coupon-then-vote + repeat votes + shared device, risk 95, meets the D-03 rule');
SELECT tests_p3.ok((SELECT signal_types = ARRAY['shared_device'] AND risk_score = 40 AND NOT meets_auto_ban_rule
                    FROM public.vote_audit_cases WHERE profile_id = '00000000-0000-0000-0000-0000000003f1'),
  'sock account: shared device only, risk 40, does not meet the auto-ban rule');
SELECT tests_p3.ok(NOT EXISTS (SELECT 1 FROM public.vote_audit_cases WHERE profile_id = '00000000-0000-0000-0000-0000000003d1'),
  'the honest account has no case');
SELECT tests_p3.ok((SELECT bool_and(evidence_key ~ '^[0-9a-f]{32}$') FROM public.vote_audit_signals WHERE signal_type = 'shared_device'),
  'device fingerprints are kept only as an md5 key');

-- ── 4. Who can see and decide ───────────────────────────────────────────────
SELECT tests_p3.login('00000000-0000-0000-0000-0000000003d1');
SELECT tests_p3.ok((SELECT count(*) FROM public.vote_audit_cases) = 0, 'an ordinary user sees no cases');
DO $$
BEGIN
  PERFORM public.run_vote_audit(30);
  RAISE EXCEPTION 'ASSERTION FAILED: ordinary user ran the audit';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'ok - an ordinary user cannot run the audit';
END $$;

SELECT tests_p3.login('00000000-0000-0000-0000-0000000003b1');
SELECT tests_p3.ok((SELECT count(*) FROM public.vote_audit_cases) = 3, 'a support agent can read the cases');
DO $$
BEGIN
  PERFORM public.admin_confirm_vote_fraud((SELECT id FROM public.vote_audit_cases WHERE profile_id = '00000000-0000-0000-0000-0000000003e1'), 'x');
  RAISE EXCEPTION 'ASSERTION FAILED: support agent confirmed a case';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'ok - a support agent cannot confirm (admin / super_admin only)';
END $$;

-- ── 5. Confirm ──────────────────────────────────────────────────────────────
SELECT tests_p3.login('00000000-0000-0000-0000-0000000003a1');
SELECT tests_p3.ok(
  (SELECT r ->> 'success' = 'true' AND (r ->> 'votes_zeroed')::int = 3 AND (r ->> 'coupons_voided')::int = 2
   FROM (SELECT public.admin_confirm_vote_fraud(id, 'paid praise') AS r
         FROM public.vote_audit_cases WHERE profile_id = '00000000-0000-0000-0000-0000000003e1') x),
  'admin confirms: 3 votes zeroed, 2 coupons voided');
RESET ROLE;
SELECT tests_p3.as_service();

SELECT tests_p3.ok((SELECT count(*) = 3 AND bool_and(weight = 0) FROM public.logs WHERE profile_id = '00000000-0000-0000-0000-0000000003e1'),
  'the fraudster''s votes are kept with weight 0');
SELECT tests_p3.ok((SELECT recommends = 2 AND display_score = 89 FROM public.businesses WHERE id = '00000000-0000-0000-0000-0000000003b0'),
  'the Gader Index no longer counts them (2 recommends, 89)');
SELECT tests_p3.ok((SELECT bool_and(status = 'VOID' AND void_reason = 'vote_fraud') AND count(*) = 2
                    FROM public.user_coupons WHERE user_id = '00000000-0000-0000-0000-0000000003e1'),
  'all coupons voided, the redeemed one too');
SELECT tests_p3.ok((SELECT status = 'Banned' FROM public.profiles WHERE id = '00000000-0000-0000-0000-0000000003e1'),
  'the account is banned');
DO $$
BEGIN
  INSERT INTO public.logs (business_id, profile_id, interaction_type, weight)
  VALUES ('00000000-0000-0000-0000-0000000003b0', '00000000-0000-0000-0000-0000000003e1', 'recommend', 1);
  RAISE EXCEPTION 'ASSERTION FAILED: banned account voted';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'ok - a banned account cannot give a Tagdeer';
END $$;
SELECT tests_p3.ok((public.run_vote_audit(30) ->> 'cases_opened')::int = 0,
  'old signals do not reopen a decided case');

-- ── 6. Reverse ──────────────────────────────────────────────────────────────
SELECT count(*) AS notes_before FROM public.notifications WHERE type = 'coupon_redeemed' \gset
SELECT tests_p3.login('00000000-0000-0000-0000-0000000003a1');
SELECT tests_p3.ok(
  (SELECT r ->> 'success' = 'true' AND (r ->> 'votes_restored')::int = 3 AND (r ->> 'coupons_restored')::int = 2
   FROM (SELECT public.admin_reverse_vote_fraud(id, 'mistake') AS r
         FROM public.vote_audit_cases WHERE profile_id = '00000000-0000-0000-0000-0000000003e1') x),
  'admin reverses: 3 votes and 2 coupons restored');
RESET ROLE;
SELECT tests_p3.as_service();

SELECT tests_p3.ok((SELECT array_agg(weight ORDER BY weight) = ARRAY[0.25, 0.5, 1]::numeric[]
                    FROM public.logs WHERE profile_id = '00000000-0000-0000-0000-0000000003e1'),
  'votes get their exact former weights back');
SELECT tests_p3.ok((SELECT recommends = 5 FROM public.businesses WHERE id = '00000000-0000-0000-0000-0000000003b0'),
  'the Gader Index counts them again');
SELECT tests_p3.ok((SELECT string_agg(serial_code || ':' || status, ',' ORDER BY serial_code)
                    FROM public.user_coupons WHERE user_id = '00000000-0000-0000-0000-0000000003e1') = 'P3-ACTIVE:ACTIVE,P3-USED:REDEEMED',
  'coupons return to active and redeemed');
SELECT tests_p3.ok((SELECT count(*) FROM public.notifications WHERE type = 'coupon_redeemed') = :notes_before,
  'restoring a redeemed coupon does not notify the merchant again');
SELECT tests_p3.ok((SELECT status = 'Active' FROM public.profiles WHERE id = '00000000-0000-0000-0000-0000000003e1'),
  'the ban is lifted');

-- ── 7. Dismiss, and the action log is append-only ───────────────────────────
SELECT tests_p3.login('00000000-0000-0000-0000-0000000003a1');
SELECT tests_p3.ok((SELECT public.admin_dismiss_vote_case(id, 'family phone') ->> 'success' = 'true'
                    FROM public.vote_audit_cases WHERE profile_id = '00000000-0000-0000-0000-0000000003f1'),
  'admin dismisses the sock-account case');
SELECT tests_p3.ok((SELECT public.admin_dismiss_vote_case(id, 'again') ->> 'success' = 'false'
                    FROM public.vote_audit_cases WHERE profile_id = '00000000-0000-0000-0000-0000000003f1'),
  'a decided case cannot be dismissed twice');
RESET ROLE;
SELECT tests_p3.as_service();
SELECT tests_p3.ok((SELECT string_agg(action, ',' ORDER BY created_at) FROM public.vote_audit_actions) = 'confirm,reverse,dismiss',
  'every decision is logged');
DO $$
BEGIN
  UPDATE public.vote_audit_actions SET note = 'edited';
  RAISE EXCEPTION 'ASSERTION FAILED: action log edited';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'ok - the action log cannot be edited';
END $$;

-- ── 8. Lock-down ────────────────────────────────────────────────────────────
SELECT tests_p3.ok(NOT has_table_privilege('authenticated', 'public.vote_audit_cases', 'INSERT')
                   AND NOT has_table_privilege('authenticated', 'public.vote_audit_actions', 'INSERT')
                   AND NOT has_function_privilege('anon', 'public.run_vote_audit(integer)', 'EXECUTE')
                   AND NOT has_function_privilege('authenticated', 'public.refresh_business_gader_index(uuid)', 'EXECUTE'),
  'users cannot write audit tables or call internal helpers');

RESET ROLE;
ROLLBACK;
