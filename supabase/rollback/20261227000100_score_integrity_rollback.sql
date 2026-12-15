-- Rollback for 20261227000100_score_integrity.sql
-- Puts back the P3a score calculation (true score in businesses.shadow_score, no
-- smoothing), the old claim trigger, and removes the write protection, the
-- private table and the setting. Scores are recalculated.

BEGIN;

DROP TRIGGER IF EXISTS trg_a_protect_business_scores ON public.businesses;
DROP FUNCTION IF EXISTS public.protect_business_scores();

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
    v_shadow integer;
    v_claimed_by uuid;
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

    v_shadow := CASE WHEN v_total_weight > 0
                     THEN round(v_recommend_weight / v_total_weight * 100)::integer
                     ELSE 50 END;

    SELECT claimed_by INTO v_claimed_by FROM public.businesses WHERE id = p_business_id;

    UPDATE public.businesses
    SET total_votes = v_recommends + v_complains,
        recommends = v_recommends,
        complains = v_complains,
        shadow_score = v_shadow,
        -- The veil: until a business is claimed its public Gader Index stays between 30 and 70.
        display_score = CASE WHEN v_claimed_by IS NOT NULL THEN v_shadow
                             ELSE LEAST(70, GREATEST(30, v_shadow)) END
    WHERE id = p_business_id;
END;
$function$;
REVOKE ALL ON FUNCTION public.refresh_business_gader_index(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.handle_business_claim_update()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
    -- If ownership changes (e.g. gets claimed or unclaimed)
    IF NEW.claimed_by IS DISTINCT FROM OLD.claimed_by THEN
        IF NEW.claimed_by IS NULL THEN
            -- Re-apply the veil if unclaimed
            NEW.display_score = 
                CASE 
                    WHEN NEW.shadow_score > 70 THEN 70
                    WHEN NEW.shadow_score < 30 THEN 30
                    ELSE NEW.shadow_score
                END;
        ELSE
            -- Lift the veil if claimed
            NEW.display_score = NEW.shadow_score;
        END IF;
    END IF;
    
    RETURN NEW;
END;
$function$;

DROP TABLE IF EXISTS public.business_true_scores;
DROP FUNCTION IF EXISTS public._score_smoothing_votes();
DELETE FROM public.platform_config WHERE key = 'score_smoothing_votes';

DO $$
DECLARE b uuid;
BEGIN
    FOR b IN SELECT DISTINCT business_id FROM public.logs WHERE business_id IS NOT NULL LOOP
        PERFORM public.refresh_business_gader_index(b);
    END LOOP;
END $$;

COMMIT;
