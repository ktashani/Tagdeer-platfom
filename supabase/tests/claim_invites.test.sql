-- Integration tests for 20270110000100_claim_invites.sql
-- Run by supabase/tests/replay.sh against a throwaway local database.
-- Everything runs in one transaction that is rolled back at the end.

\set ON_ERROR_STOP 1
BEGIN;

CREATE SCHEMA tests_ci;
GRANT USAGE ON SCHEMA tests_ci TO authenticated, anon, service_role;

CREATE FUNCTION tests_ci.ok(p_cond boolean, p_msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    IF p_cond IS NOT TRUE THEN
        RAISE EXCEPTION 'ASSERTION FAILED: %', p_msg;
    END IF;
    RAISE NOTICE 'ok - %', p_msg;
END $$;

CREATE FUNCTION tests_ci.login(p_uid uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    PERFORM set_config('request.jwt.claim.sub', p_uid::text, true);
    PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
    PERFORM set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
    PERFORM set_config('role', 'authenticated', true);
END $$;

CREATE FUNCTION tests_ci.anon() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    PERFORM set_config('request.jwt.claim.sub', '', true);
    PERFORM set_config('request.jwt.claim.role', 'anon', true);
    PERFORM set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
    PERFORM set_config('role', 'anon', true);
END $$;

CREATE FUNCTION tests_ci.err(p_sql text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
    EXECUTE p_sql;
    RETURN NULL;
EXCEPTION WHEN OTHERS THEN
    RETURN SQLERRM;
END $$;

GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA tests_ci TO authenticated, anon, service_role;

CREATE FUNCTION tests_ci.as_server() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    PERFORM set_config('request.jwt.claim.sub', '', true);
    PERFORM set_config('request.jwt.claim.role', 'service_role', true);
    PERFORM set_config('request.jwt.claims', json_build_object('role', 'service_role')::text, true);
    PERFORM set_config('role', 'service_role', true);
END $$;
GRANT EXECUTE ON FUNCTION tests_ci.as_server() TO authenticated, anon, service_role;

-- ── Fixtures ─────────────────────────────────────────────────────────────────
-- o1, o2 owners with verified phones; o3 unverified; ad an admin.
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-00000000c3a1', 'ci1@t.test'),
  ('00000000-0000-0000-0000-00000000c3a2', 'ci2@t.test'),
  ('00000000-0000-0000-0000-00000000c3a3', 'ci3@t.test'),
  ('00000000-0000-0000-0000-00000000c3ad', 'ciadmin@t.test');
DELETE FROM public.profiles WHERE id IN ('00000000-0000-0000-0000-00000000c3a1', '00000000-0000-0000-0000-00000000c3a2',
    '00000000-0000-0000-0000-00000000c3a3', '00000000-0000-0000-0000-00000000c3ad');
INSERT INTO public.profiles (id, full_name, role, phone, status, phone_verified) VALUES
  ('00000000-0000-0000-0000-00000000c3a1', 'CI One', 'user', '+218910083001', 'Active', true),
  ('00000000-0000-0000-0000-00000000c3a2', 'CI Two', 'user', '+218910083002', 'Active', true),
  ('00000000-0000-0000-0000-00000000c3a3', 'CI Three', 'user', '+218910083003', 'Active', false),
  ('00000000-0000-0000-0000-00000000c3ad', 'CI Admin', 'admin', '+218910083004', 'Active', true);

INSERT INTO public.businesses (id, name, region, category, claimed_by) VALUES
  ('00000000-0000-0000-0000-00000000c3b1', 'CI Pharmacy', 'Tripoli', 'Pharmacy', NULL),
  ('00000000-0000-0000-0000-00000000c3b2', 'CI Barber', 'Tripoli', 'Barber', NULL),
  ('00000000-0000-0000-0000-00000000c3b3', 'CI Owned', 'Tripoli', 'Cafe', '00000000-0000-0000-0000-00000000c3ad');

CREATE TEMP TABLE t (k text PRIMARY KEY, v jsonb);
GRANT ALL ON t TO authenticated, anon, service_role;

-- ── 1. Making links ─────────────────────────────────────────────────────────
SELECT tests_ci.login('00000000-0000-0000-0000-00000000c3ad');
SELECT tests_ci.ok(tests_ci.err($q$SELECT public.admin_create_claim_invite('00000000-0000-0000-0000-00000000c3b1', 'in_person', '00000000-0000-0000-0000-00000000c3ad')$q$)
    LIKE '%permission denied%', 'a signed-in admin cannot call it from the browser; only the server can');
SELECT tests_ci.ok(tests_ci.err($q$SELECT count(*) FROM public.claim_invites$q$)
    LIKE '%permission denied%', 'nobody reads the invites table from the browser');

SELECT tests_ci.as_server();
SELECT tests_ci.ok(tests_ci.err($q$SELECT public.admin_create_claim_invite('00000000-0000-0000-0000-00000000c3b1', 'in_person', '00000000-0000-0000-0000-00000000c3a1')$q$)
    LIKE 'NOT_ADMIN%', 'only an admin id can make a link');
SELECT tests_ci.ok(tests_ci.err($q$SELECT public.admin_create_claim_invite('00000000-0000-0000-0000-00000000c3b3', 'remote', '00000000-0000-0000-0000-00000000c3ad')$q$)
    LIKE 'ALREADY_CLAIMED%', 'no link for a business that has an owner');
SELECT tests_ci.ok(tests_ci.err($q$SELECT public.admin_create_claim_invite('00000000-0000-0000-0000-00000000c3b1', 'by_post', '00000000-0000-0000-0000-00000000c3ad')$q$)
    LIKE 'BAD_MODE%', 'in person or remote only');
INSERT INTO t VALUES ('in1', public.admin_create_claim_invite('00000000-0000-0000-0000-00000000c3b1', 'in_person', '00000000-0000-0000-0000-00000000c3ad'));
INSERT INTO t VALUES ('rm1', public.admin_create_claim_invite('00000000-0000-0000-0000-00000000c3b2', 'remote', '00000000-0000-0000-0000-00000000c3ad', 7));
INSERT INTO t VALUES ('cx1', public.admin_create_claim_invite('00000000-0000-0000-0000-00000000c3b2', 'in_person', '00000000-0000-0000-0000-00000000c3ad'));
SELECT tests_ci.ok((SELECT v->>'token' ~ '^[0-9a-f]{40}$' FROM t WHERE k = 'in1'), 'the link carries a 40-character token');
RESET role;
SELECT tests_ci.ok(NOT EXISTS (SELECT 1 FROM public.claim_invites i JOIN t ON t.v->>'token' = i.token_hash),
    'the table keeps only a hash of the token');
SELECT tests_ci.ok((SELECT expires_at BETWEEN now() + interval '6 days 23 hours' AND now() + interval '7 days 1 hour'
                    FROM public.claim_invites WHERE id = (SELECT (v->>'invite_id')::uuid FROM t WHERE k = 'rm1')),
    'a link lasts the number of days asked for');

-- ── 2. Opening a link ───────────────────────────────────────────────────────
SELECT tests_ci.anon();
SELECT tests_ci.ok((public.claim_invite_info((SELECT v->>'token' FROM t WHERE k = 'in1'))->>'business_name') = 'CI Pharmacy',
    'a visitor with the link sees which business it is for');
SELECT tests_ci.ok((public.claim_invite_info((SELECT v->>'token' FROM t WHERE k = 'in1'), false)->>'status') = 'valid',
    'a link preview can read the link without counting an open');
SELECT tests_ci.ok((public.claim_invite_info('0000000000000000000000000000000000000000')->>'status') = 'not_found',
    'a made-up token finds nothing');
SELECT tests_ci.ok(tests_ci.err($q$SELECT public.redeem_claim_invite('x')$q$)
    LIKE '%permission denied%', 'using a link needs a signed-in account');
RESET role;
SELECT tests_ci.ok((SELECT open_count = 1 AND first_opened_at IS NOT NULL FROM public.claim_invites
                    WHERE id = (SELECT (v->>'invite_id')::uuid FROM t WHERE k = 'in1')),
    'the opening is counted for the admin');

-- ── 3. Cancelling ───────────────────────────────────────────────────────────
SELECT tests_ci.as_server();
SELECT tests_ci.ok((public.admin_cancel_claim_invite((SELECT (v->>'invite_id')::uuid FROM t WHERE k = 'cx1'), '00000000-0000-0000-0000-00000000c3ad')->>'success') = 'true',
    'the admin cancels a link');
SELECT tests_ci.login('00000000-0000-0000-0000-00000000c3a2');
SELECT tests_ci.ok(tests_ci.err(format($q$SELECT public.redeem_claim_invite(%L)$q$, (SELECT v->>'token' FROM t WHERE k = 'cx1')))
    LIKE 'INVITE_CANCELLED%', 'a cancelled link does not work');

-- ── 4. In person: approved at once after the phone check ────────────────────
SELECT tests_ci.login('00000000-0000-0000-0000-00000000c3a3');
SELECT tests_ci.ok(tests_ci.err(format($q$SELECT public.redeem_claim_invite(%L)$q$, (SELECT v->>'token' FROM t WHERE k = 'in1')))
    LIKE 'PHONE_NOT_VERIFIED%', 'the owner verifies their phone first');

SELECT tests_ci.login('00000000-0000-0000-0000-00000000c3a1');
SELECT tests_ci.ok((public.redeem_claim_invite((SELECT v->>'token' FROM t WHERE k = 'in1'))->>'status') = 'approved',
    'an in-person link approves the claim at once');
RESET role;
SELECT tests_ci.ok((SELECT claimed_by = '00000000-0000-0000-0000-00000000c3a1' FROM public.businesses WHERE id = '00000000-0000-0000-0000-00000000c3b1'),
    'the owner now owns the pharmacy');
SELECT tests_ci.ok((SELECT role::text = 'merchant' FROM public.profiles WHERE id = '00000000-0000-0000-0000-00000000c3a1'),
    'and is a merchant');
SELECT tests_ci.ok((SELECT source = 'invite_in_person' AND proof_type = 'in_person' AND reviewed_by = '00000000-0000-0000-0000-00000000c3ad'
                           AND invite_id IS NOT NULL
                    FROM public.business_claims WHERE user_id = '00000000-0000-0000-0000-00000000c3a1'),
    'the claim records the link and the admin who made it');
SELECT tests_ci.login('00000000-0000-0000-0000-00000000c3a2');
SELECT tests_ci.ok(tests_ci.err(format($q$SELECT public.redeem_claim_invite(%L)$q$, (SELECT v->>'token' FROM t WHERE k = 'in1')))
    LIKE 'INVITE_USED%', 'a link works once');

-- ── 5. Remote: goes to the queue with proof ─────────────────────────────────
SELECT tests_ci.ok(tests_ci.err(format($q$SELECT public.redeem_claim_invite(%L)$q$, (SELECT v->>'token' FROM t WHERE k = 'rm1')))
    LIKE 'DOCUMENT_REQUIRED%', 'a remote link still needs a photo or document');
SELECT tests_ci.ok((public.redeem_claim_invite((SELECT v->>'token' FROM t WHERE k = 'rm1'), 'merchant_documents/front.jpg', 1000, 'image/jpeg', 'shop_front')->>'status') = 'pending',
    'a remote link sends the claim to the admin queue');
RESET role;
SELECT tests_ci.ok((SELECT status = 'pending' AND source = 'invite_remote' AND proof_type = 'shop_front' AND claim_code IS NOT NULL
                    FROM public.business_claims WHERE user_id = '00000000-0000-0000-0000-00000000c3a2'),
    'the queued claim shows it came from a remote link, with the shop-front code');
SELECT tests_ci.ok((SELECT claimed_by IS NULL FROM public.businesses WHERE id = '00000000-0000-0000-0000-00000000c3b2'),
    'nobody owns the barber until an admin decides');

-- ── 6. Expired links ────────────────────────────────────────────────────────
SELECT tests_ci.as_server();
INSERT INTO t VALUES ('ex1', public.admin_create_claim_invite('00000000-0000-0000-0000-00000000c3b2', 'remote', '00000000-0000-0000-0000-00000000c3ad', 1));
RESET role;
UPDATE public.claim_invites SET expires_at = now() - interval '1 minute' WHERE id = (SELECT (v->>'invite_id')::uuid FROM t WHERE k = 'ex1');
SELECT tests_ci.anon();
SELECT tests_ci.ok((public.claim_invite_info((SELECT v->>'token' FROM t WHERE k = 'ex1'))->>'status') = 'expired',
    'an old link says it has expired');

ROLLBACK;
