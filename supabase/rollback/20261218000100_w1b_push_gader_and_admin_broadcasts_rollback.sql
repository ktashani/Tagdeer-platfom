-- ============================================================================
-- Rollback for 20261218000100_w1b_push_gader_and_admin_broadcasts.sql
-- ============================================================================

BEGIN;

DROP TRIGGER IF EXISTS trg_push_sub_gader_sync ON public.push_subscriptions;
DROP TRIGGER IF EXISTS trg_push_pref_gader_sync ON public.push_preferences;
DROP FUNCTION IF EXISTS public._sync_push_sub_gader();
DROP FUNCTION IF EXISTS public._sync_push_pref_gader();
DROP FUNCTION IF EXISTS public._reconcile_push_gader(uuid);

DROP TABLE IF EXISTS public.admin_broadcasts;

DELETE FROM public.platform_config WHERE key = 'push_optin_gader_bonus';

DELETE FROM supabase_migrations.schema_migrations
WHERE version = '20261218000100';

COMMIT;
