-- Rollback for 20261215000100_vote_audit_p3a.sql. Only if the owner asks.
-- Puts back the two score triggers exactly as before (the last one to run ignored weights and
-- flags), removes the ban check, the audit tables and functions, and the nightly job.
-- WARNING: drops vote_audit_* tables (their history is lost). A confirmed case's effects
-- (zeroed votes, voided coupons, banned account) are NOT undone: reverse those cases in the
-- admin page first.
-- Afterwards: DELETE FROM supabase_migrations.schema_migrations WHERE version = '20261215000100';

BEGIN;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
        PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'run_vote_audit';
    END IF;
END $$;

DROP TRIGGER IF EXISTS trg_block_votes_from_banned_accounts ON public.logs;
DROP FUNCTION IF EXISTS public.block_votes_from_banned_accounts();

DROP FUNCTION IF EXISTS public.admin_confirm_vote_fraud(uuid, text);
DROP FUNCTION IF EXISTS public.admin_dismiss_vote_case(uuid, text);
DROP FUNCTION IF EXISTS public.admin_reverse_vote_fraud(uuid, text);
DROP FUNCTION IF EXISTS public.run_vote_audit(integer);
DROP FUNCTION IF EXISTS public._is_vote_audit_decider();
DROP TABLE IF EXISTS public.vote_audit_actions;
DROP TABLE IF EXISTS public.vote_audit_cases;
DROP TABLE IF EXISTS public.vote_audit_signals;
DROP FUNCTION IF EXISTS public.vote_audit_actions_append_only();

-- Score triggers as they were.
CREATE OR REPLACE FUNCTION update_business_score()
RETURNS TRIGGER AS $$
DECLARE
    v_business_id UUID;
    v_total_votes BIGINT;
    v_recommends BIGINT;
    v_complains BIGINT;
    
    v_total_weight FLOAT := 0;
    v_recommends_weight FLOAT := 0;
    v_shadow_score INTEGER;
    v_claimed_by UUID;
BEGIN
    IF TG_OP = 'INSERT' THEN
        v_business_id := NEW.business_id;
    ELSIF TG_OP = 'UPDATE' THEN
        v_business_id := NEW.business_id;
    ELSIF TG_OP = 'DELETE' THEN
        v_business_id := OLD.business_id;
    END IF;

    -- 1. Get raw counts
    SELECT 
        COUNT(*),
        COUNT(*) FILTER (WHERE interaction_type = 'recommend'),
        COUNT(*) FILTER (WHERE interaction_type = 'complain')
    INTO v_total_votes, v_recommends, v_complains
    FROM public.logs 
    WHERE business_id = v_business_id;

    -- 2. Calculate weighted score (1.2x weight for redeemed users)
    SELECT 
        COALESCE(SUM(
            CASE 
                WHEN EXISTS (
                    SELECT 1 FROM public.user_coupons uc
                    JOIN public.merchant_coupons mc ON mc.id = uc.campaign_id
                    WHERE mc.business_id = l.business_id 
                      AND uc.user_id = l.profile_id
                      AND uc.status = 'REDEEMED'
                ) THEN 1.2
                ELSE 1.0
            END
        ), 0),
        COALESCE(SUM(
            CASE 
                WHEN l.interaction_type = 'recommend' THEN 
                    CASE 
                        WHEN EXISTS (
                            SELECT 1 FROM public.user_coupons uc
                            JOIN public.merchant_coupons mc ON mc.id = uc.campaign_id
                            WHERE mc.business_id = l.business_id 
                              AND uc.user_id = l.profile_id
                              AND uc.status = 'REDEEMED'
                        ) THEN 1.2
                        ELSE 1.0
                    END
                ELSE 0
            END
        ), 0)
    INTO v_total_weight, v_recommends_weight
    FROM public.logs l
    WHERE l.business_id = v_business_id;

    -- 3. Calculate the shadow score using weights
    IF v_total_weight = 0 THEN
        v_shadow_score := 50; -- Default neutral
    ELSE
        v_shadow_score := ROUND((v_recommends_weight / v_total_weight) * 100)::INTEGER;
    END IF;

    -- 4. Update the core stats on the business
    UPDATE public.businesses
    SET 
        total_votes = v_total_votes,
        recommends = v_recommends,
        complains = v_complains,
        shadow_score = v_shadow_score
    WHERE id = v_business_id;

    -- 5. Fetch the ownership status to apply the Veil clamp
    SELECT claimed_by INTO v_claimed_by
    FROM public.businesses
    WHERE id = v_business_id;

    IF v_claimed_by IS NULL THEN
        -- Business is Unclaimed (Apply Veil)
        UPDATE public.businesses
        SET display_score = 
            CASE 
                WHEN v_shadow_score > 70 THEN 70
                WHEN v_shadow_score < 30 THEN 30
                ELSE v_shadow_score
            END
        WHERE id = v_business_id;
    ELSE
        -- Business is Claimed (Lift Veil)
        UPDATE public.businesses
        SET display_score = v_shadow_score
        WHERE id = v_business_id;
    END IF;

    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION recalculate_business_scores()
RETURNS TRIGGER AS $$
DECLARE
    v_recommends INT;
    v_complains INT;
    v_total INT;
    v_display_score NUMERIC;
    v_target_business_id UUID;
BEGIN
    v_target_business_id := COALESCE(NEW.business_id, OLD.business_id);

    -- Count weighted votes — EXCLUDING flagged logs
    SELECT
        COALESCE(SUM(CASE WHEN interaction_type = 'recommend' THEN COALESCE(weight, 1) ELSE 0 END), 0),
        COALESCE(SUM(CASE WHEN interaction_type = 'complain'  THEN COALESCE(weight, 1) ELSE 0 END), 0)
    INTO v_recommends, v_complains
    FROM logs
    WHERE business_id = v_target_business_id
      AND (is_flagged IS NULL OR is_flagged = false);

    v_total := v_recommends + v_complains;

    -- Display score: percentage of positive weighted votes (0-100)
    IF v_total > 0 THEN
        v_display_score := ROUND((v_recommends::NUMERIC / v_total) * 100, 1);
    ELSE
        v_display_score := NULL;
    END IF;

    -- Update the business row (fires real-time subscription)
    UPDATE businesses SET
        recommends = (SELECT COUNT(*) FROM logs WHERE business_id = v_target_business_id AND interaction_type = 'recommend' AND (is_flagged IS NULL OR is_flagged = false)),
        complains = (SELECT COUNT(*) FROM logs WHERE business_id = v_target_business_id AND interaction_type = 'complain' AND (is_flagged IS NULL OR is_flagged = false)),
        shadow_score = v_recommends - v_complains,
        display_score = v_display_score
    WHERE id = v_target_business_id;

    RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_update_business_score ON public.logs;
CREATE TRIGGER trg_update_business_score
    AFTER INSERT OR UPDATE OR DELETE ON public.logs
    FOR EACH ROW EXECUTE FUNCTION update_business_score();
DROP TRIGGER IF EXISTS trg_recalculate_scores ON public.logs;
CREATE TRIGGER trg_recalculate_scores
    AFTER INSERT OR UPDATE OR DELETE ON public.logs
    FOR EACH ROW EXECUTE FUNCTION recalculate_business_scores();
DROP FUNCTION IF EXISTS public.refresh_business_gader_index(uuid);

-- The redeemed-coupon notification without the reverse guard is harmless to keep; the guard only
-- reads a setting nothing sets any more.

COMMIT;
