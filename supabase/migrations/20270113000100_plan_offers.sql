-- =============================================================================
-- PL-3: Free-plan offers ("Pro for N months")
--
-- What the owner approved:
--   * An admin makes an offer: a paid plan (Pro by default) free for N months,
--     with an exact number of places. It goes out by a public link, or is
--     attached to a claim link.
--   * The offer is saved when the shop signs up and starts when its claim is
--     approved (or at once if the person already owns an approved business).
--   * The shop gets the plan's full limits. Billing shows the end date.
--     Reminders go out 7 days and 1 day before the end.
--   * At the end the shop goes back to Free and the extras pause.
--     Nothing is charged and nothing is deleted.
--   * Abuse rules: one free plan per business, per phone and per account;
--     a paid plan is never replaced; the count of places is exact.
--   * Admins see opened / joined / started / paid, and can pause or cancel.
--   * Replaces the old trial-campaign links (their tables stay, unused).
--
-- Idempotent. Rollback: supabase/rollback/20270113000100_plan_offers_rollback.sql
-- =============================================================================

-- ── 1. Tables ────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.plan_offers (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name        text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 80),
    tier        text NOT NULL DEFAULT 'Pro' CHECK (tier IN ('Pro', 'Enterprise')),
    months      integer NOT NULL CHECK (months BETWEEN 1 AND 12),
    max_uses    integer NOT NULL CHECK (max_uses BETWEEN 1 AND 10000),
    uses_count  integer NOT NULL DEFAULT 0 CHECK (uses_count >= 0),
    -- A public marketing link, not a secret: kept so admins can copy it again.
    token       text NOT NULL UNIQUE CHECK (token ~ '^[0-9a-f]{40}$'),
    open_count  integer NOT NULL DEFAULT 0,
    first_opened_at timestamptz,
    ends_at     timestamptz NOT NULL,
    status      text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'cancelled')),
    created_by  uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at  timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT plan_offers_uses_within_max CHECK (uses_count <= max_uses)
);

CREATE TABLE IF NOT EXISTS public.offer_redemptions (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    offer_id     uuid NOT NULL REFERENCES public.plan_offers(id) ON DELETE CASCADE,
    profile_id   uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    business_id  uuid REFERENCES public.businesses(id) ON DELETE SET NULL,
    phone        text,
    source       text NOT NULL DEFAULT 'public_link' CHECK (source IN ('public_link', 'claim_link')),
    status       text NOT NULL DEFAULT 'reserved' CHECK (status IN ('reserved', 'started', 'ended', 'void')),
    tier         text,
    void_reason  text,
    reserved_at  timestamptz NOT NULL DEFAULT now(),
    started_at   timestamptz,
    ends_at      timestamptz,
    reminded_7_at timestamptz,
    reminded_1_at timestamptz,
    ended_at     timestamptz,
    paid_at      timestamptz
);

-- One waiting offer per account; one free plan ever per account, business and phone.
CREATE UNIQUE INDEX IF NOT EXISTS offer_redemptions_one_reserved
    ON public.offer_redemptions (profile_id) WHERE status = 'reserved';
CREATE UNIQUE INDEX IF NOT EXISTS offer_redemptions_one_per_account
    ON public.offer_redemptions (profile_id) WHERE status IN ('started', 'ended');
CREATE UNIQUE INDEX IF NOT EXISTS offer_redemptions_one_per_business
    ON public.offer_redemptions (business_id) WHERE status IN ('started', 'ended') AND business_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS offer_redemptions_one_per_phone
    ON public.offer_redemptions (phone) WHERE status IN ('started', 'ended') AND phone IS NOT NULL;
CREATE INDEX IF NOT EXISTS offer_redemptions_offer_idx ON public.offer_redemptions (offer_id, status);
CREATE INDEX IF NOT EXISTS offer_redemptions_running_idx ON public.offer_redemptions (ends_at) WHERE status = 'started';

ALTER TABLE public.plan_offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.offer_redemptions ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.plan_offers FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.plan_offers TO service_role;
REVOKE ALL ON public.offer_redemptions FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.offer_redemptions TO service_role;
GRANT SELECT ON public.offer_redemptions TO authenticated;

-- A shop owner can read their own free-plan record (Billing shows the end date).
DROP POLICY IF EXISTS offer_redemptions_owner_read ON public.offer_redemptions;
CREATE POLICY offer_redemptions_owner_read ON public.offer_redemptions
    FOR SELECT TO authenticated USING (profile_id = auth.uid());

ALTER TABLE public.claim_invites ADD COLUMN IF NOT EXISTS offer_id uuid
    REFERENCES public.plan_offers(id) ON DELETE SET NULL;

-- ── 2. Helpers ───────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public._plan_offer_admin(p_admin_id uuid)
RETURNS void
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_role text;
BEGIN
    SELECT role::text INTO v_role FROM public.profiles WHERE id = p_admin_id;
    IF v_role IS NULL OR v_role NOT IN ('super_admin', 'admin') THEN
        RAISE EXCEPTION 'NOT_ADMIN: Only admins can manage free-plan offers' USING ERRCODE = '42501';
    END IF;
END;
$$;
REVOKE ALL ON FUNCTION public._plan_offer_admin(uuid) FROM PUBLIC, anon, authenticated;

-- Whether an offer still takes new people.
CREATE OR REPLACE FUNCTION public._plan_offer_state(o public.plan_offers)
RETURNS text
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
    SELECT CASE
        WHEN o.status = 'cancelled' THEN 'cancelled'
        WHEN o.status = 'paused' THEN 'paused'
        WHEN o.ends_at <= now() THEN 'ended'
        WHEN o.uses_count >= o.max_uses THEN 'full'
        ELSE 'open'
    END;
$$;
REVOKE ALL ON FUNCTION public._plan_offer_state(public.plan_offers) FROM PUBLIC, anon, authenticated;

-- Start a saved offer for one business. Locks the offer so the count is exact.
-- Returns 'started' or the reason it could not start (the reservation is then void).
CREATE OR REPLACE FUNCTION public._start_plan_offer(p_profile_id uuid, p_business_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_red   public.offer_redemptions%ROWTYPE;
    v_offer public.plan_offers%ROWTYPE;
    v_phone text;
    v_sub   public.subscriptions%ROWTYPE;
    v_reason text;
    v_ends  timestamptz;
BEGIN
    SELECT * INTO v_red FROM public.offer_redemptions
    WHERE profile_id = p_profile_id AND status = 'reserved'
    FOR UPDATE;
    IF NOT FOUND THEN
        RETURN 'nothing_saved';
    END IF;

    SELECT * INTO v_offer FROM public.plan_offers WHERE id = v_red.offer_id FOR UPDATE;

    SELECT NULLIF(btrim(phone), '') INTO v_phone FROM public.profiles WHERE id = p_profile_id;

    SELECT * INTO v_sub FROM public.subscriptions
    WHERE profile_id = p_profile_id
      AND status IN ('Active', 'Expiring Soon', 'Grace Period')
      AND (expires_at IS NULL OR expires_at > now());

    v_reason := CASE
        WHEN v_offer.status = 'cancelled' THEN 'offer_cancelled'
        -- A place saved before the offer's last day still counts; the claim review takes time.
        WHEN v_red.reserved_at > v_offer.ends_at THEN 'offer_ended'
        WHEN v_offer.uses_count >= v_offer.max_uses THEN 'offer_full'
        WHEN v_sub.id IS NOT NULL AND NOT COALESCE(v_sub.is_trial, false)
             AND lower(COALESCE(v_sub.tier, 'Free')) <> 'free' THEN 'paid_plan'
        WHEN v_sub.id IS NOT NULL AND COALESCE(v_sub.is_trial, false) THEN 'free_plan_running'
        WHEN EXISTS (SELECT 1 FROM public.offer_redemptions r
                     WHERE r.profile_id = p_profile_id AND r.status IN ('started', 'ended')) THEN 'account_used'
        WHEN EXISTS (SELECT 1 FROM public.offer_redemptions r
                     WHERE r.business_id = p_business_id AND r.status IN ('started', 'ended')) THEN 'business_used'
        WHEN v_phone IS NOT NULL AND EXISTS (SELECT 1 FROM public.offer_redemptions r
                     WHERE r.phone = v_phone AND r.status IN ('started', 'ended')) THEN 'phone_used'
        ELSE NULL
    END;

    IF v_reason IS NOT NULL THEN
        UPDATE public.offer_redemptions
        SET status = 'void', void_reason = v_reason, business_id = p_business_id
        WHERE id = v_red.id;
        RETURN v_reason;
    END IF;

    v_ends := now() + make_interval(months => v_offer.months);

    UPDATE public.plan_offers SET uses_count = uses_count + 1 WHERE id = v_offer.id;

    UPDATE public.offer_redemptions
    SET status = 'started', business_id = p_business_id, phone = v_phone, tier = v_offer.tier,
        started_at = now(), ends_at = v_ends
    WHERE id = v_red.id;

    INSERT INTO public.subscriptions (business_id, profile_id, tier, status, expires_at, is_trial, trial_months, auto_renew)
    VALUES (p_business_id, p_profile_id, v_offer.tier, 'Active', v_ends, true, v_offer.months, false)
    ON CONFLICT (profile_id)
    DO UPDATE SET
        tier = EXCLUDED.tier,
        status = 'Active',
        expires_at = EXCLUDED.expires_at,
        business_id = EXCLUDED.business_id,
        is_trial = true,
        trial_months = EXCLUDED.trial_months,
        auto_renew = false;

    RETURN 'started';
END;
$$;
REVOKE ALL ON FUNCTION public._start_plan_offer(uuid, uuid) FROM PUBLIC, anon, authenticated;

-- Save an offer for a person (replaces any other offer they had saved).
CREATE OR REPLACE FUNCTION public._reserve_plan_offer(p_profile_id uuid, p_offer_id uuid, p_source text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_offer public.plan_offers%ROWTYPE;
    v_state text;
BEGIN
    SELECT * INTO v_offer FROM public.plan_offers WHERE id = p_offer_id;
    IF NOT FOUND THEN
        RETURN 'not_found';
    END IF;
    v_state := public._plan_offer_state(v_offer);
    IF v_state <> 'open' THEN
        RETURN v_state;
    END IF;

    IF EXISTS (SELECT 1 FROM public.offer_redemptions
               WHERE profile_id = p_profile_id AND status IN ('started', 'ended')) THEN
        RETURN 'account_used';
    END IF;

    -- Same offer already saved: nothing to do.
    IF EXISTS (SELECT 1 FROM public.offer_redemptions
               WHERE profile_id = p_profile_id AND status = 'reserved' AND offer_id = p_offer_id) THEN
        RETURN 'saved';
    END IF;

    UPDATE public.offer_redemptions
    SET status = 'void', void_reason = 'replaced'
    WHERE profile_id = p_profile_id AND status = 'reserved';

    INSERT INTO public.offer_redemptions (offer_id, profile_id, source)
    VALUES (p_offer_id, p_profile_id, p_source);

    RETURN 'saved';
END;
$$;
REVOKE ALL ON FUNCTION public._reserve_plan_offer(uuid, uuid, text) FROM PUBLIC, anon, authenticated;

-- ── 3. Public: read an offer link (counts the open) ─────────────────────────
CREATE OR REPLACE FUNCTION public.plan_offer_info(p_token text, p_count boolean DEFAULT true)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_offer public.plan_offers%ROWTYPE;
    v_state text;
BEGIN
    IF p_token IS NULL OR p_token !~ '^[0-9a-f]{40}$' THEN
        RETURN jsonb_build_object('status', 'not_found');
    END IF;
    SELECT * INTO v_offer FROM public.plan_offers WHERE token = p_token;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('status', 'not_found');
    END IF;

    v_state := public._plan_offer_state(v_offer);
    IF v_state = 'open' AND COALESCE(p_count, true) THEN
        UPDATE public.plan_offers
        SET open_count = open_count + 1, first_opened_at = COALESCE(first_opened_at, now())
        WHERE id = v_offer.id;
    END IF;

    RETURN jsonb_build_object(
        'status', v_state,
        'tier', v_offer.tier,
        'months', v_offer.months,
        'ends_at', v_offer.ends_at
    );
END;
$$;
REVOKE ALL ON FUNCTION public.plan_offer_info(text, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.plan_offer_info(text, boolean) TO anon, authenticated, service_role;

-- ── 4. Signed-in: save an offer from a public link ──────────────────────────
-- If the person already owns an approved business, the free plan starts now.
CREATE OR REPLACE FUNCTION public.reserve_plan_offer(p_token text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_uid uuid := auth.uid();
    v_offer public.plan_offers%ROWTYPE;
    v_result text;
    v_business uuid;
    v_ends timestamptz;
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'NOT_SIGNED_IN: Sign in first' USING ERRCODE = '42501';
    END IF;
    IF p_token IS NULL OR p_token !~ '^[0-9a-f]{40}$' THEN
        RETURN jsonb_build_object('status', 'not_found');
    END IF;
    SELECT * INTO v_offer FROM public.plan_offers WHERE token = p_token;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('status', 'not_found');
    END IF;

    v_result := public._reserve_plan_offer(v_uid, v_offer.id, 'public_link');
    IF v_result <> 'saved' THEN
        RETURN jsonb_build_object('status', v_result);
    END IF;

    SELECT id INTO v_business FROM public.businesses
    WHERE claimed_by = v_uid
    ORDER BY created_at
    LIMIT 1;

    IF v_business IS NULL THEN
        RETURN jsonb_build_object('status', 'saved', 'tier', v_offer.tier, 'months', v_offer.months);
    END IF;

    v_result := public._start_plan_offer(v_uid, v_business);
    SELECT ends_at INTO v_ends FROM public.offer_redemptions
    WHERE profile_id = v_uid AND status = 'started';

    RETURN jsonb_build_object('status', v_result, 'tier', v_offer.tier, 'months', v_offer.months,
                              'ends_at', CASE WHEN v_result = 'started' THEN v_ends END);
END;
$$;
REVOKE ALL ON FUNCTION public.reserve_plan_offer(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reserve_plan_offer(text) TO authenticated;

-- ── 5. Claims: save on a claim link, start on approval ──────────────────────
CREATE OR REPLACE FUNCTION public.plan_offers_on_claim()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_offer_id uuid;
BEGIN
    IF NEW.user_id IS NULL THEN
        RETURN NEW;
    END IF;

    -- A claim made through a claim link that carries an offer saves that offer.
    IF NEW.invite_id IS NOT NULL
       AND (TG_OP = 'INSERT' OR OLD.invite_id IS DISTINCT FROM NEW.invite_id) THEN
        SELECT offer_id INTO v_offer_id FROM public.claim_invites WHERE id = NEW.invite_id;
        IF v_offer_id IS NOT NULL THEN
            PERFORM public._reserve_plan_offer(NEW.user_id, v_offer_id, 'claim_link');
        END IF;
    END IF;

    -- An approved claim starts any saved offer.
    IF NEW.status = 'approved'
       AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM NEW.status) THEN
        PERFORM public._start_plan_offer(NEW.user_id, NEW.business_id);
    END IF;

    RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.plan_offers_on_claim() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_plan_offers_on_claim ON public.business_claims;
CREATE TRIGGER trg_plan_offers_on_claim
AFTER INSERT OR UPDATE OF status, invite_id ON public.business_claims
FOR EACH ROW EXECUTE FUNCTION public.plan_offers_on_claim();

-- ── 6. Paid after a free plan: counted in the funnel ───────────────────────
CREATE OR REPLACE FUNCTION public.plan_offers_on_paid()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF NEW.profile_id IS NOT NULL
       AND NOT COALESCE(NEW.is_trial, false)
       AND lower(COALESCE(NEW.tier, 'Free')) <> 'free'
       AND NEW.status IN ('Active', 'Expiring Soon', 'Grace Period') THEN
        UPDATE public.offer_redemptions
        SET paid_at = now()
        WHERE profile_id = NEW.profile_id
          AND status IN ('started', 'ended')
          AND paid_at IS NULL;
    END IF;
    RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.plan_offers_on_paid() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_plan_offers_on_paid ON public.subscriptions;
CREATE TRIGGER trg_plan_offers_on_paid
AFTER INSERT OR UPDATE OF tier, status, is_trial ON public.subscriptions
FOR EACH ROW EXECUTE FUNCTION public.plan_offers_on_paid();

-- ── 7. Reminders and the end of a free plan (hourly) ────────────────────────
CREATE OR REPLACE FUNCTION public.plan_offers_daily()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    r record;
    v_sub public.subscriptions%ROWTYPE;
    v_label text;
    v_date text;
    v_reminded int := 0;
    v_ended int := 0;
    v_max int;
BEGIN
    FOR r IN
        SELECT * FROM public.offer_redemptions
        WHERE status = 'started'
        ORDER BY ends_at
        FOR UPDATE SKIP LOCKED
    LOOP
        SELECT * INTO v_sub FROM public.subscriptions WHERE profile_id = r.profile_id;
        v_label := CASE WHEN v_sub.tier = 'Enterprise' THEN 'Business' ELSE COALESCE(v_sub.tier, 'Pro') END;
        v_date := to_char(r.ends_at AT TIME ZONE 'Africa/Tripoli', 'YYYY-MM-DD');

        -- They paid in the meantime, or an admin changed the plan: no reminders, just close the record.
        IF v_sub.id IS NULL OR NOT COALESCE(v_sub.is_trial, false) THEN
            IF r.ends_at <= now() THEN
                UPDATE public.offer_redemptions SET status = 'ended', ended_at = now() WHERE id = r.id;
            END IF;
            CONTINUE;
        END IF;

        IF r.ends_at <= now() THEN
            -- Back to Free. The existing expiry trigger pauses campaigns; nothing is charged or deleted.
            UPDATE public.subscriptions SET status = 'Expired', auto_renew = false WHERE id = v_sub.id;

            -- Ribbons above what the shop now has (Free plus any ribbon add-on) pause, newest kept.
            v_max := public.owner_quota(r.profile_id, 'max_ribbons');
            IF v_max <> -1 THEN
                UPDATE public.business_ribbons SET is_active = false
                WHERE id IN (
                    SELECT br.id FROM public.business_ribbons br
                    JOIN public.businesses b ON b.id = br.business_id
                    WHERE b.claimed_by = r.profile_id
                      AND br.is_active
                      AND COALESCE(br.source, 'merchant') = 'merchant'
                    ORDER BY br.created_at DESC
                    OFFSET GREATEST(v_max, 0)
                );
            END IF;

            UPDATE public.offer_redemptions SET status = 'ended', ended_at = now() WHERE id = r.id;

            INSERT INTO public.notifications (profile_id, type, title, message, metadata)
            VALUES (r.profile_id, 'subscription_expired',
                    'Your free ' || v_label || ' plan has ended',
                    'You are on the Free plan now. Nothing was charged and nothing was deleted. Campaigns and extra ribbons are paused; upgrade from Billing to turn them back on.',
                    jsonb_build_object('offer_redemption_id', r.id, 'link', '/merchant/billing'));
            v_ended := v_ended + 1;

        ELSIF r.ends_at <= now() + interval '1 day' AND r.reminded_1_at IS NULL THEN
            INSERT INTO public.notifications (profile_id, type, title, message, metadata)
            VALUES (r.profile_id, 'subscription_expiring',
                    'Your free ' || v_label || ' plan ends tomorrow',
                    'It ends on ' || v_date || '. You then move to Free; nothing is charged. Upgrade from Billing to keep your extras.',
                    jsonb_build_object('offer_redemption_id', r.id, 'ends_at', r.ends_at, 'link', '/merchant/billing'));
            UPDATE public.offer_redemptions
            SET reminded_1_at = now(), reminded_7_at = COALESCE(reminded_7_at, now())
            WHERE id = r.id;
            v_reminded := v_reminded + 1;

        ELSIF r.ends_at <= now() + interval '7 days' AND r.reminded_7_at IS NULL THEN
            INSERT INTO public.notifications (profile_id, type, title, message, metadata)
            VALUES (r.profile_id, 'subscription_expiring',
                    'Your free ' || v_label || ' plan ends in 7 days',
                    'It ends on ' || v_date || '. You then move to Free; nothing is charged. Upgrade from Billing to keep your extras.',
                    jsonb_build_object('offer_redemption_id', r.id, 'ends_at', r.ends_at, 'link', '/merchant/billing'));
            UPDATE public.offer_redemptions SET reminded_7_at = now() WHERE id = r.id;
            v_reminded := v_reminded + 1;
        END IF;
    END LOOP;

    RETURN jsonb_build_object('reminded', v_reminded, 'ended', v_ended);
END;
$$;
REVOKE ALL ON FUNCTION public.plan_offers_daily() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.plan_offers_daily() TO service_role;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
        BEGIN
            PERFORM cron.unschedule('plan_offers_daily');
        EXCEPTION WHEN others THEN
            NULL;
        END;
        PERFORM cron.schedule('plan_offers_daily', '41 * * * *', 'SELECT public.plan_offers_daily()');
    ELSE
        RAISE NOTICE 'pg_cron not available: call plan_offers_daily() on a schedule.';
    END IF;
EXCEPTION WHEN others THEN
    RAISE NOTICE 'pg_cron scheduling for plan_offers_daily failed: %', SQLERRM;
END $$;

-- ── 8. Admin (called from server routes with the service role) ──────────────
CREATE OR REPLACE FUNCTION public.admin_create_plan_offer(
    p_admin_id uuid,
    p_name text,
    p_months integer,
    p_max_uses integer,
    p_days integer DEFAULT 60,
    p_tier text DEFAULT 'Pro'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_offer public.plan_offers%ROWTYPE;
    v_days integer := COALESCE(p_days, 60);
BEGIN
    PERFORM public._plan_offer_admin(p_admin_id);

    IF p_name IS NULL OR length(btrim(p_name)) NOT BETWEEN 1 AND 80 THEN
        RAISE EXCEPTION 'BAD_NAME: Give the offer a name (up to 80 characters)' USING ERRCODE = '22023';
    END IF;
    IF p_months IS NULL OR p_months NOT BETWEEN 1 AND 12 THEN
        RAISE EXCEPTION 'BAD_MONTHS: Choose 1 to 12 free months' USING ERRCODE = '22023';
    END IF;
    IF p_max_uses IS NULL OR p_max_uses NOT BETWEEN 1 AND 10000 THEN
        RAISE EXCEPTION 'BAD_USES: Choose 1 to 10,000 places' USING ERRCODE = '22023';
    END IF;
    IF v_days NOT BETWEEN 1 AND 365 THEN
        RAISE EXCEPTION 'BAD_DAYS: People can join for 1 to 365 days' USING ERRCODE = '22023';
    END IF;
    IF COALESCE(p_tier, 'Pro') NOT IN ('Pro', 'Enterprise') THEN
        RAISE EXCEPTION 'BAD_TIER: Choose Pro or Business' USING ERRCODE = '22023';
    END IF;

    INSERT INTO public.plan_offers (name, tier, months, max_uses, token, ends_at, created_by)
    VALUES (btrim(p_name), COALESCE(p_tier, 'Pro'), p_months, p_max_uses,
            substr(replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''), 1, 40),
            now() + make_interval(days => v_days), p_admin_id)
    RETURNING * INTO v_offer;

    RETURN jsonb_build_object('offer_id', v_offer.id, 'token', v_offer.token,
                              'ends_at', v_offer.ends_at);
END;
$$;
REVOKE ALL ON FUNCTION public.admin_create_plan_offer(uuid, text, integer, integer, integer, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_create_plan_offer(uuid, text, integer, integer, integer, text) TO service_role;

-- Pause stops new people joining. Cancel also drops places saved but not started.
-- Free plans already running are never cut short.
CREATE OR REPLACE FUNCTION public.admin_set_plan_offer_status(p_offer_id uuid, p_status text, p_admin_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_offer public.plan_offers%ROWTYPE;
    v_dropped int := 0;
BEGIN
    PERFORM public._plan_offer_admin(p_admin_id);
    IF p_status NOT IN ('active', 'paused', 'cancelled') THEN
        RAISE EXCEPTION 'BAD_STATUS: Choose active, paused or cancelled' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO v_offer FROM public.plan_offers WHERE id = p_offer_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'NOT_FOUND: This offer does not exist' USING ERRCODE = 'P0002';
    END IF;
    IF v_offer.status = 'cancelled' AND p_status <> 'cancelled' THEN
        RAISE EXCEPTION 'CANCELLED: A cancelled offer cannot be turned back on' USING ERRCODE = '22023';
    END IF;

    UPDATE public.plan_offers SET status = p_status WHERE id = p_offer_id;

    IF p_status = 'cancelled' THEN
        UPDATE public.offer_redemptions SET status = 'void', void_reason = 'offer_cancelled'
        WHERE offer_id = p_offer_id AND status = 'reserved';
        GET DIAGNOSTICS v_dropped = ROW_COUNT;
    END IF;

    RETURN jsonb_build_object('offer_id', p_offer_id, 'status', p_status, 'dropped', v_dropped);
END;
$$;
REVOKE ALL ON FUNCTION public.admin_set_plan_offer_status(uuid, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_plan_offer_status(uuid, text, uuid) TO service_role;

-- Offers with their funnel: opened, joined, started, paid.
CREATE OR REPLACE FUNCTION public.admin_plan_offers(p_admin_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    PERFORM public._plan_offer_admin(p_admin_id);
    RETURN COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
            'id', o.id,
            'name', o.name,
            'tier', o.tier,
            'months', o.months,
            'max_uses', o.max_uses,
            'uses_count', o.uses_count,
            'token', o.token,
            'status', o.status,
            'state', public._plan_offer_state(o),
            'ends_at', o.ends_at,
            'created_at', o.created_at,
            'opened', o.open_count,
            'joined', (SELECT count(DISTINCT r.profile_id) FROM public.offer_redemptions r WHERE r.offer_id = o.id),
            'waiting', (SELECT count(*) FROM public.offer_redemptions r WHERE r.offer_id = o.id AND r.status = 'reserved'),
            'started', (SELECT count(*) FROM public.offer_redemptions r WHERE r.offer_id = o.id AND r.status IN ('started', 'ended')),
            'running', (SELECT count(*) FROM public.offer_redemptions r WHERE r.offer_id = o.id AND r.status = 'started'),
            'paid', (SELECT count(*) FROM public.offer_redemptions r WHERE r.offer_id = o.id AND r.paid_at IS NOT NULL),
            'turned_away', (SELECT count(*) FROM public.offer_redemptions r WHERE r.offer_id = o.id AND r.status = 'void'
                              AND r.void_reason NOT IN ('replaced', 'offer_cancelled')),
            'claim_links', (SELECT count(*) FROM public.claim_invites ci WHERE ci.offer_id = o.id)
        ) ORDER BY o.created_at DESC)
        FROM public.plan_offers o
    ), '[]'::jsonb);
END;
$$;
REVOKE ALL ON FUNCTION public.admin_plan_offers(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_plan_offers(uuid) TO service_role;

-- Attach an offer to an unused claim link (NULL removes it).
CREATE OR REPLACE FUNCTION public.admin_set_claim_invite_offer(p_invite_id uuid, p_offer_id uuid, p_admin_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_invite public.claim_invites%ROWTYPE;
    v_offer public.plan_offers%ROWTYPE;
BEGIN
    PERFORM public._plan_offer_admin(p_admin_id);

    SELECT * INTO v_invite FROM public.claim_invites WHERE id = p_invite_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'NOT_FOUND: This claim link does not exist' USING ERRCODE = 'P0002';
    END IF;
    IF v_invite.used_at IS NOT NULL OR v_invite.cancelled_at IS NOT NULL THEN
        RAISE EXCEPTION 'LINK_CLOSED: This claim link was already used or cancelled' USING ERRCODE = '22023';
    END IF;

    IF p_offer_id IS NOT NULL THEN
        SELECT * INTO v_offer FROM public.plan_offers WHERE id = p_offer_id;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'OFFER_NOT_FOUND: This offer does not exist' USING ERRCODE = 'P0002';
        END IF;
        IF public._plan_offer_state(v_offer) <> 'open' THEN
            RAISE EXCEPTION 'OFFER_CLOSED: This offer is not taking new shops' USING ERRCODE = '22023';
        END IF;
    END IF;

    UPDATE public.claim_invites SET offer_id = p_offer_id WHERE id = p_invite_id;
    RETURN jsonb_build_object('invite_id', p_invite_id, 'offer_id', p_offer_id);
END;
$$;
REVOKE ALL ON FUNCTION public.admin_set_claim_invite_offer(uuid, uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_claim_invite_offer(uuid, uuid, uuid) TO service_role;

-- ── 9. Claim link page: show the free plan that comes with it ──────────────
CREATE OR REPLACE FUNCTION public.claim_invite_info(p_token text, p_count boolean DEFAULT true)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_invite public.claim_invites%ROWTYPE;
    v_business record;
    v_status text;
    v_offer public.plan_offers%ROWTYPE;
BEGIN
    IF p_token IS NULL OR p_token !~ '^[0-9a-f]{40}$' THEN
        RETURN jsonb_build_object('status', 'not_found');
    END IF;

    SELECT * INTO v_invite FROM public.claim_invites WHERE token_hash = public._claim_invite_hash(p_token);
    IF NOT FOUND THEN
        RETURN jsonb_build_object('status', 'not_found');
    END IF;

    SELECT id, name, region, category, claimed_by INTO v_business
    FROM public.businesses WHERE id = v_invite.business_id;

    v_status := public._claim_invite_status(v_invite, v_business.claimed_by);

    IF v_status = 'valid' AND COALESCE(p_count, true) THEN
        UPDATE public.claim_invites
        SET open_count = open_count + 1, first_opened_at = COALESCE(first_opened_at, now())
        WHERE id = v_invite.id;
    END IF;

    IF v_invite.offer_id IS NOT NULL THEN
        SELECT * INTO v_offer FROM public.plan_offers WHERE id = v_invite.offer_id;
    END IF;

    RETURN jsonb_build_object(
        'status', v_status,
        'mode', v_invite.mode,
        'business_id', v_business.id,
        'business_name', v_business.name,
        'region', v_business.region,
        'category', v_business.category,
        'expires_at', v_invite.expires_at,
        'offer', CASE WHEN v_offer.id IS NOT NULL AND public._plan_offer_state(v_offer) = 'open'
                      THEN jsonb_build_object('tier', v_offer.tier, 'months', v_offer.months)
                 END
    );
END;
$$;
REVOKE ALL ON FUNCTION public.claim_invite_info(text, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.claim_invite_info(text, boolean) TO anon, authenticated, service_role;

NOTIFY pgrst, 'reload schema';
