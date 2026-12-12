-- ============================================================================
-- ONE-PASTE STAGING / PRODUCTION APPLY for loyalty P0
-- GENERATED from: supabase/tests/staging/preflight.sql +
--   supabase/migrations/20261212000100_loyalty_p0_scan_integrity_and_channels.sql +
--   supabase/tests/staging/postdeploy_check.sql
-- Paste the whole file into the Supabase SQL editor and press Run.
--   1. Pre-flight: stops with "PRE-FLIGHT FAILED (nothing was changed)" if a prerequisite is missing.
--   2. Migration (one transaction; safe to run again).
--   3. Records the migration as applied so `supabase db push` won't re-run it.
--   4. Result table: every row must say OK.
-- ============================================================================

-- Transaction opened before the pre-flight: a failure rolls back everything below.
BEGIN;

DO $guard$
DECLARE
    v_fail text;
BEGIN
    WITH checks(check_name, ok, severity, detail) AS (
    VALUES
    ('function hash_ip(text)',                    to_regprocedure('public.hash_ip(text)') IS NOT NULL, 'FAIL', 'used for the customer IP hash'),
    ('function is_business_team_member(uuid,uuid)', to_regprocedure('public.is_business_team_member(uuid,uuid)') IS NOT NULL, 'FAIL', 'staff check'),
    ('function generate_coupon_serial',           EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'generate_coupon_serial'), 'FAIL', 'coupon serials'),
    ('function is_platform_admin()',              to_regprocedure('public.is_platform_admin()') IS NOT NULL, 'FAIL', 'profile guard'),
    ('extensions.gen_random_bytes',               to_regprocedure('extensions.gen_random_bytes(integer)') IS NOT NULL, 'FAIL', 'pgcrypto in extensions schema'),
    ('table ip_salt_rotation',                    to_regclass('public.ip_salt_rotation') IS NOT NULL, 'FAIL', 'hash_ip salt'),
    ('table business_team_members',               to_regclass('public.business_team_members') IS NOT NULL, 'FAIL', ''),
    ('table resolution_threads',                  to_regclass('public.resolution_threads') IS NOT NULL, 'FAIL', ''),
    ('table coupon_audit_log',                    to_regclass('public.coupon_audit_log') IS NOT NULL, 'FAIL', ''),
    ('notifications_type_check uses ARRAY[...]',
        COALESCE((SELECT pg_get_constraintdef(oid) LIKE '%ARRAY[%' FROM pg_constraint WHERE conname = 'notifications_type_check'), true),
        'FAIL', 'migration extends it with coupon_expiring'),
    ('merchant_coupons statuses are all known',
        NOT EXISTS (SELECT 1 FROM public.merchant_coupons WHERE status NOT IN ('active','paused','exhausted','expired','archived')),
        'FAIL', 'status check is recreated'),
    ('profiles.phone_verified exists',            EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='profiles' AND column_name='phone_verified'), 'INFO', 'added if missing'),
    ('profiles.vip_tier exists',                  EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='profiles' AND column_name='vip_tier'), 'INFO', 'added if missing'),
    ('pg_cron installed',                         EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron'), 'INFO', 'if not, reminders run from the coupon-expiry-cron edge function'),
    ('migration not applied yet',                 to_regclass('public.gader_pass_tokens') IS NULL, 'INFO', 'false = already applied (re-applying is safe)')
)
    SELECT string_agg(check_name, ', ') INTO v_fail FROM checks WHERE NOT ok AND severity = 'FAIL';
    IF v_fail IS NOT NULL THEN
        RAISE EXCEPTION 'PRE-FLIGHT FAILED (nothing was changed): %', v_fail;
    END IF;
END
$guard$;

-- ============================================================================
-- Migration: 20261212000100_loyalty_p0_scan_integrity_and_channels.sql
-- Loyalty P0 — trust the scan, enforce coupon channels, decided product rules.
--
--  1. Gader Pass tokens: server-issued, random, single-use, 5-minute tokens
--     (replaces the unsigned base64 {id, exp} QR payload). Each token carries a
--     short code for manual entry and the CUSTOMER device fingerprint / IP hash.
--  2. Walk-in scans: scan_gader_pass() is the only way to record a visit. Only
--     staff of the business (owner or team member) may scan. Every scan writes a
--     business_interactions row (the visit) and opens a 10-minute grant window.
--     Gader for scanning is still limited (7-day same business, 5/day, 60 min,
--     3 accounts per customer device/IP) but a limited scan still records the
--     visit, so the merchant can still serve the customer.
--  3. award_scan_points() keeps its signature for old clients but now requires
--     the caller to be staff of the business. Users can no longer insert
--     business_interactions rows directly.
--  4. Channels enforced: grant_direct_coupon() only issues VIP_SCAN campaigns,
--     only inside a verified scan's grant window. grant_resolution_coupon() only
--     issues RESOLUTION_ONLY campaigns, to a phone-verified complainer, exactly
--     once per complaint thread.
--  5. Gader on redemption: only POOL coupons pay Gader (+10 / +15 hot).
--     Walk-in (DIRECT) and apology (RESOLUTION) redemptions pay none.
--  6. Coupon validity: merchant_coupons.validity_days (3–90, default 14) is
--     copied onto each issued coupon, capped by the campaign expiry. Existing
--     campaigns keep their current 30-day behaviour. Expiry reminders at 3 days
--     and 1 day before (notify_expiring_coupons()).
--  7. Archive instead of delete: campaigns with issued coupons can no longer be
--     deleted (that cascaded into customer wallets); status 'archived' added.
--
-- Idempotent. Drops no tables or data.
-- ============================================================================

BEGIN;

-- ── 0. Helpers ───────────────────────────────────────────────────────────────

-- These two columns exist on the hosted projects but were added outside the
-- migration history; the coupon RPCs depend on them, so make them explicit.
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS phone_verified boolean DEFAULT false;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS vip_tier text DEFAULT 'Bronze';


-- Client IP as seen by PostgREST (first hop of x-forwarded-for / cf-connecting-ip).
CREATE OR REPLACE FUNCTION public._request_ip()
RETURNS text
LANGUAGE plpgsql
STABLE
SET search_path TO 'public'
AS $function$
DECLARE
    v_headers jsonb;
    v_ip text;
BEGIN
    BEGIN
        v_headers := NULLIF(current_setting('request.headers', true), '')::jsonb;
    EXCEPTION WHEN others THEN
        RETURN NULL;
    END;
    IF v_headers IS NULL THEN
        RETURN NULL;
    END IF;
    v_ip := COALESCE(v_headers ->> 'cf-connecting-ip', split_part(v_headers ->> 'x-forwarded-for', ',', 1));
    RETURN NULLIF(trim(v_ip), '');
END;
$function$;

REVOKE ALL ON FUNCTION public._request_ip() FROM PUBLIC, anon, authenticated;

-- ── 1. Gader Pass tokens ─────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.gader_pass_tokens (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    token text NOT NULL UNIQUE,
    short_code text NOT NULL,
    user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    device_fingerprint text,
    ip_hash text,
    created_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL,
    used_at timestamptz,
    used_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    used_business_id uuid REFERENCES public.businesses(id) ON DELETE SET NULL,
    visit_id uuid
);

CREATE UNIQUE INDEX IF NOT EXISTS gader_pass_tokens_short_code_key ON public.gader_pass_tokens(short_code);
CREATE INDEX IF NOT EXISTS idx_gader_pass_tokens_user_created ON public.gader_pass_tokens(user_id, created_at DESC);

ALTER TABLE public.gader_pass_tokens ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.gader_pass_tokens FROM anon, authenticated;
-- No policies: only SECURITY DEFINER functions below read or write tokens.

CREATE OR REPLACE FUNCTION public.issue_gader_pass_token(p_device_fingerprint text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_uid uuid := auth.uid();
    v_status text;
    v_exp timestamptz := now() + INTERVAL '5 minutes';
    v_alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    v_token text;
    v_code text;
    v_bytes bytea;
    v_ip_hash text;
    i int;
    attempt int;
BEGIN
    IF v_uid IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Authentication required');
    END IF;

    SELECT status INTO v_status FROM public.profiles WHERE id = v_uid;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Profile not found');
    END IF;
    IF v_status = 'Banned' THEN
        RETURN jsonb_build_object('success', false, 'error', 'Account is not active');
    END IF;

    -- Housekeeping: tokens are only useful for minutes.
    DELETE FROM public.gader_pass_tokens WHERE expires_at < now() - INTERVAL '1 day';

    IF (SELECT count(*) FROM public.gader_pass_tokens
        WHERE user_id = v_uid AND created_at > now() - INTERVAL '1 hour') >= 30 THEN
        RETURN jsonb_build_object('success', false, 'error', 'Too many pass refreshes. Try again later.');
    END IF;

    BEGIN
        v_ip_hash := public.hash_ip(public._request_ip());
    EXCEPTION WHEN others THEN
        v_ip_hash := NULL;
    END;

    FOR attempt IN 1..5 LOOP
        v_token := rtrim(translate(encode(extensions.gen_random_bytes(24), 'base64'), '+/', '-_'), '=');
        v_bytes := extensions.gen_random_bytes(6);
        v_code := '';
        FOR i IN 0..5 LOOP
            v_code := v_code || substr(v_alphabet, (get_byte(v_bytes, i) % 32) + 1, 1);
        END LOOP;

        BEGIN
            INSERT INTO public.gader_pass_tokens (token, short_code, user_id, device_fingerprint, ip_hash, expires_at)
            VALUES (v_token, v_code, v_uid, NULLIF(trim(p_device_fingerprint), ''), v_ip_hash, v_exp);

            RETURN jsonb_build_object(
                'success', true,
                'token', v_token,
                'short_code', v_code,
                'expires_at', v_exp
            );
        EXCEPTION WHEN unique_violation THEN
            -- extremely rare collision: retry with fresh randomness
            NULL;
        END;
    END LOOP;

    RETURN jsonb_build_object('success', false, 'error', 'Could not issue a pass. Please retry.');
END;
$function$;

REVOKE ALL ON FUNCTION public.issue_gader_pass_token(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.issue_gader_pass_token(text) TO authenticated, service_role;

-- ── 2. Visits (business_interactions) ────────────────────────────────────────

ALTER TABLE public.business_interactions
    ADD COLUMN IF NOT EXISTS scanned_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS pass_token_id uuid REFERENCES public.gader_pass_tokens(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS earned_points boolean NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS gader_awarded integer;

-- Every pre-existing row was a points-awarding scan under the old RPC.
UPDATE public.business_interactions
SET earned_points = true
WHERE pass_token_id IS NULL AND earned_points = false AND gader_awarded IS NULL;

CREATE INDEX IF NOT EXISTS idx_business_interactions_visit_window
    ON public.business_interactions(profile_id, business_id, created_at DESC);

-- Users must never write their own visits.
DROP POLICY IF EXISTS "Users can log interactions" ON public.business_interactions;
REVOKE INSERT, UPDATE, DELETE ON public.business_interactions FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public._record_walk_in_scan(
    p_user_id uuid,
    p_business_id uuid,
    p_scanned_by uuid,
    p_pass_token_id uuid,
    p_device_fingerprint text,
    p_ip_hash text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_owner uuid;
    v_sub_tier text;
    v_pts int;
    v_must_give_coupon boolean := false;
    v_reason text := NULL;
    v_last timestamptz;
    v_sybil int := 0;
    v_visit_id uuid;
BEGIN
    SELECT claimed_by INTO v_owner FROM public.businesses WHERE id = p_business_id;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Business not found');
    END IF;

    IF p_user_id = p_scanned_by OR public.is_business_team_member(p_user_id, p_business_id) THEN
        RETURN jsonb_build_object('success', false, 'error', 'Staff cannot scan their own Gader Pass at their own business.');
    END IF;

    -- Gader anti-farming rules (only scans that earned points count).
    IF EXISTS (
        SELECT 1 FROM public.business_interactions
        WHERE profile_id = p_user_id AND business_id = p_business_id
          AND earned_points AND created_at > now() - INTERVAL '7 days'
    ) THEN
        v_reason := 'same_business_7_days';
    ELSIF (
        SELECT count(*) FROM public.business_interactions
        WHERE profile_id = p_user_id AND earned_points AND created_at > now() - INTERVAL '24 hours'
    ) >= 5 THEN
        v_reason := 'daily_limit';
    ELSE
        SELECT max(created_at) INTO v_last
        FROM public.business_interactions
        WHERE profile_id = p_user_id AND earned_points;
        IF v_last IS NOT NULL AND now() - v_last < INTERVAL '60 minutes' THEN
            v_reason := 'cooldown_60_minutes';
        END IF;
    END IF;

    IF v_reason IS NULL AND (p_device_fingerprint IS NOT NULL OR p_ip_hash IS NOT NULL) THEN
        SELECT count(DISTINCT profile_id) INTO v_sybil
        FROM public.business_interactions
        WHERE created_at > now() - INTERVAL '24 hours'
          AND profile_id <> p_user_id
          AND earned_points
          AND (
              (p_device_fingerprint IS NOT NULL AND device_fingerprint = p_device_fingerprint) OR
              (p_ip_hash IS NOT NULL AND ip_address = p_ip_hash)
          );
        IF v_sybil >= 3 THEN
            v_reason := 'device_account_limit';
        END IF;
    END IF;

    SELECT tier INTO v_sub_tier
    FROM public.subscriptions
    WHERE profile_id = v_owner
      AND status IN ('Active', 'Expiring Soon', 'Grace Period')
    ORDER BY created_at DESC
    LIMIT 1;
    v_sub_tier := COALESCE(v_sub_tier, 'Free');

    IF v_sub_tier = 'Enterprise' THEN
        v_pts := 30;
        v_must_give_coupon := true;
    ELSIF v_sub_tier = 'Pro' THEN
        v_pts := 15;
    ELSE
        v_pts := 5;
    END IF;

    IF v_reason IS NOT NULL THEN
        v_pts := 0;
    END IF;

    INSERT INTO public.business_interactions (
        business_id, profile_id, interaction_type, device_fingerprint, ip_address,
        scanned_by, pass_token_id, earned_points, gader_awarded
    )
    VALUES (
        p_business_id, p_user_id, 'scan', p_device_fingerprint, p_ip_hash,
        p_scanned_by, p_pass_token_id, v_reason IS NULL, v_pts
    )
    RETURNING id INTO v_visit_id;

    IF v_pts > 0 THEN
        UPDATE public.profiles
        SET gader_points = COALESCE(gader_points, 0) + v_pts
        WHERE id = p_user_id;
    END IF;

    RETURN jsonb_build_object(
        'success', true,
        'visit_id', v_visit_id,
        'points_awarded', v_pts,
        'points_skipped_reason', v_reason,
        'business_tier', v_sub_tier,
        'must_receive_coupon', v_must_give_coupon,
        'grant_window_until', now() + INTERVAL '10 minutes'
    );
END;
$function$;

REVOKE ALL ON FUNCTION public._record_walk_in_scan(uuid, uuid, uuid, uuid, text, text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.scan_gader_pass(
    p_pass text,
    p_business_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_caller uuid := auth.uid();
    v_is_service boolean := COALESCE(auth.role(), '') = 'service_role';
    v_clean text := trim(COALESCE(p_pass, ''));
    v_tok public.gader_pass_tokens%ROWTYPE;
    v_res jsonb;
    v_prof jsonb;
BEGIN
    IF v_caller IS NULL AND NOT v_is_service THEN
        RETURN jsonb_build_object('success', false, 'error', 'Authentication required');
    END IF;

    IF NOT v_is_service AND NOT public.is_business_team_member(v_caller, p_business_id) THEN
        RETURN jsonb_build_object('success', false, 'error', 'Only staff of this business can scan Gader Passes.');
    END IF;

    IF position('/verify-user/' IN v_clean) > 0 THEN
        v_clean := split_part(v_clean, '/verify-user/', 2);
    END IF;
    IF v_clean LIKE 'p-%' THEN
        v_clean := substr(v_clean, 3);
    END IF;
    IF v_clean = '' OR length(v_clean) > 64 THEN
        RETURN jsonb_build_object('success', false, 'error', 'Invalid Gader Pass');
    END IF;

    SELECT * INTO v_tok
    FROM public.gader_pass_tokens
    WHERE token = v_clean OR short_code = upper(v_clean)
    LIMIT 1
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Invalid Gader Pass');
    END IF;

    IF v_tok.used_at IS NOT NULL THEN
        -- Same scanner re-opening the same pass (page refresh) inside the window.
        IF v_tok.used_by IS NOT DISTINCT FROM v_caller
           AND v_tok.used_business_id = p_business_id
           AND v_tok.used_at > now() - INTERVAL '10 minutes' THEN
            v_res := jsonb_build_object(
                'success', true,
                'replay', true,
                'visit_id', v_tok.visit_id,
                'points_awarded', 0,
                'grant_window_until', v_tok.used_at + INTERVAL '10 minutes'
            );
        ELSE
            RETURN jsonb_build_object('success', false, 'error', 'This Gader Pass was already used. Ask the customer to refresh it.');
        END IF;
    ELSE
        IF v_tok.expires_at < now() THEN
            RETURN jsonb_build_object('success', false, 'error', 'This Gader Pass has expired. Ask the customer to refresh it.');
        END IF;

        v_res := public._record_walk_in_scan(
            v_tok.user_id, p_business_id, v_caller, v_tok.id, v_tok.device_fingerprint, v_tok.ip_hash
        );

        IF NOT COALESCE((v_res ->> 'success')::boolean, false) THEN
            RETURN v_res;
        END IF;

        UPDATE public.gader_pass_tokens
        SET used_at = now(),
            used_by = v_caller,
            used_business_id = p_business_id,
            visit_id = (v_res ->> 'visit_id')::uuid
        WHERE id = v_tok.id;
    END IF;

    -- to_jsonb: profiles.user_id (member number) exists on hosted projects only.
    SELECT to_jsonb(p) INTO v_prof
    FROM public.profiles p
    WHERE p.id = v_tok.user_id;

    RETURN v_res || jsonb_build_object(
        'customer', jsonb_build_object(
            'id', v_prof ->> 'id',
            'member_id', v_prof ->> 'user_id',
            'full_name', COALESCE(v_prof ->> 'full_name', 'Tagdeer Member'),
            'avatar_url', v_prof ->> 'avatar_url',
            'gader_points', COALESCE((v_prof ->> 'gader_points')::numeric, 0),
            'vip_tier', v_prof ->> 'vip_tier',
            'phone_verified', COALESCE((v_prof ->> 'phone_verified')::boolean, false)
        )
    );
END;
$function$;

REVOKE ALL ON FUNCTION public.scan_gader_pass(text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.scan_gader_pass(text, uuid) TO authenticated, service_role;

-- Legacy entry point: same signature, now staff-only (no more self-awarding).
CREATE OR REPLACE FUNCTION public.award_scan_points(
    p_user_id uuid,
    p_business_id uuid,
    p_device_fingerprint text DEFAULT NULL,
    p_ip_address text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_caller uuid := auth.uid();
    v_res jsonb;
BEGIN
    IF COALESCE(auth.role(), '') <> 'service_role'
       AND (v_caller IS NULL OR NOT public.is_business_team_member(v_caller, p_business_id)) THEN
        RETURN jsonb_build_object('success', false, 'error', 'Only staff of this business can record a scan.');
    END IF;

    v_res := public._record_walk_in_scan(p_user_id, p_business_id, v_caller, NULL, p_device_fingerprint, public.hash_ip(p_ip_address));

    IF COALESCE((v_res ->> 'success')::boolean, false) AND (v_res ->> 'points_skipped_reason') IS NOT NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Scan recorded, but no Gader: ' || (v_res ->> 'points_skipped_reason'));
    END IF;
    RETURN v_res;
END;
$function$;

REVOKE ALL ON FUNCTION public.award_scan_points(uuid, uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.award_scan_points(uuid, uuid, text, text) TO authenticated, service_role;

-- ── 3. Campaign columns: validity, archive, delete protection ────────────────

ALTER TABLE public.merchant_coupons
    ADD COLUMN IF NOT EXISTS validity_days integer;

UPDATE public.merchant_coupons SET validity_days = 30 WHERE validity_days IS NULL;

ALTER TABLE public.merchant_coupons
    ALTER COLUMN validity_days SET DEFAULT 14,
    ALTER COLUMN validity_days SET NOT NULL;

ALTER TABLE public.merchant_coupons DROP CONSTRAINT IF EXISTS merchant_coupons_validity_days_check;
ALTER TABLE public.merchant_coupons
    ADD CONSTRAINT merchant_coupons_validity_days_check CHECK (validity_days BETWEEN 3 AND 90);

ALTER TABLE public.merchant_coupons
    ADD COLUMN IF NOT EXISTS archived_at timestamptz;

ALTER TABLE public.merchant_coupons DROP CONSTRAINT IF EXISTS merchant_coupons_status_check;
ALTER TABLE public.merchant_coupons
    ADD CONSTRAINT merchant_coupons_status_check
    CHECK (status IN ('active', 'paused', 'exhausted', 'expired', 'archived'));

CREATE OR REPLACE FUNCTION public.protect_issued_campaign_delete()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
    -- Cascades from deleting the whole business are allowed.
    IF pg_trigger_depth() > 1 THEN
        RETURN OLD;
    END IF;
    IF EXISTS (SELECT 1 FROM public.user_coupons WHERE campaign_id = OLD.id) THEN
        RAISE EXCEPTION 'This campaign has issued coupons in customer wallets. Archive it instead of deleting it.'
            USING ERRCODE = 'P0001';
    END IF;
    RETURN OLD;
END;
$function$;

REVOKE ALL ON FUNCTION public.protect_issued_campaign_delete() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_protect_issued_campaign_delete ON public.merchant_coupons;
CREATE TRIGGER trg_protect_issued_campaign_delete
    BEFORE DELETE ON public.merchant_coupons
    FOR EACH ROW
    EXECUTE FUNCTION public.protect_issued_campaign_delete();

CREATE OR REPLACE FUNCTION public.stamp_campaign_archived_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
BEGIN
    IF NEW.status = 'archived' AND OLD.status IS DISTINCT FROM 'archived' THEN
        NEW.archived_at := now();
    ELSIF NEW.status <> 'archived' THEN
        NEW.archived_at := NULL;
    END IF;
    RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_stamp_campaign_archived_at ON public.merchant_coupons;
CREATE TRIGGER trg_stamp_campaign_archived_at
    BEFORE UPDATE OF status ON public.merchant_coupons
    FOR EACH ROW
    EXECUTE FUNCTION public.stamp_campaign_archived_at();

-- ── 4. Wallet coupon anchors & reminders ─────────────────────────────────────

ALTER TABLE public.user_coupons
    ADD COLUMN IF NOT EXISTS anchor_visit_id uuid REFERENCES public.business_interactions(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS anchor_thread_id uuid REFERENCES public.resolution_threads(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS reminder_stage smallint NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS void_reason text,
    ADD COLUMN IF NOT EXISTS voided_at timestamptz;

-- Exactly one apology coupon per complaint thread.
CREATE UNIQUE INDEX IF NOT EXISTS user_coupons_one_apology_per_thread
    ON public.user_coupons(anchor_thread_id)
    WHERE anchor_thread_id IS NOT NULL;

-- redeem_coupon / lookup match UPPER(serial_code): without this every redemption
-- scans the whole wallet table.
CREATE INDEX IF NOT EXISTS idx_user_coupons_serial_upper
    ON public.user_coupons (upper(serial_code));

-- Campaign lists and plan-limit counts filter by business and status.
CREATE INDEX IF NOT EXISTS idx_merchant_coupons_business_status
    ON public.merchant_coupons (business_id, status, distribution_rule);

CREATE INDEX IF NOT EXISTS idx_user_coupons_active_expiry_reminders
    ON public.user_coupons(valid_until)
    WHERE status = 'ACTIVE' AND reminder_stage < 2;

-- ── 5. Shared issuance helper: merchant-set validity ─────────────────────────

CREATE OR REPLACE FUNCTION public._issue_coupon_from_campaign(
    p_campaign_id uuid,
    p_target_user_id uuid,
    p_source text,
    p_trigger_type text,
    p_audit_business_id uuid DEFAULT NULL,
    p_difficulty integer DEFAULT NULL,
    p_weight numeric DEFAULT 1.0
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_mc RECORD;
    v_now TIMESTAMPTZ := NOW();
    v_serial TEXT;
    v_valid_until TIMESTAMPTZ;
    v_new_remaining INT;
    v_imported JSONB;
    v_coupon_id UUID;
BEGIN
    SELECT mc.*, b.name AS business_name
    INTO v_mc
    FROM public.merchant_coupons mc
    JOIN public.businesses b ON b.id = mc.business_id
    WHERE mc.id = p_campaign_id
    FOR UPDATE OF mc;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Campaign not found');
    END IF;

    IF v_mc.status <> 'active' THEN
        RETURN jsonb_build_object('success', false, 'error', 'Campaign is not active');
    END IF;

    IF v_mc.expiry_date IS NOT NULL AND v_mc.expiry_date <= v_now THEN
        UPDATE public.merchant_coupons SET status = 'expired', updated_at = v_now WHERE id = p_campaign_id;
        RETURN jsonb_build_object('success', false, 'error', 'Campaign has expired');
    END IF;

    IF COALESCE(v_mc.remaining_quantity, 0) <= 0 THEN
        UPDATE public.merchant_coupons SET status = 'exhausted', updated_at = v_now WHERE id = p_campaign_id;
        RETURN jsonb_build_object('success', false, 'error', 'No coupons remaining in this campaign');
    END IF;

    v_imported := COALESCE(v_mc.imported_codes, '[]'::jsonb);
    IF v_mc.source = 'merchant_import' AND jsonb_typeof(v_imported) = 'array' AND jsonb_array_length(v_imported) > 0 THEN
        v_serial := NULLIF(TRIM(v_imported ->> 0), '');
        v_imported := v_imported - 0;
    END IF;

    IF v_serial IS NULL THEN
        v_serial := public.generate_coupon_serial(v_mc.business_name);
    END IF;

    v_valid_until := v_now + make_interval(days => COALESCE(v_mc.validity_days, 30));
    IF v_mc.expiry_date IS NOT NULL AND v_mc.expiry_date < v_valid_until THEN
        v_valid_until := v_mc.expiry_date;
    END IF;

    INSERT INTO public.user_coupons (campaign_id, user_id, serial_code, source, status, valid_until)
    VALUES (p_campaign_id, p_target_user_id, v_serial, p_source, 'ACTIVE', v_valid_until)
    RETURNING id INTO v_coupon_id;

    v_new_remaining := GREATEST(0, v_mc.remaining_quantity - 1);

    UPDATE public.merchant_coupons
    SET remaining_quantity = v_new_remaining,
        claimed_count = COALESCE(claimed_count, 0) + 1,
        imported_codes = v_imported,
        status = CASE WHEN v_new_remaining <= 0 THEN 'exhausted' ELSE status END,
        updated_at = v_now
    WHERE id = p_campaign_id;

    INSERT INTO public.coupon_audit_log (
        coupon_id, profile_id, business_id, serial_code, trigger_type, difficulty_level, weight_at_creation
    )
    VALUES (
        p_campaign_id, p_target_user_id, COALESCE(p_audit_business_id, v_mc.business_id),
        v_serial, p_trigger_type, p_difficulty, p_weight
    );

    RETURN jsonb_build_object(
        'success', true,
        'coupon_id', v_coupon_id,
        'serial', v_serial,
        'valid_until', v_valid_until,
        'business_id', v_mc.business_id,
        'business_name', v_mc.business_name,
        'title', v_mc.title,
        'item_name', v_mc.item_name,
        'offer_type', v_mc.offer_type,
        'discount_value', v_mc.discount_value
    );
END;
$function$;

REVOKE ALL ON FUNCTION public._issue_coupon_from_campaign(uuid, uuid, text, text, uuid, integer, numeric) FROM PUBLIC, anon, authenticated;

-- ── 6. Walk-in grant: VIP_SCAN only, inside a verified scan's window ─────────

CREATE OR REPLACE FUNCTION public.grant_direct_coupon(
    p_campaign_id uuid,
    p_target_user_id uuid,
    p_merchant_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_campaign RECORD;
    v_target_profile RECORD;
    v_visit_id uuid;
    v_issue_res JSONB;
BEGIN
    IF COALESCE(auth.role(), '') <> 'service_role'
       AND (auth.uid() IS NULL OR auth.uid() <> p_merchant_id) THEN
        RETURN jsonb_build_object('success', false, 'error', 'Unauthorized caller');
    END IF;

    SELECT mc.*, b.name AS business_name, b.claimed_by
    INTO v_campaign
    FROM public.merchant_coupons mc
    JOIN public.businesses b ON b.id = mc.business_id
    WHERE mc.id = p_campaign_id;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Campaign not found');
    END IF;

    IF v_campaign.claimed_by IS NULL
       OR NOT public.is_business_team_member(p_merchant_id, v_campaign.business_id) THEN
        RETURN jsonb_build_object('success', false, 'error', 'Not authorized — you do not own this business');
    END IF;

    IF v_campaign.distribution_rule <> 'VIP_SCAN' THEN
        RETURN jsonb_build_object('success', false, 'error', 'Only walk-in (Gader Card) campaigns can be granted at the counter. Pool and apology campaigns have their own channels.');
    END IF;

    SELECT id, phone_verified, full_name, status
    INTO v_target_profile
    FROM public.profiles
    WHERE id = p_target_user_id;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Target user not found');
    END IF;

    IF NOT COALESCE(v_target_profile.phone_verified, FALSE) THEN
        RETURN jsonb_build_object('success', false, 'error', 'User must have a verified phone to receive coupons');
    END IF;

    IF v_target_profile.status = 'Banned' THEN
        RETURN jsonb_build_object('success', false, 'error', 'This account cannot receive coupons');
    END IF;

    SELECT bi.id INTO v_visit_id
    FROM public.business_interactions bi
    WHERE bi.profile_id = p_target_user_id
      AND bi.business_id = v_campaign.business_id
      AND bi.pass_token_id IS NOT NULL
      AND bi.created_at > now() - INTERVAL '10 minutes'
    ORDER BY bi.created_at DESC
    LIMIT 1;

    IF v_visit_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Scan the customer''s live Gader Pass first. Walk-in coupons can only be granted within 10 minutes of a scan.');
    END IF;

    IF EXISTS (
        SELECT 1 FROM public.user_coupons
        WHERE campaign_id = p_campaign_id
          AND user_id = p_target_user_id
          AND status = 'ACTIVE'
    ) THEN
        RETURN jsonb_build_object('success', false, 'error', 'User already has an active coupon from this campaign');
    END IF;

    v_issue_res := public._issue_coupon_from_campaign(
        p_campaign_id, p_target_user_id, 'DIRECT', 'merchant_direct', v_campaign.business_id, NULL, 1.0
    );

    IF NOT COALESCE((v_issue_res->>'success')::BOOLEAN, FALSE) THEN
        RETURN v_issue_res;
    END IF;

    UPDATE public.user_coupons
    SET anchor_visit_id = v_visit_id
    WHERE id = (v_issue_res->>'coupon_id')::uuid;

    RETURN jsonb_build_object(
        'success', true,
        'serial', v_issue_res->>'serial',
        'campaign_name', CASE
            WHEN v_campaign.offer_type = 'free_item' THEN COALESCE(NULLIF(v_campaign.item_name, ''), NULLIF(v_campaign.title, ''), 'Free Item')
            ELSE v_campaign.discount_value || CASE WHEN v_campaign.offer_type = 'percentage' THEN '%' ELSE ' LYD' END || ' Off'
        END,
        'business_name', v_campaign.business_name,
        'valid_until', v_issue_res->>'valid_until',
        'user_name', COALESCE(v_target_profile.full_name, 'Tagdeer User')
    );
END;
$function$;

REVOKE ALL ON FUNCTION public.grant_direct_coupon(uuid, uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.grant_direct_coupon(uuid, uuid, uuid) TO authenticated, service_role;

-- ── 7. Apology: RESOLUTION_ONLY, verified complainer, one per thread ─────────

CREATE OR REPLACE FUNCTION public.grant_resolution_coupon(
    p_thread_id uuid,
    p_campaign_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_caller UUID := auth.uid();
    v_thread RECORD;
    v_consumer_id UUID;
    v_consumer RECORD;
    v_campaign RECORD;
    v_issue_res JSONB;
    v_offer_label TEXT;
    v_msg_text TEXT;
    v_msg_row RECORD;
BEGIN
    IF COALESCE(auth.role(), '') <> 'service_role' AND v_caller IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Not authenticated');
    END IF;

    SELECT rt.*, b.claimed_by, b.name AS business_name
    INTO v_thread
    FROM public.resolution_threads rt
    JOIN public.businesses b ON b.id = rt.business_id
    WHERE rt.id = p_thread_id
    FOR UPDATE OF rt;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Resolution thread not found');
    END IF;

    IF COALESCE(auth.role(), '') <> 'service_role'
       AND v_thread.claimed_by IS DISTINCT FROM v_caller
       AND v_thread.merchant_id IS DISTINCT FROM v_caller
       AND NOT public.is_business_team_member(v_caller, v_thread.business_id) THEN
        RETURN jsonb_build_object('success', false, 'error', 'Not authorized for this business thread');
    END IF;

    -- One apology per complaint: new anchor, or a legacy coupon message on the thread.
    IF EXISTS (SELECT 1 FROM public.user_coupons WHERE anchor_thread_id = p_thread_id)
       OR EXISTS (SELECT 1 FROM public.resolution_messages WHERE thread_id = p_thread_id AND coupon_id IS NOT NULL) THEN
        RETURN jsonb_build_object('success', false, 'error', 'An apology coupon was already sent for this complaint.');
    END IF;

    v_consumer_id := v_thread.consumer_id;
    IF v_consumer_id IS NULL AND v_thread.log_id IS NOT NULL THEN
        SELECT l.profile_id INTO v_consumer_id
        FROM public.logs l
        WHERE l.id = v_thread.log_id;

        IF v_consumer_id IS NOT NULL THEN
            UPDATE public.resolution_threads
            SET consumer_id = v_consumer_id
            WHERE id = p_thread_id;
        END IF;
    END IF;

    IF v_consumer_id IS NULL THEN
        RETURN jsonb_build_object(
            'success', false,
            'error', 'هذه الشكوى مقدمة من زائر غير مسجل ولا يمكن إرسال كوبون لمحفظته — Anonymous complaint has no verified wallet account'
        );
    END IF;

    SELECT id, COALESCE(phone_verified, false) AS phone_verified, status
    INTO v_consumer
    FROM public.profiles
    WHERE id = v_consumer_id;

    IF NOT FOUND OR NOT v_consumer.phone_verified THEN
        RETURN jsonb_build_object('success', false, 'error', 'The complainer must have a verified phone to receive an apology coupon.');
    END IF;

    IF v_consumer.status = 'Banned' THEN
        RETURN jsonb_build_object('success', false, 'error', 'This account cannot receive coupons');
    END IF;

    SELECT * INTO v_campaign
    FROM public.merchant_coupons
    WHERE id = p_campaign_id
      AND business_id = v_thread.business_id;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Campaign does not belong to this business');
    END IF;

    IF v_campaign.distribution_rule <> 'RESOLUTION_ONLY' THEN
        RETURN jsonb_build_object('success', false, 'error', 'Only apology (resolution) campaigns can be sent on a complaint thread.');
    END IF;

    v_issue_res := public._issue_coupon_from_campaign(
        p_campaign_id, v_consumer_id, 'RESOLUTION', 'resolution_apology', v_thread.business_id, NULL, 1.0
    );

    IF NOT COALESCE((v_issue_res->>'success')::BOOLEAN, FALSE) THEN
        RETURN v_issue_res;
    END IF;

    UPDATE public.user_coupons
    SET anchor_thread_id = p_thread_id
    WHERE id = (v_issue_res->>'coupon_id')::uuid;

    v_offer_label := CASE
        WHEN v_campaign.offer_type = 'percentage' THEN COALESCE(v_campaign.discount_value::TEXT, '') || '%'
        WHEN v_campaign.offer_type = 'fixed' THEN COALESCE(v_campaign.discount_value::TEXT, '') || ' LYD'
        WHEN v_campaign.offer_type = 'free_item' THEN COALESCE(NULLIF(v_campaign.item_name, ''), NULLIF(v_campaign.title, ''), 'Free Item')
        ELSE COALESCE(NULLIF(v_campaign.title, ''), 'Offer')
    END;

    v_msg_text := format(
        'Apology Coupon Issued: %s (%s) — Code: %s',
        COALESCE(NULLIF(v_campaign.title, ''), v_offer_label),
        v_offer_label,
        v_issue_res->>'serial'
    );

    INSERT INTO public.resolution_messages (thread_id, sender_id, sender_role, message, coupon_id)
    VALUES (p_thread_id, COALESCE(v_caller, v_thread.claimed_by), 'merchant', v_msg_text, p_campaign_id)
    RETURNING * INTO v_msg_row;

    UPDATE public.resolution_threads
    SET updated_at = NOW()
    WHERE id = p_thread_id;

    RETURN jsonb_build_object(
        'success', true,
        'serial', v_issue_res->>'serial',
        'valid_until', v_issue_res->>'valid_until',
        'message_row', to_jsonb(v_msg_row)
    );
END;
$function$;

REVOKE ALL ON FUNCTION public.grant_resolution_coupon(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.grant_resolution_coupon(uuid, uuid) TO authenticated, service_role;

-- ── 8. Redemption: Gader only for POOL coupons ───────────────────────────────

CREATE OR REPLACE FUNCTION public.redeem_coupon(
    p_serial_code text,
    p_merchant_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_coupon_record RECORD;
    v_campaign_record RECORD;
    v_caller_id UUID := auth.uid();
    v_is_authorized BOOLEAN := FALSE;
    v_hot_coupon BOOLEAN;
    v_pts_awarded INTEGER := 0;
BEGIN
    SELECT * INTO v_coupon_record
    FROM public.user_coupons
    WHERE UPPER(serial_code) = UPPER(TRIM(p_serial_code))
      AND status = 'ACTIVE'
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Invalid or inactive coupon', 'message', 'Invalid or inactive coupon');
    END IF;

    IF v_coupon_record.valid_until IS NOT NULL AND v_coupon_record.valid_until < NOW() THEN
        UPDATE public.user_coupons SET status = 'EXPIRED' WHERE id = v_coupon_record.id;
        RETURN jsonb_build_object('success', false, 'error', 'Coupon has expired', 'message', 'Coupon has expired');
    END IF;

    SELECT mc.*, b.claimed_by AS business_owner_id, b.name AS business_name
    INTO v_campaign_record
    FROM public.merchant_coupons mc
    JOIN public.businesses b ON b.id = mc.business_id
    WHERE mc.id = v_coupon_record.campaign_id;

    IF v_campaign_record.business_id <> p_merchant_id
       AND v_campaign_record.created_by <> p_merchant_id
       AND v_campaign_record.business_owner_id IS DISTINCT FROM p_merchant_id THEN
        RETURN jsonb_build_object(
            'success', false,
            'error', 'Unauthorized scanner: Merchant does not own this campaign',
            'message', 'Unauthorized scanner: Merchant does not own this campaign'
        );
    END IF;

    IF COALESCE(auth.role(), '') = 'service_role' THEN
        v_is_authorized := TRUE;
    ELSIF v_caller_id IS NOT NULL THEN
        v_is_authorized := (
            v_caller_id = v_campaign_record.created_by
            OR v_caller_id = v_campaign_record.business_owner_id
            OR public.is_business_team_member(v_caller_id, v_campaign_record.business_id)
        );
    END IF;

    IF NOT v_is_authorized THEN
        RETURN jsonb_build_object(
            'success', false,
            'error', 'Unauthorized scanner: Merchant does not own this campaign',
            'message', 'Unauthorized scanner: Merchant does not own this campaign'
        );
    END IF;

    IF v_coupon_record.user_id = COALESCE(v_caller_id, p_merchant_id) THEN
        RETURN jsonb_build_object(
            'success', false,
            'error', 'Fraud Prevention: Merchants cannot redeem their own coupons',
            'message', 'Fraud Prevention: Merchants cannot redeem their own coupons'
        );
    END IF;

    v_hot_coupon := (NOW() - COALESCE(v_coupon_record.generated_at, v_coupon_record.created_at)) <= INTERVAL '48 hours';

    -- Decided rule: only community pool coupons pay Gader on redemption.
    IF v_coupon_record.source = 'POOL' THEN
        v_pts_awarded := CASE WHEN v_hot_coupon THEN 15 ELSE 10 END;
    ELSE
        v_pts_awarded := 0;
        v_hot_coupon := FALSE;
    END IF;

    UPDATE public.user_coupons
    SET status = 'REDEEMED',
        redeemed_at = NOW(),
        merchant_verified_at = NOW(),
        redemption_metadata = jsonb_build_object(
            'scanned_by', COALESCE(v_caller_id, p_merchant_id),
            'business_id', v_campaign_record.business_id,
            'hot_coupon', v_hot_coupon,
            'points_awarded', v_pts_awarded,
            'source', v_coupon_record.source
        )
    WHERE id = v_coupon_record.id;

    IF v_pts_awarded > 0 THEN
        UPDATE public.profiles
        SET gader_points = COALESCE(gader_points, 0) + v_pts_awarded
        WHERE id = v_coupon_record.user_id;
    END IF;

    RETURN jsonb_build_object(
        'success', true,
        'points_awarded', v_pts_awarded,
        'hot_coupon', v_hot_coupon,
        'verified_at', NOW(),
        'business_name', v_campaign_record.business_name,
        'coupon_details', jsonb_build_object(
            'title', v_campaign_record.title,
            'item_name', v_campaign_record.item_name,
            'offer_type', v_campaign_record.offer_type,
            'discount_value', v_campaign_record.discount_value,
            'business_name', v_campaign_record.business_name,
            'source', v_coupon_record.source
        )
    );
END;
$function$;

REVOKE ALL ON FUNCTION public.redeem_coupon(text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.redeem_coupon(text, uuid) TO authenticated, service_role;

-- ── 9. Expiry reminders (3 days, 1 day) ──────────────────────────────────────

-- Allow the new notification type, keeping whatever types the live constraint has.
DO $$
DECLARE
    v_def text;
BEGIN
    SELECT pg_get_constraintdef(oid) INTO v_def
    FROM pg_constraint
    WHERE conrelid = 'public.notifications'::regclass AND conname = 'notifications_type_check';

    IF v_def IS NOT NULL AND position('coupon_expiring' IN v_def) = 0 THEN
        IF position('ARRAY[' IN v_def) = 0 THEN
            RAISE EXCEPTION 'Unexpected notifications_type_check shape: %', v_def;
        END IF;
        ALTER TABLE public.notifications DROP CONSTRAINT notifications_type_check;
        EXECUTE 'ALTER TABLE public.notifications ADD CONSTRAINT notifications_type_check '
             || replace(v_def, 'ARRAY[', 'ARRAY[''coupon_expiring''::text, ');
    END IF;
END $$;

CREATE OR REPLACE FUNCTION public.notify_expiring_coupons()
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_one_day int := 0;
    v_three_day int := 0;
BEGIN
    WITH due AS (
        UPDATE public.user_coupons uc
        SET reminder_stage = 2
        WHERE uc.status = 'ACTIVE'
          AND uc.reminder_stage < 2
          AND uc.valid_until > now()
          AND uc.valid_until <= now() + INTERVAL '1 day'
        RETURNING uc.id, uc.user_id, uc.campaign_id, uc.serial_code, uc.valid_until
    ), ins AS (
        INSERT INTO public.notifications (profile_id, type, title, message, metadata)
        SELECT d.user_id, 'coupon_expiring',
               '⏰ كوبونك ينتهي غداً',
               format('كوبون %s ينتهي خلال يوم. زر المتجر واستخدمه قبل انتهائه.', COALESCE(b.name, 'تاجر')),
               jsonb_build_object('coupon_id', d.id, 'campaign_id', d.campaign_id, 'serial_code', d.serial_code,
                                  'valid_until', d.valid_until, 'days_left', 1)
        FROM due d
        LEFT JOIN public.merchant_coupons mc ON mc.id = d.campaign_id
        LEFT JOIN public.businesses b ON b.id = mc.business_id
        RETURNING 1
    )
    SELECT count(*) INTO v_one_day FROM ins;

    WITH due AS (
        UPDATE public.user_coupons uc
        SET reminder_stage = 1
        WHERE uc.status = 'ACTIVE'
          AND uc.reminder_stage < 1
          AND uc.valid_until > now() + INTERVAL '1 day'
          AND uc.valid_until <= now() + INTERVAL '3 days'
        RETURNING uc.id, uc.user_id, uc.campaign_id, uc.serial_code, uc.valid_until
    ), ins AS (
        INSERT INTO public.notifications (profile_id, type, title, message, metadata)
        SELECT d.user_id, 'coupon_expiring',
               '⏳ كوبونك ينتهي قريباً',
               format('كوبون %s ينتهي خلال 3 أيام. لا تفوّت مكافأتك.', COALESCE(b.name, 'تاجر')),
               jsonb_build_object('coupon_id', d.id, 'campaign_id', d.campaign_id, 'serial_code', d.serial_code,
                                  'valid_until', d.valid_until, 'days_left', 3)
        FROM due d
        LEFT JOIN public.merchant_coupons mc ON mc.id = d.campaign_id
        LEFT JOIN public.businesses b ON b.id = mc.business_id
        RETURNING 1
    )
    SELECT count(*) INTO v_three_day FROM ins;

    RETURN json_build_object('reminded_1_day', v_one_day, 'reminded_3_days', v_three_day);
END;
$function$;

REVOKE ALL ON FUNCTION public.notify_expiring_coupons() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.notify_expiring_coupons() TO service_role;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
        BEGIN
            PERFORM cron.unschedule('notify_expiring_coupons');
        EXCEPTION WHEN others THEN
            NULL;
        END;
        PERFORM cron.schedule('notify_expiring_coupons', '17 * * * *', 'SELECT public.notify_expiring_coupons()');
    ELSE
        RAISE NOTICE 'pg_cron not available: call notify_expiring_coupons() from the coupon-expiry-cron edge function.';
    END IF;
EXCEPTION WHEN others THEN
    RAISE NOTICE 'pg_cron scheduling for notify_expiring_coupons failed: %', SQLERRM;
END $$;

-- ── 10. Plan limits per channel (pool / walk-in counted separately; apology never counted) ──

CREATE OR REPLACE FUNCTION public._campaign_channel_limit(p_sub_tier text)
RETURNS integer
LANGUAGE sql
IMMUTABLE
AS $function$
    SELECT CASE COALESCE(p_sub_tier, 'Free')
        WHEN 'Free' THEN 1
        WHEN 'Pro' THEN 3
        ELSE -1  -- Enterprise: unlimited
    END;
$function$;

CREATE OR REPLACE FUNCTION public.enforce_subscription_campaign_limits(
    p_business_id uuid,
    p_quantity integer DEFAULT NULL,
    p_target_tier text DEFAULT NULL,
    p_distribution_rule text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_merchant_id UUID;
    v_active_same_channel INTEGER;
    v_sub_tier TEXT;
    v_limit INTEGER;
    v_rule TEXT := COALESCE(p_distribution_rule, 'PUBLIC_POOL');
BEGIN
    SELECT claimed_by INTO v_merchant_id
    FROM public.businesses
    WHERE id = p_business_id;

    IF v_merchant_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Business must be claimed and verified before launching loyalty campaigns.');
    END IF;

    SELECT tier INTO v_sub_tier
    FROM public.subscriptions
    WHERE profile_id = v_merchant_id
      AND status IN ('Active', 'Expiring Soon', 'Grace Period')
    ORDER BY created_at DESC
    LIMIT 1;
    v_sub_tier := COALESCE(v_sub_tier, 'Free');
    v_limit := public._campaign_channel_limit(v_sub_tier);

    IF v_sub_tier = 'Free' THEN
        IF p_quantity IS NOT NULL AND p_quantity > 25 THEN
            RETURN jsonb_build_object('success', false, 'tier', 'Free', 'max_campaigns', v_limit, 'max_quantity', 25,
                'error', 'Free Starter loyalty campaigns support up to 25 coupons. Upgrade to Pro for larger campaigns.');
        END IF;
        IF p_target_tier IS NOT NULL AND p_target_tier <> 'ALL' THEN
            RETURN jsonb_build_object('success', false, 'tier', 'Free', 'max_campaigns', v_limit, 'max_quantity', 25,
                'error', 'Free Starter campaigns target All Unlocked Community Members (ALL). Upgrade to Pro for Silver/Gold/VIP-only targeting.');
        END IF;
    END IF;

    -- Apology (RESOLUTION_ONLY) campaigns are never counted against the plan.
    IF v_rule <> 'RESOLUTION_ONLY' AND v_limit >= 0 THEN
        SELECT COUNT(*) INTO v_active_same_channel
        FROM public.merchant_coupons
        WHERE business_id = p_business_id
          AND status = 'active'
          AND distribution_rule = v_rule;

        IF v_active_same_channel >= v_limit THEN
            RETURN jsonb_build_object(
                'success', false,
                'tier', v_sub_tier,
                'max_campaigns', v_limit,
                'channel', v_rule,
                'error', format(
                    '%s plan allows %s active %s campaign(s) per business. Pause one or upgrade your plan.',
                    v_sub_tier, v_limit,
                    CASE v_rule WHEN 'VIP_SCAN' THEN 'walk-in' ELSE 'community pool' END
                )
            );
        END IF;
    END IF;

    RETURN jsonb_build_object(
        'success', true,
        'tier', v_sub_tier,
        'max_campaigns', v_limit,
        'channel', v_rule,
        'max_quantity', CASE WHEN v_sub_tier = 'Free' THEN 25 ELSE NULL END,
        'allowed_tiers', CASE WHEN v_sub_tier = 'Free' THEN jsonb_build_array('ALL') ELSE NULL END
    );
END;
$function$;

REVOKE ALL ON FUNCTION public.enforce_subscription_campaign_limits(uuid, integer, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.enforce_subscription_campaign_limits(uuid, integer, text, text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.enforce_merchant_coupon_tier_rules()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_merchant_id UUID;
    v_sub_tier TEXT;
    v_limit INTEGER;
    v_other_active INT;
BEGIN
    IF COALESCE(auth.role(), '') = 'service_role' THEN
        RETURN NEW;
    END IF;

    -- Archiving / pausing / issuance bookkeeping never needs a plan check.
    IF TG_OP = 'UPDATE' AND COALESCE(NEW.status, '') <> 'active' THEN
        RETURN NEW;
    END IF;

    SELECT claimed_by INTO v_merchant_id
    FROM public.businesses
    WHERE id = NEW.business_id;

    IF v_merchant_id IS NULL THEN
        RAISE EXCEPTION 'Business must be claimed before creating loyalty coupon campaigns.';
    END IF;

    SELECT tier INTO v_sub_tier
    FROM public.subscriptions
    WHERE profile_id = v_merchant_id
      AND status IN ('Active', 'Expiring Soon', 'Grace Period')
    ORDER BY created_at DESC
    LIMIT 1;
    v_sub_tier := COALESCE(v_sub_tier, 'Free');
    v_limit := public._campaign_channel_limit(v_sub_tier);

    IF v_sub_tier = 'Free' THEN
        IF COALESCE(NEW.initial_quantity, 0) > 25 OR COALESCE(NEW.remaining_quantity, 0) > 25 THEN
            RAISE EXCEPTION 'Free Starter loyalty campaigns are limited to a maximum of 25 coupons.';
        END IF;
        IF COALESCE(NEW.target_tier, 'ALL') <> 'ALL' THEN
            RAISE EXCEPTION 'Free Starter loyalty campaigns must target ALL unlocked community members.';
        END IF;
    END IF;

    IF COALESCE(NEW.status, 'active') = 'active'
       AND COALESCE(NEW.distribution_rule, 'PUBLIC_POOL') <> 'RESOLUTION_ONLY'
       AND v_limit >= 0
       AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'active'
            OR OLD.distribution_rule IS DISTINCT FROM NEW.distribution_rule) THEN
        SELECT COUNT(*) INTO v_other_active
        FROM public.merchant_coupons
        WHERE business_id = NEW.business_id
          AND status = 'active'
          AND distribution_rule = COALESCE(NEW.distribution_rule, 'PUBLIC_POOL')
          AND (TG_OP = 'INSERT' OR id <> NEW.id);

        IF v_other_active >= v_limit THEN
            RAISE EXCEPTION '% plan allows % active % campaign(s) per business. Pause one or upgrade your plan.',
                v_sub_tier, v_limit,
                CASE NEW.distribution_rule WHEN 'VIP_SCAN' THEN 'walk-in' ELSE 'community pool' END;
        END IF;
    END IF;

    RETURN NEW;
END;
$function$;

-- ── 11. Users cannot self-verify their phone ─────────────────────────────────
-- "Verified" gates every merchant-direct coupon; only the OTP edge function
-- (service role) or a platform admin may set it.
CREATE OR REPLACE FUNCTION public.protect_profile_sensitive_columns()
RETURNS trigger
LANGUAGE plpgsql
-- SECURITY INVOKER on purpose: the check relies on current_user.
AS $function$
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
        IF NEW.phone_verified IS DISTINCT FROM OLD.phone_verified THEN
            RAISE EXCEPTION 'Permission denied: cannot modify phone_verified' USING ERRCODE = '42501';
        END IF;
    END IF;
    RETURN NEW;
END;
$function$;

-- ── 12. Role-demotion guard works whether profiles.role is text or user_role ──
-- (fresh environments built from the migration history get the enum; the
-- comparison against text[] then fails on every profiles UPDATE.)
CREATE OR REPLACE FUNCTION public.prevent_admin_role_demotion()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
DECLARE
    admin_roles TEXT[] := ARRAY['super_admin', 'admin', 'assistant_admin', 'support_agent'];
BEGIN
    IF OLD.role::text = ANY(admin_roles) AND NOT (NEW.role::text = ANY(admin_roles)) THEN
        RAISE EXCEPTION 'Cannot demote admin role via profile update';
    END IF;
    RETURN NEW;
END;
$function$;

COMMIT;


-- Record in the CLI's migration history (only if that table exists).
DO $rec$
BEGIN
    IF to_regclass('supabase_migrations.schema_migrations') IS NOT NULL
       AND to_regclass('public.gader_pass_tokens') IS NOT NULL THEN
        INSERT INTO supabase_migrations.schema_migrations (version, name)
        VALUES ('20261212000100', 'loyalty_p0_scan_integrity_and_channels')
        ON CONFLICT (version) DO NOTHING;
    END IF;
END
$rec$;

WITH checks(check_name, ok) AS (
    VALUES
    ('gader_pass_tokens table + RLS on',
        COALESCE((SELECT relrowsecurity FROM pg_class WHERE oid = to_regclass('public.gader_pass_tokens')), false)),
    ('users cannot read pass tokens',
        to_regclass('public.gader_pass_tokens') IS NOT NULL AND NOT has_table_privilege('authenticated', 'public.gader_pass_tokens', 'SELECT')),
    ('issue_gader_pass_token: authenticated yes, anon no',
        has_function_privilege('authenticated', 'public.issue_gader_pass_token(text)', 'EXECUTE')
        AND NOT has_function_privilege('anon', 'public.issue_gader_pass_token(text)', 'EXECUTE')),
    ('scan_gader_pass: authenticated yes, anon no',
        has_function_privilege('authenticated', 'public.scan_gader_pass(text,uuid)', 'EXECUTE')
        AND NOT has_function_privilege('anon', 'public.scan_gader_pass(text,uuid)', 'EXECUTE')),
    ('internal helpers not callable by users',
        NOT has_function_privilege('authenticated', 'public._record_walk_in_scan(uuid,uuid,uuid,uuid,text,text)', 'EXECUTE')
        AND NOT has_function_privilege('authenticated', 'public._issue_coupon_from_campaign(uuid,uuid,text,text,uuid,integer,numeric)', 'EXECUTE')
        AND NOT has_function_privilege('authenticated', 'public.notify_expiring_coupons()', 'EXECUTE')),
    ('campaign limits not callable anonymously',
        NOT has_function_privilege('anon', 'public.enforce_subscription_campaign_limits(uuid,integer,text,text)', 'EXECUTE')),
    ('award_scan_points has a single overload',
        (SELECT count(*) FROM pg_proc WHERE proname = 'award_scan_points' AND pronamespace = 'public'::regnamespace) = 1),
    ('self-insert policy on business_interactions removed',
        NOT EXISTS (SELECT 1 FROM pg_policy WHERE polrelid = 'public.business_interactions'::regclass AND polname = 'Users can log interactions')),
    ('users cannot insert visits',
        NOT has_table_privilege('authenticated', 'public.business_interactions', 'INSERT')),
    ('validity_days default 14, check 3-90',
        (SELECT column_default = '14' FROM information_schema.columns WHERE table_schema='public' AND table_name='merchant_coupons' AND column_name='validity_days')
        AND EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'merchant_coupons_validity_days_check')),
    ('status check allows archived',
        (SELECT pg_get_constraintdef(oid) LIKE '%archived%' FROM pg_constraint WHERE conname = 'merchant_coupons_status_check')),
    ('delete guard trigger present',
        EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_protect_issued_campaign_delete')),
    ('one-apology-per-complaint index present',
        to_regclass('public.user_coupons_one_apology_per_thread') IS NOT NULL),
    ('redemption lookup index present',
        to_regclass('public.idx_user_coupons_serial_upper') IS NOT NULL),
    ('coupon_expiring notification type allowed',
        (SELECT pg_get_constraintdef(oid) LIKE '%coupon_expiring%' FROM pg_constraint WHERE conname = 'notifications_type_check')),
    ('profile guard blocks phone_verified',
        (SELECT prosrc LIKE '%phone_verified%' FROM pg_proc WHERE proname = 'protect_profile_sensitive_columns')),
    ('no campaign without validity_days',
        NOT EXISTS (SELECT 1 FROM public.merchant_coupons WHERE validity_days IS NULL))
)
SELECT check_name, CASE WHEN ok THEN 'OK' ELSE 'FAIL' END AS status
FROM checks
UNION ALL
SELECT 'reminders: ' || CASE WHEN EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron')
        THEN 'pg_cron schedules them hourly' ELSE 'pg_cron not installed - use coupon-expiry-cron edge function' END,
       'INFO'
ORDER BY 2, 1;
