-- ============================================================================
-- Migration: 20261216000100_w1_web_push.sql
-- W1: Installable PWA + Web Push notifications from the existing notifications table.
--
-- Adds:
--   1. public.push_subscriptions  (per-device Web Push endpoints, RLS own-only)
--   2. public.push_preferences    (per-profile mute & master toggle, RLS own-only)
--   3. public.notifications.pushed_at (idempotency & audit timestamp)
--   4. public.save_push_subscription(...) RPC (moves a shared phone's endpoint safely)
--   5. pg_net extension (guarded) + AFTER INSERT trigger notifications_push ->
--      calls /functions/v1/push-dispatch using Vault secrets (project_url, push_dispatch_secret).
--      Skips cleanly when Vault or pg_net is not configured.
-- ============================================================================

-- 1. Devices that have turned Web Push notifications on
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    profile_id    uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    app           text NOT NULL CHECK (app IN ('public', 'merchant', 'admin')),
    endpoint      text NOT NULL UNIQUE,
    p256dh        text NOT NULL,
    auth          text NOT NULL,
    user_agent    text,
    created_at    timestamptz NOT NULL DEFAULT now(),
    last_sent_at  timestamptz,
    failure_count int NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS push_subscriptions_profile_app_idx
    ON public.push_subscriptions (profile_id, app);

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS push_sub_select_own ON public.push_subscriptions;
CREATE POLICY push_sub_select_own
    ON public.push_subscriptions
    FOR SELECT
    TO authenticated
    USING (profile_id = auth.uid());

DROP POLICY IF EXISTS push_sub_insert_own ON public.push_subscriptions;
CREATE POLICY push_sub_insert_own
    ON public.push_subscriptions
    FOR INSERT
    TO authenticated
    WITH CHECK (profile_id = auth.uid() AND app <> 'admin');

DROP POLICY IF EXISTS push_sub_delete_own ON public.push_subscriptions;
CREATE POLICY push_sub_delete_own
    ON public.push_subscriptions
    FOR DELETE
    TO authenticated
    USING (profile_id = auth.uid());

REVOKE ALL ON public.push_subscriptions FROM PUBLIC, anon;
GRANT SELECT, INSERT, DELETE ON public.push_subscriptions TO authenticated;
GRANT ALL ON public.push_subscriptions TO service_role;

-- 2. Per-person notification preferences (absent row = enabled, nothing muted)
CREATE TABLE IF NOT EXISTS public.push_preferences (
    profile_id   uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
    enabled      boolean NOT NULL DEFAULT true,
    muted_types  text[]  NOT NULL DEFAULT '{}',
    updated_at   timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.push_preferences ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS push_pref_own ON public.push_preferences;
CREATE POLICY push_pref_own
    ON public.push_preferences
    FOR ALL
    TO authenticated
    USING (profile_id = auth.uid())
    WITH CHECK (profile_id = auth.uid());

REVOKE ALL ON public.push_preferences FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.push_preferences TO authenticated;
GRANT ALL ON public.push_preferences TO service_role;

-- 3. Record when push-dispatch processed a notification row
ALTER TABLE public.notifications
    ADD COLUMN IF NOT EXISTS pushed_at timestamptz;

-- 4. Upsert RPC for saving/reassigning a device subscription
CREATE OR REPLACE FUNCTION public.save_push_subscription(
    p_endpoint   text,
    p_p256dh     text,
    p_auth       text,
    p_app        text,
    p_user_agent text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_uid      uuid := auth.uid();
    v_endpoint text := NULLIF(TRIM(COALESCE(p_endpoint, '')), '');
    v_p256dh   text := NULLIF(TRIM(COALESCE(p_p256dh, '')), '');
    v_auth     text := NULLIF(TRIM(COALESCE(p_auth, '')), '');
    v_ua       text := LEFT(NULLIF(TRIM(COALESCE(p_user_agent, '')), ''), 500);
    v_id       uuid;
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;

    IF p_app IS NULL OR p_app NOT IN ('public', 'merchant') THEN
        RAISE EXCEPTION 'Unsupported push app: %', COALESCE(p_app, '<null>');
    END IF;

    IF v_endpoint IS NULL OR v_endpoint NOT LIKE 'https://%' OR length(v_endpoint) > 2048 THEN
        RAISE EXCEPTION 'Invalid push endpoint';
    END IF;

    IF v_p256dh IS NULL OR length(v_p256dh) > 512 OR v_auth IS NULL OR length(v_auth) > 256 THEN
        RAISE EXCEPTION 'Invalid push encryption keys';
    END IF;

    INSERT INTO public.push_subscriptions (
        profile_id, app, endpoint, p256dh, auth, user_agent, failure_count
    )
    VALUES (
        v_uid, p_app, v_endpoint, v_p256dh, v_auth, v_ua, 0
    )
    ON CONFLICT (endpoint) DO UPDATE
    SET profile_id    = EXCLUDED.profile_id,
        app           = EXCLUDED.app,
        p256dh        = EXCLUDED.p256dh,
        auth          = EXCLUDED.auth,
        user_agent    = EXCLUDED.user_agent,
        failure_count = 0
    RETURNING id INTO v_id;

    RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public.save_push_subscription(text, text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_push_subscription(text, text, text, text, text) TO authenticated;

-- 5. Enable pg_net where available (skips gracefully in bare local test containers)
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_net') THEN
        IF NOT EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'pg_net') THEN
            RAISE NOTICE 'pg_net is not available here; push dispatch trigger will no-op until enabled.';
            RETURN;
        END IF;
        BEGIN
            CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;
        EXCEPTION WHEN others THEN
            BEGIN
                CREATE EXTENSION IF NOT EXISTS pg_net;
            EXCEPTION WHEN others THEN
                RAISE NOTICE 'pg_net could not be enabled (%); push dispatch trigger will no-op until enabled.', SQLERRM;
            END;
        END;
    END IF;
END $$;

-- 6. AFTER INSERT trigger on public.notifications -> async HTTP call to push-dispatch
CREATE OR REPLACE FUNCTION public._push_on_notification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_url    text;
    v_secret text;
BEGIN
    IF NEW.pushed_at IS NOT NULL THEN
        RETURN NEW;
    END IF;

    IF to_regclass('vault.decrypted_secrets') IS NULL
       OR NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_net') THEN
        RETURN NEW;
    END IF;

    SELECT decrypted_secret INTO v_url
      FROM vault.decrypted_secrets
     WHERE name = 'project_url'
     LIMIT 1;

    SELECT decrypted_secret INTO v_secret
      FROM vault.decrypted_secrets
     WHERE name = 'push_dispatch_secret'
     LIMIT 1;

    IF NULLIF(TRIM(COALESCE(v_url, '')), '') IS NULL
       OR NULLIF(TRIM(COALESCE(v_secret, '')), '') IS NULL THEN
        RETURN NEW;
    END IF;

    PERFORM net.http_post(
        url     := rtrim(v_url, '/') || '/functions/v1/push-dispatch',
        headers := jsonb_build_object(
            'Content-Type',  'application/json',
            'Authorization', 'Bearer ' || v_secret
        ),
        body    := jsonb_build_object('notification_id', NEW.id)
    );

    RETURN NEW;
EXCEPTION WHEN OTHERS THEN
    -- Never fail or block a notification insert if Vault or pg_net errors.
    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public._push_on_notification() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS notifications_push ON public.notifications;
CREATE TRIGGER notifications_push
    AFTER INSERT ON public.notifications
    FOR EACH ROW
    EXECUTE FUNCTION public._push_on_notification();
