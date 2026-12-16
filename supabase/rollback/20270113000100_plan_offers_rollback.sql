-- Rollback for 20270113000100_plan_offers.sql
-- Free plans already started stay as they are in subscriptions; only the offer
-- machinery is removed. claim_invite_info goes back to its earlier shape.

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
        PERFORM cron.unschedule('plan_offers_daily');
    END IF;
EXCEPTION WHEN others THEN
    NULL;
END $$;

DROP TRIGGER IF EXISTS trg_plan_offers_on_claim ON public.business_claims;
DROP TRIGGER IF EXISTS trg_plan_offers_on_paid ON public.subscriptions;

DROP FUNCTION IF EXISTS public.plan_offers_on_claim();
DROP FUNCTION IF EXISTS public.plan_offers_on_paid();
DROP FUNCTION IF EXISTS public.plan_offers_daily();
DROP FUNCTION IF EXISTS public.admin_set_claim_invite_offer(uuid, uuid, uuid);
DROP FUNCTION IF EXISTS public.admin_plan_offers(uuid);
DROP FUNCTION IF EXISTS public.admin_set_plan_offer_status(uuid, text, uuid);
DROP FUNCTION IF EXISTS public.admin_create_plan_offer(uuid, text, integer, integer, integer, text);
DROP FUNCTION IF EXISTS public.reserve_plan_offer(text);
DROP FUNCTION IF EXISTS public.plan_offer_info(text, boolean);
DROP FUNCTION IF EXISTS public._reserve_plan_offer(uuid, uuid, text);
DROP FUNCTION IF EXISTS public._start_plan_offer(uuid, uuid);
DROP FUNCTION IF EXISTS public._plan_offer_state(public.plan_offers);
DROP FUNCTION IF EXISTS public._plan_offer_admin(uuid);

-- claim_invite_info as it was in 20270110000100_claim_invites.sql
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

    RETURN jsonb_build_object(
        'status', v_status,
        'mode', v_invite.mode,
        'business_id', v_business.id,
        'business_name', v_business.name,
        'region', v_business.region,
        'category', v_business.category,
        'expires_at', v_invite.expires_at
    );
END;
$$;
REVOKE ALL ON FUNCTION public.claim_invite_info(text, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.claim_invite_info(text, boolean) TO anon, authenticated, service_role;

ALTER TABLE public.claim_invites DROP COLUMN IF EXISTS offer_id;

-- The offer tables are kept (they hold the record of who got a free plan).
-- Drop them by hand only if you are sure:
--   DROP TABLE public.offer_redemptions; DROP TABLE public.plan_offers;

NOTIFY pgrst, 'reload schema';
