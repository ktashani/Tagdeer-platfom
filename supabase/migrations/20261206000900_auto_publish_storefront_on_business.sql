-- ==============================================================================
-- Migration: 20261206000900_auto_publish_storefront_on_business.sql
-- Purpose:
--   Ensure 100% of businesses added to Tagdeer automatically receive a unique,
--   published public.storefronts slug so every business immediately gets an
--   indexable /b/[slug] SEO page and appears in /sitemap.xml.
--   Also safely backfills any existing active businesses missing a storefront.
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.generate_business_storefront_slug(
    p_name TEXT,
    p_region TEXT,
    p_id UUID
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_name_ascii TEXT;
    v_region_ascii TEXT;
    v_base TEXT;
    v_candidate TEXT;
    v_suffix TEXT := LOWER(SUBSTRING(REPLACE(p_id::TEXT, '-', '') FROM 1 FOR 6));
BEGIN
    v_name_ascii := LOWER(TRIM(BOTH '-' FROM REGEXP_REPLACE(COALESCE(p_name, ''), '[^a-zA-Z0-9]+', '-', 'g')));
    v_region_ascii := LOWER(TRIM(BOTH '-' FROM REGEXP_REPLACE(COALESCE(p_region, ''), '[^a-zA-Z0-9]+', '-', 'g')));

    IF LENGTH(v_name_ascii) >= 3 THEN
        v_base := LEFT(v_name_ascii, 48);
        IF LENGTH(v_region_ascii) >= 2 AND POSITION(v_region_ascii IN v_base) = 0 THEN
            v_base := v_base || '-' || LEFT(v_region_ascii, 16);
        END IF;
    ELSE
        -- Pure Arabic name without ASCII characters: stable city + short id slug
        v_base := 'biz-' || COALESCE(NULLIF(LEFT(v_region_ascii, 16), ''), 'libya') || '-' || v_suffix;
    END IF;

    v_candidate := v_base;
    IF EXISTS (SELECT 1 FROM public.storefronts WHERE slug = v_candidate) THEN
        v_candidate := LEFT(v_base, 56) || '-' || v_suffix;
    END IF;

    RETURN v_candidate;
END;
$function$;

CREATE OR REPLACE FUNCTION public.trg_auto_publish_storefront_fn()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_slug TEXT;
BEGIN
    -- Skip suspended/deleted/rejected or QA-excluded entries only if explicitly non-public
    IF COALESCE(NEW.status, 'published') IN ('suspended', 'deleted', 'rejected') THEN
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

DROP TRIGGER IF EXISTS trg_auto_publish_storefront ON public.businesses;
CREATE TRIGGER trg_auto_publish_storefront
    AFTER INSERT ON public.businesses
    FOR EACH ROW
    EXECUTE FUNCTION public.trg_auto_publish_storefront_fn();

-- Safe backfill for any existing active businesses lacking a storefront
INSERT INTO public.storefronts (business_id, slug, status, description, contact_overrides)
SELECT
    b.id,
    public.generate_business_storefront_slug(b.name, b.region, b.id),
    'published',
    b.description,
    jsonb_strip_nulls(jsonb_build_object(
        'phone', NULLIF(TRIM(COALESCE(b.phone, '')), ''),
        'website', NULLIF(TRIM(COALESCE(b.website, b.external_url, '')), ''),
        'instagram', NULLIF(TRIM(COALESCE(b.instagram, '')), ''),
        'facebook', NULLIF(TRIM(COALESCE(b.facebook, '')), '')
    ))
FROM public.businesses b
WHERE COALESCE(b.status, 'published') NOT IN ('suspended', 'deleted', 'rejected')
  AND NOT EXISTS (
      SELECT 1 FROM public.storefronts s WHERE s.business_id = b.id
  )
ON CONFLICT (business_id) DO NOTHING;
