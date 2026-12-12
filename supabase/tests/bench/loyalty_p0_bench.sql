-- Load benchmark for the loyalty P0 RPCs. Local/throwaway databases only:
-- seeds ~20k members, 1k businesses, 500k visits, 300k wallet coupons, then
-- times issue → scan → grant → redeem 1,000 times each. Rolls back.
--
--   psql "$PGURL" -f supabase/tests/bench/loyalty_p0_bench.sql

\set ON_ERROR_STOP 1
\timing off
BEGIN;

SET LOCAL synchronous_commit = off;
SELECT set_config('request.jwt.claim.role', 'service_role', true);

-- Members and owners
INSERT INTO auth.users (id, email)
SELECT ('00000000-0000-4000-8000-' || lpad(to_hex(g), 12, '0'))::uuid, 'bench' || g || '@b.test'
FROM generate_series(1, 21000) g;

INSERT INTO public.profiles (id, full_name, role, phone_verified, gader_points, status)
SELECT ('00000000-0000-4000-8000-' || lpad(to_hex(g), 12, '0'))::uuid, 'Bench ' || g,
       (CASE WHEN g > 20000 THEN 'merchant' ELSE 'user' END)::text::public.user_role, true, (g % 3000), 'Active'
FROM generate_series(1, 21000) g;

-- 1,000 businesses owned by the last 1,000 profiles, Pro plan
INSERT INTO public.businesses (id, name, region, category, claimed_by)
SELECT ('00000000-0000-4000-9000-' || lpad(to_hex(g), 12, '0'))::uuid, 'Biz ' || g, 'Tripoli', 'Cafe',
       ('00000000-0000-4000-8000-' || lpad(to_hex(20000 + g), 12, '0'))::uuid
FROM generate_series(1, 1000) g;

INSERT INTO public.subscriptions (profile_id, business_id, tier, status, expires_at)
SELECT b.claimed_by, b.id, 'Pro', 'Active', now() + interval '30 days'
FROM public.businesses b WHERE b.name LIKE 'Biz %';

-- One walk-in campaign + one pool campaign per business
INSERT INTO public.merchant_coupons (business_id, created_by, offer_type, discount_value, initial_quantity, remaining_quantity, distribution_rule, status, title, validity_days)
SELECT b.id, b.claimed_by, 'percentage', 10, 100000, 100000, r, 'active', r || ' bench', 14
FROM public.businesses b CROSS JOIN (VALUES ('VIP_SCAN'), ('PUBLIC_POOL')) v(r)
WHERE b.name LIKE 'Biz %';

-- 500k historical visits
INSERT INTO public.business_interactions (business_id, profile_id, interaction_type, device_fingerprint, ip_address, earned_points, gader_awarded, created_at)
SELECT ('00000000-0000-4000-9000-' || lpad(to_hex(1 + (g % 1000)), 12, '0'))::uuid,
       ('00000000-0000-4000-8000-' || lpad(to_hex(1 + (g % 20000)), 12, '0'))::uuid,
       'scan', 'sig-' || (g % 15000), md5((g % 12000)::text), true, 15,
       now() - interval '8 days' - g * interval '15 seconds'
FROM generate_series(1, 500000) g;

-- 300k wallet coupons (5% expiring within 3 days)
INSERT INTO public.user_coupons (campaign_id, user_id, serial_code, source, status, valid_until)
SELECT mc.id,
       ('00000000-0000-4000-8000-' || lpad(to_hex(1 + (g % 20000)), 12, '0'))::uuid,
       'BENCH-' || g, 'POOL', 'ACTIVE',
       CASE WHEN g % 20 = 0 THEN now() + interval '2 days' ELSE now() + interval '20 days' END
FROM generate_series(1, 300000) g
JOIN LATERAL (SELECT id FROM public.merchant_coupons WHERE distribution_rule = 'PUBLIC_POOL' AND title = 'PUBLIC_POOL bench' OFFSET (g % 1000) LIMIT 1) mc ON true;

ANALYZE public.business_interactions;
ANALYZE public.user_coupons;
ANALYZE public.merchant_coupons;
ANALYZE public.profiles;

CREATE TEMP TABLE bench (step text, ms numeric);

DO $$
DECLARE
    i int;
    v_user uuid;
    v_biz uuid;
    v_owner uuid;
    v_camp uuid;
    v_tok text;
    v_res jsonb;
    t0 timestamptz;
    v_serials text[] := '{}';
    v_users uuid[] := '{}';
    v_tokens text[] := '{}';
BEGIN
    -- 1. issue passes
    t0 := clock_timestamp();
    FOR i IN 1..1000 LOOP
        v_user := ('00000000-0000-4000-8000-' || lpad(to_hex(i * 17 % 20000 + 1), 12, '0'))::uuid;
        PERFORM set_config('request.jwt.claim.sub', v_user::text, true);
        PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
        v_res := public.issue_gader_pass_token('sig-bench-' || i);
        IF NOT (v_res ->> 'success')::boolean THEN RAISE EXCEPTION 'issue failed: %', v_res; END IF;
        v_tokens := v_tokens || (v_res ->> 'token');
        v_users := v_users || v_user;
    END LOOP;
    INSERT INTO bench VALUES ('issue_gader_pass_token', extract(epoch FROM clock_timestamp() - t0) * 1000 / 1000);

    -- 2. scan each pass at a business by its owner
    t0 := clock_timestamp();
    FOR i IN 1..1000 LOOP
        v_biz := ('00000000-0000-4000-9000-' || lpad(to_hex(1 + (i % 1000)), 12, '0'))::uuid;
        SELECT claimed_by INTO v_owner FROM public.businesses WHERE id = v_biz;
        PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
        v_res := public.scan_gader_pass(v_tokens[i], v_biz);
        IF NOT (v_res ->> 'success')::boolean THEN RAISE EXCEPTION 'scan failed: %', v_res; END IF;
    END LOOP;
    INSERT INTO bench VALUES ('scan_gader_pass', extract(epoch FROM clock_timestamp() - t0) * 1000 / 1000);

    -- 3. grant a walk-in coupon after each scan
    t0 := clock_timestamp();
    FOR i IN 1..1000 LOOP
        v_biz := ('00000000-0000-4000-9000-' || lpad(to_hex(1 + (i % 1000)), 12, '0'))::uuid;
        SELECT claimed_by INTO v_owner FROM public.businesses WHERE id = v_biz;
        SELECT id INTO v_camp FROM public.merchant_coupons WHERE business_id = v_biz AND distribution_rule = 'VIP_SCAN';
        PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
        v_res := public.grant_direct_coupon(v_camp, v_users[i], v_owner);
        IF NOT (v_res ->> 'success')::boolean THEN RAISE EXCEPTION 'grant failed: %', v_res; END IF;
        v_serials := v_serials || (v_res ->> 'serial');
    END LOOP;
    INSERT INTO bench VALUES ('grant_direct_coupon', extract(epoch FROM clock_timestamp() - t0) * 1000 / 1000);

    -- 4. redeem them
    t0 := clock_timestamp();
    FOR i IN 1..1000 LOOP
        v_biz := ('00000000-0000-4000-9000-' || lpad(to_hex(1 + (i % 1000)), 12, '0'))::uuid;
        SELECT claimed_by INTO v_owner FROM public.businesses WHERE id = v_biz;
        PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
        v_res := public.redeem_coupon(lower(v_serials[i]), v_owner);
        IF NOT (v_res ->> 'success')::boolean THEN RAISE EXCEPTION 'redeem failed: %', v_res; END IF;
    END LOOP;
    INSERT INTO bench VALUES ('redeem_coupon', extract(epoch FROM clock_timestamp() - t0) * 1000 / 1000);

    -- 5. reminder batch over 300k wallet coupons (~15k due)
    PERFORM set_config('request.jwt.claim.role', 'service_role', true);
    t0 := clock_timestamp();
    v_res := public.notify_expiring_coupons()::jsonb;
    INSERT INTO bench VALUES ('notify_expiring_coupons (whole batch, ' || (v_res ->> 'reminded_3_days') || ' reminders)',
                              extract(epoch FROM clock_timestamp() - t0) * 1000);
    t0 := clock_timestamp();
    v_res := public.notify_expiring_coupons()::jsonb;
    INSERT INTO bench VALUES ('notify_expiring_coupons (idle re-run)', extract(epoch FROM clock_timestamp() - t0) * 1000);
END $$;

SELECT step, round(ms, 2) AS avg_ms_per_call FROM bench;

-- Query plans for the hot lookups
EXPLAIN (COSTS OFF) SELECT 1 FROM public.user_coupons WHERE upper(serial_code) = 'BENCH-123' AND status = 'ACTIVE';
EXPLAIN (COSTS OFF) SELECT count(DISTINCT profile_id) FROM public.business_interactions
WHERE created_at > now() - interval '24 hours' AND earned_points
  AND (device_fingerprint = 'sig-1' OR ip_address = md5('1'));

ROLLBACK;
