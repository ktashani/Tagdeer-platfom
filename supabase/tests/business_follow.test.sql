-- Integration tests for 20270104000100_business_follow.sql (F1 business Follow).
-- Run by supabase/tests/replay.sh against a throwaway local database.
-- Everything runs in one transaction that is rolled back at the end.

\set ON_ERROR_STOP 1
BEGIN;

CREATE SCHEMA tests_f1;
GRANT USAGE ON SCHEMA tests_f1 TO authenticated, anon, service_role;

CREATE FUNCTION tests_f1.ok(p_cond boolean, p_msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    IF p_cond IS NOT TRUE THEN
        RAISE EXCEPTION 'ASSERTION FAILED: %', p_msg;
    END IF;
    RAISE NOTICE 'ok - %', p_msg;
END $$;

CREATE FUNCTION tests_f1.login(p_uid uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    PERFORM set_config('request.jwt.claim.sub', p_uid::text, true);
    PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
    PERFORM set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
    PERFORM set_config('role', 'authenticated', true);
END $$;

CREATE FUNCTION tests_f1.logout() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    PERFORM set_config('request.jwt.claim.sub', '', true);
    PERFORM set_config('request.jwt.claim.role', '', true);
    PERFORM set_config('request.jwt.claims', '', true);
END $$;

GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA tests_f1 TO authenticated, anon, service_role;

-- ── Fixtures ─────────────────────────────────────────────────────────────────
-- o owner (Enterprise) of a cafe (b1), k cashier there, m1 and m2 members.
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-0000000f1a01', 'f1owner@t.test'),
  ('00000000-0000-0000-0000-0000000f1a02', 'f1cashier@t.test'),
  ('00000000-0000-0000-0000-0000000f1c01', 'f1member1@t.test'),
  ('00000000-0000-0000-0000-0000000f1c02', 'f1member2@t.test');
DELETE FROM public.profiles WHERE id IN (SELECT id FROM auth.users WHERE email LIKE 'f1%@t.test');

INSERT INTO public.profiles (id, full_name, role, phone_verified, gader_points, phone, status) VALUES
  ('00000000-0000-0000-0000-0000000f1a01', 'F1 Owner', 'merchant', true, 0, '+218910016001', 'Active'),
  ('00000000-0000-0000-0000-0000000f1a02', 'F1 Cashier', 'user', true, 0, '+218910016002', 'Active'),
  ('00000000-0000-0000-0000-0000000f1c01', 'F1 Member 1', 'user', true, 0, '+218910016003', 'Active'),
  ('00000000-0000-0000-0000-0000000f1c02', 'F1 Member 2', 'user', true, 0, '+218910016004', 'Active')
ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, phone_verified = EXCLUDED.phone_verified,
    gader_points = EXCLUDED.gader_points, phone = EXCLUDED.phone, status = 'Active';

INSERT INTO public.businesses (id, name, region, category, claimed_by) VALUES
  ('00000000-0000-0000-0000-0000000f1b01', 'F1 Cafe', 'Tripoli', 'Cafe', '00000000-0000-0000-0000-0000000f1a01');
INSERT INTO public.business_team_members (business_id, profile_id)
VALUES ('00000000-0000-0000-0000-0000000f1b01', '00000000-0000-0000-0000-0000000f1a02');
INSERT INTO public.subscriptions (profile_id, business_id, tier, status, expires_at) VALUES
  ('00000000-0000-0000-0000-0000000f1a01', '00000000-0000-0000-0000-0000000f1b01', 'Enterprise', 'Active', now() + interval '30 days');
INSERT INTO public.storefronts (business_id, slug, status)
VALUES ('00000000-0000-0000-0000-0000000f1b01', 'f1-cafe', 'published')
ON CONFLICT (business_id) DO UPDATE SET slug = EXCLUDED.slug, status = EXCLUDED.status;

-- Daytime, no limit in the way, so every follower push goes out now.
UPDATE public.platform_config SET value = '{"daily_limit": 5, "quiet_from": 0, "quiet_to": 0}'::jsonb
 WHERE key = 'loyalty_push_rules';

-- ── 1. Who can call what ────────────────────────────────────────────────────
SELECT tests_f1.ok(NOT has_function_privilege('anon', 'public.follow_business(uuid)', 'EXECUTE'), 'visitors must sign in to follow');
SELECT tests_f1.ok(has_function_privilege('anon', 'public.business_follow_state(uuid)', 'EXECUTE'), 'visitors can see the follower count');
SELECT tests_f1.ok(NOT has_function_privilege('anon', 'public.get_my_follows()', 'EXECUTE'), 'visitors have no follow list');
SELECT tests_f1.ok(NOT has_table_privilege('authenticated', 'public.business_follows', 'INSERT'), 'members cannot write the table directly');

SET LOCAL role anon;
SELECT tests_f1.ok((public.business_follow_state('00000000-0000-0000-0000-0000000f1b01') ->> 'following')::boolean = false
   AND (public.business_follow_state('00000000-0000-0000-0000-0000000f1b01') ->> 'follower_count')::int = 0,
  'a visitor sees not following and a count of 0');
RESET ROLE;

-- ── 2. Follow, bell, unfollow ───────────────────────────────────────────────
SELECT tests_f1.login('00000000-0000-0000-0000-0000000f1c01');
SELECT public.follow_business('00000000-0000-0000-0000-0000000f1b01') AS f1 \gset
SELECT tests_f1.ok((:'f1'::jsonb ->> 'success')::boolean AND (:'f1'::jsonb ->> 'following')::boolean
   AND (:'f1'::jsonb ->> 'notify')::boolean AND (:'f1'::jsonb ->> 'follower_count')::int = 1,
  'member 1 follows with the bell on');
SELECT tests_f1.ok((public.follow_business('00000000-0000-0000-0000-0000000f1b01') ->> 'follower_count')::int = 1,
  'following twice keeps one row');
SELECT tests_f1.ok((public.follow_business('00000000-0000-0000-0000-0000000f1fff') ->> 'error_code') = 'not_found',
  'an unknown business is refused');
SELECT tests_f1.ok((SELECT count(*) FROM public.business_follows) = 1, 'a member sees only their own follow rows');
SELECT tests_f1.ok(jsonb_array_length(public.get_my_follows()) = 1
   AND public.get_my_follows() -> 0 ->> 'slug' = 'f1-cafe',
  'the follow list links to the business page');
RESET ROLE;

SELECT tests_f1.login('00000000-0000-0000-0000-0000000f1c02');
SELECT tests_f1.ok((public.follow_business('00000000-0000-0000-0000-0000000f1b01') ->> 'follower_count')::int = 2, 'member 2 follows');
SELECT tests_f1.ok((public.set_follow_notify('00000000-0000-0000-0000-0000000f1b01', false) ->> 'notify')::boolean = false,
  'member 2 turns the bell off');
SELECT tests_f1.ok((SELECT count(*) FROM public.business_follows) = 1, 'member 2 cannot see member 1''s row');
RESET ROLE;

SELECT tests_f1.login('00000000-0000-0000-0000-0000000f1a02');
SELECT tests_f1.ok((public.follow_business('00000000-0000-0000-0000-0000000f1b01') ->> 'error_code') = 'staff',
  'staff cannot follow their own business');
RESET ROLE;
SELECT tests_f1.logout();

-- ── 3. Publishing a counter offer tells followers with the bell on ──────────
SELECT tests_f1.login('00000000-0000-0000-0000-0000000f1a01');
INSERT INTO public.merchant_coupons (id, business_id, created_by, offer_type, discount_value, initial_quantity,
                                     remaining_quantity, distribution_rule, status, title, mechanic, rules, target_tier, expiry_date) VALUES
  ('00000000-0000-0000-0000-0000000f1d01', '00000000-0000-0000-0000-0000000f1b01', '00000000-0000-0000-0000-0000000f1a01',
   'percentage', 20, 20, 20, 'VIP_SCAN', 'active', 'Lunch 20%', 'promotion', '{"per_person_limit": 1}', 'ALL', now() + interval '30 days'),
  -- a pool program never goes to followers (D-01)
  ('00000000-0000-0000-0000-0000000f1d02', '00000000-0000-0000-0000-0000000f1b01', '00000000-0000-0000-0000-0000000f1a01',
   'percentage', 15, 20, 20, 'PUBLIC_POOL', 'active', 'Pool 15%', 'promotion', '{"per_person_limit": 1}', 'ALL', now() + interval '30 days'),
  -- a paused stamp card waits until it goes live
  ('00000000-0000-0000-0000-0000000f1d03', '00000000-0000-0000-0000-0000000f1b01', '00000000-0000-0000-0000-0000000f1a01',
   'free_item', NULL, 10, 10, 'VIP_SCAN', 'paused', 'Coffee card', 'stamp_card',
   '{"stamps_required": 8, "card_validity_days": 60}', 'ALL', now() + interval '30 days');
RESET ROLE;
SELECT tests_f1.logout();

SELECT tests_f1.ok((SELECT count(*) FROM public.notifications WHERE type = 'loyalty_offer'
                     AND metadata ->> 'program_id' = '00000000-0000-0000-0000-0000000f1d01') = 1,
  'one follower push for the promotion (member 2''s bell is off)');
SELECT tests_f1.ok((SELECT profile_id FROM public.notifications WHERE type = 'loyalty_offer'
                     AND metadata ->> 'program_id' = '00000000-0000-0000-0000-0000000f1d01') = '00000000-0000-0000-0000-0000000f1c01',
  'it goes to member 1');
SELECT tests_f1.ok((SELECT metadata ->> 'url' FROM public.notifications WHERE type = 'loyalty_offer'
                     AND metadata ->> 'program_id' = '00000000-0000-0000-0000-0000000f1d01') = '/b/f1-cafe'
   AND (SELECT metadata ->> 'source' FROM public.notifications WHERE type = 'loyalty_offer'
                     AND metadata ->> 'program_id' = '00000000-0000-0000-0000-0000000f1d01') = 'FOLLOW',
  'the push opens the business page and is marked as a follow push');
SELECT tests_f1.ok(NOT EXISTS (SELECT 1 FROM public.notifications WHERE metadata ->> 'program_id' IN
                     ('00000000-0000-0000-0000-0000000f1d02', '00000000-0000-0000-0000-0000000f1d03')),
  'pool and paused programs send nothing');
SELECT tests_f1.ok(public._is_limited_loyalty_push('loyalty_offer', '{"source": "FOLLOW"}'::jsonb),
  'follow pushes count toward the one-a-day loyalty limit');

UPDATE public.merchant_coupons SET status = 'active' WHERE id = '00000000-0000-0000-0000-0000000f1d03';
SELECT tests_f1.ok((SELECT count(*) FROM public.notifications WHERE metadata ->> 'program_id' = '00000000-0000-0000-0000-0000000f1d03') = 1,
  'the stamp card notifies when it goes live');

UPDATE public.merchant_coupons SET status = 'paused' WHERE id = '00000000-0000-0000-0000-0000000f1d01';
UPDATE public.merchant_coupons SET status = 'active' WHERE id = '00000000-0000-0000-0000-0000000f1d01';
SELECT tests_f1.ok((SELECT count(*) FROM public.notifications WHERE metadata ->> 'program_id' = '00000000-0000-0000-0000-0000000f1d01') = 1,
  'pausing and restarting a program does not notify again');

-- ── 4. Unfollow ─────────────────────────────────────────────────────────────
SELECT tests_f1.login('00000000-0000-0000-0000-0000000f1c01');
SELECT tests_f1.ok((public.get_my_follows() -> 0 ->> 'live_offers')::int = 2, 'the follow list counts live counter offers');
SELECT tests_f1.ok((public.unfollow_business('00000000-0000-0000-0000-0000000f1b01') ->> 'following')::boolean = false,
  'member 1 unfollows');
SELECT tests_f1.ok(jsonb_array_length(public.get_my_follows()) = 0, 'the follow list is empty');
SELECT tests_f1.ok((public.set_follow_notify('00000000-0000-0000-0000-0000000f1b01', true) ->> 'error_code') = 'not_following',
  'the bell needs a follow');
RESET ROLE;
SELECT tests_f1.logout();

ROLLBACK;
