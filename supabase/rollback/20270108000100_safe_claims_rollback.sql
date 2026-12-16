-- Rollback for 20270108000100_safe_claims.sql
-- Puts back production's claim policies, grants, guard triggers and role guard.
-- The new columns stay (dropping them would lose review history); 'expired'
-- claims become 'rejected' so the old status check fits again.
-- The four dropped functions (admin_approve_claim, admin_reject_claim,
-- admin_resolve_claim, submit_business_claim(uuid, jsonb)) are NOT put back:
-- they wrote a column that does not exist and failed on every call.

BEGIN;

SELECT cron.unschedule('expire_stale_claims')
WHERE EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron')
  AND EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'expire_stale_claims');

DROP FUNCTION IF EXISTS public.expire_stale_claims();
DROP FUNCTION IF EXISTS public.admin_decide_claim(uuid, text, text, uuid);
DROP FUNCTION IF EXISTS public.submit_business_claim(uuid, text, bigint, text);

UPDATE public.business_claims SET status = 'rejected' WHERE status = 'expired';
ALTER TABLE public.business_claims DROP CONSTRAINT IF EXISTS business_claims_status_check;
ALTER TABLE public.business_claims ADD CONSTRAINT business_claims_status_check
    CHECK (status IN ('pending', 'approved', 'rejected', 'missing_docs'));

DROP TRIGGER IF EXISTS trg_business_claims_updated_at ON public.business_claims;
DROP FUNCTION IF EXISTS public.business_claims_touch_updated_at();

GRANT SELECT, INSERT, UPDATE, DELETE ON public.business_claims TO anon, authenticated;

DROP POLICY IF EXISTS claim_select_own ON public.business_claims;
DROP POLICY IF EXISTS claim_select_admin ON public.business_claims;
CREATE POLICY claim_select_own ON public.business_claims FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY claim_select_admin ON public.business_claims FOR SELECT TO authenticated USING (public.is_platform_admin());
CREATE POLICY claim_insert_own ON public.business_claims FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY claim_update_admin ON public.business_claims FOR UPDATE TO authenticated USING (public.is_platform_admin());
CREATE POLICY claim_delete_admin ON public.business_claims FOR DELETE TO authenticated USING (public.is_platform_admin());
CREATE POLICY "Users can update own pending claims" ON public.business_claims FOR UPDATE TO authenticated
    USING (user_id = auth.uid() AND status IN ('pending', 'missing_docs'))
    WITH CHECK (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.enforce_no_double_claim()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM public.business_claims
        WHERE business_id = NEW.business_id
          AND status IN ('pending', 'approved')
          AND id != COALESCE(NEW.id, '00000000-0000-0000-0000-000000000000'::uuid)
    ) THEN
        RAISE EXCEPTION 'CLAIM_CONFLICT: Business already has an active claim' USING ERRCODE = '23505';
    END IF;
    RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_no_double_claim ON public.business_claims;
CREATE TRIGGER trg_no_double_claim BEFORE INSERT ON public.business_claims
    FOR EACH ROW EXECUTE FUNCTION public.enforce_no_double_claim();

CREATE OR REPLACE FUNCTION public.enforce_claim_quota()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    v_max_locations INTEGER;
    v_current_count INTEGER;
BEGIN
    SELECT COALESCE((s.quotas->>'max_locations')::int, 1) INTO v_max_locations
    FROM public.subscriptions s
    WHERE s.profile_id = NEW.user_id AND s.status IN ('Active', 'Expiring Soon', 'Grace Period')
    ORDER BY s.expires_at DESC LIMIT 1;
    IF v_max_locations IS NULL THEN v_max_locations := 1; END IF;
    SELECT COUNT(*) INTO v_current_count FROM public.business_claims
    WHERE user_id = NEW.user_id AND status IN ('pending', 'approved');
    IF v_current_count >= v_max_locations THEN
        RAISE EXCEPTION 'QUOTA_EXCEEDED: You have reached your tier limit of % locations', v_max_locations
            USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_enforce_claim_quota ON public.business_claims;
CREATE TRIGGER trg_enforce_claim_quota BEFORE INSERT ON public.business_claims
    FOR EACH ROW EXECUTE FUNCTION public.enforce_claim_quota();

CREATE OR REPLACE FUNCTION public.guard_role_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    caller_role public.user_role;
BEGIN
    IF NEW.role IS NOT DISTINCT FROM OLD.role THEN
        RETURN NEW;
    END IF;
    SELECT role INTO caller_role FROM public.profiles WHERE id = auth.uid();
    IF caller_role IS DISTINCT FROM 'super_admin' THEN
        RAISE EXCEPTION 'Only super_admin can change user roles. Current role: %', caller_role;
    END IF;
    RETURN NEW;
END;
$$;

COMMIT;
