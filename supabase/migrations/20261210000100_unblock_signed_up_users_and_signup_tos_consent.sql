-- ============================================================================
-- Migration: 20261210000100_unblock_signed_up_users_and_signup_tos_consent.sql
-- Purpose:
--   1. Unblock all existing signed-up users in Production & Staging whose
--      profiles.tos_accepted_at / tos_version remained NULL (causing
--      trg_enforce_tos_on_vote SQLSTATE P0012 to block them from voting).
--   2. Update accept_tos(p_version TEXT DEFAULT NULL) so callers can omit
--      p_version and automatically accept the active platform_config.tos_version.
--   3. Update handle_new_user() so auth.users created with
--      raw_user_meta_data->>'tos_accepted' = 'true' store tos_accepted_at &
--      tos_version immediately on creation.
-- ============================================================================

-- 1. Ensure platform_config has tos_version (idempotent)
INSERT INTO public.platform_config (key, value)
VALUES ('tos_version', '"1.0"'::jsonb)
ON CONFLICT (key) DO NOTHING;

-- 2. Unblock all currently signed-up users by backfilling active ToS acceptance
DO $$
DECLARE
    v_current_version TEXT;
BEGIN
    SELECT TRIM(BOTH '"' FROM value::TEXT)
    INTO v_current_version
    FROM public.platform_config
    WHERE key = 'tos_version';

    v_current_version := COALESCE(NULLIF(v_current_version, ''), '1.0');

    UPDATE public.profiles
    SET tos_accepted_at = COALESCE(tos_accepted_at, created_at, NOW()),
        tos_version = v_current_version
    WHERE tos_accepted_at IS NULL
       OR tos_version IS DISTINCT FROM v_current_version;
END $$;

-- 3. Make accept_tos() resolve active version automatically when p_version is NULL
CREATE OR REPLACE FUNCTION public.accept_tos(p_version text DEFAULT NULL)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_uid UUID := auth.uid();
    v_current_version TEXT;
    v_target_version TEXT;
BEGIN
    IF v_uid IS NULL THEN
        RETURN jsonb_build_object('error', 'not_authenticated');
    END IF;

    SELECT TRIM(BOTH '"' FROM value::TEXT) INTO v_current_version
    FROM public.platform_config
    WHERE key = 'tos_version';

    v_current_version := COALESCE(NULLIF(v_current_version, ''), '1.0');
    v_target_version := COALESCE(NULLIF(TRIM(COALESCE(p_version, '')), ''), v_current_version);

    IF v_target_version <> v_current_version THEN
        RETURN jsonb_build_object('error', 'version_mismatch', 'current_version', v_current_version);
    END IF;

    UPDATE public.profiles
    SET tos_accepted_at = NOW(),
        tos_version = v_current_version
    WHERE id = v_uid;

    RETURN jsonb_build_object(
        'success', true,
        'accepted_at', NOW(),
        'version', v_current_version
    );
END;
$function$;

REVOKE ALL ON FUNCTION public.accept_tos(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_tos(text) TO authenticated, service_role;

-- 4. Persist ToS consent at signup time inside handle_new_user() when metadata marks acceptance
CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_email TEXT;
    v_phone TEXT;
    v_tos_accepted BOOLEAN := FALSE;
    v_current_tos_version TEXT := NULL;
    v_tos_ts TIMESTAMPTZ := NULL;
BEGIN
    v_email := NULLIF(TRIM(COALESCE(NEW.email, '')), '');
    v_phone := NULLIF(NULLIF(NULLIF(TRIM(COALESCE(NEW.phone, '')), ''), 'NULL'), 'null');
    IF v_phone IS NOT NULL AND LENGTH(v_phone) < 8 THEN
        v_phone := NULL;
    END IF;

    v_tos_accepted := LOWER(COALESCE(NEW.raw_user_meta_data->>'tos_accepted', 'false')) = 'true';
    IF v_tos_accepted THEN
        SELECT TRIM(BOTH '"' FROM value::TEXT)
        INTO v_current_tos_version
        FROM public.platform_config
        WHERE key = 'tos_version';

        v_current_tos_version := COALESCE(NULLIF(v_current_tos_version, ''), '1.0');
        v_tos_ts := NOW();
    END IF;

    INSERT INTO public.profiles (
        id,
        email,
        phone,
        full_name,
        gader_points,
        vip_tier,
        role,
        status,
        tos_accepted_at,
        tos_version
    )
    VALUES (
        NEW.id,
        v_email,
        v_phone,
        COALESCE(
            NEW.raw_user_meta_data->>'full_name',
            NEW.raw_user_meta_data->>'name',
            CASE WHEN v_email IS NOT NULL AND v_email NOT LIKE '%@phone.tagdeer.app' THEN split_part(v_email, '@', 1) ELSE NULL END
        ),
        0,
        'Guest',
        'user'::user_role,
        'Active',
        v_tos_ts,
        v_current_tos_version
    )
    ON CONFLICT (id) DO UPDATE
    SET tos_accepted_at = COALESCE(public.profiles.tos_accepted_at, EXCLUDED.tos_accepted_at),
        tos_version = COALESCE(public.profiles.tos_version, EXCLUDED.tos_version);

    RETURN NEW;
END;
$function$;
