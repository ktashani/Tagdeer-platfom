-- Integration tests for 20261219000100_g1_gader_ledger.sql
-- Verifies:
--   1. Every balance change writes one ledger row with the right reason,
--      found from the function that made it (vote, admin, service, direct).
--   2. The ledger sums to every balance (opening rows + changes), and
--      gader_ledger_mismatches() finds nothing.
--   3. Daily and weekly earning caps credit only up to the cap, never raise,
--      and record what was capped.
--   4. The stop switch pauses earning but not admin adjustments.
--   5. Admin adjustments need a reason and record it with the admin's id.
--   6. The ledger is append-only and has asset fixed to GADER.
--   7. Users read only their own rows; they cannot write rows.
--   8. Deleting a profile removes its rows (account deletion still works).

\set ON_ERROR_STOP 1
BEGIN;

CREATE SCHEMA IF NOT EXISTS tests_g1;
GRANT USAGE ON SCHEMA tests_g1 TO authenticated, anon, service_role;

CREATE FUNCTION tests_g1.ok(p_cond boolean, p_msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    IF p_cond IS NOT TRUE THEN
        RAISE EXCEPTION 'ASSERTION FAILED: %', p_msg;
    END IF;
    RAISE NOTICE 'ok - %', p_msg;
END $$;

CREATE FUNCTION tests_g1.login(p_uid uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    PERFORM set_config('request.jwt.claim.sub', p_uid::text, true);
    PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
    PERFORM set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
    PERFORM set_config('role', 'authenticated', true);
END $$;

-- Earn as a given reason without going through the full vote flow.
CREATE FUNCTION tests_g1.earn(p_uid uuid, p_amount numeric) RETURNS numeric LANGUAGE plpgsql AS $$
DECLARE v numeric;
BEGIN
    PERFORM set_config('tagdeer.gader_reason', 'vote', true);
    UPDATE public.profiles SET gader_points = gader_points + p_amount WHERE id = p_uid RETURNING gader_points INTO v;
    PERFORM set_config('tagdeer.gader_reason', '', true);
    RETURN v;
END $$;

GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA tests_g1 TO authenticated, anon, service_role;

-- Fixtures
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-0000000009a1', 'g1admin@t.test'),
  ('00000000-0000-0000-0000-0000000009c1', 'g1voter@t.test'),
  ('00000000-0000-0000-0000-0000000009c2', 'g1other@t.test'),
  ('00000000-0000-0000-0000-0000000009c3', 'g1gone@t.test');
DELETE FROM public.profiles WHERE id IN (SELECT id FROM auth.users WHERE email LIKE 'g1%@t.test');

INSERT INTO public.profiles (id, full_name, role, phone_verified, gader_points, phone, status) VALUES
  ('00000000-0000-0000-0000-0000000009a1', 'G1 Admin', 'admin', true, 0, '+218910009001', 'Active'),
  ('00000000-0000-0000-0000-0000000009c1', 'G1 Voter', 'user', true, 0, '+218910009002', 'Active'),
  ('00000000-0000-0000-0000-0000000009c2', 'G1 Other', 'user', true, 40, '+218910009003', 'Active'),
  ('00000000-0000-0000-0000-0000000009c3', 'G1 Gone', 'user', true, 0, '+218910009004', 'Active');

INSERT INTO public.businesses (id, name, region, category) VALUES
  ('00000000-0000-0000-0000-0000000009b1', 'G1 Cafe', 'Tripoli', 'Cafe'),
  ('00000000-0000-0000-0000-0000000009b2', 'G1 Bakery', 'Tripoli', 'Bakery');

-- ── 1. Opening row for a profile created with Gader ──────────────────────────
SELECT tests_g1.ok((SELECT count(*) = 1 AND min(reason) = 'opening_balance' AND sum(amount) = 40
                    FROM public.gader_ledger WHERE profile_id = '00000000-0000-0000-0000-0000000009c2'),
  'a profile created with 40 Gader gets one opening_balance row of 40');

-- ── 2. A real vote is recorded as a vote ─────────────────────────────────────
SELECT tests_g1.login('00000000-0000-0000-0000-0000000009c1');
SELECT public.submit_vote('00000000-0000-0000-0000-0000000009b1', 'recommend', 'good', '00000000-0000-0000-0000-0000000009c1');
RESET ROLE;
SELECT tests_g1.ok((SELECT gader_points = 10 FROM public.profiles WHERE id = '00000000-0000-0000-0000-0000000009c1'),
  'a vote still adds 10 Gader');
SELECT tests_g1.ok((SELECT count(*) = 1 AND min(reason) = 'vote' AND min(source_function) = 'submit_vote'
                           AND sum(amount) = 10 AND max(balance_after) = 10 AND bool_and(asset = 'GADER')
                    FROM public.gader_ledger WHERE profile_id = '00000000-0000-0000-0000-0000000009c1'),
  'the vote is one ledger row: reason vote, from submit_vote, +10, balance 10, asset GADER');

-- ── 3. Service and direct changes are recorded with their reason ─────────────
SELECT public.increment_gader_points('00000000-0000-0000-0000-0000000009c2', 5);
UPDATE public.profiles SET gader_points = gader_points - 3 WHERE id = '00000000-0000-0000-0000-0000000009c2';
SELECT tests_g1.ok((SELECT array_agg(reason ORDER BY id) = ARRAY['opening_balance', 'service_adjustment', 'direct_update']
                    FROM public.gader_ledger WHERE profile_id = '00000000-0000-0000-0000-0000000009c2'),
  'increment_gader_points is service_adjustment and a plain UPDATE is direct_update');
SELECT tests_g1.ok(NOT EXISTS (SELECT 1 FROM public.gader_ledger_mismatches()),
  'every balance equals the sum of its ledger rows');

-- ── 4. Daily cap: credit up to the cap, record the rest as capped ────────────
UPDATE public.platform_config SET value = '25'::jsonb WHERE key = 'gader_daily_earn_cap';
SELECT tests_g1.ok(tests_g1.earn('00000000-0000-0000-0000-0000000009c1', 10) = 20,
  'earning under the daily cap is credited in full (10 + 10 of 25)');
SELECT tests_g1.ok(tests_g1.earn('00000000-0000-0000-0000-0000000009c1', 10) = 25,
  'earning past the daily cap is credited only up to it (5 of 10)');
SELECT tests_g1.ok((SELECT amount = 5 AND requested = 10 AND capped = 'daily_cap'
                    FROM public.gader_ledger WHERE profile_id = '00000000-0000-0000-0000-0000000009c1'
                    ORDER BY id DESC LIMIT 1),
  'the capped row records 5 credited of 10 asked, capped by the daily cap');
SELECT tests_g1.ok(tests_g1.earn('00000000-0000-0000-0000-0000000009c1', 10) = 25,
  'at the cap, earning credits nothing and does not raise');
SELECT tests_g1.ok((SELECT amount = 0 AND requested = 10 AND capped = 'daily_cap'
                    FROM public.gader_ledger WHERE profile_id = '00000000-0000-0000-0000-0000000009c1'
                    ORDER BY id DESC LIMIT 1),
  'the blocked earning is still recorded, with 0 credited');

-- A second real vote at the cap still succeeds (submit_vote never fails on a cap).
SELECT tests_g1.login('00000000-0000-0000-0000-0000000009c1');
SELECT public.submit_vote('00000000-0000-0000-0000-0000000009b2', 'recommend', 'fine', '00000000-0000-0000-0000-0000000009c1') AS v2 \gset
RESET ROLE;
SELECT tests_g1.ok((:'v2'::jsonb ->> 'error') IS NULL, 'a vote at the daily cap still goes through');
SELECT tests_g1.ok((SELECT gader_points = 25 FROM public.profiles WHERE id = '00000000-0000-0000-0000-0000000009c1'),
  'and adds no Gader past the cap');

-- ── 5. Weekly cap ────────────────────────────────────────────────────────────
UPDATE public.platform_config SET value = '1000'::jsonb WHERE key = 'gader_daily_earn_cap';
UPDATE public.platform_config SET value = '30'::jsonb WHERE key = 'gader_weekly_earn_cap';
SELECT tests_g1.ok(tests_g1.earn('00000000-0000-0000-0000-0000000009c1', 10) = 30,
  'the weekly cap (30) limits earning to 5 more');
SELECT tests_g1.ok((SELECT capped = 'weekly_cap' FROM public.gader_ledger
                    WHERE profile_id = '00000000-0000-0000-0000-0000000009c1' ORDER BY id DESC LIMIT 1),
  'that row is marked weekly_cap');
UPDATE public.platform_config SET value = '600'::jsonb WHERE key = 'gader_weekly_earn_cap';
UPDATE public.platform_config SET value = '150'::jsonb WHERE key = 'gader_daily_earn_cap';

-- ── 6. Stop switch ───────────────────────────────────────────────────────────
UPDATE public.platform_config SET value = 'true'::jsonb WHERE key = 'gader_earning_paused';
SELECT tests_g1.ok(tests_g1.earn('00000000-0000-0000-0000-0000000009c2', 10) = 42,
  'with earning paused, earning credits nothing');
SELECT tests_g1.ok((SELECT capped = 'paused' FROM public.gader_ledger
                    WHERE profile_id = '00000000-0000-0000-0000-0000000009c2' ORDER BY id DESC LIMIT 1),
  'the paused row is marked paused');

-- ── 7. Admin adjustments: reason required, recorded with the admin's id ──────
SELECT tests_g1.login('00000000-0000-0000-0000-0000000009a1');
DO $$
BEGIN
    BEGIN
        PERFORM public.admin_manage_user_gader('00000000-0000-0000-0000-0000000009c2', 7, '  ');
        RAISE EXCEPTION 'no error';
    EXCEPTION WHEN invalid_parameter_value THEN
        NULL;
    END;
END $$;
SELECT tests_g1.ok(true, 'an admin adjustment without a reason is refused');
SELECT public.admin_manage_user_gader('00000000-0000-0000-0000-0000000009c2', 7, 'Event prize');
RESET ROLE;
SELECT tests_g1.ok((SELECT reason = 'admin_adjustment' AND amount = 7 AND capped IS NULL AND note = 'Event prize'
                           AND actor_id = '00000000-0000-0000-0000-0000000009a1'
                    FROM public.gader_ledger WHERE profile_id = '00000000-0000-0000-0000-0000000009c2'
                    ORDER BY id DESC LIMIT 1),
  'an admin adjustment is credited even while paused, with its reason and the admin''s id');
UPDATE public.platform_config SET value = 'false'::jsonb WHERE key = 'gader_earning_paused';
SELECT tests_g1.ok(NOT EXISTS (SELECT 1 FROM public.gader_ledger_mismatches()),
  'after caps, pause and adjustments, balances still equal their ledger sums');

-- ── 8. Append-only, asset fixed ──────────────────────────────────────────────
DO $$
BEGIN
    BEGIN
        UPDATE public.gader_ledger SET amount = 1000 WHERE profile_id = '00000000-0000-0000-0000-0000000009c1';
        RAISE EXCEPTION 'no error';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
    BEGIN
        DELETE FROM public.gader_ledger WHERE profile_id = '00000000-0000-0000-0000-0000000009c1';
        RAISE EXCEPTION 'no error';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
    BEGIN
        INSERT INTO public.gader_ledger (profile_id, asset, amount, requested, balance_after, reason)
        VALUES ('00000000-0000-0000-0000-0000000009c1', 'LYD', 1, 1, 1, 'other');
        RAISE EXCEPTION 'no error';
    EXCEPTION WHEN check_violation THEN NULL;
    END;
END $$;
SELECT tests_g1.ok(true, 'ledger rows cannot be changed or deleted, and no asset other than GADER is allowed');

-- ── 9. Access: own rows only, no writes ──────────────────────────────────────
SELECT tests_g1.login('00000000-0000-0000-0000-0000000009c1');
SELECT tests_g1.ok((SELECT count(*) > 0 AND bool_and(profile_id = '00000000-0000-0000-0000-0000000009c1') FROM public.gader_ledger),
  'a user sees only their own ledger rows');
DO $$
BEGIN
    BEGIN
        INSERT INTO public.gader_ledger (profile_id, amount, requested, balance_after, reason)
        VALUES ('00000000-0000-0000-0000-0000000009c1', 500, 500, 500, 'other');
        RAISE EXCEPTION 'no error';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
    BEGIN
        PERFORM 1 FROM public.gader_ledger_mismatches();
        RAISE EXCEPTION 'no error';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
END $$;
SELECT tests_g1.ok(true, 'a user cannot write ledger rows or run the staff check');
RESET ROLE;

-- ── 10. Account deletion still works ─────────────────────────────────────────
SELECT public.increment_gader_points('00000000-0000-0000-0000-0000000009c3', 5);
DELETE FROM auth.users WHERE id = '00000000-0000-0000-0000-0000000009c3';
SELECT tests_g1.ok(NOT EXISTS (SELECT 1 FROM public.gader_ledger WHERE profile_id = '00000000-0000-0000-0000-0000000009c3'),
  'deleting an account removes its ledger rows with it');

ROLLBACK;
