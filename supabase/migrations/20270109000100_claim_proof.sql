-- Migration: Claim proof choices and phone check (claim review step B)
--
-- Builds on 20270108000100_safe_claims.sql.
--
--   1. A claimant proves ownership one of two ways:
--        'licence'    a photo of the commercial licence or register, or
--        'shop_front' a photo taken in front of the shop holding a paper with
--                     their claim code written on it.
--      business_claims gets proof_type and claim_code; the admin queue shows
--      the code to look for in the photo.
--   2. claim_code_for(business) gives the signed-in claimant their code: six
--      letters and digits, the same every time for that person and business.
--   3. submit_business_claim now needs a WhatsApp-verified phone, and takes
--      the proof type.
--
-- Rollback: supabase/rollback/20270109000100_claim_proof_rollback.sql
-- Tests:    supabase/tests/claim_proof.test.sql

BEGIN;

ALTER TABLE public.business_claims ADD COLUMN IF NOT EXISTS proof_type text NOT NULL DEFAULT 'licence';
ALTER TABLE public.business_claims ADD COLUMN IF NOT EXISTS claim_code text;

ALTER TABLE public.business_claims DROP CONSTRAINT IF EXISTS business_claims_proof_type_check;
ALTER TABLE public.business_claims ADD CONSTRAINT business_claims_proof_type_check
    CHECK (proof_type IN ('licence', 'shop_front'));

-- Six characters from a fixed alphabet with no 0/O or 1/I, so it reads well
-- when hand-written and photographed.
CREATE OR REPLACE FUNCTION public._claim_code(p_user_id uuid, p_business_id uuid)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
    SELECT string_agg(
               substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789',
                      (get_byte(decode(md5(p_user_id::text || ':' || p_business_id::text || ':tagdeer-claim'), 'hex'), i) % 32) + 1,
                      1),
               '' ORDER BY i)
    FROM generate_series(0, 5) AS i;
$$;

REVOKE ALL ON FUNCTION public._claim_code(uuid, uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.claim_code_for(p_business_id uuid)
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'NOT_SIGNED_IN: Please sign in first' USING ERRCODE = '42501';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.businesses WHERE id = p_business_id) THEN
        RAISE EXCEPTION 'BUSINESS_NOT_FOUND: This business does not exist' USING ERRCODE = 'P0002';
    END IF;
    RETURN public._claim_code(auth.uid(), p_business_id);
END;
$$;

REVOKE ALL ON FUNCTION public.claim_code_for(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_code_for(uuid) TO authenticated;

-- ── submit_business_claim: phone check and proof type ───────────────────────
DROP FUNCTION IF EXISTS public.submit_business_claim(uuid, text, bigint, text);
DROP FUNCTION IF EXISTS public.submit_business_claim(uuid, text, bigint, text, text);

CREATE FUNCTION public.submit_business_claim(
    p_business_id uuid,
    p_document_url text,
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
    v_owner uuid;
    v_claim public.business_claims%ROWTYPE;
    v_proof text := COALESCE(p_proof_type, 'licence');
    v_code text;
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

    IF v_proof NOT IN ('licence', 'shop_front') THEN
        RAISE EXCEPTION 'PROOF_TYPE: Choose a licence photo or a shop-front photo' USING ERRCODE = '22023';
    END IF;

    IF p_document_url IS NULL
       OR p_document_url !~ '^merchant_documents/[A-Za-z0-9._-]+$'
       OR position('..' IN p_document_url) > 0 THEN
        RAISE EXCEPTION 'DOCUMENT_REQUIRED: Upload a proof document first' USING ERRCODE = '22023';
    END IF;

    IF p_file_size IS NOT NULL AND (p_file_size <= 0 OR p_file_size > 10 * 1024 * 1024) THEN
        RAISE EXCEPTION 'DOCUMENT_TOO_LARGE: The document must be 10 MB or smaller' USING ERRCODE = '22023';
    END IF;

    IF p_mime_type IS NOT NULL AND p_mime_type NOT LIKE 'image/%' AND p_mime_type <> 'application/pdf' THEN
        RAISE EXCEPTION 'DOCUMENT_TYPE: Upload a photo or a PDF' USING ERRCODE = '22023';
    END IF;

    IF v_proof = 'shop_front' AND p_mime_type IS NOT NULL AND p_mime_type NOT LIKE 'image/%' THEN
        RAISE EXCEPTION 'DOCUMENT_TYPE: A shop-front proof must be a photo' USING ERRCODE = '22023';
    END IF;

    SELECT claimed_by INTO v_owner FROM public.businesses WHERE id = p_business_id FOR SHARE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'BUSINESS_NOT_FOUND: This business does not exist' USING ERRCODE = 'P0002';
    END IF;
    IF v_owner IS NOT NULL THEN
        IF v_owner = v_uid THEN
            RAISE EXCEPTION 'ALREADY_OWNER: You already own this business' USING ERRCODE = '23505';
        END IF;
        RAISE EXCEPTION 'ALREADY_CLAIMED: This business already has an owner' USING ERRCODE = '23505';
    END IF;

    v_code := public._claim_code(v_uid, p_business_id);

    SELECT * INTO v_claim
    FROM public.business_claims
    WHERE business_id = p_business_id AND user_id = v_uid
    FOR UPDATE;

    IF FOUND THEN
        IF v_claim.status = 'approved' THEN
            RAISE EXCEPTION 'ALREADY_OWNER: You already own this business' USING ERRCODE = '23505';
        END IF;

        UPDATE public.business_claims
        SET status = 'pending',
            document_url = p_document_url,
            file_size = p_file_size,
            mime_type = p_mime_type,
            proof_type = v_proof,
            claim_code = v_code,
            expires_at = NULL,
            reviewed_by = NULL,
            reviewed_at = NULL
        WHERE id = v_claim.id
        RETURNING * INTO v_claim;

        RETURN jsonb_build_object('success', true, 'claim_id', v_claim.id, 'action', 'resubmitted');
    END IF;

    INSERT INTO public.business_claims (business_id, user_id, status, document_url, file_size, mime_type,
                                        source, proof_type, claim_code)
    VALUES (p_business_id, v_uid, 'pending', p_document_url, p_file_size, p_mime_type, 'self', v_proof, v_code)
    RETURNING * INTO v_claim;

    RETURN jsonb_build_object('success', true, 'claim_id', v_claim.id, 'action', 'submitted');
END;
$$;

REVOKE ALL ON FUNCTION public.submit_business_claim(uuid, text, bigint, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_business_claim(uuid, text, bigint, text, text) TO authenticated, service_role;

COMMIT;
