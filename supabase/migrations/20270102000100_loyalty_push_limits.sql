-- ==============================================================================
-- Migration: 20270102000100_loyalty_push_limits.sql
-- L1f (loyalty phase 1): at most one loyalty push a day, none at night.
--
-- The in-app notification is always saved at once; only the phone push is
-- limited. Rules (admin setting platform_config.loyalty_push_rules):
--   daily_limit  pushes per member per Libya day (default 1, 0 to 5)
--   quiet_from   Libya hour when quiet time starts (default 22)
--   quiet_to     Libya hour when it ends (default 9)
--
-- Limited ("system") loyalty pushes: pool coupons, recognition coupons,
-- coupon expiry reminders, and the phase 2 types stamp_card_complete,
-- tier_up, mission_done, loyalty_offer. A push that follows something the
-- member just did at a counter (metadata source VIP_SCAN or DIRECT, or
-- at_counter = true) is a receipt: it is never held and never counted.
--
-- At night a limited push is held until quiet_to, then released by a pg_cron
-- job if the member hasn't read it and has no loyalty push yet that day.
-- Over the daily limit the push is skipped (push_skipped = 'daily_limit').
--
-- Idempotent. No data is changed except new columns and one settings row.
-- ==============================================================================

-- 1. Columns --------------------------------------------------------------------
ALTER TABLE public.notifications
    ADD COLUMN IF NOT EXISTS push_hold_until timestamptz,
    ADD COLUMN IF NOT EXISTS push_skipped text,
    ADD COLUMN IF NOT EXISTS loyalty_push_at timestamptz;

COMMENT ON COLUMN public.notifications.push_hold_until IS 'L1f: loyalty push held for quiet hours until this time.';
COMMENT ON COLUMN public.notifications.push_skipped IS 'L1f: why no push was sent (daily_limit, read).';
COMMENT ON COLUMN public.notifications.loyalty_push_at IS 'L1f: when this limited loyalty push was let through; counts toward the daily limit.';

CREATE INDEX IF NOT EXISTS notifications_loyalty_push_at_idx
    ON public.notifications (profile_id, loyalty_push_at)
    WHERE loyalty_push_at IS NOT NULL;

CREATE INDEX IF NOT EXISTS notifications_push_hold_idx
    ON public.notifications (push_hold_until)
    WHERE push_hold_until IS NOT NULL AND pushed_at IS NULL;

-- 2. Setting --------------------------------------------------------------------
INSERT INTO public.platform_config (key, value)
VALUES ('loyalty_push_rules', '{"daily_limit": 1, "quiet_from": 22, "quiet_to": 9}'::jsonb)
ON CONFLICT (key) DO NOTHING;

CREATE OR REPLACE FUNCTION public._loyalty_push_rules()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v jsonb;
    v_limit int := 1;
    v_from int := 22;
    v_to int := 9;
BEGIN
    SELECT value INTO v FROM public.platform_config WHERE key = 'loyalty_push_rules';
    IF jsonb_typeof(v) = 'object' THEN
        BEGIN v_limit := LEAST(5, GREATEST(0, (v->>'daily_limit')::int)); EXCEPTION WHEN others THEN v_limit := 1; END;
        BEGIN v_from := (v->>'quiet_from')::int; EXCEPTION WHEN others THEN v_from := 22; END;
        BEGIN v_to := (v->>'quiet_to')::int; EXCEPTION WHEN others THEN v_to := 9; END;
    END IF;
    IF v_limit IS NULL THEN v_limit := 1; END IF;
    IF v_from IS NULL OR v_from NOT BETWEEN 0 AND 23 THEN v_from := 22; END IF;
    IF v_to IS NULL OR v_to NOT BETWEEN 0 AND 23 THEN v_to := 9; END IF;
    RETURN jsonb_build_object('daily_limit', v_limit, 'quiet_from', v_from, 'quiet_to', v_to);
END;
$$;

REVOKE ALL ON FUNCTION public._loyalty_push_rules() FROM PUBLIC, anon, authenticated;

-- 3. Helpers --------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._is_limited_loyalty_push(p_type text, p_metadata jsonb)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
    SELECT CASE
        WHEN COALESCE(p_metadata->>'at_counter', '') = 'true' THEN false
        WHEN p_type = 'coupon_granted' THEN COALESCE(p_metadata->>'source', '') IN ('POOL', 'grant_recognition')
        WHEN p_type IN ('coupon_expiring', 'stamp_card_complete', 'tier_up', 'mission_done', 'loyalty_offer') THEN
            COALESCE(p_metadata->>'source', '') NOT IN ('VIP_SCAN', 'DIRECT')
        ELSE false
    END;
$$;

REVOKE ALL ON FUNCTION public._is_limited_loyalty_push(text, jsonb) FROM PUBLIC, anon, authenticated;

-- When quiet time ends, or NULL when p_at is outside quiet time.
CREATE OR REPLACE FUNCTION public._loyalty_quiet_until(p_at timestamptz, p_rules jsonb)
RETURNS timestamptz
LANGUAGE plpgsql
STABLE
SET search_path = public
AS $$
DECLARE
    v_local timestamp := p_at AT TIME ZONE 'Africa/Tripoli';
    v_hour int := EXTRACT(HOUR FROM v_local)::int;
    v_from int := (p_rules->>'quiet_from')::int;
    v_to int := (p_rules->>'quiet_to')::int;
    v_quiet boolean;
    v_end timestamp;
BEGIN
    IF v_from = v_to THEN
        RETURN NULL;
    END IF;
    v_quiet := CASE WHEN v_from < v_to THEN v_hour >= v_from AND v_hour < v_to
                    ELSE v_hour >= v_from OR v_hour < v_to END;
    IF NOT v_quiet THEN
        RETURN NULL;
    END IF;
    v_end := date_trunc('day', v_local) + make_interval(hours => v_to);
    IF v_end <= v_local THEN
        v_end := v_end + interval '1 day';
    END IF;
    RETURN v_end AT TIME ZONE 'Africa/Tripoli';
END;
$$;

REVOKE ALL ON FUNCTION public._loyalty_quiet_until(timestamptz, jsonb) FROM PUBLIC, anon, authenticated;

-- Limited loyalty pushes already let through for this member on p_at's Libya day.
CREATE OR REPLACE FUNCTION public._loyalty_pushes_on_day(p_profile_id uuid, p_at timestamptz)
RETURNS integer
LANGUAGE sql
VOLATILE -- must see rows the same statement just inserted (multi-row reminders)
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT COUNT(*)::int
      FROM public.notifications
     WHERE profile_id = p_profile_id
       AND loyalty_push_at IS NOT NULL
       AND (loyalty_push_at AT TIME ZONE 'Africa/Tripoli')::date = (p_at AT TIME ZONE 'Africa/Tripoli')::date;
$$;

REVOKE ALL ON FUNCTION public._loyalty_pushes_on_day(uuid, timestamptz) FROM PUBLIC, anon, authenticated;

-- 4. Gate on insert ---------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._loyalty_push_gate()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_rules jsonb;
    v_hold timestamptz;
BEGIN
    IF NEW.pushed_at IS NOT NULL OR NOT public._is_limited_loyalty_push(NEW.type, NEW.metadata) THEN
        RETURN NEW;
    END IF;

    v_rules := public._loyalty_push_rules();
    v_hold := public._loyalty_quiet_until(now(), v_rules);

    IF v_hold IS NOT NULL THEN
        NEW.push_hold_until := v_hold;
    ELSIF public._loyalty_pushes_on_day(NEW.profile_id, now()) >= (v_rules->>'daily_limit')::int THEN
        NEW.pushed_at := now();
        NEW.push_skipped := 'daily_limit';
    ELSE
        NEW.loyalty_push_at := now();
    END IF;
    RETURN NEW;
EXCEPTION WHEN OTHERS THEN
    -- Never block a notification because of the push limits.
    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public._loyalty_push_gate() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS notifications_loyalty_push_gate ON public.notifications;
CREATE TRIGGER notifications_loyalty_push_gate
    BEFORE INSERT ON public.notifications
    FOR EACH ROW
    EXECUTE FUNCTION public._loyalty_push_gate();

-- 5. Dispatch (same call as W1), skipping held pushes ------------------------------
CREATE OR REPLACE FUNCTION public._dispatch_push(p_notification_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_url    text;
    v_secret text;
BEGIN
    IF to_regclass('vault.decrypted_secrets') IS NULL
       OR NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_net') THEN
        RETURN;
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
        RETURN;
    END IF;

    EXECUTE 'SELECT net.http_post(url := $1, headers := $2, body := $3)'
       USING rtrim(v_url, '/') || '/functions/v1/push-dispatch',
             jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_secret),
             jsonb_build_object('notification_id', p_notification_id);
EXCEPTION WHEN OTHERS THEN
    RETURN;
END;
$$;

REVOKE ALL ON FUNCTION public._dispatch_push(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public._push_on_notification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF NEW.pushed_at IS NOT NULL THEN
        RETURN NEW;
    END IF;
    -- L1f: a loyalty push held for quiet hours goes out later.
    IF NEW.push_hold_until IS NOT NULL AND NEW.push_hold_until > now() THEN
        RETURN NEW;
    END IF;
    PERFORM public._dispatch_push(NEW.id);
    RETURN NEW;
EXCEPTION WHEN OTHERS THEN
    -- Never fail or block a notification insert if Vault or pg_net errors.
    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public._push_on_notification() FROM PUBLIC, anon, authenticated;

-- 6. Release held pushes after quiet hours -----------------------------------------
CREATE OR REPLACE FUNCTION public.release_held_loyalty_pushes()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_rules jsonb := public._loyalty_push_rules();
    v_limit int := (v_rules->>'daily_limit')::int;
    r record;
    v_sent int := 0;
BEGIN
    -- Still quiet (for example the setting changed): leave them held.
    IF public._loyalty_quiet_until(now(), v_rules) IS NOT NULL THEN
        RETURN 0;
    END IF;

    FOR r IN
        SELECT id, profile_id, COALESCE(is_read, false) AS is_read
          FROM public.notifications
         WHERE push_hold_until IS NOT NULL
           AND push_hold_until <= now()
           AND pushed_at IS NULL
         ORDER BY created_at, id
         FOR UPDATE SKIP LOCKED
    LOOP
        IF r.is_read THEN
            UPDATE public.notifications
               SET pushed_at = now(), push_skipped = 'read', push_hold_until = NULL
             WHERE id = r.id;
        ELSIF public._loyalty_pushes_on_day(r.profile_id, now()) >= v_limit THEN
            UPDATE public.notifications
               SET pushed_at = now(), push_skipped = 'daily_limit', push_hold_until = NULL
             WHERE id = r.id;
        ELSE
            UPDATE public.notifications
               SET loyalty_push_at = now(), push_hold_until = NULL
             WHERE id = r.id;
            PERFORM public._dispatch_push(r.id);
            v_sent := v_sent + 1;
        END IF;
    END LOOP;

    RETURN v_sent;
END;
$$;

REVOKE ALL ON FUNCTION public.release_held_loyalty_pushes() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.release_held_loyalty_pushes() TO service_role;

-- 7. Schedule ------------------------------------------------------------------------
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
        BEGIN
            CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;
        EXCEPTION WHEN others THEN
            RAISE NOTICE 'pg_cron could not be enabled (%); held loyalty pushes not scheduled.', SQLERRM;
            RETURN;
        END;
    END IF;

    BEGIN PERFORM cron.unschedule('release_held_loyalty_pushes'); EXCEPTION WHEN others THEN NULL; END;
    PERFORM cron.schedule('release_held_loyalty_pushes', '*/10 * * * *', 'SELECT public.release_held_loyalty_pushes()');
EXCEPTION WHEN others THEN
    RAISE NOTICE 'Scheduling release_held_loyalty_pushes failed: %', SQLERRM;
END $$;
