-- Integration tests for 20270116000100_draw_image_url.sql
-- Run by supabase/tests/replay.sh against a throwaway local database.

\set ON_ERROR_STOP 1
BEGIN;

CREATE SCHEMA tests_drw_img;
GRANT USAGE ON SCHEMA tests_drw_img TO authenticated, anon, service_role;

CREATE FUNCTION tests_drw_img.ok(p_cond boolean, p_msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    IF p_cond IS NOT TRUE THEN
        RAISE EXCEPTION 'ASSERTION FAILED: %', p_msg;
    END IF;
    RAISE NOTICE 'ok - %', p_msg;
END $$;

CREATE FUNCTION tests_drw_img.login(p_uid uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    PERFORM set_config('request.jwt.claim.sub', p_uid::text, true);
    PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
    PERFORM set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
    PERFORM set_config('role', 'authenticated', true);
END $$;

CREATE FUNCTION tests_drw_img.err(p_sql text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
    EXECUTE p_sql;
    RETURN NULL;
EXCEPTION WHEN OTHERS THEN
    RETURN SQLERRM;
END $$;

GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA tests_drw_img TO authenticated, anon, service_role;

INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-0000000e0001', 'drwimg_admin@t.test'),
  ('00000000-0000-0000-0000-0000000e0002', 'drwimg_biz@t.test');

DELETE FROM public.profiles WHERE id IN (
  '00000000-0000-0000-0000-0000000e0001',
  '00000000-0000-0000-0000-0000000e0002'
);

INSERT INTO public.profiles (id, email, full_name, role, phone, phone_verified, status) VALUES
  ('00000000-0000-0000-0000-0000000e0001', 'drwimg_admin@t.test', 'Admin Img', 'super_admin', '+218910001001', true, 'active'),
  ('00000000-0000-0000-0000-0000000e0002', 'drwimg_biz@t.test',   'Pro Img',   'merchant',    '+218910001002', true, 'active');

INSERT INTO public.businesses (id, name, region, category, status, claimed_by) VALUES
  ('00000000-0000-0000-0000-0000000eb002', 'Img Cafe', 'Tripoli', 'Cafes', 'published', '00000000-0000-0000-0000-0000000e0002');

INSERT INTO public.subscriptions (profile_id, business_id, tier, status, expires_at, is_trial) VALUES
  ('00000000-0000-0000-0000-0000000e0002', '00000000-0000-0000-0000-0000000eb002', 'Pro', 'Active', now() + interval '30 days', false);

-- 1. Merchant creates a draw with an R2 draw_images/ key (normalized to /api/storage/view?key=...)
SELECT tests_drw_img.login('00000000-0000-0000-0000-0000000e0002');
DO $$
DECLARE
    v_res jsonb;
    v_details jsonb;
BEGIN
    v_res := public.create_business_draw(
        p_business_id => '00000000-0000-0000-0000-0000000eb002',
        p_title_ar => 'سحب بصورة',
        p_prize_title_ar => 'عشاء فاخر',
        p_ends_at => now() + interval '3 days',
        p_image_url => 'draw_images/prize-123.jpg'
    );
    PERFORM tests_drw_img.ok(
        (v_res->>'image_url') = '/api/storage/view?key=draw_images/prize-123.jpg',
        'R2 draw_images/ key is normalized to /api/storage/view?key=...'
    );

    v_details := public.get_draw_details((v_res->>'draw_id')::uuid);
    PERFORM tests_drw_img.ok(
        (v_details->>'image_url') = '/api/storage/view?key=draw_images/prize-123.jpg',
        'get_draw_details returns image_url'
    );

    -- Cancel so the Pro merchant has a free slot for the unsafe URL test below
    PERFORM public.cancel_business_draw((v_res->>'draw_id')::uuid);
END $$;

-- 2. Unsafe URL schemes rejected
SELECT tests_drw_img.ok(
    tests_drw_img.err($q$SELECT public.create_business_draw(
        '00000000-0000-0000-0000-0000000eb002', 'سحب سيء', 'هدية', now() + interval '3 days',
        p_image_url => 'javascript:alert(1)'
    )$q$) LIKE '%BAD_IMAGE_URL%',
    'Rejects javascript: image URLs'
);

-- 3. Admin platform draw with https:// image URL works cleanly
RESET ROLE;
DO $$
DECLARE
    v_res jsonb;
    v_list jsonb;
BEGIN
    v_res := public.admin_create_platform_draw(
        p_admin_id => '00000000-0000-0000-0000-0000000e0001',
        p_title_ar => 'سحب تقدير بصورة',
        p_prize_title_ar => 'قسيمة تسوّق',
        p_ends_at => now() + interval '7 days',
        p_image_url => 'https://cdn.example.com/prize.webp'
    );
    PERFORM tests_drw_img.ok(
        (v_res->>'image_url') = 'https://cdn.example.com/prize.webp',
        'Admin platform draw accepts https:// image_url'
    );

    v_list := public.list_public_draws(NULL, 'platform');
    PERFORM tests_drw_img.ok(
        v_list->0->>'image_url' = 'https://cdn.example.com/prize.webp',
        'list_public_draws includes image_url'
    );
END $$;

-- 4. Regression: real profiles have status = 'Active' (capital A) and must be allowed to join
INSERT INTO auth.users (id, email) VALUES ('00000000-0000-0000-0000-0000000e0003', 'drwimg_cap@t.test');
DELETE FROM public.profiles WHERE id = '00000000-0000-0000-0000-0000000e0003';
INSERT INTO public.profiles (id, email, full_name, role, phone, phone_verified, status) VALUES
  ('00000000-0000-0000-0000-0000000e0003', 'drwimg_cap@t.test', 'Capital Active', 'user', '+218910001003', true, 'Active');

SELECT tests_drw_img.login('00000000-0000-0000-0000-0000000e0003');
DO $$
DECLARE
    v_draw_id uuid;
    v_join jsonb;
BEGIN
    SELECT (el->>'id')::uuid INTO v_draw_id
    FROM jsonb_array_elements(public.list_public_draws(NULL, 'platform')) el
    LIMIT 1;
    v_join := public.join_draw(v_draw_id);
    PERFORM tests_drw_img.ok(
        (v_join->>'success')::boolean = true,
        'Member with status = ''Active'' (capital A) can join a draw cleanly'
    );
END $$;

ROLLBACK;
