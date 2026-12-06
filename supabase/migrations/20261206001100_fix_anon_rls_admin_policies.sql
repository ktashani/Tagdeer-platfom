-- ==============================================================================
-- Migration: 20261206001100_fix_anon_rls_admin_policies.sql
-- Purpose:
--   Fix PostgreSQL 42501 ("permission denied for table profiles") for `anon`
--   queries on public tables (notably /b/[slug] joining feature_allocations and
--   /pricing reading subscription_tiers) on Production where `anon` rightly has
--   no SELECT grant on public.profiles.
--
--   Legacy admin policies applied `TO public` (which includes `anon`) and ran a
--   direct `EXISTS (SELECT 1 FROM profiles ...)` subquery. Recreating them
--   scoped `TO authenticated` using SECURITY DEFINER `public.is_platform_admin()`
--   both hardens security AND completely resolves public 404/42501 crashes.
-- ==============================================================================

-- 1. feature_allocations: fix admin policy + allow public read of active shield badges
DROP POLICY IF EXISTS "Admins can view all feature allocations" ON public.feature_allocations;
CREATE POLICY "Admins can view all feature allocations"
    ON public.feature_allocations
    FOR SELECT
    TO authenticated
    USING (public.is_platform_admin());

DROP POLICY IF EXISTS "Public can view active shield allocations" ON public.feature_allocations;
CREATE POLICY "Public can view active shield allocations"
    ON public.feature_allocations
    FOR SELECT
    TO anon, authenticated
    USING (status = 'active' AND feature_type = 'shield');

-- 2. subscription_tiers: scope admin policy to authenticated via is_platform_admin()
DROP POLICY IF EXISTS "Admins can manage tiers" ON public.subscription_tiers;
CREATE POLICY "Admins can manage tiers"
    ON public.subscription_tiers
    FOR ALL
    TO authenticated
    USING (public.is_platform_admin())
    WITH CHECK (public.is_platform_admin());

-- 3. platform_config: scope admin write policies to authenticated via is_platform_admin()
DROP POLICY IF EXISTS "Admins can delete config" ON public.platform_config;
CREATE POLICY "Admins can delete config"
    ON public.platform_config
    FOR DELETE
    TO authenticated
    USING (public.is_platform_admin());

DROP POLICY IF EXISTS "Admins can insert config" ON public.platform_config;
CREATE POLICY "Admins can insert config"
    ON public.platform_config
    FOR INSERT
    TO authenticated
    WITH CHECK (public.is_platform_admin());

DROP POLICY IF EXISTS "Admins can update config" ON public.platform_config;
CREATE POLICY "Admins can update config"
    ON public.platform_config
    FOR UPDATE
    TO authenticated
    USING (public.is_platform_admin())
    WITH CHECK (public.is_platform_admin());

-- 4. merchant_addons, subscriptions, transactions, trial_campaigns, redemptions, audit logs
DROP POLICY IF EXISTS "Admins full access to merchant_addons" ON public.merchant_addons;
CREATE POLICY "Admins full access to merchant_addons"
    ON public.merchant_addons
    FOR ALL
    TO authenticated
    USING (public.is_platform_admin())
    WITH CHECK (public.is_platform_admin());

DROP POLICY IF EXISTS "Admins have full access to subscriptions" ON public.subscriptions;
CREATE POLICY "Admins have full access to subscriptions"
    ON public.subscriptions
    FOR ALL
    TO authenticated
    USING (public.is_platform_admin())
    WITH CHECK (public.is_platform_admin());

DROP POLICY IF EXISTS "Admins have full access to transactions" ON public.transactions;
CREATE POLICY "Admins have full access to transactions"
    ON public.transactions
    FOR ALL
    TO authenticated
    USING (public.is_platform_admin())
    WITH CHECK (public.is_platform_admin());

DROP POLICY IF EXISTS "Admins manage trial campaigns" ON public.trial_campaigns;
CREATE POLICY "Admins manage trial campaigns"
    ON public.trial_campaigns
    FOR ALL
    TO authenticated
    USING (public.is_platform_admin())
    WITH CHECK (public.is_platform_admin());

DROP POLICY IF EXISTS "Admins view all redemptions" ON public.trial_campaign_redemptions;
CREATE POLICY "Admins view all redemptions"
    ON public.trial_campaign_redemptions
    FOR SELECT
    TO authenticated
    USING (public.is_platform_admin());

DROP POLICY IF EXISTS "Admins can read coupon audit" ON public.coupon_audit_log;
CREATE POLICY "Admins can read coupon audit"
    ON public.coupon_audit_log
    FOR SELECT
    TO authenticated
    USING (public.is_platform_admin());

DROP POLICY IF EXISTS "Admins can read audit log" ON public.payment_audit_log;
CREATE POLICY "Admins can read audit log"
    ON public.payment_audit_log
    FOR SELECT
    TO authenticated
    USING (public.is_platform_admin());

DROP POLICY IF EXISTS "Admins can insert audit entries" ON public.payment_audit_log;
DROP POLICY IF EXISTS "Admins can insert audit log" ON public.payment_audit_log;
CREATE POLICY "Admins can insert audit log"
    ON public.payment_audit_log
    FOR INSERT
    TO authenticated
    WITH CHECK (public.is_platform_admin());

DO $$
BEGIN
    IF to_regclass('public.disputes') IS NOT NULL THEN
        EXECUTE 'DROP POLICY IF EXISTS "Admins have full access to disputes" ON public.disputes';
        EXECUTE 'CREATE POLICY "Admins have full access to disputes" ON public.disputes FOR ALL TO authenticated USING (public.is_platform_admin()) WITH CHECK (public.is_platform_admin())';
    END IF;
END $$;
