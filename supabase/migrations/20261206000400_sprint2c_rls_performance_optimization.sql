-- ============================================================
-- Migration: Sprint 2C — RLS Performance Optimization
-- Date: 2026-12-06
--
-- Actions:
--   1. Drop exact byte-for-byte duplicate permissive RLS policies
--      (preserving the identical canonical twin policy on each table).
--   2. Rewrite bare `auth.uid()` calls inside all public RLS policies to
--      `(SELECT auth.uid())` via ALTER POLICY, eliminating per-row
--      re-evaluation (`auth_rls_initplan` performance advisor warnings).
-- ============================================================

-- 1. Remove exact duplicate permissive policies (identical table/cmd/roles/USING/WITH CHECK)
DROP POLICY IF EXISTS "Users can insert their own claims" ON public.business_claims;
DROP POLICY IF EXISTS "Merchants can view their own feature allocations" ON public.feature_allocations;
DROP POLICY IF EXISTS "Merchants can update own feature allocations" ON public.feature_allocations;
DROP POLICY IF EXISTS "Merchants can view own addons" ON public.merchant_addons;
DROP POLICY IF EXISTS "pal_admin_all" ON public.payment_audit_log;
DROP POLICY IF EXISTS "pal_merchant_select" ON public.payment_audit_log;
DROP POLICY IF EXISTS "Public read access to config" ON public.platform_config;
DROP POLICY IF EXISTS "Public read access to tiers" ON public.subscription_tiers;
DROP POLICY IF EXISTS "Merchants can insert transactions" ON public.transactions;

-- 2. Wrap bare auth.uid() in (SELECT auth.uid()) across all public RLS policies
DO $$
DECLARE
    pol RECORD;
    v_qual TEXT;
    v_check TEXT;
    v_new_qual TEXT;
    v_new_check TEXT;
    v_sql TEXT;
BEGIN
    FOR pol IN
        SELECT tablename, policyname, qual, with_check
        FROM pg_policies
        WHERE schemaname = 'public'
          AND (COALESCE(qual, '') ILIKE '%auth.uid()%' OR COALESCE(with_check, '') ILIKE '%auth.uid()%')
    LOOP
        v_qual := pol.qual;
        v_check := pol.with_check;

        IF v_qual IS NOT NULL THEN
            -- Sentinel pass makes transformation 100% idempotent without variable lookbehinds
            v_new_qual := regexp_replace(v_qual, '\(\s*select\s+auth\.uid\(\)\s*\)', '__INITPLAN_UID__', 'gi');
            v_new_qual := regexp_replace(v_new_qual, 'auth\.uid\(\)', '(SELECT auth.uid())', 'gi');
            v_new_qual := replace(v_new_qual, '__INITPLAN_UID__', '(SELECT auth.uid())');
        ELSE
            v_new_qual := NULL;
        END IF;

        IF v_check IS NOT NULL THEN
            v_new_check := regexp_replace(v_check, '\(\s*select\s+auth\.uid\(\)\s*\)', '__INITPLAN_UID__', 'gi');
            v_new_check := regexp_replace(v_new_check, 'auth\.uid\(\)', '(SELECT auth.uid())', 'gi');
            v_new_check := replace(v_new_check, '__INITPLAN_UID__', '(SELECT auth.uid())');
        ELSE
            v_new_check := NULL;
        END IF;

        IF v_new_qual IS DISTINCT FROM v_qual OR v_new_check IS DISTINCT FROM v_check THEN
            v_sql := format('ALTER POLICY %I ON public.%I', pol.policyname, pol.tablename);
            IF v_new_qual IS NOT NULL THEN
                v_sql := v_sql || format(' USING (%s)', v_new_qual);
            END IF;
            IF v_new_check IS NOT NULL THEN
                v_sql := v_sql || format(' WITH CHECK (%s)', v_new_check);
            END IF;
            EXECUTE v_sql;
        END IF;
    END LOOP;
END $$;

NOTIFY pgrst, 'reload schema';
