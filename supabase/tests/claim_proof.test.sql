-- Integration tests for 20270109000100_claim_proof.sql
-- Run by supabase/tests/replay.sh against a throwaway local database.
-- Everything runs in one transaction that is rolled back at the end.

\set ON_ERROR_STOP 1
BEGIN;

CREATE SCHEMA tests_cp;
GRANT USAGE ON SCHEMA tests_cp TO authenticated, anon, service_role;

CREATE FUNCTION tests_cp.ok(p_cond boolean, p_msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    IF p_cond IS NOT TRUE THEN
        RAISE EXCEPTION 'ASSERTION FAILED: %', p_msg;
    END IF;
    RAISE NOTICE 'ok - %', p_msg;
END $$;

CREATE FUNCTION tests_cp.login(p_uid uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    PERFORM set_config('request.jwt.claim.sub', p_uid::text, true);
    PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
    PERFORM set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
    PERFORM set_config('role', 'authenticated', true);
END $$;

CREATE FUNCTION tests_cp.anon() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    PERFORM set_config('request.jwt.claim.sub', '', true);
    PERFORM set_config('request.jwt.claim.role', 'anon', true);
    PERFORM set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
    PERFORM set_config('role', 'anon', true);
END $$;

CREATE FUNCTION tests_cp.err(p_sql text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
    EXECUTE p_sql;
    RETURN NULL;
EXCEPTION WHEN OTHERS THEN
    RETURN SQLERRM;
END $$;

GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA tests_cp TO authenticated, anon, service_role;

-- ── Fixtures ─────────────────────────────────────────────────────────────────
-- p1 has a verified phone, p2 does not.
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-00000000c2a1', 'cp1@t.test'),
  ('00000000-0000-0000-0000-00000000c2a2', 'cp2@t.test');
DELETE FROM public.profiles WHERE id IN ('00000000-0000-0000-0000-00000000c2a1', '00000000-0000-0000-0000-00000000c2a2');
INSERT INTO public.profiles (id, full_name, role, phone, status, phone_verified) VALUES
  ('00000000-0000-0000-0000-00000000c2a1', 'CP One', 'user', '+218910082001', 'Active', true),
  ('00000000-0000-0000-0000-00000000c2a2', 'CP Two', 'user', '+218910082002', 'Active', false);

INSERT INTO public.businesses (id, name, region, category, claimed_by) VALUES
  ('00000000-0000-0000-0000-00000000c2b1', 'CP Grocer', 'Tripoli', 'Grocery', NULL),
  ('00000000-0000-0000-0000-00000000c2b2', 'CP Tailor', 'Tripoli', 'Tailor', NULL);

-- ── 1. Claim codes ───────────────────────────────────────────────────────────
SELECT tests_cp.anon();
SELECT tests_cp.ok(tests_cp.err($q$SELECT public.claim_code_for('00000000-0000-0000-0000-00000000c2b1')$q$)
    LIKE '%permission denied%', 'a visitor who is not signed in gets no code');

SELECT tests_cp.login('00000000-0000-0000-0000-00000000c2a1');
SELECT tests_cp.ok(public.claim_code_for('00000000-0000-0000-0000-00000000c2b1') ~ '^[A-HJ-NP-Z2-9]{6}$',
    'the code is six easy-to-read letters and digits');
SELECT tests_cp.ok(public.claim_code_for('00000000-0000-0000-0000-00000000c2b1') = public.claim_code_for('00000000-0000-0000-0000-00000000c2b1'),
    'the same person gets the same code for the same business');
SELECT tests_cp.ok(public.claim_code_for('00000000-0000-0000-0000-00000000c2b1') <> public.claim_code_for('00000000-0000-0000-0000-00000000c2b2'),
    'another business gives another code');
SELECT tests_cp.ok(tests_cp.err($q$SELECT public.claim_code_for('00000000-0000-0000-0000-00000000ffff')$q$)
    LIKE 'BUSINESS_NOT_FOUND%', 'no code for a business that does not exist');
SELECT tests_cp.ok(tests_cp.err($q$SELECT public._claim_code('00000000-0000-0000-0000-00000000c2a2', '00000000-0000-0000-0000-00000000c2b1')$q$)
    LIKE '%permission denied%', 'nobody can work out another person''s code');

RESET role;
SELECT tests_cp.ok(public._claim_code('00000000-0000-0000-0000-00000000c2a1', '00000000-0000-0000-0000-00000000c2b1')
                   <> public._claim_code('00000000-0000-0000-0000-00000000c2a2', '00000000-0000-0000-0000-00000000c2b1'),
    'two people get different codes for the same business');

-- ── 2. Phone check ───────────────────────────────────────────────────────────
SELECT tests_cp.login('00000000-0000-0000-0000-00000000c2a2');
SELECT tests_cp.ok(tests_cp.err($q$SELECT public.submit_business_claim('00000000-0000-0000-0000-00000000c2b1', 'merchant_documents/a.jpg', 100, 'image/jpeg')$q$)
    LIKE 'PHONE_NOT_VERIFIED%', 'a claim needs a verified phone');
SELECT tests_cp.ok(tests_cp.err($q$UPDATE public.profiles SET phone_verified = true WHERE id = auth.uid()$q$)
    LIKE '%phone_verified%', 'a user cannot mark their own phone as verified');

-- ── 3. Proof types ───────────────────────────────────────────────────────────
SELECT tests_cp.login('00000000-0000-0000-0000-00000000c2a1');
SELECT tests_cp.ok(tests_cp.err($q$SELECT public.submit_business_claim('00000000-0000-0000-0000-00000000c2b1', 'merchant_documents/a.jpg', 100, 'image/jpeg', 'selfie')$q$)
    LIKE 'PROOF_TYPE%', 'only a licence or a shop-front photo');
SELECT tests_cp.ok(tests_cp.err($q$SELECT public.submit_business_claim('00000000-0000-0000-0000-00000000c2b1', 'merchant_documents/a.pdf', 100, 'application/pdf', 'shop_front')$q$)
    LIKE 'DOCUMENT_TYPE%', 'a shop-front proof must be a photo');
SELECT tests_cp.ok((public.submit_business_claim('00000000-0000-0000-0000-00000000c2b1', 'merchant_documents/front.jpg', 100, 'image/jpeg', 'shop_front')->>'action') = 'submitted',
    'p1 claims with a shop-front photo');
SELECT tests_cp.ok((SELECT proof_type = 'shop_front' AND claim_code = public.claim_code_for(business_id) AND source = 'self'
                    FROM public.business_claims WHERE user_id = auth.uid()),
    'the claim keeps the proof type and the code the admin should see in the photo');
SELECT tests_cp.ok((public.submit_business_claim('00000000-0000-0000-0000-00000000c2b1', 'merchant_documents/licence.pdf', 100, 'application/pdf')->>'action') = 'resubmitted',
    'sending a licence instead replaces the proof');
SELECT tests_cp.ok((SELECT proof_type FROM public.business_claims WHERE user_id = auth.uid()) = 'licence',
    'the default proof is a licence');

ROLLBACK;
