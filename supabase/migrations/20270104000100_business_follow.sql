-- F1: members follow a business and hear when it publishes a counter offer.
--
-- Owner asked 2026-12-16 ("So are we adding business follow? For followers to
-- receive promotions when published?" then "Construct the whole thing").
--
-- What this adds:
--   1. business_follows (one row per member and business, with a bell switch).
--      Members read only their own rows. All writes go through RPCs.
--   2. follow_business / unfollow_business / set_follow_notify for members,
--      business_follow_state for the business page (visitors get a count only),
--      get_my_follows for the member's "Places you follow" list.
--   3. When a walk-in promotion, Buy X get Y or stamp card program becomes
--      active, every follower with the bell on gets one notification
--      (type loyalty_offer, metadata source FOLLOW, url /b/<slug>). Each program
--      notifies once (merchant_coupons.followers_notified_at). The L1f gate
--      (20270102000100) still applies: one loyalty push a day, none at night.
--
-- Following earns no Gader. The merchant sees only the follower count, never
-- who follows. Pool coupons stay Tagdeer-picked (D-01) and never notify
-- followers.
--
-- Idempotent: safe to run twice.

-- ── 1. Table ────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.business_follows (
    profile_id  uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    notify      boolean NOT NULL DEFAULT true,
    created_at  timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (profile_id, business_id)
);

CREATE INDEX IF NOT EXISTS idx_business_follows_business
    ON public.business_follows (business_id) WHERE notify;

ALTER TABLE public.business_follows ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS business_follows_select_own ON public.business_follows;
CREATE POLICY business_follows_select_own ON public.business_follows
    FOR SELECT TO authenticated
    USING (profile_id = auth.uid());

REVOKE INSERT, UPDATE, DELETE ON public.business_follows FROM anon, authenticated;
GRANT SELECT ON public.business_follows TO authenticated;

ALTER TABLE public.merchant_coupons
    ADD COLUMN IF NOT EXISTS followers_notified_at timestamptz;

-- New notification type for follower pushes (same pattern as P5's codes_low_stock).
DO $$
DECLARE v_def text;
BEGIN
    SELECT pg_get_constraintdef(oid) INTO v_def
    FROM pg_constraint
    WHERE conrelid = 'public.notifications'::regclass AND conname = 'notifications_type_check';

    IF v_def IS NOT NULL AND position('loyalty_offer' IN v_def) = 0 THEN
        IF position('ARRAY[' IN v_def) = 0 THEN
            RAISE EXCEPTION 'Unexpected notifications_type_check shape: %', v_def;
        END IF;
        ALTER TABLE public.notifications DROP CONSTRAINT notifications_type_check;
        EXECUTE 'ALTER TABLE public.notifications ADD CONSTRAINT notifications_type_check '
             || replace(v_def, 'ARRAY[', 'ARRAY[''loyalty_offer''::text, ');
    END IF;
END $$;

-- ── 2. Member RPCs ──────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.business_follow_state(p_business_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
    SELECT jsonb_build_object(
        'following', bf.profile_id IS NOT NULL,
        'notify', COALESCE(bf.notify, false),
        'follower_count', (SELECT count(*) FROM public.business_follows f WHERE f.business_id = p_business_id)
    )
    FROM (SELECT 1) one
    LEFT JOIN public.business_follows bf
           ON bf.business_id = p_business_id
          AND bf.profile_id = auth.uid();
$function$;

CREATE OR REPLACE FUNCTION public.follow_business(p_business_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_uid uuid := auth.uid();
BEGIN
    IF v_uid IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error_code', 'sign_in', 'error', 'Sign in to follow a business.');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.businesses WHERE id = p_business_id) THEN
        RETURN jsonb_build_object('success', false, 'error_code', 'not_found', 'error', 'Business not found.');
    END IF;
    -- Staff following their own business would only inflate the count.
    IF public.is_business_team_member(v_uid, p_business_id) THEN
        RETURN jsonb_build_object('success', false, 'error_code', 'staff', 'error', 'Staff cannot follow their own business.');
    END IF;

    INSERT INTO public.business_follows (profile_id, business_id)
    VALUES (v_uid, p_business_id)
    ON CONFLICT (profile_id, business_id) DO NOTHING;

    RETURN jsonb_build_object('success', true) || public.business_follow_state(p_business_id);
END;
$function$;

CREATE OR REPLACE FUNCTION public.unfollow_business(p_business_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
    IF auth.uid() IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error_code', 'sign_in', 'error', 'Sign in first.');
    END IF;
    DELETE FROM public.business_follows
     WHERE profile_id = auth.uid() AND business_id = p_business_id;
    RETURN jsonb_build_object('success', true) || public.business_follow_state(p_business_id);
END;
$function$;

CREATE OR REPLACE FUNCTION public.set_follow_notify(p_business_id uuid, p_notify boolean)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
    IF auth.uid() IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error_code', 'sign_in', 'error', 'Sign in first.');
    END IF;
    UPDATE public.business_follows
       SET notify = COALESCE(p_notify, true)
     WHERE profile_id = auth.uid() AND business_id = p_business_id;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error_code', 'not_following', 'error', 'You do not follow this business.');
    END IF;
    RETURN jsonb_build_object('success', true) || public.business_follow_state(p_business_id);
END;
$function$;

-- Counter offers (walk-in) that a follower would care about.
CREATE OR REPLACE FUNCTION public._is_follow_announced_program(p_mechanic text, p_rule text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
AS $function$
    SELECT COALESCE(p_rule, '') = 'VIP_SCAN'
       AND COALESCE(p_mechanic, '') IN ('promotion', 'buy_x_get_y', 'stamp_card');
$function$;

CREATE OR REPLACE FUNCTION public.get_my_follows()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'business_id', b.id,
        'name', b.name,
        'region', b.region,
        'category', b.category,
        'slug', CASE WHEN sf.status = 'published' THEN sf.slug END,
        'logo_url', sf.logo_url,
        'notify', bf.notify,
        'followed_at', bf.created_at,
        'live_offers', (
            SELECT count(*) FROM public.merchant_coupons mc
             WHERE mc.business_id = b.id
               AND mc.status = 'active'
               AND (mc.expiry_date IS NULL OR mc.expiry_date > now())
               AND public._is_follow_announced_program(mc.mechanic, mc.distribution_rule)
        )
    ) ORDER BY bf.created_at DESC), '[]'::jsonb)
    FROM public.business_follows bf
    JOIN public.businesses b ON b.id = bf.business_id
    LEFT JOIN public.storefronts sf ON sf.business_id = b.id
    WHERE bf.profile_id = auth.uid();
$function$;

REVOKE ALL ON FUNCTION public.business_follow_state(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.business_follow_state(uuid) TO anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.follow_business(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.follow_business(uuid) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.unfollow_business(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.unfollow_business(uuid) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.set_follow_notify(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_follow_notify(uuid, boolean) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.get_my_follows() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_follows() TO authenticated, service_role;

-- ── 3. Tell followers when a counter offer goes live ────────────────────────
CREATE OR REPLACE FUNCTION public._notify_followers_of_program()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_name  text;
    v_slug  text;
    v_offer text;
BEGIN
    IF NEW.status <> 'active'
       OR NEW.followers_notified_at IS NOT NULL
       OR NOT public._is_follow_announced_program(NEW.mechanic, NEW.distribution_rule)
       OR (NEW.expiry_date IS NOT NULL AND NEW.expiry_date <= now()) THEN
        RETURN NEW;
    END IF;

    SELECT b.name, CASE WHEN sf.status = 'published' THEN sf.slug END
      INTO v_name, v_slug
      FROM public.businesses b
      LEFT JOIN public.storefronts sf ON sf.business_id = b.id
     WHERE b.id = NEW.business_id;

    v_offer := COALESCE(NULLIF(btrim(NEW.title), ''), CASE NEW.mechanic
        WHEN 'stamp_card' THEN 'بطاقة أختام جديدة'
        WHEN 'buy_x_get_y' THEN 'عرض اشترِ واحصل'
        ELSE 'عرض جديد' END);

    INSERT INTO public.notifications (profile_id, type, title, message, metadata)
    SELECT bf.profile_id,
           'loyalty_offer',
           format('🎉 عرض جديد من %s', COALESCE(v_name, 'متجر تتابعه')),
           format('%s. اعرض بطاقة القَدْر عند الكاشير.', v_offer),
           jsonb_build_object(
               'source', 'FOLLOW',
               'business_id', NEW.business_id,
               'program_id', NEW.id,
               'mechanic', NEW.mechanic,
               'url', CASE WHEN v_slug IS NOT NULL THEN '/b/' || v_slug ELSE '/wallet?tab=near' END)
      FROM public.business_follows bf
     WHERE bf.business_id = NEW.business_id
       AND bf.notify
       AND NOT public.is_business_team_member(bf.profile_id, NEW.business_id);

    UPDATE public.merchant_coupons SET followers_notified_at = now() WHERE id = NEW.id;
    RETURN NEW;
EXCEPTION WHEN OTHERS THEN
    -- Never block a merchant saving a program because a notification failed.
    RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public._notify_followers_of_program() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_notify_followers_of_program ON public.merchant_coupons;
CREATE TRIGGER trg_notify_followers_of_program
    AFTER INSERT OR UPDATE OF status ON public.merchant_coupons
    FOR EACH ROW
    WHEN (NEW.status = 'active' AND NEW.followers_notified_at IS NULL)
    EXECUTE FUNCTION public._notify_followers_of_program();
