-- Score integrity: the public Gader Index can only move through votes and an
-- approved claim, the true score is no longer public, and a handful of votes
-- can't make 100.
--
-- What it changes
--   1. protect_business_scores (BEFORE INSERT OR UPDATE on businesses).
--      A signed-in member or visitor writing to businesses directly can't set
--      display_score, shadow_score, recommends, complains, total_votes or
--      claimed_by: on a new business they start at 0 / unclaimed, on an
--      update they keep their old values. Votes (submit_vote and the logs
--      trigger), claim approval (admin_approve_claim / admin_resolve_claim)
--      and server code still set them, because those run as the database
--      owner or the service role. Platform admins (super_admin, admin,
--      assistant_admin) keep direct control.
--   2. business_true_scores: the real score now lives here, readable only by
--      platform admins and the business's approved owner.
--      businesses.shadow_score now holds the same public value as
--      display_score, so nothing public shows the real score.
--   3. Every score counts as if it had a few extra neutral votes
--      (platform_config score_smoothing_votes, default 5): one recommend now
--      shows about 58, not 100. Unclaimed businesses still stay between 30
--      and 70; claiming shows the smoothed score.
--   4. handle_business_claim_update reads the smoothed score from
--      business_true_scores when a business is claimed or unclaimed.
--   5. Every business with votes is recalculated.
--
-- Rollback: supabase/rollback/20261227000100_score_integrity_rollback.sql

BEGIN;

-- 1. Setting ------------------------------------------------------------------
INSERT INTO public.platform_config (key, value)
VALUES ('score_smoothing_votes', '5'::jsonb)
ON CONFLICT (key) DO NOTHING;

CREATE OR REPLACE FUNCTION public._score_smoothing_votes()
RETURNS numeric
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_raw text;
BEGIN
    SELECT TRIM(BOTH '"' FROM value::text) INTO v_raw
    FROM public.platform_config WHERE key = 'score_smoothing_votes';
    IF v_raw IS NULL OR v_raw !~ '^\s*[0-9]+(\.[0-9]+)?\s*$' THEN
        RETURN 5;
    END IF;
    RETURN LEAST(GREATEST(v_raw::numeric, 0), 50);
END;
$function$;
REVOKE ALL ON FUNCTION public._score_smoothing_votes() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._score_smoothing_votes() TO service_role;

-- 2. Private true score -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.business_true_scores (
    business_id      uuid PRIMARY KEY REFERENCES public.businesses(id) ON DELETE CASCADE,
    raw_score        integer NOT NULL,
    smoothed_score   integer NOT NULL,
    recommend_weight numeric NOT NULL DEFAULT 0,
    total_weight     numeric NOT NULL DEFAULT 0,
    updated_at       timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.business_true_scores ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.business_true_scores FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.business_true_scores TO authenticated;
GRANT ALL ON public.business_true_scores TO service_role;

DROP POLICY IF EXISTS business_true_scores_admin_or_owner ON public.business_true_scores;
CREATE POLICY business_true_scores_admin_or_owner ON public.business_true_scores
    FOR SELECT TO authenticated
    USING (
        public.is_platform_admin()
        OR EXISTS (SELECT 1 FROM public.businesses b
                   WHERE b.id = business_true_scores.business_id
                     AND b.claimed_by = (SELECT auth.uid()))
    );

-- 3. Score calculation ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.refresh_business_gader_index(p_business_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_recommends integer;
    v_complains integer;
    v_recommend_weight numeric;
    v_total_weight numeric;
    v_raw integer;
    v_smoothed integer;
    v_k numeric := public._score_smoothing_votes();
    v_claimed_by uuid;
    v_display integer;
BEGIN
    IF p_business_id IS NULL THEN
        RETURN;
    END IF;

    -- A vote counts unless it is flagged (pending review) or has weight 0 (e.g. confirmed fraud).
    SELECT
        count(*) FILTER (WHERE interaction_type = 'recommend'),
        count(*) FILTER (WHERE interaction_type = 'complain'),
        COALESCE(sum(COALESCE(weight, 1)) FILTER (WHERE interaction_type = 'recommend'), 0),
        COALESCE(sum(COALESCE(weight, 1)), 0)
    INTO v_recommends, v_complains, v_recommend_weight, v_total_weight
    FROM public.logs
    WHERE business_id = p_business_id
      AND interaction_type IN ('recommend', 'complain')
      AND COALESCE(is_flagged, false) = false
      AND COALESCE(weight, 1) > 0;

    v_raw := CASE WHEN v_total_weight > 0
                  THEN round(v_recommend_weight / v_total_weight * 100)::integer
                  ELSE 50 END;
    -- As if every business also had v_k neutral votes (half recommend, half complain).
    v_smoothed := CASE WHEN v_total_weight + v_k > 0
                       THEN round((v_recommend_weight + v_k / 2) / (v_total_weight + v_k) * 100)::integer
                       ELSE 50 END;

    INSERT INTO public.business_true_scores AS t
        (business_id, raw_score, smoothed_score, recommend_weight, total_weight, updated_at)
    VALUES (p_business_id, v_raw, v_smoothed, v_recommend_weight, v_total_weight, now())
    ON CONFLICT (business_id) DO UPDATE
        SET raw_score = EXCLUDED.raw_score,
            smoothed_score = EXCLUDED.smoothed_score,
            recommend_weight = EXCLUDED.recommend_weight,
            total_weight = EXCLUDED.total_weight,
            updated_at = EXCLUDED.updated_at;

    SELECT claimed_by INTO v_claimed_by FROM public.businesses WHERE id = p_business_id;

    -- The veil: until a business is claimed its public Gader Index stays between 30 and 70.
    v_display := CASE WHEN v_claimed_by IS NOT NULL THEN v_smoothed
                      ELSE LEAST(70, GREATEST(30, v_smoothed)) END;

    UPDATE public.businesses
    SET total_votes = v_recommends + v_complains,
        recommends = v_recommends,
        complains = v_complains,
        -- shadow_score used to hold the true score and was public. It now mirrors
        -- the public value; the true score is in business_true_scores.
        shadow_score = v_display,
        display_score = v_display
    WHERE id = p_business_id;
END;
$function$;
REVOKE ALL ON FUNCTION public.refresh_business_gader_index(uuid) FROM PUBLIC, anon, authenticated;

-- 4. Claim / unclaim -----------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_business_claim_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_smoothed integer;
BEGIN
    IF NEW.claimed_by IS DISTINCT FROM OLD.claimed_by THEN
        SELECT smoothed_score INTO v_smoothed
        FROM public.business_true_scores WHERE business_id = NEW.id;

        -- No votes yet: leave the score as it is.
        IF v_smoothed IS NOT NULL THEN
            IF NEW.claimed_by IS NULL THEN
                -- Unclaimed again: back behind the veil.
                NEW.display_score := LEAST(70, GREATEST(30, v_smoothed));
            ELSE
                -- Claimed: show the smoothed score.
                NEW.display_score := v_smoothed;
            END IF;
            NEW.shadow_score := NEW.display_score;
        END IF;
    END IF;
    RETURN NEW;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.handle_business_claim_update() FROM PUBLIC, anon, authenticated;

-- 5. Direct writes can't set scores or claims ---------------------------------------------
-- Not SECURITY DEFINER on purpose: current_user must be the caller's role.
CREATE OR REPLACE FUNCTION public.protect_business_scores()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
BEGIN
    -- Votes, claim approval and server code run as the owner or service_role.
    IF current_user NOT IN ('authenticated', 'anon') THEN
        RETURN NEW;
    END IF;

    -- Platform admins keep direct control.
    IF EXISTS (SELECT 1 FROM public.profiles
               WHERE id = auth.uid()
                 AND role IN ('super_admin', 'admin', 'assistant_admin')) THEN
        RETURN NEW;
    END IF;

    IF TG_OP = 'INSERT' THEN
        NEW.display_score := 0;
        NEW.shadow_score := 0;
        NEW.recommends := 0;
        NEW.complains := 0;
        NEW.total_votes := 0;
        -- A business becomes claimed only when an admin approves the claim.
        NEW.claimed_by := NULL;
    ELSE
        NEW.display_score := OLD.display_score;
        NEW.shadow_score := OLD.shadow_score;
        NEW.recommends := OLD.recommends;
        NEW.complains := OLD.complains;
        NEW.total_votes := OLD.total_votes;
        NEW.claimed_by := OLD.claimed_by;
    END IF;
    RETURN NEW;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.protect_business_scores() FROM PUBLIC, anon, authenticated;

-- Name starts with trg_a_ so it runs before the other BEFORE triggers on businesses
-- (claim update, location quota), which then see the protected values.
DROP TRIGGER IF EXISTS trg_a_protect_business_scores ON public.businesses;
CREATE TRIGGER trg_a_protect_business_scores
    BEFORE INSERT OR UPDATE ON public.businesses
    FOR EACH ROW
    EXECUTE FUNCTION public.protect_business_scores();

-- 6. Recalculate every business with votes ------------------------------------------
DO $$
DECLARE b uuid;
BEGIN
    FOR b IN SELECT DISTINCT business_id FROM public.logs WHERE business_id IS NOT NULL LOOP
        PERFORM public.refresh_business_gader_index(b);
    END LOOP;
END $$;

COMMIT;
