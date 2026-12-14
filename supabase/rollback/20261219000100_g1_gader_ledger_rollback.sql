-- ============================================================================
-- Rollback for 20261219000100_g1_gader_ledger.sql
-- Removes the ledger, caps and stop switch. Balances in profiles.gader_points
-- are not touched. The ledger history is lost: export it first if needed:
--   COPY (SELECT * FROM public.gader_ledger ORDER BY id) TO STDOUT WITH CSV HEADER;
-- ============================================================================

BEGIN;

DROP TRIGGER IF EXISTS zz_gader_ledger ON public.profiles;
DROP TRIGGER IF EXISTS zz_gader_ledger_insert ON public.profiles;
DROP FUNCTION IF EXISTS public.gader_ledger_capture();
DROP FUNCTION IF EXISTS public.gader_ledger_capture_insert();
DROP FUNCTION IF EXISTS public.gader_ledger_mismatches();

-- The append-only trigger blocks deletes, so drop the table with its triggers.
DROP TABLE IF EXISTS public.gader_ledger;
DROP FUNCTION IF EXISTS public.gader_ledger_append_only();

DROP FUNCTION IF EXISTS public._gader_is_earning(text);
DROP FUNCTION IF EXISTS public._gader_reason_for(text, numeric);
DROP FUNCTION IF EXISTS public._gader_config_switch(text);
DROP FUNCTION IF EXISTS public._gader_config_number(text, numeric);

-- admin_manage_user_gader as it was before G1 (reason not required or stored).
CREATE OR REPLACE FUNCTION public.admin_manage_user_gader(p_user_id uuid, p_amount numeric, p_reason text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin') THEN
        RAISE EXCEPTION 'Unauthorized';
    END IF;
    UPDATE public.profiles
    SET gader_points = GREATEST(gader_points + p_amount, 0)
    WHERE id = p_user_id;
END;
$function$;

DELETE FROM public.platform_config
WHERE key IN ('gader_daily_earn_cap', 'gader_weekly_earn_cap', 'gader_earning_paused');

DELETE FROM supabase_migrations.schema_migrations
WHERE version = '20261219000100';

COMMIT;
