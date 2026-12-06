-- ============================================================
-- Migration: Sync Staging Parity with Production
-- Date: 2026-12-06
--
-- Idempotently creates tables, columns, and RPCs present in Production
-- so Staging (ipjvgbxkouadovjqwncx) matches Production (fhxbildxtfmbcwggvxtk).
-- Safe to run on both Staging and Production (all statements IF NOT EXISTS / OR REPLACE).
-- ============================================================

-- 1. Missing Tables (with RLS enabled)
CREATE TABLE IF NOT EXISTS public.anonymous_votes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    fingerprint_hash TEXT NOT NULL,
    ip_address INET,
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    interaction_type TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    ip_hash TEXT
);
ALTER TABLE public.anonymous_votes ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.ip_salt_rotation (
    id SERIAL PRIMARY KEY,
    salt TEXT NOT NULL,
    active_date DATE NOT NULL UNIQUE DEFAULT CURRENT_DATE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE public.ip_salt_rotation ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.otp_rate_limits (
    phone TEXT NOT NULL,
    action TEXT NOT NULL,
    attempt_count INTEGER DEFAULT 1,
    window_start TIMESTAMPTZ DEFAULT NOW(),
    PRIMARY KEY (phone, action)
);
ALTER TABLE public.otp_rate_limits ENABLE ROW LEVEL SECURITY;

-- 2. Missing Columns on Shared Tables
ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS avatar_url TEXT,
    ADD COLUMN IF NOT EXISTS tos_accepted_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS tos_version TEXT,
    ADD COLUMN IF NOT EXISTS trust_points INTEGER DEFAULT 0,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

ALTER TABLE public.businesses
    ADD COLUMN IF NOT EXISTS created_by UUID;

ALTER TABLE public.anon_vote_log
    ADD COLUMN IF NOT EXISTS ip_hash TEXT;

ALTER TABLE public.subscription_tiers
    ADD COLUMN IF NOT EXISTS name_ar TEXT,
    ADD COLUMN IF NOT EXISTS description_ar TEXT,
    ADD COLUMN IF NOT EXISTS features_ar JSONB DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS duration TEXT DEFAULT 'monthly',
    ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS is_popular BOOLEAN DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS sort_order INTEGER DEFAULT 0,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

-- 3. Missing RPCs (Exact Production Definitions)

-- Function: accept_tos
CREATE OR REPLACE FUNCTION public.accept_tos(p_version text DEFAULT '1.0'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_uid UUID := auth.uid();
    v_current_version TEXT;
BEGIN
    IF v_uid IS NULL THEN
        RETURN jsonb_build_object('error', 'not_authenticated');
    END IF;

    -- Get current ToS version from config
    SELECT value::TEXT INTO v_current_version
    FROM public.platform_config
    WHERE key = 'tos_version';

    -- Clean the JSON string quotes
    v_current_version := TRIM(BOTH '"' FROM v_current_version);

    -- Ensure the version being accepted matches current
    IF p_version != v_current_version THEN
        RETURN jsonb_build_object('error', 'version_mismatch', 'current_version', v_current_version);
    END IF;

    UPDATE public.profiles
    SET tos_accepted_at = NOW(),
        tos_version = p_version
    WHERE id = v_uid;

    RETURN jsonb_build_object(
        'success', true,
        'accepted_at', NOW(),
        'version', p_version
    );
END;
$function$;

-- Function: admin_update_user_role
CREATE OR REPLACE FUNCTION public.admin_update_user_role(p_user_id uuid, p_new_role text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_caller_role TEXT;
BEGIN
    -- Get caller's role
    SELECT role INTO v_caller_role FROM public.profiles WHERE id = auth.uid();
    
    -- Only admin or super_admin can change roles
    IF v_caller_role NOT IN ('admin', 'super_admin') THEN
        RETURN jsonb_build_object('success', false, 'error', 'Insufficient permissions to modify roles');
    END IF;

    -- Prevent self-demotion
    IF p_user_id = auth.uid() THEN
        RETURN jsonb_build_object('success', false, 'error', 'Cannot modify your own role from this interface');
    END IF;

    -- Standard admins cannot promote to super_admin
    IF v_caller_role = 'admin' AND p_new_role = 'super_admin' THEN
        RETURN jsonb_build_object('success', false, 'error', 'Only Super Admins can promote someone to Super Admin');
    END IF;

    -- Validate role value
    IF p_new_role NOT IN ('user', 'merchant', 'admin', 'super_admin', 'assistant_admin', 'support_agent') THEN
        RETURN jsonb_build_object('success', false, 'error', 'Invalid role: ' || p_new_role);
    END IF;

    -- Update the role
    UPDATE public.profiles SET role = p_new_role WHERE id = p_user_id;

    RETURN jsonb_build_object('success', true, 'message', 'Role updated to ' || p_new_role);
END;
$function$;

-- Function: check_anonymous_vote_limit
CREATE OR REPLACE FUNCTION public.check_anonymous_vote_limit(p_fingerprint text, p_ip text, p_max_votes integer DEFAULT 3, p_window_days integer DEFAULT 7)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_count INTEGER;
BEGIN
    SELECT COUNT(*) INTO v_count
    FROM anonymous_votes
    WHERE (fingerprint_hash = p_fingerprint OR ip_address = p_ip::INET)
      AND created_at > NOW() - (p_window_days || ' days')::INTERVAL;

    RETURN v_count < p_max_votes;
END;
$function$;

-- Function: check_otp_rate_limit
CREATE OR REPLACE FUNCTION public.check_otp_rate_limit(p_phone text, p_action text, p_max_attempts integer, p_window_minutes integer)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_record otp_rate_limits%ROWTYPE;
BEGIN
    DELETE FROM otp_rate_limits
    WHERE phone = p_phone
      AND action = p_action
      AND window_start < NOW() - (p_window_minutes || ' minutes')::INTERVAL;

    SELECT * INTO v_record
    FROM otp_rate_limits
    WHERE phone = p_phone AND action = p_action;

    IF v_record IS NULL THEN
        INSERT INTO otp_rate_limits (phone, action, attempt_count, window_start)
        VALUES (p_phone, p_action, 1, NOW());
        RETURN TRUE;
    END IF;

    IF v_record.attempt_count >= p_max_attempts THEN
        RETURN FALSE;
    END IF;

    UPDATE otp_rate_limits
    SET attempt_count = attempt_count + 1
    WHERE phone = p_phone AND action = p_action;

    RETURN TRUE;
END;
$function$;

-- Function: check_tos_status
CREATE OR REPLACE FUNCTION public.check_tos_status()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_uid UUID := auth.uid();
    v_user_version TEXT;
    v_user_accepted TIMESTAMPTZ;
    v_current_version TEXT;
BEGIN
    IF v_uid IS NULL THEN
        RETURN jsonb_build_object('needs_acceptance', true, 'reason', 'not_authenticated');
    END IF;

    SELECT tos_version, tos_accepted_at INTO v_user_version, v_user_accepted
    FROM public.profiles WHERE id = v_uid;

    SELECT TRIM(BOTH '"' FROM value::TEXT) INTO v_current_version
    FROM public.platform_config WHERE key = 'tos_version';

    IF v_user_accepted IS NULL OR v_user_version IS DISTINCT FROM v_current_version THEN
        RETURN jsonb_build_object(
            'needs_acceptance', true,
            'current_version', v_current_version,
            'user_version', v_user_version
        );
    END IF;

    RETURN jsonb_build_object(
        'needs_acceptance', false,
        'accepted_at', v_user_accepted,
        'version', v_user_version
    );
END;
$function$;

-- Function: expire_coupons_batch
CREATE OR REPLACE FUNCTION public.expire_coupons_batch()
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_expired_count INTEGER;
    v_returned_count INTEGER;
BEGIN
    -- Step 1: Batch-update all expired user_coupons to EXPIRED status
    WITH expired AS (
        UPDATE user_coupons
        SET status = 'EXPIRED'
        WHERE status = 'ACTIVE'
          AND valid_until IS NOT NULL
          AND valid_until < NOW()
        RETURNING id, campaign_id, source
    )
    SELECT COUNT(*) INTO v_expired_count FROM expired;

    -- Step 2: Decrement claimed_count for all affected campaigns in one pass.
    -- Groups by campaign_id to batch the decrements.
    WITH recently_expired AS (
        SELECT campaign_id, COUNT(*) AS cnt
        FROM user_coupons
        WHERE status = 'EXPIRED'
          AND valid_until IS NOT NULL
          AND valid_until < NOW() + INTERVAL '1 minute'
          AND valid_until >= NOW() - INTERVAL '1 minute'
        GROUP BY campaign_id
    )
    UPDATE merchant_coupons mc
    SET claimed_count = GREATEST(0, mc.claimed_count - re.cnt)
    FROM recently_expired re
    WHERE mc.id = re.campaign_id;

    GET DIAGNOSTICS v_returned_count = ROW_COUNT;

    RETURN json_build_object(
        'expired_count', v_expired_count,
        'campaigns_adjusted', v_returned_count
    );
END;
$function$;

-- Function: hash_ip
CREATE OR REPLACE FUNCTION public.hash_ip(p_ip text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
    v_salt TEXT;
BEGIN
    IF p_ip IS NULL OR p_ip = '' OR p_ip = 'unknown' THEN
        RETURN NULL;
    END IF;

    SELECT salt INTO v_salt
    FROM public.ip_salt_rotation
    WHERE active_date = CURRENT_DATE;

    IF v_salt IS NULL THEN
        v_salt := encode(extensions.gen_random_bytes(32), 'hex');
        INSERT INTO public.ip_salt_rotation (salt, active_date)
        VALUES (v_salt, CURRENT_DATE)
        ON CONFLICT (active_date) DO UPDATE SET salt = EXCLUDED.salt
        RETURNING salt INTO v_salt;
    END IF;

    RETURN encode(extensions.digest(p_ip || v_salt, 'sha256'), 'hex');
END;
$function$;

-- Function: increment_business_stat
CREATE OR REPLACE FUNCTION public.increment_business_stat(p_business_id uuid, p_column text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
    IF p_column = 'recommends' THEN
        UPDATE businesses SET recommends = COALESCE(recommends, 0) + 1
        WHERE id = p_business_id;
    ELSIF p_column = 'complains' THEN
        UPDATE businesses SET complains = COALESCE(complains, 0) + 1
        WHERE id = p_business_id;
    ELSE
        RAISE EXCEPTION 'Invalid column: %. Expected recommends or complains.', p_column;
    END IF;
END;
$function$;

-- Function: increment_gader_points
CREATE OR REPLACE FUNCTION public.increment_gader_points(p_profile_id uuid, p_amount integer DEFAULT 10)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_new_points INTEGER;
BEGIN
    UPDATE profiles
    SET gader_points = GREATEST(COALESCE(gader_points, 0) + p_amount, 0)
    WHERE id = p_profile_id
    RETURNING gader_points INTO v_new_points;
    IF NOT FOUND THEN
        RETURN 0;
    END IF;
    RETURN v_new_points;
END;
$function$;


NOTIFY pgrst, 'reload schema';
