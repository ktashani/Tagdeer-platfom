-- P7a: nightly loyalty numbers for the admin "Loyalty health" page.
--
-- What it adds
--   1. loyalty_daily_metrics: one row per day, metric and dimension (a channel,
--      a tier, a reason or a program). Counts and sums only. No profile ids,
--      names, phones or codes are stored.
--   2. compute_loyalty_metrics(day, snapshot): fills one Libya-time day. Flows
--      (coupons issued, redeemed, Gader earned, cap hits ...) can be rebuilt for
--      any past day. Snapshots (Gader still unspent, open coupons, members per
--      tier, code stock ...) describe "now", so they are only written when the
--      run is for today or yesterday.
--   3. A pg_cron job, loyalty_daily_metrics, at 00:05 Libya time (22:05 UTC)
--      that fills the day that just ended.
--   4. admin_loyalty_health(days): what the admin page reads. Admins only.
--   5. admin_refresh_loyalty_metrics(): "Refresh now" button. super_admin and
--      admin only. Recomputes today so far.
--   6. A backfill of the last 30 days of flows (no snapshots for past days).
--
-- Reads existing tables only; changes none of them.
-- Rollback: supabase/rollback/20261224000100_p7a_loyalty_metrics_rollback.sql

BEGIN;

-- ── 1. Table ───────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.loyalty_daily_metrics (
    day         date        NOT NULL,
    metric      text        NOT NULL CHECK (metric ~ '^[a-z0-9_]{1,64}$'),
    dim         text        NOT NULL DEFAULT 'all' CHECK (length(dim) BETWEEN 1 AND 64),
    value       numeric     NOT NULL,
    computed_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (day, metric, dim)
);

COMMENT ON TABLE public.loyalty_daily_metrics IS
    'P7a: nightly loyalty numbers per Libya-time day. Aggregates only, no member identity. Filled by compute_loyalty_metrics().';

ALTER TABLE public.loyalty_daily_metrics ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.loyalty_daily_metrics FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.loyalty_daily_metrics TO service_role;

-- ── 2. Helpers ─────────────────────────────────────────────────────────────
-- Coupon source as stored on user_coupons -> the channel names used everywhere
-- else (merchant_coupons.channel, redemption_events.channel).
CREATE OR REPLACE FUNCTION public._loyalty_channel_of_source(p_source text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path TO ''
AS $function$
    SELECT CASE p_source
        WHEN 'POOL'       THEN 'pool'
        WHEN 'VIP_SCAN'   THEN 'walk_in'
        WHEN 'RESOLUTION' THEN 'apology'
        WHEN 'COUNTER'    THEN 'counter'
        WHEN 'DIRECT'     THEN 'direct'
        ELSE COALESCE(lower(p_source), 'unknown')
    END;
$function$;
REVOKE ALL ON FUNCTION public._loyalty_channel_of_source(text) FROM PUBLIC, anon, authenticated;

-- Today's date in Libya.
CREATE OR REPLACE FUNCTION public._loyalty_today()
RETURNS date
LANGUAGE sql
STABLE
SET search_path TO ''
AS $function$
    SELECT (now() AT TIME ZONE 'Africa/Tripoli')::date;
$function$;
REVOKE ALL ON FUNCTION public._loyalty_today() FROM PUBLIC, anon, authenticated;

-- ── 3. Compute one day ─────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.compute_loyalty_metrics(
    p_day date DEFAULT NULL,
    p_snapshot boolean DEFAULT true
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_day   date := COALESCE(p_day, public._loyalty_today() - 1);
    v_from  timestamptz := (v_day::timestamp) AT TIME ZONE 'Africa/Tripoli';
    v_to    timestamptz := ((v_day + 1)::timestamp) AT TIME ZONE 'Africa/Tripoli';
    v_snap  boolean := COALESCE(p_snapshot, true) AND v_day >= public._loyalty_today() - 1;
    v_rows  integer;
BEGIN
    IF v_day > public._loyalty_today() THEN
        RAISE EXCEPTION 'compute_loyalty_metrics: % is in the future', v_day;
    END IF;

    -- Flows are rebuilt; snapshots are kept unless this run takes new ones.
    IF v_snap THEN
        DELETE FROM public.loyalty_daily_metrics WHERE day = v_day;
    ELSE
        DELETE FROM public.loyalty_daily_metrics
        WHERE day = v_day
          AND metric NOT IN ('gader_outstanding', 'members_by_tier', 'open_coupons',
                             'open_vote_audit_cases', 'push_subscriptions',
                             'push_subscriptions_failing', 'codes_available',
                             'codes_issued_7d');
    END IF;

    -- Top of the funnel: ratings, walk-in scans, new members.
    INSERT INTO public.loyalty_daily_metrics (day, metric, dim, value)
    SELECT v_day, 'ratings_given', COALESCE(l.interaction_type, 'other'), count(*)
    FROM public.logs l
    WHERE l.created_at >= v_from AND l.created_at < v_to
    GROUP BY 3;

    INSERT INTO public.loyalty_daily_metrics (day, metric, dim, value)
    SELECT v_day, 'walk_in_scans', CASE WHEN bi.earned_points THEN 'counted' ELSE 'not_counted' END, count(*)
    FROM public.business_interactions bi
    WHERE bi.interaction_type = 'scan' AND bi.created_at >= v_from AND bi.created_at < v_to
    GROUP BY 3;

    INSERT INTO public.loyalty_daily_metrics (day, metric, dim, value)
    SELECT v_day, 'new_members', 'all', count(*)
    FROM public.profiles p
    WHERE p.created_at >= v_from AND p.created_at < v_to;

    -- Gader: earned by reason, removed by reason, cap hits, active earners.
    INSERT INTO public.loyalty_daily_metrics (day, metric, dim, value)
    SELECT v_day, 'gader_earned', g.reason, sum(g.amount)
    FROM public.gader_ledger g
    WHERE g.created_at >= v_from AND g.created_at < v_to
      AND g.asset = 'GADER' AND g.amount > 0
      AND public._gader_is_earning(g.reason)
    GROUP BY 3;

    INSERT INTO public.loyalty_daily_metrics (day, metric, dim, value)
    SELECT v_day, 'gader_given_other', g.reason, sum(g.amount)
    FROM public.gader_ledger g
    WHERE g.created_at >= v_from AND g.created_at < v_to
      AND g.asset = 'GADER' AND g.amount > 0
      AND NOT public._gader_is_earning(g.reason)
      AND g.reason <> 'opening_balance'
    GROUP BY 3;

    INSERT INTO public.loyalty_daily_metrics (day, metric, dim, value)
    SELECT v_day, 'gader_removed', g.reason, -sum(g.amount)
    FROM public.gader_ledger g
    WHERE g.created_at >= v_from AND g.created_at < v_to
      AND g.asset = 'GADER' AND g.amount < 0
    GROUP BY 3;

    INSERT INTO public.loyalty_daily_metrics (day, metric, dim, value)
    SELECT v_day, 'members_hit_cap', g.capped, count(DISTINCT g.profile_id)
    FROM public.gader_ledger g
    WHERE g.created_at >= v_from AND g.created_at < v_to
      AND g.capped IS NOT NULL
    GROUP BY 3;

    INSERT INTO public.loyalty_daily_metrics (day, metric, dim, value)
    SELECT v_day, 'gader_capped_away', g.capped, sum(g.requested - g.amount)
    FROM public.gader_ledger g
    WHERE g.created_at >= v_from AND g.created_at < v_to
      AND g.capped IS NOT NULL AND g.requested > g.amount
    GROUP BY 3;

    INSERT INTO public.loyalty_daily_metrics (day, metric, dim, value)
    SELECT v_day, 'active_earners', 'all', count(DISTINCT g.profile_id)
    FROM public.gader_ledger g
    WHERE g.created_at >= v_from AND g.created_at < v_to
      AND g.asset = 'GADER' AND g.amount > 0
      AND public._gader_is_earning(g.reason);

    -- Coupons by channel: issued, redeemed, expired.
    INSERT INTO public.loyalty_daily_metrics (day, metric, dim, value)
    SELECT v_day, 'coupons_issued', public._loyalty_channel_of_source(uc.source), count(*)
    FROM public.user_coupons uc
    WHERE COALESCE(uc.generated_at, uc.created_at) >= v_from
      AND COALESCE(uc.generated_at, uc.created_at) < v_to
    GROUP BY 3;

    INSERT INTO public.loyalty_daily_metrics (day, metric, dim, value)
    SELECT v_day, 'coupons_issued_from_codes', ci.source, count(*)
    FROM public.user_coupons uc
    JOIN public.code_inventory ci ON ci.id = uc.code_inventory_id
    WHERE COALESCE(uc.generated_at, uc.created_at) >= v_from
      AND COALESCE(uc.generated_at, uc.created_at) < v_to
    GROUP BY 3;

    INSERT INTO public.loyalty_daily_metrics (day, metric, dim, value)
    SELECT v_day, 'coupons_redeemed', COALESCE(re.channel, 'unknown'), count(*)
    FROM public.redemption_events re
    WHERE re.redeemed_at >= v_from AND re.redeemed_at < v_to
    GROUP BY 3;

    INSERT INTO public.loyalty_daily_metrics (day, metric, dim, value)
    SELECT v_day, 'coupons_redeemed_from_codes', ci.source, count(*)
    FROM public.redemption_events re
    JOIN public.user_coupons uc ON uc.id = re.entitlement_id
    JOIN public.code_inventory ci ON ci.id = uc.code_inventory_id
    WHERE re.redeemed_at >= v_from AND re.redeemed_at < v_to
    GROUP BY 3;

    INSERT INTO public.loyalty_daily_metrics (day, metric, dim, value)
    SELECT v_day, 'coupons_expired', public._loyalty_channel_of_source(uc.source), count(*)
    FROM public.user_coupons uc
    WHERE uc.status = 'EXPIRED' AND uc.valid_until >= v_from AND uc.valid_until < v_to
    GROUP BY 3;

    -- Pool coupons by the member's tier (tier as it stands at compute time).
    INSERT INTO public.loyalty_daily_metrics (day, metric, dim, value)
    SELECT v_day, 'pool_coupons_by_tier', COALESCE(p.vip_tier, 'Guest'), count(*)
    FROM public.user_coupons uc
    LEFT JOIN public.profiles p ON p.id = uc.user_id
    WHERE uc.source = 'POOL'
      AND COALESCE(uc.generated_at, uc.created_at) >= v_from
      AND COALESCE(uc.generated_at, uc.created_at) < v_to
    GROUP BY 3;

    -- Odoo sync runs.
    INSERT INTO public.loyalty_daily_metrics (day, metric, dim, value)
    SELECT v_day, 'odoo_sync_runs', CASE WHEN r.ok THEN 'ok' WHEN r.ok IS FALSE THEN 'failed' ELSE 'unfinished' END, count(*)
    FROM public.odoo_sync_runs r
    WHERE r.started_at >= v_from AND r.started_at < v_to
    GROUP BY 3;

    IF v_snap THEN
        INSERT INTO public.loyalty_daily_metrics (day, metric, dim, value)
        SELECT v_day, 'gader_outstanding', 'all', COALESCE(sum(p.gader_points), 0)
        FROM public.profiles p;

        INSERT INTO public.loyalty_daily_metrics (day, metric, dim, value)
        SELECT v_day, 'members_by_tier', COALESCE(p.vip_tier, 'Guest'), count(*)
        FROM public.profiles p
        GROUP BY 3;

        INSERT INTO public.loyalty_daily_metrics (day, metric, dim, value)
        SELECT v_day, 'open_coupons', public._loyalty_channel_of_source(uc.source), count(*)
        FROM public.user_coupons uc
        WHERE uc.status IN ('ACTIVE', 'LOCKED')
          AND (uc.valid_until IS NULL OR uc.valid_until > now())
        GROUP BY 3;

        INSERT INTO public.loyalty_daily_metrics (day, metric, dim, value)
        SELECT v_day, 'open_vote_audit_cases', 'all', count(*)
        FROM public.vote_audit_cases c
        WHERE c.status = 'open';

        INSERT INTO public.loyalty_daily_metrics (day, metric, dim, value)
        SELECT v_day, 'push_subscriptions', 'all', count(*) FROM public.push_subscriptions;

        INSERT INTO public.loyalty_daily_metrics (day, metric, dim, value)
        SELECT v_day, 'push_subscriptions_failing', 'all', count(*)
        FROM public.push_subscriptions s
        WHERE COALESCE(s.failure_count, 0) > 0;

        -- Code stock per imported/Odoo program (dim = program id).
        INSERT INTO public.loyalty_daily_metrics (day, metric, dim, value)
        SELECT v_day, 'codes_available', ci.program_id::text, count(*) FILTER (WHERE ci.status = 'available')
        FROM public.code_inventory ci
        WHERE ci.program_id IS NOT NULL
        GROUP BY 3;

        INSERT INTO public.loyalty_daily_metrics (day, metric, dim, value)
        SELECT v_day, 'codes_issued_7d', ci.program_id::text,
               count(*) FILTER (WHERE ci.issued_at >= v_to - interval '7 days' AND ci.issued_at < v_to)
        FROM public.code_inventory ci
        WHERE ci.program_id IS NOT NULL
        GROUP BY 3;
    END IF;

    SELECT count(*) INTO v_rows FROM public.loyalty_daily_metrics WHERE day = v_day;
    RETURN v_rows;
END;
$function$;
REVOKE ALL ON FUNCTION public.compute_loyalty_metrics(date, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.compute_loyalty_metrics(date, boolean) TO service_role;

-- ── 4. What the admin page reads ───────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.admin_loyalty_health(p_days integer DEFAULT 30)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_days  integer := LEAST(GREATEST(COALESCE(p_days, 30), 1), 400);
    v_today date := public._loyalty_today();
BEGIN
    IF NOT public.is_platform_admin() THEN
        RETURN jsonb_build_object('error', 'unauthorized');
    END IF;

    RETURN jsonb_build_object(
        'today', v_today,
        'from', v_today - v_days,
        'rows', COALESCE((
            SELECT jsonb_agg(jsonb_build_object('day', m.day, 'metric', m.metric, 'dim', m.dim, 'value', m.value)
                             ORDER BY m.day, m.metric, m.dim)
            FROM public.loyalty_daily_metrics m
            WHERE m.day >= v_today - v_days
        ), '[]'::jsonb),
        'last_computed_at', (SELECT max(m.computed_at) FROM public.loyalty_daily_metrics m),
        'programs', COALESCE((
            SELECT jsonb_agg(jsonb_build_object('id', mc.id, 'title', mc.title, 'business', b.name, 'channel', mc.channel))
            FROM public.merchant_coupons mc
            LEFT JOIN public.businesses b ON b.id = mc.business_id
            WHERE mc.id::text IN (
                SELECT m.dim FROM public.loyalty_daily_metrics m
                WHERE m.metric = 'codes_available' AND m.day >= v_today - v_days
            )
        ), '[]'::jsonb),
        'settings', jsonb_build_object(
            'gader_daily_earn_cap',     (SELECT value FROM public.platform_config WHERE key = 'gader_daily_earn_cap'),
            'gader_weekly_earn_cap',    (SELECT value FROM public.platform_config WHERE key = 'gader_weekly_earn_cap'),
            'gader_earn_caps_by_tier',  (SELECT value FROM public.platform_config WHERE key = 'gader_earn_caps_by_tier'),
            'pool_coupons_per_week_by_tier', (SELECT value FROM public.platform_config WHERE key = 'pool_coupons_per_week_by_tier'),
            'gader_earning_paused',     (SELECT value FROM public.platform_config WHERE key = 'gader_earning_paused')
        )
    );
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_loyalty_health(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_loyalty_health(integer) TO authenticated, service_role;

-- ── 5. "Refresh now" ───────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.admin_refresh_loyalty_metrics()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_rows integer;
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid() AND role::text IN ('super_admin', 'admin')
    ) THEN
        RETURN jsonb_build_object('success', false, 'error', 'unauthorized');
    END IF;
    v_rows := public.compute_loyalty_metrics(public._loyalty_today(), true);
    RETURN jsonb_build_object('success', true, 'day', public._loyalty_today(), 'rows', v_rows);
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_refresh_loyalty_metrics() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_refresh_loyalty_metrics() TO authenticated, service_role;

-- ── 6. Backfill 30 days of flows, plus snapshots for yesterday ──────────────
DO $$
DECLARE
    d date;
BEGIN
    FOR d IN SELECT generate_series(public._loyalty_today() - 30, public._loyalty_today() - 2, interval '1 day')::date LOOP
        PERFORM public.compute_loyalty_metrics(d, false);
    END LOOP;
    PERFORM public.compute_loyalty_metrics(public._loyalty_today() - 1, true);
END $$;

-- ── 7. Nightly at 00:05 Libya time (22:05 UTC) ─────────────────────────────
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
        RAISE NOTICE 'pg_cron is not enabled here; loyalty_daily_metrics not scheduled.';
        RETURN;
    END IF;
    BEGIN PERFORM cron.unschedule('loyalty_daily_metrics'); EXCEPTION WHEN others THEN NULL; END;
    PERFORM cron.schedule('loyalty_daily_metrics', '5 22 * * *', 'SELECT public.compute_loyalty_metrics()');
EXCEPTION WHEN others THEN
    RAISE NOTICE 'Scheduling loyalty_daily_metrics failed: %', SQLERRM;
END $$;

COMMIT;
