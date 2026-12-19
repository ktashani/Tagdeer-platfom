-- Integration tests for 20270115000100_verified_draws.sql (Verified Draws D1 + D2)
-- Run by supabase/tests/replay.sh against a throwaway local database.
-- Everything runs in one transaction that is rolled back at the end.

\set ON_ERROR_STOP 1
BEGIN;

CREATE SCHEMA tests_drw;
GRANT USAGE ON SCHEMA tests_drw TO authenticated, anon, service_role;

CREATE FUNCTION tests_drw.ok(p_cond boolean, p_msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    IF p_cond IS NOT TRUE THEN
        RAISE EXCEPTION 'ASSERTION FAILED: %', p_msg;
    END IF;
    RAISE NOTICE 'ok - %', p_msg;
END $$;

CREATE FUNCTION tests_drw.login(p_uid uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    PERFORM set_config('request.jwt.claim.sub', p_uid::text, true);
    PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
    PERFORM set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
    PERFORM set_config('role', 'authenticated', true);
END $$;

CREATE FUNCTION tests_drw.as_server() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    PERFORM set_config('request.jwt.claim.sub', '', true);
    PERFORM set_config('request.jwt.claim.role', 'service_role', true);
    PERFORM set_config('request.jwt.claims', json_build_object('role', 'service_role')::text, true);
    PERFORM set_config('role', 'service_role', true);
END $$;

CREATE FUNCTION tests_drw.err(p_sql text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
    EXECUTE p_sql;
    RETURN NULL;
EXCEPTION WHEN OTHERS THEN
    RETURN SQLERRM;
END $$;

GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA tests_drw TO authenticated, anon, service_role;

-- ── Fixtures ─────────────────────────────────────────────────────────────────
-- ad: admin; m_free: Free merchant; m_pro: Pro merchant;
-- u1: verified Bronze member; u2: verified VIP member; u3: unverified member; u4: suspended member
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-0000000d0001', 'drw_admin@t.test'),
  ('00000000-0000-0000-0000-0000000d0002', 'drw_mfree@t.test'),
  ('00000000-0000-0000-0000-0000000d0003', 'drw_mpro@t.test'),
  ('00000000-0000-0000-0000-0000000d0004', 'drw_u1@t.test'),
  ('00000000-0000-0000-0000-0000000d0005', 'drw_u2@t.test'),
  ('00000000-0000-0000-0000-0000000d0006', 'drw_u3@t.test'),
  ('00000000-0000-0000-0000-0000000d0007', 'drw_u4@t.test');

DELETE FROM public.profiles WHERE id IN (
  '00000000-0000-0000-0000-0000000d0001',
  '00000000-0000-0000-0000-0000000d0002',
  '00000000-0000-0000-0000-0000000d0003',
  '00000000-0000-0000-0000-0000000d0004',
  '00000000-0000-0000-0000-0000000d0005',
  '00000000-0000-0000-0000-0000000d0006',
  '00000000-0000-0000-0000-0000000d0007'
);

INSERT INTO public.profiles (id, email, full_name, role, phone, phone_verified, status, gader_points, vip_tier, created_at) VALUES
  ('00000000-0000-0000-0000-0000000d0001', 'drw_admin@t.test', 'Admin Draw', 'super_admin', '+218910000001', true, 'active', 0, 'Bronze', now() - interval '60 days'),
  ('00000000-0000-0000-0000-0000000d0002', 'drw_mfree@t.test', 'Free Owner', 'merchant', '+218910000002', true, 'active', 0, 'Bronze', now() - interval '60 days'),
  ('00000000-0000-0000-0000-0000000d0003', 'drw_mpro@t.test',  'Pro Owner',  'merchant', '+218910000003', true, 'active', 0, 'Bronze', now() - interval '60 days'),
  ('00000000-0000-0000-0000-0000000d0004', 'drw_u1@t.test',    'Ahmed Salem', 'user', '+218910000004', true, 'active', 120, 'Bronze', now() - interval '30 days'),
  ('00000000-0000-0000-0000-0000000d0005', 'drw_u2@t.test',    'Sara Ali',    'user', '+218910000005', true, 'active', 35000, 'VIP', now() - interval '90 days'),
  ('00000000-0000-0000-0000-0000000d0006', 'drw_u3@t.test',    'No Phone',    'user', NULL, false, 'active', 100, 'Bronze', now() - interval '30 days'),
  ('00000000-0000-0000-0000-0000000d0007', 'drw_u4@t.test',    'Banned User', 'user', '+218910000007', true, 'suspended', 100, 'Bronze', now() - interval '30 days');

INSERT INTO public.businesses (id, name, region, category, status, claimed_by) VALUES
  ('00000000-0000-0000-0000-0000000db002', 'Free Cafe', 'Tripoli', 'Cafes', 'published', '00000000-0000-0000-0000-0000000d0002'),
  ('00000000-0000-0000-0000-0000000db003', 'Pro Roasters', 'Tripoli', 'Cafes', 'published', '00000000-0000-0000-0000-0000000d0003');

INSERT INTO public.subscriptions (profile_id, business_id, tier, status, expires_at, is_trial) VALUES
  ('00000000-0000-0000-0000-0000000d0003', '00000000-0000-0000-0000-0000000db003', 'Pro', 'Active', now() + interval '30 days', false);

-- ── 1. Security & D-02 constraints ───────────────────────────────────────────
SELECT tests_drw.ok(
    NOT has_function_privilege('authenticated', 'public.execute_draw(uuid)', 'EXECUTE')
    AND NOT has_function_privilege('authenticated', 'public.process_ended_draws()', 'EXECUTE')
    AND has_function_privilege('service_role', 'public.execute_draw(uuid)', 'EXECUTE'),
    'execute_draw and process_ended_draws are service_role only'
);

-- Free merchant blocked from creating a draw
SELECT tests_drw.login('00000000-0000-0000-0000-0000000d0002');
SELECT tests_drw.ok(
    tests_drw.err($q$SELECT public.create_business_draw('00000000-0000-0000-0000-0000000db002', 'سحب مجاني', 'قهوة مجانية', now() + interval '3 days')$q$)
    LIKE '%PLAN_REQUIRED%',
    'Free merchant cannot create a draw'
);

-- Pro merchant cannot create a vote-for-entry draw (D-02 anti-bribery)
SELECT tests_drw.login('00000000-0000-0000-0000-0000000d0003');
SELECT tests_drw.ok(
    tests_drw.err($q$SELECT public.create_business_draw('00000000-0000-0000-0000-0000000db003', 'سحب تصويت', 'جائزة', now() + interval '3 days', 'community_votes')$q$)
    LIKE '%BAD_ENTRY_MODE%',
    'D-02: merchant draw rejects vote-based entry mode'
);

-- ── 2. Pro merchant creates a tier-weighted follow_opt_in draw ───────────────
DO $$
DECLARE
    v_res jsonb;
    v_draw_id uuid;
BEGIN
    v_res := public.create_business_draw(
        '00000000-0000-0000-0000-0000000db003',
        'سحب قهوة الأسبوع',
        'قسيمة مشتريات 100 د.ل',
        now() + interval '5 days',
        'follow_opt_in',
        'tier_weighted',
        '{"Bronze":1,"Silver":2,"Gold":3,"VIP":4}'::jsonb,
        'ALL',
        1
    );
    v_draw_id := (v_res->>'draw_id')::uuid;
    PERFORM tests_drw.ok((v_res->>'success')::boolean = true AND v_draw_id IS NOT NULL, 'Pro merchant created 1 active draw');
    PERFORM set_config('tests_drw.biz_draw_id', v_draw_id::text, true);
END $$;

-- Pro plan enforces 1 active draw limit
SELECT tests_drw.ok(
    tests_drw.err($q$SELECT public.create_business_draw('00000000-0000-0000-0000-0000000db003', 'سحب ثاني', 'هدية', now() + interval '3 days')$q$)
    LIKE '%DRAW_LIMIT%',
    'Pro merchant blocked from exceeding 1 active draw'
);

-- Owner cannot join their own draw
SELECT tests_drw.ok(
    tests_drw.err(format('SELECT public.join_draw(%L::uuid)', current_setting('tests_drw.biz_draw_id')))
    LIKE '%OWNER_CANNOT_JOIN%',
    'Business owner cannot join their own draw'
);

-- Unverified user blocked
SELECT tests_drw.login('00000000-0000-0000-0000-0000000d0006');
SELECT tests_drw.ok(
    tests_drw.err(format('SELECT public.join_draw(%L::uuid)', current_setting('tests_drw.biz_draw_id')))
    LIKE '%PHONE_NOT_VERIFIED%',
    'Unverified phone user cannot join draw'
);

-- Suspended user blocked
SELECT tests_drw.login('00000000-0000-0000-0000-0000000d0007');
SELECT tests_drw.ok(
    tests_drw.err(format('SELECT public.join_draw(%L::uuid)', current_setting('tests_drw.biz_draw_id')))
    LIKE '%ACCOUNT_SUSPENDED%',
    'Suspended account cannot join draw'
);

-- Verified Bronze user joins (weight=1, zero Gader deducted, auto-follows shop)
SELECT tests_drw.login('00000000-0000-0000-0000-0000000d0004');
DO $$
DECLARE
    v_res jsonb;
    v_gader numeric;
BEGIN
    v_res := public.join_draw(current_setting('tests_drw.biz_draw_id')::uuid);
    SELECT gader_points INTO v_gader FROM public.profiles WHERE id = '00000000-0000-0000-0000-0000000d0004';
    PERFORM tests_drw.ok((v_res->>'success')::boolean AND (v_res->>'weight')::int = 1, 'Bronze member joined with weight 1');
    PERFORM tests_drw.ok(v_gader = 120, 'D-18: zero Gader deducted when joining a draw');
    PERFORM tests_drw.ok(
        EXISTS (SELECT 1 FROM public.business_follows WHERE profile_id = '00000000-0000-0000-0000-0000000d0004' AND business_id = '00000000-0000-0000-0000-0000000db003'),
        'follow_opt_in draw auto-followed the business'
    );
END $$;

-- Verified user 2 joins as well
SELECT tests_drw.login('00000000-0000-0000-0000-0000000d0005');
DO $$
DECLARE v_res jsonb;
BEGIN
    v_res := public.join_draw(current_setting('tests_drw.biz_draw_id')::uuid);
    PERFORM tests_drw.ok((v_res->>'success')::boolean AND (v_res->>'participants')::int = 2, 'Second verified member joined cleanly');
END $$;

-- ── 3. Auto-pull via process_ended_draws() + winner notification + claim ─────
SELECT tests_drw.as_server();
UPDATE public.draws SET starts_at = now() - interval '2 days', ends_at = now() - interval '1 minute' WHERE id = current_setting('tests_drw.biz_draw_id')::uuid;

DO $$
DECLARE
    v_res jsonb;
    v_draw public.draws%ROWTYPE;
    v_winner public.draw_winners%ROWTYPE;
    v_claim jsonb;
BEGIN
    v_res := public.process_ended_draws();
    PERFORM tests_drw.ok((v_res->>'draws_executed')::int >= 1, 'process_ended_draws auto-executed ended draw');

    SELECT * INTO v_draw FROM public.draws WHERE id = current_setting('tests_drw.biz_draw_id')::uuid;
    PERFORM tests_drw.ok(v_draw.status = 'drawn' AND v_draw.draw_seed IS NOT NULL AND v_draw.audit_hash IS NOT NULL, 'Draw marked drawn with cryptographic seed and audit_hash');

    SELECT * INTO v_winner FROM public.draw_winners WHERE draw_id = v_draw.id LIMIT 1;
    PERFORM tests_drw.ok(v_winner.id IS NOT NULL AND v_winner.masked_name LIKE '%***', 'Winner recorded with masked name');
    PERFORM tests_drw.ok(
        EXISTS (SELECT 1 FROM public.notifications WHERE profile_id = v_winner.profile_id AND type = 'draw_won'),
        'Winner received draw_won notification'
    );
    PERFORM tests_drw.ok(
        EXISTS (SELECT 1 FROM public.notifications WHERE profile_id = '00000000-0000-0000-0000-0000000d0003' AND type = 'draw_completed'),
        'Merchant owner received draw_completed notification'
    );

    -- Verify prize claim at counter
    v_claim := public.verify_draw_winner_claim(v_winner.claim_code, '00000000-0000-0000-0000-0000000db003');
    PERFORM tests_drw.ok((v_claim->>'success')::boolean = true, 'Merchant verified and marked prize claimed');
END $$;

-- ── 4. Tagdeer Platform Draw (D2: community_votes auto-entry) ────────────────
SELECT tests_drw.as_server();
DO $$
DECLARE
    v_res jsonb;
    v_pdraw uuid;
BEGIN
    v_res := public.admin_create_platform_draw(
        '00000000-0000-0000-0000-0000000d0001',
        'السحب الشهري لتقدير',
        'آيفون 16 برو',
        now() + interval '10 days',
        'community_votes',
        'tier_weighted',
        '{"Bronze":1,"Silver":2,"Gold":3,"VIP":5}'::jsonb,
        'ALL',
        2
    );
    v_pdraw := (v_res->>'draw_id')::uuid;
    PERFORM tests_drw.ok((v_res->>'success')::boolean AND v_pdraw IS NOT NULL, 'Admin created Tagdeer platform community_votes draw');
    PERFORM set_config('tests_drw.plat_draw_id', v_pdraw::text, true);
END $$;

-- Honest unflagged vote from verified user auto-grants 1 platform draw entry
INSERT INTO public.logs (business_id, profile_id, interaction_type, reason_text, weight, is_flagged)
VALUES ('00000000-0000-0000-0000-0000000db003', '00000000-0000-0000-0000-0000000d0004', 'recommend', 'قهوة ممتازة جداً وخدمة راقية', 1.0, false);

SELECT tests_drw.ok(
    EXISTS (
        SELECT 1 FROM public.draw_entries
        WHERE draw_id = current_setting('tests_drw.plat_draw_id')::uuid
          AND profile_id = '00000000-0000-0000-0000-0000000d0004'
          AND source = 'community_vote'
    ),
    'Unflagged verified Tagdeer vote auto-granted entry in active platform draw'
);

ROLLBACK;
