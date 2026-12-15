-- Rollback for 20261228000100_vote_lock_no_floor.sql
-- Puts back the member vote policies and the 30% floor, then recalculates.
-- It restores production's policies; the test database's old "Public can insert
-- logs." policy is not put back. admin_read_all_logs is left in place.

BEGIN;

DROP POLICY IF EXISTS auth_insert_logs ON public.logs;
CREATE POLICY auth_insert_logs ON public.logs
    FOR INSERT TO authenticated
    WITH CHECK (profile_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS auth_update_own_logs ON public.logs;
CREATE POLICY auth_update_own_logs ON public.logs
    FOR UPDATE TO authenticated
    USING (profile_id = (SELECT auth.uid()))
    WITH CHECK (profile_id = (SELECT auth.uid()));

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

REVOKE ALL ON FUNCTION public.refresh_business_gader_index(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.handle_business_claim_update() FROM PUBLIC, anon, authenticated;

-- 3. Recalculate every business with votes ------------------------------------------
DO $$
DECLARE b uuid;
BEGIN
    FOR b IN SELECT DISTINCT business_id FROM public.logs WHERE business_id IS NOT NULL LOOP
        PERFORM public.refresh_business_gader_index(b);
    END LOOP;
END $$;

COMMIT;
