-- Migration: Safe business claiming (claim review step A)
--
-- Why: today any signed-in user can write business_claims rows directly
-- (the insert policy checks only user_id = auth.uid(), so a row can be
-- inserted already 'approved'), and the admin approve path is broken:
--   * admin_approve_claim / admin_reject_claim / admin_resolve_claim /
--     submit_business_claim(uuid, jsonb) write business_claims.updated_at,
--     which does not exist, and admin_approve_claim reads a missing
--     subscription_tiers.quotas column.
--   * the API fallback calls init_merchant_role with the service role, and
--     guard_role_change refuses every role change whose caller is not a
--     super_admin, so an approved owner stays 'user' and cannot open the
--     merchant portal. Merchant sign-up (/api/merchant/init-role) hits the
--     same wall.
--
-- What this does:
--   1. business_claims gets updated_at, reviewed_by, reviewed_at,
--      decision_note, expires_at and source; status may also be 'expired'.
--   2. Signed-in users can only READ their own claims. Every write goes
--      through submit_business_claim (claimant) or admin_decide_claim
--      (server, service role only).
--   3. Several people may have an open claim on the same unclaimed business;
--      the admin sees them side by side. Once one is approved the others are
--      rejected with a note, and nobody can claim an owned business.
--   4. admin_decide_claim approves, rejects (note required) or asks for
--      another document (note required, 14 days to answer). Approval sets
--      the owner, publishes the business, turns a 'user' into a 'merchant'
--      and notifies the owner. Every decision records who and when.
--   5. guard_role_change lets the server (service role) or the claim
--      approval turn a 'user' into a 'merchant'. Nothing else changes: every
--      other role change still needs a super_admin.
--   6. A daily job marks 'missing_docs' claims with no new document after
--      14 days as 'expired'.
--   7. The four broken claim functions are dropped.
--
-- Rollback: supabase/rollback/20270108000100_safe_claims_rollback.sql
-- Tests:    supabase/tests/safe_claims.test.sql

BEGIN;

-- ── 1. Columns ──────────────────────────────────────────────────────────────
ALTER TABLE public.business_claims ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE public.business_claims ADD COLUMN IF NOT EXISTS reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.business_claims ADD COLUMN IF NOT EXISTS reviewed_at timestamptz;
ALTER TABLE public.business_claims ADD COLUMN IF NOT EXISTS decision_note text;
ALTER TABLE public.business_claims ADD COLUMN IF NOT EXISTS expires_at timestamptz;
ALTER TABLE public.business_claims ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'self';

ALTER TABLE public.business_claims DROP CONSTRAINT IF EXISTS business_claims_status_check;
ALTER TABLE public.business_claims ADD CONSTRAINT business_claims_status_check
    CHECK (status IN ('pending', 'approved', 'rejected', 'missing_docs', 'expired'));

ALTER TABLE public.business_claims DROP CONSTRAINT IF EXISTS business_claims_source_check;
ALTER TABLE public.business_claims ADD CONSTRAINT business_claims_source_check
    CHECK (source IN ('self', 'invite_in_person', 'invite_remote'));

ALTER TABLE public.business_claims DROP CONSTRAINT IF EXISTS business_claims_decision_note_len;
ALTER TABLE public.business_claims ADD CONSTRAINT business_claims_decision_note_len
    CHECK (decision_note IS NULL OR char_length(decision_note) <= 1000);

CREATE INDEX IF NOT EXISTS business_claims_business_status_idx ON public.business_claims (business_id, status);
CREATE INDEX IF NOT EXISTS business_claims_open_expiry_idx ON public.business_claims (expires_at) WHERE status = 'missing_docs';

-- Claims already waiting for a document get the same 14 days from now.
UPDATE public.business_claims
SET expires_at = now() + interval '14 days'
WHERE status = 'missing_docs' AND expires_at IS NULL;

CREATE OR REPLACE FUNCTION public.business_claims_touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_business_claims_updated_at ON public.business_claims;
CREATE TRIGGER trg_business_claims_updated_at
    BEFORE UPDATE ON public.business_claims
    FOR EACH ROW EXECUTE FUNCTION public.business_claims_touch_updated_at();

-- ── 2. Read-only for signed-in users ────────────────────────────────────────
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.business_claims FROM anon, authenticated;
REVOKE SELECT ON public.business_claims FROM anon;
GRANT SELECT ON public.business_claims TO authenticated;

-- Drop every policy (names differ between environments), then add back reads.
DO $$
DECLARE
    p record;
BEGIN
    FOR p IN SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = 'business_claims' LOOP
        EXECUTE format('DROP POLICY IF EXISTS %I ON public.business_claims', p.policyname);
    END LOOP;
END $$;

ALTER TABLE public.business_claims ENABLE ROW LEVEL SECURITY;

CREATE POLICY claim_select_own ON public.business_claims
    FOR SELECT TO authenticated
    USING (user_id = auth.uid());

CREATE POLICY claim_select_admin ON public.business_claims
    FOR SELECT TO authenticated
    USING (public.is_platform_admin());

-- ── 3. Guard triggers ───────────────────────────────────────────────────────
-- Open claims (pending / missing_docs) may sit side by side; an owned
-- business takes no new or reopened claim.
CREATE OR REPLACE FUNCTION public.enforce_no_double_claim()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
    v_owner uuid;
BEGIN
    IF NEW.status NOT IN ('pending', 'missing_docs', 'approved') THEN
        RETURN NEW;
    END IF;
    IF TG_OP = 'UPDATE' AND OLD.status = NEW.status THEN
        RETURN NEW;
    END IF;

    SELECT claimed_by INTO v_owner FROM public.businesses WHERE id = NEW.business_id;
    IF v_owner IS NOT NULL AND v_owner <> NEW.user_id THEN
        RAISE EXCEPTION 'ALREADY_CLAIMED: This business already has an owner'
            USING ERRCODE = '23505';
    END IF;

    IF EXISTS (
        SELECT 1 FROM public.business_claims
        WHERE business_id = NEW.business_id
          AND status = 'approved'
          AND id <> NEW.id
    ) THEN
        RAISE EXCEPTION 'ALREADY_CLAIMED: This business already has an owner'
            USING ERRCODE = '23505';
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_no_double_claim ON public.business_claims;
CREATE TRIGGER trg_no_double_claim
    BEFORE INSERT OR UPDATE OF status ON public.business_claims
    FOR EACH ROW EXECUTE FUNCTION public.enforce_no_double_claim();

-- Counts open and approved claims against the plan's locations, also when a
-- rejected or expired claim is reopened.
CREATE OR REPLACE FUNCTION public.enforce_claim_quota()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
    v_max_locations integer;
    v_current_count integer;
BEGIN
    IF NEW.status <> 'pending' THEN
        RETURN NEW;
    END IF;
    IF TG_OP = 'UPDATE' AND OLD.status IN ('pending', 'missing_docs', 'approved') THEN
        RETURN NEW;
    END IF;

    SELECT COALESCE((s.quotas->>'max_locations')::int, 1)
    INTO v_max_locations
    FROM public.subscriptions s
    WHERE s.profile_id = NEW.user_id
      AND s.status IN ('Active', 'Expiring Soon', 'Grace Period')
    ORDER BY s.expires_at DESC NULLS LAST
    LIMIT 1;

    v_max_locations := COALESCE(v_max_locations, 1);

    SELECT count(*) INTO v_current_count
    FROM public.business_claims
    WHERE user_id = NEW.user_id
      AND status IN ('pending', 'missing_docs', 'approved')
      AND id <> NEW.id;

    IF v_current_count >= v_max_locations THEN
        RAISE EXCEPTION 'QUOTA_EXCEEDED: You have reached your tier limit of % locations', v_max_locations
            USING ERRCODE = '23514';
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_claim_quota ON public.business_claims;
CREATE TRIGGER trg_enforce_claim_quota
    BEFORE INSERT OR UPDATE OF status ON public.business_claims
    FOR EACH ROW EXECUTE FUNCTION public.enforce_claim_quota();

-- ── 4. Role guard: the server may turn a user into a merchant ───────────────
CREATE OR REPLACE FUNCTION public.guard_role_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    caller_role public.user_role;
BEGIN
    IF NEW.role IS NOT DISTINCT FROM OLD.role THEN
        RETURN NEW;
    END IF;

    -- user -> merchant only, and only from the server (service role key, as
    -- /api/merchant/init-role and the admin claim route use) or from inside
    -- admin_decide_claim. A signed-in user cannot set either.
    IF OLD.role = 'user'::public.user_role
       AND NEW.role = 'merchant'::public.user_role
       AND (auth.role() = 'service_role'
            OR current_setting('tagdeer.role_change', true) = 'claim_approval') THEN
        RETURN NEW;
    END IF;

    SELECT role INTO caller_role
    FROM public.profiles
    WHERE id = auth.uid();

    IF caller_role IS DISTINCT FROM 'super_admin' THEN
        RAISE EXCEPTION 'Only super_admin can change user roles. Current role: %', caller_role;
    END IF;

    RETURN NEW;
END;
$$;

-- ── 5. Claimant: submit or resubmit a claim ─────────────────────────────────
DROP FUNCTION IF EXISTS public.submit_business_claim(uuid, jsonb);
DROP FUNCTION IF EXISTS public.submit_business_claim(uuid, text, bigint, text);

CREATE FUNCTION public.submit_business_claim(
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
            expires_at = NULL,
            reviewed_by = NULL,
            reviewed_at = NULL
            -- decision_note stays so the admin sees what was asked last time
        WHERE id = v_claim.id
        RETURNING * INTO v_claim;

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

-- ── 6. Admin: approve, reject, or ask for another document ──────────────────
DROP FUNCTION IF EXISTS public.admin_approve_claim(uuid);
DROP FUNCTION IF EXISTS public.admin_reject_claim(uuid, text);
DROP FUNCTION IF EXISTS public.admin_resolve_claim(uuid, text);
DROP FUNCTION IF EXISTS public.admin_decide_claim(uuid, text, text, uuid);

CREATE FUNCTION public.admin_decide_claim(
    p_claim_id uuid,
    p_decision text,
    p_note text,
    p_admin_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_admin_role public.user_role;
    v_claim public.business_claims%ROWTYPE;
    v_business record;
    v_note text := NULLIF(btrim(COALESCE(p_note, '')), '');
    v_other record;
    v_others integer := 0;
    v_role public.user_role;
BEGIN
    SELECT role INTO v_admin_role FROM public.profiles WHERE id = p_admin_id;
    IF v_admin_role IS NULL
       OR v_admin_role::text NOT IN ('super_admin', 'admin', 'assistant_admin', 'support_agent') THEN
        RAISE EXCEPTION 'NOT_ADMIN: Only admins can decide claims' USING ERRCODE = '42501';
    END IF;

    IF p_decision NOT IN ('approved', 'rejected', 'missing_docs') THEN
        RAISE EXCEPTION 'BAD_DECISION: Decision must be approved, rejected or missing_docs' USING ERRCODE = '22023';
    END IF;

    IF p_decision IN ('rejected', 'missing_docs') AND v_note IS NULL THEN
        RAISE EXCEPTION 'NOTE_REQUIRED: Write a short note for the business owner' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO v_claim FROM public.business_claims WHERE id = p_claim_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'CLAIM_NOT_FOUND: This claim does not exist' USING ERRCODE = 'P0002';
    END IF;

    IF p_decision = 'missing_docs' AND v_claim.status <> 'pending' THEN
        RAISE EXCEPTION 'BAD_STATE: Only a claim under review can be sent back for a document (now %)', v_claim.status
            USING ERRCODE = '22023';
    END IF;
    IF p_decision IN ('approved', 'rejected') AND v_claim.status NOT IN ('pending', 'missing_docs') THEN
        RAISE EXCEPTION 'BAD_STATE: This claim was already decided (now %)', v_claim.status
            USING ERRCODE = '22023';
    END IF;

    SELECT id, name, claimed_by INTO v_business
    FROM public.businesses WHERE id = v_claim.business_id FOR UPDATE;

    IF p_decision = 'approved' THEN
        IF v_business.claimed_by IS NOT NULL AND v_business.claimed_by <> v_claim.user_id THEN
            RAISE EXCEPTION 'ALREADY_CLAIMED: This business already has an owner' USING ERRCODE = '23505';
        END IF;

        UPDATE public.business_claims
        SET status = 'approved', reviewed_by = p_admin_id, reviewed_at = now(),
            decision_note = v_note, expires_at = NULL
        WHERE id = v_claim.id;

        UPDATE public.businesses
        SET claimed_by = v_claim.user_id, status = 'published'
        WHERE id = v_claim.business_id;

        SELECT role INTO v_role FROM public.profiles WHERE id = v_claim.user_id;
        IF v_role = 'user'::public.user_role THEN
            PERFORM set_config('tagdeer.role_change', 'claim_approval', true);
            UPDATE public.profiles SET role = 'merchant'::public.user_role WHERE id = v_claim.user_id;
            PERFORM set_config('tagdeer.role_change', '', true);
        END IF;

        -- Everyone else who asked for this business is told it went to its owner.
        FOR v_other IN
            SELECT id, user_id FROM public.business_claims
            WHERE business_id = v_claim.business_id
              AND id <> v_claim.id
              AND status IN ('pending', 'missing_docs')
            FOR UPDATE
        LOOP
            UPDATE public.business_claims
            SET status = 'rejected', reviewed_by = p_admin_id, reviewed_at = now(),
                decision_note = 'Another owner was confirmed for this business.', expires_at = NULL
            WHERE id = v_other.id;

            INSERT INTO public.notifications (profile_id, type, title, message, metadata)
            VALUES (v_other.user_id, 'claim_rejected',
                    'لم يتم قبول طلب ملكية النشاط',
                    'تم تأكيد مالك آخر لـ ' || COALESCE(v_business.name, 'هذا النشاط') || '. إذا كنت المالك، تواصل معنا.',
                    jsonb_build_object('claim_id', v_other.id, 'business_id', v_claim.business_id));
            v_others := v_others + 1;
        END LOOP;

        INSERT INTO public.notifications (profile_id, type, title, message, metadata)
        VALUES (v_claim.user_id, 'claim_approved',
                'تم قبول طلب ملكية النشاط',
                'أصبحت الآن مالك ' || COALESCE(v_business.name, 'نشاطك') || ' على تقدير. افتح بوابة التاجر للبدء.',
                jsonb_build_object('claim_id', v_claim.id, 'business_id', v_claim.business_id));

    ELSIF p_decision = 'rejected' THEN
        UPDATE public.business_claims
        SET status = 'rejected', reviewed_by = p_admin_id, reviewed_at = now(),
            decision_note = v_note, expires_at = NULL
        WHERE id = v_claim.id;

        INSERT INTO public.notifications (profile_id, type, title, message, metadata)
        VALUES (v_claim.user_id, 'claim_rejected',
                'لم يتم قبول طلب ملكية النشاط',
                left(v_note, 300),
                jsonb_build_object('claim_id', v_claim.id, 'business_id', v_claim.business_id));

    ELSE -- missing_docs
        UPDATE public.business_claims
        SET status = 'missing_docs', reviewed_by = p_admin_id, reviewed_at = now(),
            decision_note = v_note, expires_at = now() + interval '14 days'
        WHERE id = v_claim.id;

        INSERT INTO public.notifications (profile_id, type, title, message, metadata)
        VALUES (v_claim.user_id, 'system_announcement',
                'نحتاج مستنداً آخر لطلب ملكية النشاط',
                left(v_note, 300),
                jsonb_build_object('kind', 'claim_missing_docs', 'claim_id', v_claim.id,
                                   'business_id', v_claim.business_id));
    END IF;

    RETURN jsonb_build_object(
        'success', true,
        'claim_id', v_claim.id,
        'business_id', v_claim.business_id,
        'user_id', v_claim.user_id,
        'status', p_decision,
        'other_claims_closed', v_others
    );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_decide_claim(uuid, text, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_decide_claim(uuid, text, text, uuid) TO service_role;

-- ── 7. Expire claims that waited 14 days for a document ─────────────────────
CREATE OR REPLACE FUNCTION public.expire_stale_claims()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_count integer;
BEGIN
    UPDATE public.business_claims
    SET status = 'expired'
    WHERE status = 'missing_docs' AND expires_at IS NOT NULL AND expires_at < now();
    GET DIAGNOSTICS v_count = ROW_COUNT;
    RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.expire_stale_claims() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.expire_stale_claims() TO service_role;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
        RAISE NOTICE 'pg_cron is not enabled here; expire_stale_claims not scheduled.';
        RETURN;
    END IF;
    BEGIN PERFORM cron.unschedule('expire_stale_claims'); EXCEPTION WHEN others THEN NULL; END;
    PERFORM cron.schedule('expire_stale_claims', '20 1 * * *', 'SELECT public.expire_stale_claims()');
EXCEPTION WHEN others THEN
    RAISE NOTICE 'Scheduling expire_stale_claims failed: %', SQLERRM;
END $$;

COMMIT;
