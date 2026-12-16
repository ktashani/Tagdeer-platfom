-- Rollback for 20270109000100_claim_proof.sql
-- Puts back the 4-argument submit_business_claim from 20270108000100_safe_claims
-- (no phone check, no proof type) and drops the claim code functions.
-- The proof_type and claim_code columns are kept so no data is lost.

BEGIN;

DROP FUNCTION IF EXISTS public.submit_business_claim(uuid, text, bigint, text, text);
DROP FUNCTION IF EXISTS public.claim_code_for(uuid);
DROP FUNCTION IF EXISTS public._claim_code(uuid, uuid);

CREATE OR REPLACE FUNCTION public.submit_business_claim(
    p_business_id uuid,
    p_document_url text,
    p_file_size bigint DEFAULT NULL,
    p_mime_type text DEFAULT NULL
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
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'NOT_SIGNED_IN: Please sign in first' USING ERRCODE = '42501';
    END IF;
    IF public.is_platform_admin() THEN
        RAISE EXCEPTION 'ADMIN_CANNOT_CLAIM: Admin accounts cannot claim businesses' USING ERRCODE = '42501';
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
    SELECT * INTO v_claim FROM public.business_claims
    WHERE business_id = p_business_id AND user_id = v_uid FOR UPDATE;
    IF FOUND THEN
        IF v_claim.status = 'approved' THEN
            RAISE EXCEPTION 'ALREADY_OWNER: You already own this business' USING ERRCODE = '23505';
        END IF;
        UPDATE public.business_claims
        SET status = 'pending', document_url = p_document_url, file_size = p_file_size, mime_type = p_mime_type,
            expires_at = NULL, reviewed_by = NULL, reviewed_at = NULL
        WHERE id = v_claim.id RETURNING * INTO v_claim;
        RETURN jsonb_build_object('success', true, 'claim_id', v_claim.id, 'action', 'resubmitted');
    END IF;
    INSERT INTO public.business_claims (business_id, user_id, status, document_url, file_size, mime_type, source)
    VALUES (p_business_id, v_uid, 'pending', p_document_url, p_file_size, p_mime_type, 'self')
    RETURNING * INTO v_claim;
    RETURN jsonb_build_object('success', true, 'claim_id', v_claim.id, 'action', 'submitted');
END;
$$;

REVOKE ALL ON FUNCTION public.submit_business_claim(uuid, text, bigint, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_business_claim(uuid, text, bigint, text) TO authenticated, service_role;

COMMIT;
