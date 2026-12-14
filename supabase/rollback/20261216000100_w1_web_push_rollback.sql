-- ============================================================================
-- Rollback for 20261216000100_w1_web_push.sql
-- Note: to pause push sending immediately without dropping schema, simply
-- delete the Vault secret `push_dispatch_secret`.
-- ============================================================================

BEGIN;

DROP TRIGGER IF EXISTS notifications_push ON public.notifications;
DROP FUNCTION IF EXISTS public._push_on_notification();
DROP FUNCTION IF EXISTS public.save_push_subscription(text, text, text, text, text);

ALTER TABLE public.notifications DROP COLUMN IF EXISTS pushed_at;
DROP TABLE IF EXISTS public.push_preferences;
DROP TABLE IF EXISTS public.push_subscriptions;

DELETE FROM supabase_migrations.schema_migrations
WHERE version = '20261216000100';

COMMIT;
