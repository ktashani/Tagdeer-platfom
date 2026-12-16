-- Migration: Claim invite links for admin claim campaigns (claim review step C)
--
-- Builds on 20270108000100_safe_claims.sql and 20270109000100_claim_proof.sql.
--
-- An admin makes a one-use invite link for one listed business that has no
-- owner, and hands it to the owner as a QR code or a WhatsApp message.
--   in_person  The admin is at the shop. After the owner signs in and verifies
--              their phone on WhatsApp, the claim is approved at once, in the
--              name of the admin who made the link.
--   remote     Sent from a distance. The owner still sends a licence or
--              shop-front photo, and the claim goes to the admin queue.
-- Links last 30 days by default, can be cancelled, and work once. Only a hash
-- of the token is stored, so the table never holds a working link.
--
-- Rollback: supabase/rollback/20270110000100_claim_invites_rollback.sql
-- Tests:    supabase/tests/claim_invites.test.sql

BEGIN;

CREATE TABLE IF NOT EXISTS public.claim_invites (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    token_hash text NOT NULL UNIQUE,
    mode text NOT NULL CHECK (mode IN ('in_person', 'remote')),
    created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL,
    first_opened_at timestamptz,
    open_count integer NOT NULL DEFAULT 0,
    used_at timestamptz,
    used_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
    cancelled_at timestamptz,
    cancelled_by uuid REFERENCES auth.users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_claim_invites_business ON public.claim_invites (business_id);
CREATE INDEX IF NOT EXISTS idx_claim_invites_created ON public.claim_invites (created_by, created_at DESC);

ALTER TABLE public.claim_invites ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.claim_invites FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.claim_invites TO service_role;

-- No policies: only the server (service role) reads or writes invites.

ALTER TABLE public.business_claims ADD COLUMN IF NOT EXISTS invite_id uuid
    REFERENCES public.claim_invites(id) ON DELETE SET NULL;

ALTER TABLE public.business_claims DROP CONSTRAINT IF EXISTS business_claims_proof_type_check;
ALTER TABLE public.business_claims ADD CONSTRAINT business_claims_proof_type_check
    CHECK (proof_type IN ('licence', 'shop_front', 'in_person'));

-- ── helpers ─────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public._claim_invite_hash(p_token text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
    SELECT encode(sha256(convert_to(COALESCE(p_token, ''), 'UTF8')), 'hex');
$$;
REVOKE ALL ON FUNCTION public._claim_invite_hash(text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public._claim_invite_status(i public.claim_invites, p_claimed_by uuid)
RETURNS text
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
    SELECT CASE
        WHEN i.used_at IS NOT NULL THEN 'used'
        WHEN i.cancelled_at IS NOT NULL THEN 'cancelled'
        WHEN i.expires_at <= now() THEN 'expired'
        WHEN p_claimed_by IS NOT NULL THEN 'claimed'
        ELSE 'valid'
    END;
$$;
REVOKE ALL ON FUNCTION public._claim_invite_status(public.claim_invites, uuid) FROM PUBLIC, anon, authenticated;

-- ── admin: make a link ──────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.admin_create_claim_invite(
    p_business_id uuid,
    p_mode text,
    p_admin_id uuid,
    p_days integer DEFAULT 30
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_role text;
    v_business record;
    v_token text;
    v_invite public.claim_invites%ROWTYPE;
    v_days integer := COALESCE(p_days, 30);
BEGIN
    SELECT role::text INTO v_role FROM public.profiles WHERE id = p_admin_id;
    IF v_role IS NULL OR v_role NOT IN ('super_admin', 'admin', 'assistant_admin', 'support_agent') THEN
        RAISE EXCEPTION 'NOT_ADMIN: Only admins can make claim links' USING ERRCODE = '42501';
    END IF;

    IF p_mode NOT IN ('in_person', 'remote') THEN
        RAISE EXCEPTION 'BAD_MODE: Choose in person or remote' USING ERRCODE = '22023';
    END IF;

    IF v_days < 1 OR v_days > 90 THEN
        RAISE EXCEPTION 'BAD_DAYS: A link can last 1 to 90 days' USING ERRCODE = '22023';
    END IF;

    -- A brake on mistakes or a leaked admin session, not a business rule.
    IF (SELECT count(*) FROM public.claim_invites
        WHERE created_by = p_admin_id AND created_at > now() - interval '1 day') >= 100 THEN
        RAISE EXCEPTION 'RATE_LIMIT: You made 100 links in the last day. Try again tomorrow' USING ERRCODE = '54000';
    END IF;

    SELECT id, name, claimed_by INTO v_business FROM public.businesses WHERE id = p_business_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'BUSINESS_NOT_FOUND: This business does not exist' USING ERRCODE = 'P0002';
    END IF;
    IF v_business.claimed_by IS NOT NULL THEN
        RAISE EXCEPTION 'ALREADY_CLAIMED: This business already has an owner' USING ERRCODE = '23505';
    END IF;

    -- 40 hex characters from two random UUIDs (about 150 random bits).
    v_token := substr(replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''), 1, 40);

    INSERT INTO public.claim_invites (business_id, token_hash, mode, created_by, expires_at)
    VALUES (p_business_id, public._claim_invite_hash(v_token), p_mode, p_admin_id, now() + make_interval(days => v_days))
    RETURNING * INTO v_invite;

    RETURN jsonb_build_object(
        'invite_id', v_invite.id,
        'token', v_token,
        'mode', v_invite.mode,
        'expires_at', v_invite.expires_at,
        'business_id', v_business.id,
        'business_name', v_business.name
    );
END;
$$;
REVOKE ALL ON FUNCTION public.admin_create_claim_invite(uuid, text, uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_create_claim_invite(uuid, text, uuid, integer) TO service_role;

-- ── admin: cancel a link ────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.admin_cancel_claim_invite(p_invite_id uuid, p_admin_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_role text;
    v_invite public.claim_invites%ROWTYPE;
BEGIN
    SELECT role::text INTO v_role FROM public.profiles WHERE id = p_admin_id;
    IF v_role IS NULL OR v_role NOT IN ('super_admin', 'admin', 'assistant_admin', 'support_agent') THEN
        RAISE EXCEPTION 'NOT_ADMIN: Only admins can cancel claim links' USING ERRCODE = '42501';
    END IF;

    SELECT * INTO v_invite FROM public.claim_invites WHERE id = p_invite_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'INVITE_NOT_FOUND: This link does not exist' USING ERRCODE = 'P0002';
    END IF;
    IF v_invite.used_at IS NOT NULL THEN
        RAISE EXCEPTION 'INVITE_USED: This link was already used' USING ERRCODE = '22023';
    END IF;

    UPDATE public.claim_invites
    SET cancelled_at = COALESCE(cancelled_at, now()), cancelled_by = COALESCE(cancelled_by, p_admin_id)
    WHERE id = p_invite_id;

    RETURN jsonb_build_object('success', true, 'invite_id', p_invite_id);
END;
$$;
REVOKE ALL ON FUNCTION public.admin_cancel_claim_invite(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_cancel_claim_invite(uuid, uuid) TO service_role;

-- ── anyone with the link: what is it for? ───────────────────────────────────
-- Counts the opening, so the admin sees how far each link got.
-- p_count false reads the link without counting an open (link previews, bots).
CREATE OR REPLACE FUNCTION public.claim_invite_info(p_token text, p_count boolean DEFAULT true)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_invite public.claim_invites%ROWTYPE;
    v_business record;
    v_status text;
BEGIN
    IF p_token IS NULL OR p_token !~ '^[0-9a-f]{40}$' THEN
        RETURN jsonb_build_object('status', 'not_found');
    END IF;

    SELECT * INTO v_invite FROM public.claim_invites WHERE token_hash = public._claim_invite_hash(p_token);
    IF NOT FOUND THEN
        RETURN jsonb_build_object('status', 'not_found');
    END IF;

    SELECT id, name, region, category, claimed_by INTO v_business
    FROM public.businesses WHERE id = v_invite.business_id;

    v_status := public._claim_invite_status(v_invite, v_business.claimed_by);

    IF v_status = 'valid' AND COALESCE(p_count, true) THEN
        UPDATE public.claim_invites
        SET open_count = open_count + 1, first_opened_at = COALESCE(first_opened_at, now())
        WHERE id = v_invite.id;
    END IF;

    RETURN jsonb_build_object(
        'status', v_status,
        'mode', v_invite.mode,
        'business_id', v_business.id,
        'business_name', v_business.name,
        'region', v_business.region,
        'category', v_business.category,
        'expires_at', v_invite.expires_at
    );
END;
$$;
REVOKE ALL ON FUNCTION public.claim_invite_info(text, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.claim_invite_info(text, boolean) TO anon, authenticated, service_role;

-- ── the owner uses the link ─────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.redeem_claim_invite(
    p_token text,
    p_document_url text DEFAULT NULL,
    p_file_size bigint DEFAULT NULL,
    p_mime_type text DEFAULT NULL,
    p_proof_type text DEFAULT 'licence'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_uid uuid := auth.uid();
    v_invite public.claim_invites%ROWTYPE;
    v_owner uuid;
    v_status text;
    v_claim_id uuid;
    v_result jsonb;
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'NOT_SIGNED_IN: Please sign in first' USING ERRCODE = '42501';
    END IF;
    IF public.is_platform_admin() THEN
        RAISE EXCEPTION 'ADMIN_CANNOT_CLAIM: Admin accounts cannot claim businesses' USING ERRCODE = '42501';
    END IF;
    IF NOT COALESCE((SELECT phone_verified FROM public.profiles WHERE id = v_uid), false) THEN
        RAISE EXCEPTION 'PHONE_NOT_VERIFIED: Verify your phone number first' USING ERRCODE = '42501';
    END IF;

    IF p_token IS NULL OR p_token !~ '^[0-9a-f]{40}$' THEN
        RAISE EXCEPTION 'INVITE_NOT_FOUND: This claim link is not valid' USING ERRCODE = 'P0002';
    END IF;

    SELECT * INTO v_invite FROM public.claim_invites
    WHERE token_hash = public._claim_invite_hash(p_token)
    FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'INVITE_NOT_FOUND: This claim link is not valid' USING ERRCODE = 'P0002';
    END IF;

    SELECT claimed_by INTO v_owner FROM public.businesses WHERE id = v_invite.business_id FOR UPDATE;
    v_status := public._claim_invite_status(v_invite, v_owner);
    IF v_status = 'used' THEN
        RAISE EXCEPTION 'INVITE_USED: This claim link was already used' USING ERRCODE = '22023';
    ELSIF v_status = 'cancelled' THEN
        RAISE EXCEPTION 'INVITE_CANCELLED: This claim link was cancelled' USING ERRCODE = '22023';
    ELSIF v_status = 'expired' THEN
        RAISE EXCEPTION 'INVITE_EXPIRED: This claim link has expired' USING ERRCODE = '22023';
    ELSIF v_status = 'claimed' THEN
        IF v_owner = v_uid THEN
            RAISE EXCEPTION 'ALREADY_OWNER: You already own this business' USING ERRCODE = '23505';
        END IF;
        RAISE EXCEPTION 'ALREADY_CLAIMED: This business already has an owner' USING ERRCODE = '23505';
    END IF;

    IF v_invite.mode = 'remote' THEN
        -- Same checks and same queue as a claim made from the business page.
        v_result := public.submit_business_claim(v_invite.business_id, p_document_url, p_file_size, p_mime_type, p_proof_type);
        v_claim_id := (v_result->>'claim_id')::uuid;
        UPDATE public.business_claims SET source = 'invite_remote', invite_id = v_invite.id WHERE id = v_claim_id;
    ELSE
        -- In person: the admin who made the link has seen the shop.
        SELECT id INTO v_claim_id FROM public.business_claims
        WHERE business_id = v_invite.business_id AND user_id = v_uid
        FOR UPDATE;
        IF FOUND THEN
            UPDATE public.business_claims
            SET status = 'pending', source = 'invite_in_person', proof_type = 'in_person', invite_id = v_invite.id,
                expires_at = NULL, reviewed_by = NULL, reviewed_at = NULL
            WHERE id = v_claim_id;
        ELSE
            INSERT INTO public.business_claims (business_id, user_id, status, source, proof_type, invite_id)
            VALUES (v_invite.business_id, v_uid, 'pending', 'invite_in_person', 'in_person', v_invite.id)
            RETURNING id INTO v_claim_id;
        END IF;

        IF v_invite.created_by IS NULL THEN
            RAISE EXCEPTION 'INVITE_NOT_FOUND: This claim link is no longer valid' USING ERRCODE = 'P0002';
        END IF;
        PERFORM public.admin_decide_claim(v_claim_id, 'approved', 'Approved with an in-person claim link.', v_invite.created_by);
    END IF;

    UPDATE public.claim_invites SET used_at = now(), used_by = v_uid WHERE id = v_invite.id;

    RETURN jsonb_build_object(
        'success', true,
        'claim_id', v_claim_id,
        'business_id', v_invite.business_id,
        'status', CASE WHEN v_invite.mode = 'in_person' THEN 'approved' ELSE 'pending' END
    );
END;
$$;
REVOKE ALL ON FUNCTION public.redeem_claim_invite(text, text, bigint, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.redeem_claim_invite(text, text, bigint, text, text) TO authenticated;

COMMIT;
