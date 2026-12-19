-- Rollback for 20270115000100_verified_draws.sql (Verified Draws D1+D2)

BEGIN;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
        BEGIN PERFORM cron.unschedule('process_ended_draws'); EXCEPTION WHEN others THEN NULL; END;
    END IF;
EXCEPTION WHEN others THEN NULL;
END $$;

DROP TRIGGER IF EXISTS trg_platform_draw_on_vote ON public.logs;
DROP FUNCTION IF EXISTS public.platform_draw_on_vote();
DROP FUNCTION IF EXISTS public.merchant_list_draws(uuid);
DROP FUNCTION IF EXISTS public.counter_draws_for_visit(uuid, uuid);
DROP FUNCTION IF EXISTS public.get_draw_details(uuid);
DROP FUNCTION IF EXISTS public.list_public_draws(uuid, text);
DROP FUNCTION IF EXISTS public.redraw_expired_winner(uuid);
DROP FUNCTION IF EXISTS public.verify_draw_winner_claim(text, uuid);
DROP FUNCTION IF EXISTS public.process_ended_draws();
DROP FUNCTION IF EXISTS public.execute_draw(uuid);
DROP FUNCTION IF EXISTS public.award_walk_in_draw_entry(uuid, uuid);
DROP FUNCTION IF EXISTS public.join_draw(uuid);
DROP FUNCTION IF EXISTS public.admin_list_draws(uuid);
DROP FUNCTION IF EXISTS public.admin_cancel_draw(uuid, uuid);
DROP FUNCTION IF EXISTS public.admin_create_platform_draw(uuid, text, text, timestamptz, text, text, jsonb, text, integer, integer, integer, text, text, text);
DROP FUNCTION IF EXISTS public.cancel_business_draw(uuid);
DROP FUNCTION IF EXISTS public.create_business_draw(uuid, text, text, timestamptz, text, text, jsonb, text, integer, integer, integer, text, text, text);
DROP FUNCTION IF EXISTS public._draw_make_code(text);
DROP FUNCTION IF EXISTS public._mask_winner_name(text);
DROP FUNCTION IF EXISTS public._draw_tier_meets_min(text, text);
DROP FUNCTION IF EXISTS public._draw_entry_weight(text, jsonb, text);
DROP FUNCTION IF EXISTS public._draw_sanitize_tier_weights(jsonb);
DROP FUNCTION IF EXISTS public._draw_plan_limit(uuid);

DROP TABLE IF EXISTS public.draw_winners;
DROP TABLE IF EXISTS public.draw_entries;
DROP TABLE IF EXISTS public.draws;

COMMIT;
NOTIFY pgrst, 'reload schema';
