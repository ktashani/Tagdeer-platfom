-- Read-only verification AFTER applying the loyalty release (P0 + P1) on staging/production:
--   psql "$DATABASE_URL" -f supabase/tests/staging/postdeploy_check.sql
-- Every row must be OK.

WITH checks(check_name, ok) AS (
    VALUES
    ('gader_pass_tokens table + RLS on',
        COALESCE((SELECT relrowsecurity FROM pg_class WHERE oid = to_regclass('public.gader_pass_tokens')), false)),
    ('users cannot read pass tokens',
        to_regclass('public.gader_pass_tokens') IS NOT NULL AND NOT has_table_privilege('authenticated', 'public.gader_pass_tokens', 'SELECT')),
    ('issue_gader_pass_token: authenticated yes, anon no',
        has_function_privilege('authenticated', 'public.issue_gader_pass_token(text)', 'EXECUTE')
        AND NOT has_function_privilege('anon', 'public.issue_gader_pass_token(text)', 'EXECUTE')),
    ('scan_gader_pass: authenticated yes, anon no',
        has_function_privilege('authenticated', 'public.scan_gader_pass(text,uuid)', 'EXECUTE')
        AND NOT has_function_privilege('anon', 'public.scan_gader_pass(text,uuid)', 'EXECUTE')),
    ('internal helpers not callable by users',
        NOT has_function_privilege('authenticated', 'public._record_walk_in_scan(uuid,uuid,uuid,uuid,text,text)', 'EXECUTE')
        AND NOT has_function_privilege('authenticated', 'public._issue_coupon_from_campaign(uuid,uuid,text,text,uuid,integer,numeric)', 'EXECUTE')
        AND NOT has_function_privilege('authenticated', 'public.notify_expiring_coupons()', 'EXECUTE')),
    ('campaign limits not callable anonymously',
        CASE
            WHEN to_regprocedure('public.enforce_subscription_campaign_limits(uuid,integer,text,text,text)') IS NOT NULL
                THEN NOT has_function_privilege('anon', 'public.enforce_subscription_campaign_limits(uuid,integer,text,text,text)', 'EXECUTE')
            ELSE NOT has_function_privilege('anon', 'public.enforce_subscription_campaign_limits(uuid,integer,text,text)', 'EXECUTE')
        END),
    ('award_scan_points has a single overload',
        (SELECT count(*) FROM pg_proc WHERE proname = 'award_scan_points' AND pronamespace = 'public'::regnamespace) = 1),
    ('self-insert policy on business_interactions removed',
        NOT EXISTS (SELECT 1 FROM pg_policy WHERE polrelid = 'public.business_interactions'::regclass AND polname = 'Users can log interactions')),
    ('users cannot insert visits',
        NOT has_table_privilege('authenticated', 'public.business_interactions', 'INSERT')),
    ('validity_days default 14, check 3-90',
        (SELECT column_default = '14' FROM information_schema.columns WHERE table_schema='public' AND table_name='merchant_coupons' AND column_name='validity_days')
        AND EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'merchant_coupons_validity_days_check')),
    ('status check allows archived',
        (SELECT pg_get_constraintdef(oid) LIKE '%archived%' FROM pg_constraint WHERE conname = 'merchant_coupons_status_check')),
    ('delete guard trigger present',
        EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_protect_issued_campaign_delete')),
    ('one-apology-per-complaint index present',
        to_regclass('public.user_coupons_one_apology_per_thread') IS NOT NULL),
    ('redemption lookup index present',
        to_regclass('public.idx_user_coupons_serial_upper') IS NOT NULL),
    ('coupon_expiring notification type allowed',
        (SELECT pg_get_constraintdef(oid) LIKE '%coupon_expiring%' FROM pg_constraint WHERE conname = 'notifications_type_check')),
    ('profile guard blocks phone_verified',
        (SELECT prosrc LIKE '%phone_verified%' FROM pg_proc WHERE proname = 'protect_profile_sensitive_columns')),
    ('no campaign without validity_days',
        NOT EXISTS (SELECT 1 FROM public.merchant_coupons WHERE validity_days IS NULL)),
    ('baseline: member numbers unique',
        to_regclass('public.profiles_user_id_key') IS NOT NULL),
    ('baseline: subscription_tiers.name unique',
        to_regclass('public.subscription_tiers_name_key') IS NOT NULL),
    ('advisor: search_path pinned on guard functions',
        (SELECT bool_and(COALESCE(proconfig @> ARRAY['search_path=public'], false)) FROM pg_proc
         WHERE pronamespace = 'public'::regnamespace
           AND proname IN ('protect_profile_sensitive_columns', 'prevent_admin_role_demotion', '_campaign_channel_limit'))),
    ('advisor: trigger functions not callable over the API',
        NOT has_function_privilege('anon', 'public.enforce_merchant_coupon_tier_rules()', 'EXECUTE')
        AND NOT has_function_privilege('authenticated', 'public.enforce_merchant_coupon_tier_rules()', 'EXECUTE')),
    ('P1: programs have channel + mechanic',
        EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='merchant_coupons' AND column_name='channel')
        AND NOT EXISTS (SELECT 1 FROM public.merchant_coupons WHERE channel IS NULL)),
    ('P1: no imported codes left in the public column',
        NOT EXISTS (SELECT 1 FROM public.merchant_coupons WHERE imported_codes IS DISTINCT FROM '[]'::jsonb)),
    ('P1: code inventory + redemption events locked down',
        COALESCE((SELECT relrowsecurity FROM pg_class WHERE oid = to_regclass('public.code_inventory')), false)
        AND COALESCE((SELECT relrowsecurity FROM pg_class WHERE oid = to_regclass('public.redemption_events')), false)
        AND NOT has_table_privilege('authenticated', 'public.code_inventory', 'INSERT')
        AND NOT has_table_privilege('authenticated', 'public.redemption_events', 'INSERT')),
    ('P1: every redeemed coupon has a redemption event',
        to_regclass('public.redemption_events') IS NOT NULL
        AND NOT EXISTS (SELECT 1 FROM public.user_coupons uc WHERE uc.status = 'REDEEMED'
                        AND NOT EXISTS (SELECT 1 FROM public.redemption_events re WHERE re.entitlement_id = uc.id))),
    ('every sign-up gets a profile (trigger present, no account without one)',
        EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'auth.users'::regclass AND tgname = 'on_auth_user_created' AND NOT tgisinternal)
        AND NOT EXISTS (SELECT 1 FROM auth.users u WHERE NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = u.id))),
    ('P1: read-model views present',
        to_regclass('public.loyalty_programs') IS NOT NULL AND to_regclass('public.entitlements') IS NOT NULL
        AND to_regclass('public.visit_events') IS NOT NULL),
    ('P3a: one Gader Index trigger on logs (weighted, flagged and weight-0 excluded)',
        (SELECT count(*) FROM pg_trigger WHERE tgrelid = 'public.logs'::regclass
           AND tgname IN ('trg_update_business_score', 'trg_recalculate_scores')) = 1
        AND to_regprocedure('public.refresh_business_gader_index(uuid)') IS NOT NULL),
    ('P3a: suspended accounts cannot give a Tagdeer',
        EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.logs'::regclass
                  AND tgname = 'trg_block_votes_from_banned_accounts' AND NOT tgisinternal)),
    ('P3a: vote audit tables locked down',
        COALESCE((SELECT relrowsecurity FROM pg_class WHERE oid = to_regclass('public.vote_audit_cases')), false)
        AND COALESCE((SELECT relrowsecurity FROM pg_class WHERE oid = to_regclass('public.vote_audit_signals')), false)
        AND COALESCE((SELECT relrowsecurity FROM pg_class WHERE oid = to_regclass('public.vote_audit_actions')), false)
        AND NOT has_table_privilege('authenticated', 'public.vote_audit_cases', 'UPDATE')
        AND NOT has_table_privilege('authenticated', 'public.vote_audit_actions', 'INSERT')
        AND NOT has_function_privilege('anon', 'public.run_vote_audit(integer)', 'EXECUTE')),
    ('P3a: nightly vote audit scheduled',
        NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron')
        OR EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'run_vote_audit')),
    ('P3b: auto-confirm and Gader clawback present, helpers not callable by users',
        to_regprocedure('public._confirm_vote_fraud(uuid,uuid,text,boolean)') IS NOT NULL
        AND to_regprocedure('public._vote_fraud_gader_earned(uuid)') IS NOT NULL
        AND NOT has_function_privilege('authenticated', 'public._confirm_vote_fraud(uuid,uuid,text,boolean)', 'EXECUTE')
        AND NOT has_function_privilege('authenticated', 'public._vote_fraud_gader_earned(uuid)', 'EXECUTE')
        AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public'
                      AND table_name = 'vote_audit_cases' AND column_name = 'decided_automatically')),
    ('P3b: auto-confirm switch present',
        EXISTS (SELECT 1 FROM public.platform_config WHERE key = 'vote_audit_auto_confirm')),
    ('W1: push tables present with RLS enabled and anon locked out',
        COALESCE((SELECT relrowsecurity FROM pg_class WHERE oid = to_regclass('public.push_subscriptions')), false)
        AND COALESCE((SELECT relrowsecurity FROM pg_class WHERE oid = to_regclass('public.push_preferences')), false)
        AND NOT has_table_privilege('anon', 'public.push_subscriptions', 'SELECT')
        AND NOT has_table_privilege('anon', 'public.push_preferences', 'SELECT')),
    ('W1: notifications.pushed_at + trigger + locked-down functions',
        EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public'
                      AND table_name = 'notifications' AND column_name = 'pushed_at')
        AND EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.notifications'::regclass
                      AND tgname = 'notifications_push' AND NOT tgisinternal)
        AND has_function_privilege('authenticated', 'public.save_push_subscription(text,text,text,text,text)', 'EXECUTE')
        AND NOT has_function_privilege('anon', 'public.save_push_subscription(text,text,text,text,text)', 'EXECUTE')
        AND NOT has_function_privilege('authenticated', 'public._push_on_notification()', 'EXECUTE')
        AND NOT has_function_privilege('anon', 'public._push_on_notification()', 'EXECUTE')
        AND (SELECT bool_and(COALESCE(proconfig @> ARRAY['search_path=public'], false)) FROM pg_proc
             WHERE pronamespace = 'public'::regnamespace
               AND proname IN ('save_push_subscription', '_push_on_notification'))),
    ('W1b: push opt-in Gader column, config, guard, and triggers present',
        EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public'
                      AND table_name = 'profiles' AND column_name = 'push_gader_awarded_amount')
        AND EXISTS (SELECT 1 FROM public.platform_config WHERE key = 'push_optin_gader_bonus')
        AND (SELECT prosrc LIKE '%push_gader_awarded_amount%' FROM pg_proc WHERE proname = 'protect_profile_sensitive_columns')
        AND EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.push_subscriptions'::regclass
                      AND tgname = 'trg_push_sub_gader_sync' AND NOT tgisinternal)
        AND EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.push_preferences'::regclass
                      AND tgname = 'trg_push_pref_gader_sync' AND NOT tgisinternal)
        AND NOT has_function_privilege('authenticated', 'public._reconcile_push_gader(uuid)', 'EXECUTE')
        AND NOT has_function_privilege('anon', 'public._reconcile_push_gader(uuid)', 'EXECUTE')),
    ('W1b: admin_broadcasts table + RLS on + anon/authenticated locked out',
        COALESCE((SELECT relrowsecurity FROM pg_class WHERE oid = to_regclass('public.admin_broadcasts')), false)
        AND NOT has_table_privilege('anon', 'public.admin_broadcasts', 'SELECT')
        AND NOT has_table_privilege('authenticated', 'public.admin_broadcasts', 'SELECT')),
    ('G1: Gader ledger present, append-only, RLS on, trigger on profiles, config keys',
        COALESCE((SELECT relrowsecurity FROM pg_class WHERE oid = to_regclass('public.gader_ledger')), false)
        AND NOT has_table_privilege('anon', 'public.gader_ledger', 'SELECT')
        AND NOT has_table_privilege('authenticated', 'public.gader_ledger', 'INSERT')
        AND EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.gader_ledger'::regclass
                      AND tgname = 'trg_gader_ledger_append_only' AND NOT tgisinternal)
        AND EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.profiles'::regclass
                      AND tgname = 'zz_gader_ledger' AND NOT tgisinternal)
        AND (SELECT count(*) = 3 FROM public.platform_config
             WHERE key IN ('gader_daily_earn_cap', 'gader_weekly_earn_cap', 'gader_earning_paused'))),
    ('G1: every Gader balance equals its ledger sum',
        to_regprocedure('public.gader_ledger_mismatches()') IS NOT NULL
        AND NOT EXISTS (SELECT 1 FROM public.gader_ledger_mismatches()))
)
SELECT check_name, CASE WHEN ok THEN 'OK' ELSE 'FAIL' END AS status
FROM checks
ORDER BY ok, check_name;

SELECT 'pg_cron reminder job' AS item,
       CASE WHEN NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN 'pg_cron not installed: deploy coupon-expiry-cron edge function and schedule it'
            ELSE 'pg_cron installed: check cron.job for notify_expiring_coupons' END AS status
UNION ALL
SELECT 'W1 push dispatch readiness' AS item,
       CASE
           WHEN NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_net') THEN 'pg_net not enabled yet (push trigger no-ops)'
           WHEN to_regclass('vault.decrypted_secrets') IS NULL THEN 'vault not installed (push trigger no-ops)'
           WHEN NOT EXISTS (SELECT 1 FROM vault.decrypted_secrets WHERE name = 'project_url')
                OR NOT EXISTS (SELECT 1 FROM vault.decrypted_secrets WHERE name = 'push_dispatch_secret')
                THEN 'pg_net enabled; Vault secrets project_url / push_dispatch_secret not set yet'
           ELSE 'READY: pg_net + Vault secrets set (verify push-dispatch edge function deployed)'
       END AS status;
