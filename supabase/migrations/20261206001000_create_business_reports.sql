-- ==============================================================================
-- Migration: 20261206001000_create_business_reports.sql
-- Purpose:
--   Enforce Tagdeer's Businesses-Only Policy ("No Real Persons"):
--   1. Create public.business_reports table with strict Admin-only read/update RLS.
--   2. Provide rate-limited submit_business_report() RPC callable by both
--      authenticated and anonymous visitors (so a private individual whose name
--      was listed without an account can immediately report it for removal).
--   3. Provide admin_resolve_business_report() RPC allowing platform admins to
--      immediately hide+archive or permanently delete a person-based record.
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.business_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID REFERENCES public.businesses(id) ON DELETE SET NULL,
    business_name_snapshot TEXT NOT NULL,
    business_slug_snapshot TEXT,
    reporter_profile_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    reporter_contact TEXT,
    reason TEXT NOT NULL CHECK (reason IN ('person_based', 'duplicate', 'fake_or_spam', 'inappropriate', 'owner_removal')),
    details TEXT,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'removed', 'dismissed')),
    reviewed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    reviewed_at TIMESTAMPTZ,
    resolution_note TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_business_reports_status_created
    ON public.business_reports (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_business_reports_business_id
    ON public.business_reports (business_id);

ALTER TABLE public.business_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins can view business reports" ON public.business_reports;
CREATE POLICY "Admins can view business reports"
    ON public.business_reports
    FOR SELECT
    TO authenticated
    USING (public.is_platform_admin());

DROP POLICY IF EXISTS "Admins can update business reports" ON public.business_reports;
CREATE POLICY "Admins can update business reports"
    ON public.business_reports
    FOR UPDATE
    TO authenticated
    USING (public.is_platform_admin())
    WITH CHECK (public.is_platform_admin());

-- Public/authenticated safe submission RPC
CREATE OR REPLACE FUNCTION public.submit_business_report(
    p_business_id UUID,
    p_reason TEXT,
    p_details TEXT DEFAULT NULL,
    p_reporter_contact TEXT DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_biz RECORD;
    v_slug TEXT;
    v_caller UUID := auth.uid();
    v_recent_count INTEGER := 0;
    v_report_id UUID;
    v_clean_details TEXT := NULLIF(LEFT(TRIM(COALESCE(p_details, '')), 1000), '');
    v_clean_contact TEXT := NULLIF(LEFT(TRIM(COALESCE(p_reporter_contact, '')), 160), '');
BEGIN
    IF p_reason NOT IN ('person_based', 'duplicate', 'fake_or_spam', 'inappropriate', 'owner_removal') THEN
        RETURN jsonb_build_object('success', false, 'error', 'Invalid report reason');
    END IF;

    SELECT id, name, status INTO v_biz
    FROM public.businesses
    WHERE id = p_business_id;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Business not found');
    END IF;

    -- Rate limit: prevent duplicate spam bursts on the same listing
    IF v_caller IS NOT NULL THEN
        SELECT count(*) INTO v_recent_count
        FROM public.business_reports
        WHERE business_id = p_business_id
          AND reporter_profile_id = v_caller
          AND status = 'pending'
          AND created_at > NOW() - INTERVAL '24 hours';

        IF v_recent_count > 0 THEN
            RETURN jsonb_build_object('success', false, 'error', 'You already have a pending report for this listing');
        END IF;
    ELSE
        SELECT count(*) INTO v_recent_count
        FROM public.business_reports
        WHERE business_id = p_business_id
          AND reporter_profile_id IS NULL
          AND created_at > NOW() - INTERVAL '10 minutes';

        IF v_recent_count >= 5 THEN
            RETURN jsonb_build_object('success', false, 'error', 'Too many reports submitted recently. Please try again shortly.');
        END IF;
    END IF;

    SELECT slug INTO v_slug
    FROM public.storefronts
    WHERE business_id = p_business_id
    LIMIT 1;

    INSERT INTO public.business_reports (
        business_id,
        business_name_snapshot,
        business_slug_snapshot,
        reporter_profile_id,
        reporter_contact,
        reason,
        details
    )
    VALUES (
        p_business_id,
        v_biz.name,
        v_slug,
        v_caller,
        v_clean_contact,
        p_reason,
        v_clean_details
    )
    RETURNING id INTO v_report_id;

    RETURN jsonb_build_object(
        'success', true,
        'report_id', v_report_id
    );
END;
$function$;

REVOKE ALL ON FUNCTION public.submit_business_report(UUID, TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_business_report(UUID, TEXT, TEXT, TEXT) TO anon, authenticated, service_role;

-- Admin resolution & immediate takedown RPC
CREATE OR REPLACE FUNCTION public.admin_resolve_business_report(
    p_report_id UUID,
    p_action TEXT, -- 'remove_listing' (hide+archive) | 'delete_listing' (permanent purge) | 'dismiss'
    p_note TEXT DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_report RECORD;
    v_reason_text TEXT;
BEGIN
    IF COALESCE(auth.role(), '') <> 'service_role' AND NOT public.is_platform_admin() THEN
        RETURN jsonb_build_object('success', false, 'error', 'Unauthorized');
    END IF;

    IF p_action NOT IN ('remove_listing', 'delete_listing', 'dismiss') THEN
        RETURN jsonb_build_object('success', false, 'error', 'Invalid action');
    END IF;

    SELECT * INTO v_report
    FROM public.business_reports
    WHERE id = p_report_id;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Report not found');
    END IF;

    v_reason_text := COALESCE(
        NULLIF(TRIM(COALESCE(p_note, '')), ''),
        CASE
            WHEN v_report.reason = 'person_based'
                THEN 'Removed under Tagdeer Businesses-Only Policy (no real persons allowed)'
            ELSE 'Removed following moderation review'
        END
    );

    IF p_action = 'remove_listing' THEN
        IF v_report.business_id IS NOT NULL THEN
            UPDATE public.businesses
            SET status = 'hidden',
                restriction_reason = v_reason_text,
                updated_at = NOW()
            WHERE id = v_report.business_id;

            UPDATE public.storefronts
            SET status = 'archived',
                updated_at = NOW()
            WHERE business_id = v_report.business_id;

            UPDATE public.business_reports
            SET status = 'removed',
                reviewed_by = auth.uid(),
                reviewed_at = NOW(),
                resolution_note = v_reason_text
            WHERE business_id = v_report.business_id
              AND status = 'pending';
        ELSE
            UPDATE public.business_reports
            SET status = 'removed',
                reviewed_by = auth.uid(),
                reviewed_at = NOW(),
                resolution_note = v_reason_text
            WHERE id = p_report_id;
        END IF;

    ELSIF p_action = 'delete_listing' THEN
        -- Mark report(s) first while business_id still references the business (FK is ON DELETE SET NULL)
        UPDATE public.business_reports
        SET status = 'removed',
            reviewed_by = auth.uid(),
            reviewed_at = NOW(),
            resolution_note = v_reason_text
        WHERE (business_id = v_report.business_id AND status = 'pending')
           OR id = p_report_id;

        IF v_report.business_id IS NOT NULL THEN
            DELETE FROM public.businesses
            WHERE id = v_report.business_id;
        END IF;

    ELSIF p_action = 'dismiss' THEN
        UPDATE public.business_reports
        SET status = 'dismissed',
            reviewed_by = auth.uid(),
            reviewed_at = NOW(),
            resolution_note = COALESCE(NULLIF(TRIM(COALESCE(p_note, '')), ''), 'Dismissed after review')
        WHERE id = p_report_id;
    END IF;

    RETURN jsonb_build_object(
        'success', true,
        'report_id', p_report_id,
        'action', p_action
    );
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_resolve_business_report(UUID, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_resolve_business_report(UUID, TEXT, TEXT) TO authenticated, service_role;

-- Keep auto-storefront trigger aligned with 'hidden' / 'pending_review' statuses
CREATE OR REPLACE FUNCTION public.trg_auto_publish_storefront_fn()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_slug TEXT;
BEGIN
    IF COALESCE(NEW.status, 'published') IN ('hidden', 'pending_review', 'suspended', 'deleted', 'rejected') THEN
        RETURN NEW;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM public.storefronts WHERE business_id = NEW.id) THEN
        v_slug := public.generate_business_storefront_slug(NEW.name, NEW.region, NEW.id);

        INSERT INTO public.storefronts (
            business_id,
            slug,
            status,
            description,
            contact_overrides
        )
        VALUES (
            NEW.id,
            v_slug,
            'published',
            NEW.description,
            jsonb_strip_nulls(jsonb_build_object(
                'phone', NULLIF(TRIM(COALESCE(NEW.phone, '')), ''),
                'website', NULLIF(TRIM(COALESCE(NEW.website, NEW.external_url, '')), ''),
                'instagram', NULLIF(TRIM(COALESCE(NEW.instagram, '')), ''),
                'facebook', NULLIF(TRIM(COALESCE(NEW.facebook, '')), '')
            ))
        )
        ON CONFLICT (business_id) DO NOTHING;
    END IF;

    RETURN NEW;
END;
$function$;
