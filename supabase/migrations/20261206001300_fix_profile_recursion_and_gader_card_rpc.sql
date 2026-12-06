-- ============================================================
-- Migration: Fix Profiles RLS Recursion, Legacy Profile Policies & Gader Card RPC Casts
-- Date: 2026-12-06
--
-- Remediates 3 issues caught by live Post-Hardening E2E Regression Testing:
--   1. `auth_update_own_profile` self-subquery caused PostgreSQL 42P17
--      ("infinite recursion detected in policy for relation profiles") on
--      legitimate consumer profile edits. Replaced with a clean non-recursive
--      RLS policy + BEFORE UPDATE trigger (`protect_profile_sensitive_columns`)
--      that blocks non-admin `authenticated` tampering with role/status/gader_points/
--      vip_tier/coupon_difficulty_level while allowing all normal edits and
--      SECURITY DEFINER RPC updates.
--   2. Drop ALL legacy wildcard policies on `public.profiles` (such as
--      "Public profiles are viewable by everyone." / "Public can upsert profiles.")
--      and establish the exact canonical 3-policy set.
--   3. Explicitly cast all returned columns in `get_public_gader_card` and
--      `find_team_member_by_email` to avoid PostgreSQL 42804
--      ("structure of query does not match function result type").
-- ============================================================

-- 1. Drop ALL existing policies on public.profiles so no legacy qual=true policy survives
DO $$
DECLARE
    pol RECORD;
BEGIN
    IF to_regclass('public.profiles') IS NOT NULL THEN
        FOR pol IN
            SELECT policyname
            FROM pg_policies
            WHERE schemaname = 'public' AND tablename = 'profiles'
        LOOP
            EXECUTE format('DROP POLICY IF EXISTS %I ON public.profiles', pol.policyname);
        END LOOP;
    END IF;
END $$;

-- 2. Recreate exact canonical non-recursive RLS policies on public.profiles
CREATE POLICY "auth_read_own_profile"
    ON public.profiles
    FOR SELECT
    TO authenticated
    USING (
        id = (SELECT auth.uid())
        OR public.is_platform_admin()
        OR EXISTS (
            SELECT 1
            FROM public.business_team_members btm
            JOIN public.businesses b ON b.id = btm.business_id
            WHERE btm.profile_id = profiles.id
              AND b.claimed_by = (SELECT auth.uid())
        )
    );

CREATE POLICY "auth_update_own_profile"
    ON public.profiles
    FOR UPDATE
    TO authenticated
    USING (id = (SELECT auth.uid()))
    WITH CHECK (id = (SELECT auth.uid()));

CREATE POLICY "admin_manage_all_profiles"
    ON public.profiles
    FOR ALL
    TO authenticated
    USING (public.is_platform_admin())
    WITH CHECK (public.is_platform_admin());

-- 3. Non-recursive BEFORE UPDATE trigger protecting sensitive profile columns
--    Runs strictly for direct client (`current_user = 'authenticated'`) updates
--    when the caller is NOT a platform admin. SECURITY DEFINER RPCs (submit_vote,
--    award_scan_points, init_merchant_role) run as `postgres` and continue seamlessly.
CREATE OR REPLACE FUNCTION public.protect_profile_sensitive_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF current_user = 'authenticated' AND NOT public.is_platform_admin() THEN
        IF NEW.role IS DISTINCT FROM OLD.role THEN
            RAISE EXCEPTION 'Permission denied: cannot modify role' USING ERRCODE = '42501';
        END IF;
        IF NEW.status IS DISTINCT FROM OLD.status THEN
            RAISE EXCEPTION 'Permission denied: cannot modify status' USING ERRCODE = '42501';
        END IF;
        IF NEW.gader_points IS DISTINCT FROM OLD.gader_points THEN
            RAISE EXCEPTION 'Permission denied: cannot modify gader_points' USING ERRCODE = '42501';
        END IF;
        IF NEW.vip_tier IS DISTINCT FROM OLD.vip_tier THEN
            RAISE EXCEPTION 'Permission denied: cannot modify vip_tier' USING ERRCODE = '42501';
        END IF;
        IF NEW.coupon_difficulty_level IS DISTINCT FROM OLD.coupon_difficulty_level THEN
            RAISE EXCEPTION 'Permission denied: cannot modify coupon_difficulty_level' USING ERRCODE = '42501';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_profile_sensitive_columns ON public.profiles;
CREATE TRIGGER trg_protect_profile_sensitive_columns
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW
    EXECUTE FUNCTION public.protect_profile_sensitive_columns();

-- 4. Fix explicit type casts in get_public_gader_card RPC (prevents 42804 type mismatch)
CREATE OR REPLACE FUNCTION public.get_public_gader_card(p_lookup TEXT)
RETURNS TABLE (
    id UUID,
    user_id TEXT,
    full_name TEXT,
    avatar_url TEXT,
    gader_points INTEGER,
    vip_tier TEXT,
    status TEXT,
    created_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_clean TEXT := trim(COALESCE(p_lookup, ''));
BEGIN
    IF v_clean = '' OR length(v_clean) > 64 THEN
        RETURN;
    END IF;

    IF v_clean ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
        RETURN QUERY
        SELECT
            p.id::UUID,
            p.user_id::TEXT,
            p.full_name::TEXT,
            p.avatar_url::TEXT,
            COALESCE(p.gader_points, 0)::INTEGER,
            p.vip_tier::TEXT,
            p.status::TEXT,
            p.created_at::TIMESTAMPTZ
        FROM public.profiles p
        WHERE p.id = v_clean::UUID
        LIMIT 1;
    ELSE
        RETURN QUERY
        SELECT
            p.id::UUID,
            p.user_id::TEXT,
            p.full_name::TEXT,
            p.avatar_url::TEXT,
            COALESCE(p.gader_points, 0)::INTEGER,
            p.vip_tier::TEXT,
            p.status::TEXT,
            p.created_at::TIMESTAMPTZ
        FROM public.profiles p
        WHERE p.user_id::TEXT = v_clean
        LIMIT 1;
    END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.get_public_gader_card(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_gader_card(TEXT) TO anon, authenticated, service_role;

-- 5. Fix explicit type casts in find_team_member_by_email RPC
CREATE OR REPLACE FUNCTION public.find_team_member_by_email(p_email TEXT)
RETURNS TABLE (
    id UUID,
    full_name TEXT,
    email TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller UUID := auth.uid();
    v_clean TEXT := lower(trim(COALESCE(p_email, '')));
BEGIN
    IF v_caller IS NULL OR v_clean = '' OR position('@' IN v_clean) = 0 THEN
        RETURN;
    END IF;

    IF NOT public.is_platform_admin() AND NOT EXISTS (
        SELECT 1 FROM public.businesses b WHERE b.claimed_by = v_caller
    ) THEN
        RETURN;
    END IF;

    RETURN QUERY
    SELECT p.id::UUID, p.full_name::TEXT, p.email::TEXT
    FROM public.profiles p
    WHERE lower(p.email::TEXT) = v_clean
    LIMIT 1;
END;
$$;

REVOKE ALL ON FUNCTION public.find_team_member_by_email(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.find_team_member_by_email(TEXT) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
