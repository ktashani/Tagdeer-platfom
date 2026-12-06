-- ============================================================
-- Migration: Comprehensive Security Advisor RLS & Privilege Lockdown
-- Date: 2026-12-06
--
-- Remediates all Critical & High DB findings from the External & Authenticated
-- Security Advisor Audit:
--   1. Enforce RLS on every base table in schema `public`.
--   2. CRITICAL: Drop `anon_insert_profiles` & `anon_read_profiles_safe` and
--      revoke ALL privileges on `profiles` + `public_profiles` + 30 sensitive
--      internal/PII tables from `anon` (forces HTTP 401/403 instead of 200 []).
--   3. CRITICAL: Fix `profiles` `auth_read_own_profile` (was `qual: true` —
--      allowed any logged-in user to dump all users' emails/phones/admin UUIDs!).
--   4. CRITICAL: Harden `profiles` `auth_update_own_profile` so non-admin users
--      cannot escalate `role`, unban `status`, or alter `gader_points`/`vip_tier`.
--   5. CRITICAL: Lock down `subscriptions` merchant INSERT/UPDATE policies so
--      merchants cannot self-upgrade to paid plans (`Growth`/`Enterprise`),
--      `transactions` INSERT so status must be `'pending'`, and `business_claims`
--      UPDATE so merchants cannot self-approve claims to `'approved'`.
--   6. HIGH: Fix `payment_audit_log` INSERT (`TO service_role`), drop leaky
--      `sf_select_public` (`storefronts`), `tc_select_active` (`trial_campaigns`),
--      `ribbon_select_public` (`business_ribbons`), `avl_anon_insert`
--      (`anon_vote_log`), and public `catalog_reactions` write policy.
--   7. Least-privilege `anon` grants on public-read tables (`SELECT` only;
--      `pre_registrations` INSERT-only; `log_votes` SELECT+INSERT).
--   8. Provide scoped single-lookup RPCs: `get_public_gader_card(p_lookup)`
--      and `find_team_member_by_email(p_email)` to replace direct table reads
--      without ever enabling bulk user enumeration.
-- ============================================================

-- 1. Guarantee RLS is enabled on every base table in public
DO $$
DECLARE
    t RECORD;
BEGIN
    FOR t IN
        SELECT tablename
        FROM pg_tables
        WHERE schemaname = 'public'
    LOOP
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.tablename);
    END LOOP;
END $$;

-- 2. Fix profiles policies (drop anon policies, scope authenticated SELECT & lock UPDATE columns)
DO $$
BEGIN
    IF to_regclass('public.profiles') IS NOT NULL THEN
        DROP POLICY IF EXISTS "anon_insert_profiles" ON public.profiles;
        DROP POLICY IF EXISTS "anon_read_profiles_safe" ON public.profiles;
        DROP POLICY IF EXISTS "anon_read_profiles" ON public.profiles;

        DROP POLICY IF EXISTS "auth_read_own_profile" ON public.profiles;
        CREATE POLICY "auth_read_own_profile"
            ON public.profiles
            FOR SELECT
            TO authenticated
            USING (
                id = (SELECT auth.uid())
                OR public.is_platform_admin()
                OR EXISTS (
                    SELECT 1
                    FROM public.business_team_members btm
                    JOIN public.businesses b ON b.id = btm.business_id
                    WHERE btm.profile_id = profiles.id
                      AND b.claimed_by = (SELECT auth.uid())
                )
            );

        DROP POLICY IF EXISTS "auth_update_own_profile" ON public.profiles;
        CREATE POLICY "auth_update_own_profile"
            ON public.profiles
            FOR UPDATE
            TO authenticated
            USING (id = (SELECT auth.uid()))
            WITH CHECK (
                id = (SELECT auth.uid())
                AND NOT (role IS DISTINCT FROM (SELECT p.role FROM public.profiles p WHERE p.id = (SELECT auth.uid())))
                AND NOT (status IS DISTINCT FROM (SELECT p.status FROM public.profiles p WHERE p.id = (SELECT auth.uid())))
                AND NOT (gader_points IS DISTINCT FROM (SELECT p.gader_points FROM public.profiles p WHERE p.id = (SELECT auth.uid())))
                AND NOT (vip_tier IS DISTINCT FROM (SELECT p.vip_tier FROM public.profiles p WHERE p.id = (SELECT auth.uid())))
                AND NOT (coupon_difficulty_level IS DISTINCT FROM (SELECT p.coupon_difficulty_level FROM public.profiles p WHERE p.id = (SELECT auth.uid())))
            );
    END IF;
END $$;

-- 3. Lock down financial & claim self-escalation policies
DO $$
BEGIN
    -- subscriptions: merchants may ONLY self-activate zero-price freebie tiers or mark own sub Expired
    IF to_regclass('public.subscriptions') IS NOT NULL THEN
        DROP POLICY IF EXISTS "Merchants can insert their subscriptions" ON public.subscriptions;
        CREATE POLICY "Merchants can insert free tier subscriptions"
            ON public.subscriptions
            FOR INSERT
            TO authenticated
            WITH CHECK (
                profile_id = (SELECT auth.uid())
                AND (
                    lower(COALESCE(tier, '')) IN ('free', 'starter')
                    OR EXISTS (
                        SELECT 1 FROM public.subscription_tiers st
                        WHERE lower(st.name) = lower(subscriptions.tier)
                          AND COALESCE(st.price, 1) = 0
                          AND COALESCE(st.is_active, true) = true
                    )
                )
            );

        DROP POLICY IF EXISTS "Merchants can update their subscriptions" ON public.subscriptions;
        CREATE POLICY "Merchants can expire or switch to free subscription"
            ON public.subscriptions
            FOR UPDATE
            TO authenticated
            USING (profile_id = (SELECT auth.uid()))
            WITH CHECK (
                profile_id = (SELECT auth.uid())
                AND (
                    status = 'Expired'
                    OR lower(COALESCE(tier, '')) IN ('free', 'starter')
                    OR EXISTS (
                        SELECT 1 FROM public.subscription_tiers st
                        WHERE lower(st.name) = lower(subscriptions.tier)
                          AND COALESCE(st.price, 1) = 0
                          AND COALESCE(st.is_active, true) = true
                    )
                )
            );
    END IF;

    -- transactions: merchant inserts MUST start as status = 'pending'
    IF to_regclass('public.transactions') IS NOT NULL THEN
        DROP POLICY IF EXISTS "txn_insert_merchant" ON public.transactions;
        DROP POLICY IF EXISTS "txn_insert_own" ON public.transactions;
        CREATE POLICY "txn_insert_own_pending"
            ON public.transactions
            FOR INSERT
            TO authenticated
            WITH CHECK (
                owner_id = (SELECT auth.uid())
                AND COALESCE(status, 'pending') = 'pending'
            );
    END IF;

    -- business_claims: merchants may update their own pending/missing_docs claim (e.g. upload docs), NEVER self-approve
    IF to_regclass('public.business_claims') IS NOT NULL THEN
        DROP POLICY IF EXISTS "Users can update their own claims" ON public.business_claims;
        CREATE POLICY "Users can update own pending claims"
            ON public.business_claims
            FOR UPDATE
            TO authenticated
            USING (
                user_id = (SELECT auth.uid())
                AND status IN ('pending', 'missing_docs')
            )
            WITH CHECK (
                user_id = (SELECT auth.uid())
                AND status IN ('pending', 'missing_docs')
            );
    END IF;
END $$;

-- 4. Fix leaky public/service policies
DO $$
BEGIN
    IF to_regclass('public.payment_audit_log') IS NOT NULL THEN
        DROP POLICY IF EXISTS "Service role can insert audit entries" ON public.payment_audit_log;
        CREATE POLICY "Service role can insert audit entries"
            ON public.payment_audit_log
            FOR INSERT
            TO service_role
            WITH CHECK (true);
    END IF;

    IF to_regclass('public.platform_campaigns') IS NOT NULL THEN
        DROP POLICY IF EXISTS "Admins can manage platform campaigns" ON public.platform_campaigns;
        CREATE POLICY "Admins can manage platform campaigns"
            ON public.platform_campaigns
            FOR ALL
            TO authenticated
            USING (public.is_platform_admin())
            WITH CHECK (public.is_platform_admin());
    END IF;

    IF to_regclass('public.platform_coupon_pools') IS NOT NULL THEN
        DROP POLICY IF EXISTS "Admins can manage platform pools" ON public.platform_coupon_pools;
        CREATE POLICY "Admins can manage platform pools"
            ON public.platform_coupon_pools
            FOR ALL
            TO authenticated
            USING (public.is_platform_admin())
            WITH CHECK (public.is_platform_admin());
    END IF;

    -- Remove redundant qual=true public SELECT policies that bypassed status/is_active filters
    IF to_regclass('public.storefronts') IS NOT NULL THEN
        DROP POLICY IF EXISTS "sf_select_public" ON public.storefronts;
    END IF;

    IF to_regclass('public.trial_campaigns') IS NOT NULL THEN
        DROP POLICY IF EXISTS "tc_select_active" ON public.trial_campaigns;
    END IF;

    IF to_regclass('public.business_ribbons') IS NOT NULL THEN
        DROP POLICY IF EXISTS "ribbon_select_public" ON public.business_ribbons;
    END IF;

    -- Remove direct public insert policies superseded by SECURITY DEFINER RPC / rate-limited API
    IF to_regclass('public.anon_vote_log') IS NOT NULL THEN
        DROP POLICY IF EXISTS "avl_anon_insert" ON public.anon_vote_log;
    END IF;

    IF to_regclass('public.catalog_reactions') IS NOT NULL THEN
        DROP POLICY IF EXISTS "Allow public insert reactions" ON public.catalog_reactions;
    END IF;
END $$;

-- 5. Revoke ALL anon privileges on every sensitive/internal/PII table & view (defense-in-depth)
DO $$
DECLARE
    tbl TEXT;
    sensitive_tables TEXT[] := ARRAY[
        'profiles',
        'public_profiles',
        'verified_users',
        'otp_verifications',
        'otp_rate_limits',
        'transactions',
        'subscriptions',
        'merchant_addons',
        'active_merchant_addons',
        'payment_audit_log',
        'business_claims',
        'business_reports',
        'disputes',
        'business_team_members',
        'business_interactions',
        'admin_audit_log',
        'content_filter_words',
        'erp_sync_queue',
        'ip_salt_rotation',
        'user_coupons',
        'coupon_audit_log',
        'coupon_redemptions',
        'voucher_codes',
        'platform_coupon_pools',
        'notifications',
        'resolution_threads',
        'resolution_messages',
        'anon_fingerprints',
        'anon_vote_log',
        'anonymous_votes',
        'trial_campaign_redemptions',
        'catalog_reactions'
    ];
BEGIN
    FOREACH tbl IN ARRAY sensitive_tables LOOP
        IF to_regclass(format('public.%I', tbl)) IS NOT NULL THEN
            EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon', tbl);
        END IF;
    END LOOP;
END $$;

-- 6. Least-privilege anon grants on public-facing tables
DO $$
DECLARE
    tbl TEXT;
    public_readonly_tables TEXT[] := ARRAY[
        'businesses',
        'storefronts',
        'logs',
        'catalog_items',
        'feature_allocations',
        'platform_config',
        'subscription_tiers',
        'merchant_coupons',
        'business_ribbons',
        'trial_campaigns',
        'platform_campaigns',
        'campaigns',
        'interactions'
    ];
BEGIN
    FOREACH tbl IN ARRAY public_readonly_tables LOOP
        IF to_regclass(format('public.%I', tbl)) IS NOT NULL THEN
            EXECUTE format('REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.%I FROM anon', tbl);
            EXECUTE format('GRANT SELECT ON TABLE public.%I TO anon', tbl);
        END IF;
    END LOOP;

    -- pre_registrations: anonymous merchants may submit interest (INSERT only), never SELECT/dump rows!
    IF to_regclass('public.pre_registrations') IS NOT NULL THEN
        REVOKE ALL ON TABLE public.pre_registrations FROM anon;
        GRANT INSERT ON TABLE public.pre_registrations TO anon;
    END IF;

    -- log_votes: anonymous visitors may read helpful counts and cast helpful/unhelpful votes (no UPDATE/DELETE)
    IF to_regclass('public.log_votes') IS NOT NULL THEN
        REVOKE UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.log_votes FROM anon;
        GRANT SELECT, INSERT ON TABLE public.log_votes TO anon;
    END IF;
END $$;

-- 7. Revoke legacy admin_merge_businesses from anon if still present
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM pg_proc
        WHERE proname = 'admin_merge_businesses'
          AND pronamespace = 'public'::regnamespace
    ) THEN
        REVOKE ALL ON FUNCTION public.admin_merge_businesses(UUID, UUID) FROM PUBLIC, anon;
    END IF;
END $$;

-- 8. Single-lookup non-PII Digital Gader Card preview RPC
CREATE OR REPLACE FUNCTION public.get_public_gader_card(p_lookup TEXT)
RETURNS TABLE (
    id UUID,
    user_id TEXT,
    full_name TEXT,
    avatar_url TEXT,
    gader_points INTEGER,
    vip_tier TEXT,
    status TEXT,
    created_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_clean TEXT := trim(COALESCE(p_lookup, ''));
BEGIN
    IF v_clean = '' OR length(v_clean) > 64 THEN
        RETURN;
    END IF;

    IF v_clean ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
        RETURN QUERY
        SELECT p.id, p.user_id, p.full_name, p.avatar_url, p.gader_points, p.vip_tier, p.status, p.created_at
        FROM public.profiles p
        WHERE p.id = v_clean::UUID
        LIMIT 1;
    ELSE
        RETURN QUERY
        SELECT p.id, p.user_id, p.full_name, p.avatar_url, p.gader_points, p.vip_tier, p.status, p.created_at
        FROM public.profiles p
        WHERE p.user_id = v_clean
        LIMIT 1;
    END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.get_public_gader_card(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_gader_card(TEXT) TO anon, authenticated, service_role;

-- 9. Single-lookup Team Member invite RPC (authenticated business owners only, exact email match)
CREATE OR REPLACE FUNCTION public.find_team_member_by_email(p_email TEXT)
RETURNS TABLE (
    id UUID,
    full_name TEXT,
    email TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller UUID := auth.uid();
    v_clean TEXT := lower(trim(COALESCE(p_email, '')));
BEGIN
    IF v_caller IS NULL OR v_clean = '' OR position('@' IN v_clean) = 0 THEN
        RETURN;
    END IF;

    -- Caller must own at least one business or be a platform admin
    IF NOT public.is_platform_admin() AND NOT EXISTS (
        SELECT 1 FROM public.businesses b WHERE b.claimed_by = v_caller
    ) THEN
        RETURN;
    END IF;

    RETURN QUERY
    SELECT p.id, p.full_name, p.email
    FROM public.profiles p
    WHERE lower(p.email) = v_clean
    LIMIT 1;
END;
$$;

REVOKE ALL ON FUNCTION public.find_team_member_by_email(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.find_team_member_by_email(TEXT) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
