-- ============================================================================
-- Migration: 20261218000100_w1b_push_gader_and_admin_broadcasts.sql
-- W1b:
--   1. Push Notification Opt-In Gader Milestone:
--      - Awards configurable bonus (default +25 Gader in platform_config) ONCE
--        per account when at least one active push subscription exists and
--        push_preferences.enabled is not false.
--      - Multi-phone safe: adding 2nd/3rd phones never grants extra Gader.
--      - Automatic clawback: turning off all devices, disabling push_preferences,
--        losing a shared device to another account, or 404/410 expiry cleanup
--        deducts the exact previously awarded amount (floored at 0).
--      - Guards profiles.push_gader_awarded_amount against direct client edits.
--   2. public.admin_broadcasts audit table for Admin targeted push broadcasts.
-- ============================================================================

-- 1. Configurable Gader bonus for enabling device push notifications
INSERT INTO public.platform_config (key, value)
VALUES ('push_optin_gader_bonus', '25'::jsonb)
ON CONFLICT (key) DO NOTHING;

-- 2. Track exact awarded push opt-in Gader on public.profiles
ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS push_gader_awarded_amount integer NOT NULL DEFAULT 0;

-- 3. Extend protect_profile_sensitive_columns() to also protect push_gader_awarded_amount
--    (keeps SECURITY INVOKER + pinned search_path=public + phone_verified check).
CREATE OR REPLACE FUNCTION public.protect_profile_sensitive_columns()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $function$
BEGIN
    IF current_user = 'authenticated' AND NOT public.is_platform_admin() THEN
        IF NEW.role IS DISTINCT FROM OLD.role THEN
            RAISE EXCEPTION 'Permission denied: cannot modify role' USING ERRCODE = '42501';
        END IF;
        IF NEW.status IS DISTINCT FROM OLD.status THEN
            RAISE EXCEPTION 'Permission denied: cannot modify status' USING ERRCODE = '42501';
        END IF;
        IF NEW.gader_points IS DISTINCT FROM OLD.gader_points THEN
            RAISE EXCEPTION 'Permission denied: cannot modify gader_points' USING ERRCODE = '42501';
        END IF;
        IF NEW.vip_tier IS DISTINCT FROM OLD.vip_tier THEN
            RAISE EXCEPTION 'Permission denied: cannot modify vip_tier' USING ERRCODE = '42501';
        END IF;
        IF NEW.coupon_difficulty_level IS DISTINCT FROM OLD.coupon_difficulty_level THEN
            RAISE EXCEPTION 'Permission denied: cannot modify coupon_difficulty_level' USING ERRCODE = '42501';
        END IF;
        IF NEW.phone_verified IS DISTINCT FROM OLD.phone_verified THEN
            RAISE EXCEPTION 'Permission denied: cannot modify phone_verified' USING ERRCODE = '42501';
        END IF;
        IF NEW.push_gader_awarded_amount IS DISTINCT FROM OLD.push_gader_awarded_amount THEN
            RAISE EXCEPTION 'Permission denied: cannot modify push_gader_awarded_amount' USING ERRCODE = '42501';
        END IF;
    END IF;
    RETURN NEW;
END;
$function$;

-- 4. Server-side reconciliation of the one-time Push Opt-In Gader milestone
CREATE OR REPLACE FUNCTION public._reconcile_push_gader(p_profile_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_gader       integer;
    v_awarded     integer;
    v_is_active   boolean;
    v_bonus_raw   text;
    v_bonus       integer := 25;
    v_new_gader   integer;
    v_new_awarded integer;
    v_new_tier    text;
BEGIN
    IF p_profile_id IS NULL THEN
        RETURN;
    END IF;

    SELECT COALESCE(gader_points, 0), COALESCE(push_gader_awarded_amount, 0)
      INTO v_gader, v_awarded
      FROM public.profiles
     WHERE id = p_profile_id
       FOR UPDATE;

    -- Profile may have already been removed during a CASCADE delete
    IF NOT FOUND THEN
        RETURN;
    END IF;

    SELECT EXISTS (
               SELECT 1
                 FROM public.push_subscriptions
                WHERE profile_id = p_profile_id
                  AND app IN ('public', 'merchant')
           )
           AND COALESCE(
               (SELECT enabled FROM public.push_preferences WHERE profile_id = p_profile_id),
               true
           )
      INTO v_is_active;

    IF v_is_active AND v_awarded = 0 THEN
        SELECT value #>> '{}'
          INTO v_bonus_raw
          FROM public.platform_config
         WHERE key = 'push_optin_gader_bonus'
         LIMIT 1;

        IF v_bonus_raw ~ '^[0-9]+$' THEN
            v_bonus := LEAST(GREATEST(v_bonus_raw::integer, 0), 500);
        END IF;

        IF v_bonus <= 0 THEN
            RETURN;
        END IF;

        v_new_gader   := v_gader + v_bonus;
        v_new_awarded := v_bonus;
    ELSIF NOT v_is_active AND v_awarded > 0 THEN
        v_new_gader   := GREATEST(0, v_gader - v_awarded);
        v_new_awarded := 0;
    ELSE
        -- Already awarded (e.g. 2nd phone added) or already 0 while inactive: no-op
        RETURN;
    END IF;

    v_new_tier := CASE
        WHEN v_new_gader >= 20000 THEN 'VIP'
        WHEN v_new_gader >= 5000  THEN 'Gold'
        WHEN v_new_gader >= 1000  THEN 'Silver'
        WHEN v_new_gader >= 20    THEN 'Bronze'
        ELSE 'Guest'
    END;

    UPDATE public.profiles
       SET gader_points              = v_new_gader,
           push_gader_awarded_amount = v_new_awarded,
           vip_tier                  = v_new_tier
     WHERE id = p_profile_id;
END;
$$;

REVOKE ALL ON FUNCTION public._reconcile_push_gader(uuid) FROM PUBLIC, anon, authenticated;

-- 5. Triggers on push_subscriptions and push_preferences
CREATE OR REPLACE FUNCTION public._sync_push_sub_gader()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        PERFORM public._reconcile_push_gader(NEW.profile_id);
    ELSIF TG_OP = 'DELETE' THEN
        PERFORM public._reconcile_push_gader(OLD.profile_id);
    ELSIF TG_OP = 'UPDATE' THEN
        PERFORM public._reconcile_push_gader(NEW.profile_id);
        IF OLD.profile_id IS DISTINCT FROM NEW.profile_id THEN
            PERFORM public._reconcile_push_gader(OLD.profile_id);
        END IF;
    END IF;
    RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public._sync_push_sub_gader() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_push_sub_gader_sync ON public.push_subscriptions;
CREATE TRIGGER trg_push_sub_gader_sync
    AFTER INSERT OR UPDATE OF profile_id, app OR DELETE ON public.push_subscriptions
    FOR EACH ROW
    EXECUTE FUNCTION public._sync_push_sub_gader();

CREATE OR REPLACE FUNCTION public._sync_push_pref_gader()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        PERFORM public._reconcile_push_gader(OLD.profile_id);
    ELSE
        PERFORM public._reconcile_push_gader(NEW.profile_id);
    END IF;
    RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public._sync_push_pref_gader() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_push_pref_gader_sync ON public.push_preferences;
CREATE TRIGGER trg_push_pref_gader_sync
    AFTER INSERT OR UPDATE OF enabled OR DELETE ON public.push_preferences
    FOR EACH ROW
    EXECUTE FUNCTION public._sync_push_pref_gader();

-- 6. One-time backfill for profiles already subscribed before this migration
DO $$
DECLARE
    r record;
BEGIN
    FOR r IN
        SELECT DISTINCT ps.profile_id
          FROM public.push_subscriptions ps
          JOIN public.profiles p ON p.id = ps.profile_id
         WHERE ps.app IN ('public', 'merchant')
           AND COALESCE(p.push_gader_awarded_amount, 0) = 0
    LOOP
        PERFORM public._reconcile_push_gader(r.profile_id);
    END LOOP;
END $$;

-- 7. Admin broadcast campaign history & audit log (service_role only)
CREATE TABLE IF NOT EXISTS public.admin_broadcasts (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    admin_id      uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    title         text NOT NULL,
    message       text NOT NULL,
    target_url    text,
    filters       jsonb NOT NULL DEFAULT '{}'::jsonb,
    matched_users integer NOT NULL DEFAULT 0,
    push_devices  integer NOT NULL DEFAULT 0,
    created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS admin_broadcasts_created_at_idx
    ON public.admin_broadcasts (created_at DESC);

ALTER TABLE public.admin_broadcasts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.admin_broadcasts FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.admin_broadcasts TO service_role;
