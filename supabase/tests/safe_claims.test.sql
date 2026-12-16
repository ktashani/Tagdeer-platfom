-- Integration tests for 20270108000100_safe_claims.sql
-- Run by supabase/tests/replay.sh against a throwaway local database.
-- Everything runs in one transaction that is rolled back at the end.

\set ON_ERROR_STOP 1
BEGIN;

CREATE SCHEMA tests_sc;
GRANT USAGE ON SCHEMA tests_sc TO authenticated, anon, service_role;

CREATE FUNCTION tests_sc.ok(p_cond boolean, p_msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    IF p_cond IS NOT TRUE THEN
        RAISE EXCEPTION 'ASSERTION FAILED: %', p_msg;
    END IF;
    RAISE NOTICE 'ok - %', p_msg;
END $$;

CREATE FUNCTION tests_sc.login(p_uid uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    PERFORM set_config('request.jwt.claim.sub', p_uid::text, true);
    PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
    PERFORM set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
    PERFORM set_config('role', 'authenticated', true);
END $$;

-- The server: service role key, no signed-in user.
CREATE FUNCTION tests_sc.as_server() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    PERFORM set_config('request.jwt.claim.sub', '', true);
    PERFORM set_config('request.jwt.claim.role', 'service_role', true);
    PERFORM set_config('request.jwt.claims', json_build_object('role', 'service_role')::text, true);
    PERFORM set_config('role', 'service_role', true);
END $$;

CREATE FUNCTION tests_sc.err(p_sql text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
    EXECUTE p_sql;
    RETURN NULL;
EXCEPTION WHEN OTHERS THEN
    RETURN SQLERRM;
END $$;

GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA tests_sc TO authenticated, anon, service_role;

-- ── Fixtures ─────────────────────────────────────────────────────────────────
-- u1, u2, u3 claimants; ad an admin; ow already owns b2.
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-00000000c1a1', 'sc1@t.test'),
  ('00000000-0000-0000-0000-00000000c1a2', 'sc2@t.test'),
  ('00000000-0000-0000-0000-00000000c1a3', 'sc3@t.test'),
  ('00000000-0000-0000-0000-00000000c1ad', 'scadmin@t.test'),
  ('00000000-0000-0000-0000-00000000c1a0', 'scowner@t.test');
DELETE FROM public.profiles WHERE id IN ('00000000-0000-0000-0000-00000000c1a1', '00000000-0000-0000-0000-00000000c1a2',
    '00000000-0000-0000-0000-00000000c1a3', '00000000-0000-0000-0000-00000000c1ad', '00000000-0000-0000-0000-00000000c1a0');
INSERT INTO public.profiles (id, full_name, role, phone, status) VALUES
  ('00000000-0000-0000-0000-00000000c1a1', 'SC One', 'user', '+218910081001', 'Active'),
  ('00000000-0000-0000-0000-00000000c1a2', 'SC Two', 'user', '+218910081002', 'Active'),
  ('00000000-0000-0000-0000-00000000c1a3', 'SC Three', 'user', '+218910081003', 'Active'),
  ('00000000-0000-0000-0000-00000000c1ad', 'SC Admin', 'admin', '+218910081004', 'Active'),
  ('00000000-0000-0000-0000-00000000c1a0', 'SC Owner', 'merchant', '+218910081005', 'Active');
-- Claims need a verified phone (20270109000100_claim_proof).
UPDATE public.profiles SET phone_verified = true WHERE id IN ('00000000-0000-0000-0000-00000000c1a1',
    '00000000-0000-0000-0000-00000000c1a2', '00000000-0000-0000-0000-00000000c1a3');

INSERT INTO public.businesses (id, name, region, category, claimed_by) VALUES
  ('00000000-0000-0000-0000-00000000c1b1', 'SC Bakery', 'Tripoli', 'Bakery', NULL),
  ('00000000-0000-0000-0000-00000000c1b2', 'SC Owned', 'Tripoli', 'Cafe', '00000000-0000-0000-0000-00000000c1a0'),
  ('00000000-0000-0000-0000-00000000c1b3', 'SC Second', 'Tripoli', 'Cafe', NULL);

-- ── 1. Users cannot write claims directly ───────────────────────────────────
SELECT tests_sc.login('00000000-0000-0000-0000-00000000c1a1');
SELECT tests_sc.ok(tests_sc.err($q$INSERT INTO public.business_claims (business_id, user_id, status)
    VALUES ('00000000-0000-0000-0000-00000000c1b1', '00000000-0000-0000-0000-00000000c1a1', 'approved')$q$)
    LIKE '%permission denied%', 'a user cannot insert a claim row (not even an approved one)');

-- ── 2. Submitting ───────────────────────────────────────────────────────────
SELECT tests_sc.ok(tests_sc.err($q$SELECT public.submit_business_claim('00000000-0000-0000-0000-00000000c1b1', NULL)$q$)
    LIKE 'DOCUMENT_REQUIRED%', 'a claim needs a document');
SELECT tests_sc.ok(tests_sc.err($q$SELECT public.submit_business_claim('00000000-0000-0000-0000-00000000c1b1', 'https://evil.test/x.pdf')$q$)
    LIKE 'DOCUMENT_REQUIRED%', 'the document must be one of our uploads');
SELECT tests_sc.ok(tests_sc.err($q$SELECT public.submit_business_claim('00000000-0000-0000-0000-00000000c1b1', 'merchant_documents/a.exe', 100, 'application/x-msdownload')$q$)
    LIKE 'DOCUMENT_TYPE%', 'only photos and PDFs');
SELECT tests_sc.ok((public.submit_business_claim('00000000-0000-0000-0000-00000000c1b1', 'merchant_documents/one.jpg', 2048, 'image/jpeg')->>'action') = 'submitted',
    'u1 submits a claim on the bakery');
SELECT tests_sc.ok(tests_sc.err($q$UPDATE public.business_claims SET status = 'approved' WHERE user_id = auth.uid()$q$)
    LIKE '%permission denied%', 'a user cannot approve their own claim');
SELECT tests_sc.ok(tests_sc.err($q$SELECT public.submit_business_claim('00000000-0000-0000-0000-00000000c1b2', 'merchant_documents/x.jpg')$q$)
    LIKE 'ALREADY_CLAIMED%', 'an owned business takes no claim');
SELECT tests_sc.ok(tests_sc.err($q$SELECT public.submit_business_claim('00000000-0000-0000-0000-00000000c1b3', 'merchant_documents/x.jpg')$q$)
    LIKE 'QUOTA_EXCEEDED%', 'the Free plan allows one open claim');
SELECT tests_sc.ok(tests_sc.err($q$SELECT public.admin_decide_claim((SELECT id FROM public.business_claims LIMIT 1), 'approved', NULL, '00000000-0000-0000-0000-00000000c1ad')$q$)
    LIKE '%permission denied%', 'a signed-in user cannot call the admin decision');

SELECT tests_sc.login('00000000-0000-0000-0000-00000000c1a2');
SELECT tests_sc.ok((public.submit_business_claim('00000000-0000-0000-0000-00000000c1b1', 'merchant_documents/two.pdf', 4096, 'application/pdf')->>'action') = 'submitted',
    'u2 may claim the same bakery while it has no owner');
SELECT tests_sc.ok((SELECT count(*) FROM public.business_claims) = 1, 'u2 sees only their own claim');

SELECT tests_sc.login('00000000-0000-0000-0000-00000000c1ad');
SELECT tests_sc.ok(tests_sc.err($q$SELECT public.submit_business_claim('00000000-0000-0000-0000-00000000c1b3', 'merchant_documents/x.jpg')$q$)
    LIKE 'ADMIN_CANNOT_CLAIM%', 'admins cannot claim');

-- ── 3. Admin decisions (server) ─────────────────────────────────────────────
RESET role;
CREATE TEMP TABLE ids AS
SELECT (SELECT id FROM public.business_claims WHERE user_id = '00000000-0000-0000-0000-00000000c1a1') AS c1,
       (SELECT id FROM public.business_claims WHERE user_id = '00000000-0000-0000-0000-00000000c1a2') AS c2;
GRANT SELECT ON ids TO service_role, authenticated;

SELECT tests_sc.as_server();
SELECT tests_sc.ok(tests_sc.err(format($q$SELECT public.admin_decide_claim(%L, 'approved', NULL, '00000000-0000-0000-0000-00000000c1a3')$q$, (SELECT c1 FROM ids)))
    LIKE 'NOT_ADMIN%', 'only an admin id can decide');
SELECT tests_sc.ok(tests_sc.err(format($q$SELECT public.admin_decide_claim(%L, 'rejected', '  ', '00000000-0000-0000-0000-00000000c1ad')$q$, (SELECT c1 FROM ids)))
    LIKE 'NOTE_REQUIRED%', 'a rejection needs a note');
SELECT tests_sc.ok((public.admin_decide_claim((SELECT c1 FROM ids), 'missing_docs', 'The licence photo is blurry.', '00000000-0000-0000-0000-00000000c1ad')->>'status') = 'missing_docs',
    'admin asks u1 for another document');
RESET role;
SELECT tests_sc.ok((SELECT status = 'missing_docs' AND expires_at > now() + interval '13 days'
                           AND reviewed_by = '00000000-0000-0000-0000-00000000c1ad' AND decision_note = 'The licence photo is blurry.'
                    FROM public.business_claims WHERE id = (SELECT c1 FROM ids)),
    'missing_docs records who, why and a 14-day deadline');
SELECT tests_sc.ok(EXISTS (SELECT 1 FROM public.notifications WHERE profile_id = '00000000-0000-0000-0000-00000000c1a1'
                           AND metadata->>'kind' = 'claim_missing_docs'), 'u1 is told what is missing');

SELECT tests_sc.login('00000000-0000-0000-0000-00000000c1a1');
SELECT tests_sc.ok((public.submit_business_claim('00000000-0000-0000-0000-00000000c1b1', 'merchant_documents/one-b.jpg', 3000, 'image/png')->>'action') = 'resubmitted',
    'u1 sends a new document');
RESET role;
SELECT tests_sc.ok((SELECT status = 'pending' AND expires_at IS NULL AND document_url = 'merchant_documents/one-b.jpg'
                    FROM public.business_claims WHERE id = (SELECT c1 FROM ids)), 'the claim is back under review');

SELECT tests_sc.as_server();
SELECT tests_sc.ok((public.admin_decide_claim((SELECT c1 FROM ids), 'approved', NULL, '00000000-0000-0000-0000-00000000c1ad')->>'other_claims_closed')::int = 1,
    'approving u1 closes u2''s claim');
RESET role;
SELECT tests_sc.ok((SELECT claimed_by = '00000000-0000-0000-0000-00000000c1a1' AND status = 'published'
                    FROM public.businesses WHERE id = '00000000-0000-0000-0000-00000000c1b1'), 'u1 owns the published bakery');
SELECT tests_sc.ok((SELECT role::text FROM public.profiles WHERE id = '00000000-0000-0000-0000-00000000c1a1') = 'merchant',
    'u1 is now a merchant');
SELECT tests_sc.ok((SELECT status FROM public.business_claims WHERE id = (SELECT c2 FROM ids)) = 'rejected', 'u2''s claim is rejected');
SELECT tests_sc.ok(EXISTS (SELECT 1 FROM public.notifications WHERE profile_id = '00000000-0000-0000-0000-00000000c1a1' AND type = 'claim_approved'),
    'u1 is told the claim was approved');
SELECT tests_sc.ok(EXISTS (SELECT 1 FROM public.notifications WHERE profile_id = '00000000-0000-0000-0000-00000000c1a2' AND type = 'claim_rejected'),
    'u2 is told another owner was confirmed');

SELECT tests_sc.as_server();
SELECT tests_sc.ok(tests_sc.err(format($q$SELECT public.admin_decide_claim(%L, 'approved', NULL, '00000000-0000-0000-0000-00000000c1ad')$q$, (SELECT c2 FROM ids)))
    LIKE 'BAD_STATE%', 'a decided claim cannot be approved again');

SELECT tests_sc.login('00000000-0000-0000-0000-00000000c1a2');
SELECT tests_sc.ok(tests_sc.err($q$SELECT public.submit_business_claim('00000000-0000-0000-0000-00000000c1b1', 'merchant_documents/two-b.pdf')$q$)
    LIKE 'ALREADY_CLAIMED%', 'u2 cannot reopen a claim on an owned business');
SELECT tests_sc.login('00000000-0000-0000-0000-00000000c1a1');
SELECT tests_sc.ok(tests_sc.err($q$SELECT public.submit_business_claim('00000000-0000-0000-0000-00000000c1b1', 'merchant_documents/x.jpg')$q$)
    LIKE 'ALREADY_OWNER%', 'the owner is told they already own it');

-- ── 4. Role guard ───────────────────────────────────────────────────────────
SELECT tests_sc.login('00000000-0000-0000-0000-00000000c1a3');
RESET role;  -- keep the signed-in user's JWT but skip RLS, to reach the trigger itself
SELECT tests_sc.ok(tests_sc.err($q$UPDATE public.profiles SET role = 'merchant' WHERE id = '00000000-0000-0000-0000-00000000c1a3'$q$)
    LIKE 'Only super_admin%', 'a signed-in user cannot make themselves a merchant');
SELECT tests_sc.ok(tests_sc.err($q$SELECT set_config('tagdeer.role_change', 'claim_approval', true); UPDATE public.profiles SET role = 'admin' WHERE id = '00000000-0000-0000-0000-00000000c1a3'$q$)
    LIKE 'Only super_admin%', 'the claim flag never allows anything but user to merchant');
SELECT set_config('tagdeer.role_change', '', true);
SELECT tests_sc.as_server();
SELECT tests_sc.ok((public.init_merchant_role('00000000-0000-0000-0000-00000000c1a3')->>'action') = 'updated',
    'merchant sign-up on the server turns a user into a merchant');
SELECT tests_sc.ok(tests_sc.err($q$UPDATE public.profiles SET role = 'admin' WHERE id = '00000000-0000-0000-0000-00000000c1a2'$q$)
    LIKE 'Only super_admin%', 'the server still cannot make an admin');

-- ── 5. Expiry ───────────────────────────────────────────────────────────────
RESET role;
INSERT INTO public.business_claims (business_id, user_id, status, document_url, expires_at)
VALUES ('00000000-0000-0000-0000-00000000c1b3', '00000000-0000-0000-0000-00000000c1a2', 'missing_docs',
        'merchant_documents/old.jpg', now() - interval '1 day');
SELECT tests_sc.ok(public.expire_stale_claims() = 1, 'one claim waited too long');
SELECT tests_sc.ok((SELECT status FROM public.business_claims WHERE business_id = '00000000-0000-0000-0000-00000000c1b3') = 'expired',
    'it is now expired');

ROLLBACK;
