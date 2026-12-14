-- ============================================================================
-- Migration: 20261219000100_g1_gader_ledger.sql
-- G1: Gader ledger, earning caps and stop switch.
--
--   1. public.gader_ledger: append-only record of every change to
--      profiles.gader_points. One row per change, with the reason, the amount
--      asked for, the amount credited, the balance after, who made the change
--      and which database function made it. The asset column is fixed to
--      'GADER' (Gader stays non-cash and non-transferable, D-18).
--   2. One BEFORE UPDATE trigger on profiles (zz_gader_ledger, last in name
--      order so it sees the final value) records every change, whatever
--      function or statement made it. No existing writer is rewritten: the
--      reason is read from the call stack (submit_vote -> vote, and so on),
--      or from the transaction setting tagdeer.gader_reason when set.
--   3. Earning caps: Gader earned from votes, helpful votes, coupon
--      redemptions, walk-in scans and business listing is limited per rolling
--      24 hours and 7 days (platform_config gader_daily_earn_cap, default 150,
--      and gader_weekly_earn_cap, default 600). Earning above a cap is credited
--      only up to the cap; the rest is recorded as capped, never raised as an
--      error, so submit_vote and redeem_coupon never fail because of a cap.
--   4. Stop switch: platform_config gader_earning_paused (default false).
--      When true, those earning sources credit nothing (recorded as paused).
--      Admin adjustments, fraud clawbacks and the push opt-in bonus are never
--      capped or paused, so their own bookkeeping stays exact.
--   5. admin_manage_user_gader now requires a reason and records it, with the
--      admin's id, on the ledger row.
--   6. Opening balances: one opening_balance row per profile that already has
--      Gader, so the ledger sums to every current balance.
--   7. public.gader_ledger_mismatches(): admin check that every balance equals
--      the sum of its ledger rows.
--
-- Idempotent: safe to run more than once.
-- Rollback: supabase/rollback/20261219000100_g1_gader_ledger_rollback.sql
-- ============================================================================

-- 1. Config keys (jsonb values, like the rest of platform_config)
INSERT INTO public.platform_config (key, value) VALUES
    ('gader_daily_earn_cap',  '150'::jsonb),
    ('gader_weekly_earn_cap', '600'::jsonb),
    ('gader_earning_paused',  'false'::jsonb)
ON CONFLICT (key) DO NOTHING;

-- 2. Ledger table
CREATE TABLE IF NOT EXISTS public.gader_ledger (
    id              bigserial PRIMARY KEY,
    profile_id      uuid        NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    asset           text        NOT NULL DEFAULT 'GADER',
    amount          numeric     NOT NULL,
    requested       numeric     NOT NULL,
    balance_after   numeric     NOT NULL,
    reason          text        NOT NULL,
    capped          text,
    source_function text,
    actor_id        uuid,
    db_role         text        NOT NULL DEFAULT session_user,
    note            text,
    created_at      timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT gader_ledger_asset_check CHECK (asset = 'GADER'),
    CONSTRAINT gader_ledger_nonzero_check CHECK (amount <> 0 OR requested <> 0),
    CONSTRAINT gader_ledger_capped_check CHECK (capped IS NULL OR capped IN ('daily_cap', 'weekly_cap', 'paused')),
    CONSTRAINT gader_ledger_reason_check CHECK (reason IN (
        'opening_balance', 'vote', 'helpful_vote', 'coupon_redemption', 'walk_in_scan',
        'business_creation', 'push_opt_in', 'push_opt_out', 'fraud_clawback',
        'fraud_reversal', 'admin_adjustment', 'account_purge', 'service_adjustment',
        'direct_update', 'other'
    ))
);

CREATE INDEX IF NOT EXISTS gader_ledger_profile_created_idx
    ON public.gader_ledger (profile_id, created_at DESC);

COMMENT ON TABLE public.gader_ledger IS
    'Append-only record of every change to profiles.gader_points (G1). Gader is non-cash and non-transferable (D-18).';

-- 3. Append-only: no UPDATE; DELETE only when the profile itself is gone
--    (ON DELETE CASCADE from an account deletion or purge).
CREATE OR REPLACE FUNCTION public.gader_ledger_append_only()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $function$
BEGIN
    IF TG_OP = 'DELETE' THEN
        IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = OLD.profile_id) THEN
            RETURN OLD;
        END IF;
    END IF;
    RAISE EXCEPTION 'gader_ledger is append-only (% not allowed)', TG_OP USING ERRCODE = '42501';
END;
$function$;

DROP TRIGGER IF EXISTS trg_gader_ledger_append_only ON public.gader_ledger;
CREATE TRIGGER trg_gader_ledger_append_only
    BEFORE UPDATE OR DELETE ON public.gader_ledger
    FOR EACH ROW EXECUTE FUNCTION public.gader_ledger_append_only();

DROP TRIGGER IF EXISTS trg_gader_ledger_no_truncate ON public.gader_ledger;
CREATE TRIGGER trg_gader_ledger_no_truncate
    BEFORE TRUNCATE ON public.gader_ledger
    FOR EACH STATEMENT EXECUTE FUNCTION public.gader_ledger_append_only();

-- 4. Access: users read their own rows, staff read all. Nobody writes directly.
ALTER TABLE public.gader_ledger ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.gader_ledger FROM anon, authenticated;
GRANT SELECT ON public.gader_ledger TO authenticated;
REVOKE ALL ON SEQUENCE public.gader_ledger_id_seq FROM anon, authenticated;

DROP POLICY IF EXISTS gader_ledger_select_own ON public.gader_ledger;
CREATE POLICY gader_ledger_select_own ON public.gader_ledger
    FOR SELECT TO authenticated
    USING (profile_id = auth.uid());

DROP POLICY IF EXISTS gader_ledger_select_admin ON public.gader_ledger;
CREATE POLICY gader_ledger_select_admin ON public.gader_ledger
    FOR SELECT TO authenticated
    USING (public.is_platform_admin());

-- 5. Helpers
-- Numeric value of a platform_config key, or the default when missing or not a number.
CREATE OR REPLACE FUNCTION public._gader_config_number(p_key text, p_default numeric)
RETURNS numeric
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
    v jsonb;
BEGIN
    SELECT value INTO v FROM public.platform_config WHERE key = p_key;
    IF v IS NULL OR jsonb_typeof(v) = 'null' THEN
        RETURN p_default;
    END IF;
    RETURN (v #>> '{}')::numeric;
EXCEPTION WHEN others THEN
    RETURN p_default;
END;
$function$;

CREATE OR REPLACE FUNCTION public._gader_config_switch(p_key text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
    v jsonb;
BEGIN
    SELECT value INTO v FROM public.platform_config WHERE key = p_key;
    IF v IS NULL THEN
        RETURN false;
    END IF;
    RETURN lower(v #>> '{}') IN ('true', '1', 'on', 'yes');
EXCEPTION WHEN others THEN
    RETURN false;
END;
$function$;

-- Reason for a change, from tagdeer.gader_reason or from the innermost
-- database function on the call stack.
CREATE OR REPLACE FUNCTION public._gader_reason_for(p_function text, p_delta numeric)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $function$
    SELECT CASE p_function
        WHEN 'submit_vote'                 THEN 'vote'
        WHEN 'handle_log_vote_interaction' THEN 'helpful_vote'
        WHEN 'redeem_coupon'               THEN 'coupon_redemption'
        WHEN '_record_walk_in_scan'        THEN 'walk_in_scan'
        WHEN 'reward_business_creation'    THEN 'business_creation'
        WHEN '_reconcile_push_gader'       THEN CASE WHEN p_delta >= 0 THEN 'push_opt_in' ELSE 'push_opt_out' END
        WHEN '_confirm_vote_fraud'         THEN 'fraud_clawback'
        WHEN 'admin_reverse_vote_fraud'    THEN 'fraud_reversal'
        WHEN 'admin_manage_user_gader'     THEN 'admin_adjustment'
        WHEN 'admin_purge_user'            THEN 'account_purge'
        WHEN 'increment_gader_points'      THEN 'service_adjustment'
        ELSE CASE WHEN p_function IS NULL THEN 'direct_update' ELSE 'other' END
    END;
$function$;

-- Reasons that count as earning: capped and stopped by the switch.
CREATE OR REPLACE FUNCTION public._gader_is_earning(p_reason text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
AS $function$
    SELECT p_reason IN ('vote', 'helpful_vote', 'coupon_redemption', 'walk_in_scan', 'business_creation');
$function$;

-- 6. The trigger that records (and, for earning, caps) every balance change.
CREATE OR REPLACE FUNCTION public.gader_ledger_capture()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
    v_old       numeric := COALESCE(OLD.gader_points, 0);
    v_new       numeric := COALESCE(NEW.gader_points, 0);
    v_requested numeric;
    v_amount    numeric;
    v_ctx       text;
    v_function  text;
    v_reason    text;
    v_capped    text;
    v_day_cap   numeric;
    v_week_cap  numeric;
    v_day_sum   numeric;
    v_week_sum  numeric;
    v_room      numeric;
    v_actor     uuid;
    v_db_role   text := COALESCE(NULLIF(current_setting('role', true), 'none'), session_user);
BEGIN
    v_requested := v_new - v_old;
    IF v_requested = 0 THEN
        RETURN NEW;
    END IF;

    -- Which database function made this change (innermost first, skipping this one).
    GET DIAGNOSTICS v_ctx = PG_CONTEXT;
    SELECT m[1] INTO v_function
    FROM regexp_matches(v_ctx, 'function "?(?:public\.)?([A-Za-z_][A-Za-z0-9_]*)[("]', 'g') AS m
    WHERE m[1] NOT IN ('gader_ledger_capture')
    LIMIT 1;

    v_reason := NULLIF(current_setting('tagdeer.gader_reason', true), '');
    IF v_reason IS NULL OR v_reason NOT IN (
        'vote', 'helpful_vote', 'coupon_redemption', 'walk_in_scan', 'business_creation',
        'push_opt_in', 'push_opt_out', 'fraud_clawback', 'fraud_reversal', 'admin_adjustment',
        'account_purge', 'service_adjustment', 'direct_update', 'other'
    ) THEN
        v_reason := public._gader_reason_for(v_function, v_requested);
    END IF;

    v_amount := v_requested;

    -- Caps and stop switch apply to earning only. They never raise.
    IF v_requested > 0 AND public._gader_is_earning(v_reason) THEN
        BEGIN
            IF public._gader_config_switch('gader_earning_paused') THEN
                v_amount := 0;
                v_capped := 'paused';
            ELSE
                v_day_cap  := public._gader_config_number('gader_daily_earn_cap', 150);
                v_week_cap := public._gader_config_number('gader_weekly_earn_cap', 600);

                SELECT COALESCE(SUM(amount) FILTER (WHERE created_at > now() - interval '24 hours'), 0),
                       COALESCE(SUM(amount), 0)
                INTO v_day_sum, v_week_sum
                FROM public.gader_ledger
                WHERE profile_id = NEW.id
                  AND amount > 0
                  AND reason IN ('vote', 'helpful_vote', 'coupon_redemption', 'walk_in_scan', 'business_creation')
                  AND created_at > now() - interval '7 days';

                IF v_day_cap IS NOT NULL AND v_day_cap >= 0 THEN
                    v_room := GREATEST(v_day_cap - v_day_sum, 0);
                    IF v_amount > v_room THEN
                        v_amount := v_room;
                        v_capped := 'daily_cap';
                    END IF;
                END IF;
                IF v_week_cap IS NOT NULL AND v_week_cap >= 0 THEN
                    v_room := GREATEST(v_week_cap - v_week_sum, 0);
                    IF v_amount > v_room THEN
                        v_amount := v_room;
                        v_capped := 'weekly_cap';
                    END IF;
                END IF;
            END IF;
        EXCEPTION WHEN others THEN
            v_amount := v_requested;
            v_capped := NULL;
        END;
        NEW.gader_points := v_old + v_amount;
    END IF;

    BEGIN
        v_actor := auth.uid();
    EXCEPTION WHEN others THEN
        v_actor := NULL;
    END;

    INSERT INTO public.gader_ledger
        (profile_id, amount, requested, balance_after, reason, capped, source_function, actor_id, db_role, note)
    VALUES
        (NEW.id, v_amount, v_requested, v_old + v_amount, v_reason, v_capped, v_function, v_actor,
         v_db_role, NULLIF(left(current_setting('tagdeer.gader_note', true), 500), ''));

    RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.gader_ledger_capture() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS zz_gader_ledger ON public.profiles;
CREATE TRIGGER zz_gader_ledger
    BEFORE UPDATE OF gader_points ON public.profiles
    FOR EACH ROW
    WHEN (OLD.gader_points IS DISTINCT FROM NEW.gader_points)
    EXECUTE FUNCTION public.gader_ledger_capture();

-- A profile created with Gader already on it (not done by the app today).
CREATE OR REPLACE FUNCTION public.gader_ledger_capture_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
BEGIN
    INSERT INTO public.gader_ledger (profile_id, amount, requested, balance_after, reason, db_role)
    VALUES (NEW.id, NEW.gader_points, NEW.gader_points, NEW.gader_points, 'opening_balance',
            COALESCE(NULLIF(current_setting('role', true), 'none'), session_user));
    RETURN NULL;
END;
$function$;

REVOKE ALL ON FUNCTION public.gader_ledger_capture_insert() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS zz_gader_ledger_insert ON public.profiles;
CREATE TRIGGER zz_gader_ledger_insert
    AFTER INSERT ON public.profiles
    FOR EACH ROW
    WHEN (COALESCE(NEW.gader_points, 0) <> 0)
    EXECUTE FUNCTION public.gader_ledger_capture_insert();

-- 7. Admin adjustments: reason required and recorded with the admin's id.
CREATE OR REPLACE FUNCTION public.admin_manage_user_gader(p_user_id uuid, p_amount numeric, p_reason text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
BEGIN
    -- Ensure caller is admin
    IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin') THEN
        RAISE EXCEPTION 'Unauthorized';
    END IF;

    IF p_reason IS NULL OR btrim(p_reason) = '' THEN
        RAISE EXCEPTION 'A reason is required for a Gader adjustment' USING ERRCODE = '22023';
    END IF;

    PERFORM set_config('tagdeer.gader_reason', 'admin_adjustment', true);
    PERFORM set_config('tagdeer.gader_note', left(btrim(p_reason), 500), true);

    UPDATE public.profiles
    SET gader_points = GREATEST(gader_points + p_amount, 0)
    WHERE id = p_user_id;

    PERFORM set_config('tagdeer.gader_reason', '', true);
    PERFORM set_config('tagdeer.gader_note', '', true);
END;
$function$;

-- 8. Opening balances (once per profile that has Gader and no ledger rows yet).
INSERT INTO public.gader_ledger (profile_id, amount, requested, balance_after, reason, note, db_role)
SELECT p.id, p.gader_points, p.gader_points, p.gader_points, 'opening_balance',
       'Balance when the ledger started', current_user
FROM public.profiles p
WHERE COALESCE(p.gader_points, 0) <> 0
  AND NOT EXISTS (SELECT 1 FROM public.gader_ledger l WHERE l.profile_id = p.id);

-- 9. Reconciliation check for staff: balances that differ from their ledger sum.
CREATE OR REPLACE FUNCTION public.gader_ledger_mismatches()
RETURNS TABLE (profile_id uuid, balance numeric, ledger_sum numeric)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $function$
BEGIN
    -- Staff, the service role, or a direct database session (not anon/authenticated).
    IF NOT public.is_platform_admin()
       AND COALESCE(current_setting('role', true), 'none') IN ('anon', 'authenticated') THEN
        RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
    END IF;
    RETURN QUERY
    SELECT p.id, COALESCE(p.gader_points, 0)::numeric, COALESCE(s.total, 0)::numeric
    FROM public.profiles p
    LEFT JOIN (SELECT l.profile_id AS pid, SUM(l.amount) AS total
               FROM public.gader_ledger l GROUP BY l.profile_id) s ON s.pid = p.id
    WHERE COALESCE(p.gader_points, 0) <> COALESCE(s.total, 0);
END;
$function$;

REVOKE ALL ON FUNCTION public.gader_ledger_mismatches() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.gader_ledger_mismatches() TO authenticated, service_role;
