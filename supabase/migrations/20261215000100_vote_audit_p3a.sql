-- P3a — Vote audit: detect, review, confirm / dismiss / reverse. No automatic bans yet (P3b).
--
-- Owner decisions: D-02 (coupon-then-vote is audited, not blocked), D-03 (automated audit,
-- admin and super_admin decide and can reverse), D-04 (confirmed fraud voids ALL the account's
-- coupons, active and redeemed; its votes go to weight 0, rows kept).
--
-- 1. One Gader Index calculation. Two triggers on logs both rewrote the business scores; the one
--    that ran last ignored vote weights and flags, so a flagged or zero-weight vote still counted.
--    Both now call refresh_business_gader_index(), which honours weight and is_flagged and keeps
--    the veil (unclaimed businesses show 30–70). Only one trigger stays.
-- 2. Banned accounts can't give a Tagdeer (their votes would otherwise still earn coupons).
-- 3. vote_audit_signals / vote_audit_cases / vote_audit_actions + run_vote_audit() (nightly).
-- 4. admin_confirm_vote_fraud / admin_dismiss_vote_case / admin_reverse_vote_fraud.
--
-- Privacy: device fingerprints and IP addresses are never copied; signals keep only an md5 key.
-- Idempotent. Rollback: supabase/rollback/20261215000100_vote_audit_p3a_rollback.sql

BEGIN;

-- ── 1. One Gader Index calculation ───────────────────────────────────────────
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

CREATE OR REPLACE FUNCTION public.update_business_score()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
    IF TG_OP IN ('UPDATE', 'DELETE') THEN
        PERFORM public.refresh_business_gader_index(OLD.business_id);
    END IF;
    IF TG_OP IN ('INSERT', 'UPDATE') AND (TG_OP = 'INSERT' OR NEW.business_id IS DISTINCT FROM OLD.business_id) THEN
        PERFORM public.refresh_business_gader_index(NEW.business_id);
    END IF;
    RETURN NULL;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.update_business_score() FROM PUBLIC, anon, authenticated;

-- Same calculation if anything still calls the old function; its trigger is removed below.
CREATE OR REPLACE FUNCTION public.recalculate_business_scores()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
    PERFORM public.refresh_business_gader_index(COALESCE(NEW.business_id, OLD.business_id));
    RETURN COALESCE(NEW, OLD);
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.recalculate_business_scores() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_recalculate_scores ON public.logs;
DROP TRIGGER IF EXISTS trg_update_business_score ON public.logs;
CREATE TRIGGER trg_update_business_score
    AFTER INSERT OR UPDATE OR DELETE ON public.logs
    FOR EACH ROW
    EXECUTE FUNCTION public.update_business_score();

-- Bring every business that has votes in line with the single calculation.
DO $$
DECLARE b uuid;
BEGIN
    FOR b IN SELECT DISTINCT business_id FROM public.logs WHERE business_id IS NOT NULL LOOP
        PERFORM public.refresh_business_gader_index(b);
    END LOOP;
END $$;

-- ── 2. Banned accounts can't give a Tagdeer ─────────────────────────────────
CREATE OR REPLACE FUNCTION public.block_votes_from_banned_accounts()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
    IF NEW.profile_id IS NOT NULL
       AND EXISTS (SELECT 1 FROM public.profiles WHERE id = NEW.profile_id AND status = 'Banned') THEN
        RAISE EXCEPTION 'This account is suspended and cannot give a Tagdeer.' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.block_votes_from_banned_accounts() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_block_votes_from_banned_accounts ON public.logs;
CREATE TRIGGER trg_block_votes_from_banned_accounts
    BEFORE INSERT ON public.logs
    FOR EACH ROW
    EXECUTE FUNCTION public.block_votes_from_banned_accounts();

-- ── 3. Audit tables ──────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.vote_audit_signals (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    signal_type text NOT NULL CHECK (signal_type IN
        ('shared_device', 'shared_ip', 'coupon_then_vote', 'repeat_votes', 'vote_burst')),
    evidence_key text NOT NULL,
    evidence jsonb NOT NULL DEFAULT '{}'::jsonb,
    detected_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT vote_audit_signals_unique UNIQUE (profile_id, signal_type, evidence_key)
);
CREATE INDEX IF NOT EXISTS idx_vote_audit_signals_profile ON public.vote_audit_signals (profile_id, detected_at DESC);

CREATE TABLE IF NOT EXISTS public.vote_audit_cases (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'confirmed', 'dismissed', 'reversed')),
    risk_score integer NOT NULL DEFAULT 0 CHECK (risk_score BETWEEN 0 AND 100),
    signal_types text[] NOT NULL DEFAULT '{}',
    signal_count integer NOT NULL DEFAULT 0,
    -- D-03 rule for P3b (≥3 independent signals, one a shared device or IP). Shown, not acted on.
    meets_auto_ban_rule boolean NOT NULL DEFAULT false,
    opened_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    decided_at timestamptz,
    decided_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    decision_note text
);
CREATE UNIQUE INDEX IF NOT EXISTS vote_audit_cases_one_open_per_profile
    ON public.vote_audit_cases (profile_id) WHERE status = 'open';
CREATE INDEX IF NOT EXISTS idx_vote_audit_cases_status ON public.vote_audit_cases (status, risk_score DESC);

-- What a decision changed, so it can be reversed exactly. Append-only.
CREATE TABLE IF NOT EXISTS public.vote_audit_actions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    case_id uuid NOT NULL REFERENCES public.vote_audit_cases(id) ON DELETE CASCADE,
    action text NOT NULL CHECK (action IN ('confirm', 'dismiss', 'reverse')),
    actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    note text,
    details jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_vote_audit_actions_case ON public.vote_audit_actions (case_id, created_at);

ALTER TABLE public.vote_audit_signals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vote_audit_cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vote_audit_actions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.vote_audit_signals, public.vote_audit_cases, public.vote_audit_actions FROM anon, authenticated;
GRANT SELECT ON public.vote_audit_signals, public.vote_audit_cases, public.vote_audit_actions TO authenticated;

DROP POLICY IF EXISTS "Platform admins read vote audit signals" ON public.vote_audit_signals;
CREATE POLICY "Platform admins read vote audit signals" ON public.vote_audit_signals
    FOR SELECT TO authenticated USING (public.is_platform_admin());
DROP POLICY IF EXISTS "Platform admins read vote audit cases" ON public.vote_audit_cases;
CREATE POLICY "Platform admins read vote audit cases" ON public.vote_audit_cases
    FOR SELECT TO authenticated USING (public.is_platform_admin());
DROP POLICY IF EXISTS "Platform admins read vote audit actions" ON public.vote_audit_actions;
CREATE POLICY "Platform admins read vote audit actions" ON public.vote_audit_actions
    FOR SELECT TO authenticated USING (public.is_platform_admin());

CREATE OR REPLACE FUNCTION public.vote_audit_actions_append_only()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
BEGIN
    RAISE EXCEPTION 'vote_audit_actions is append-only' USING ERRCODE = '42501';
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.vote_audit_actions_append_only() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_vote_audit_actions_append_only ON public.vote_audit_actions;
CREATE TRIGGER trg_vote_audit_actions_append_only
    BEFORE UPDATE OR DELETE ON public.vote_audit_actions
    FOR EACH ROW EXECUTE FUNCTION public.vote_audit_actions_append_only();

-- ── 4. Who may do what ───────────────────────────────────────────────────────
-- Deciding (confirm / dismiss / reverse) is for admin and super_admin only (D-03).
CREATE OR REPLACE FUNCTION public._is_vote_audit_decider()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
    SELECT EXISTS (SELECT 1 FROM public.profiles
                   WHERE id = auth.uid() AND role::text IN ('super_admin', 'admin'));
$function$;
REVOKE ALL ON FUNCTION public._is_vote_audit_decider() FROM PUBLIC, anon, authenticated;

-- ── 5. Detection ─────────────────────────────────────────────────────────────
-- Signal weights (risk = sum over distinct signal types, max 100). A case opens at 40:
-- a shared device or a coupon-then-vote alone, or two lighter signals together.
CREATE OR REPLACE FUNCTION public.run_vote_audit(p_window_days integer DEFAULT 30)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_since timestamptz := now() - make_interval(days => GREATEST(1, LEAST(COALESCE(p_window_days, 30), 365)));
    v_new_signals integer := 0;
    v_rows integer;
    v_opened integer := 0;
    v_updated integer := 0;
    r RECORD;
    v_case_id uuid;
BEGIN
    -- Platform staff over the API, or the scheduler / service role.
    IF COALESCE(auth.role(), '') IN ('authenticated', 'anon') AND NOT public.is_platform_admin() THEN
        RAISE EXCEPTION 'Only platform staff can run the vote audit' USING ERRCODE = '42501';
    END IF;

    -- a) Shared device: ≥3 accounts used one device fingerprint (votes or visits).
    INSERT INTO public.vote_audit_signals (profile_id, signal_type, evidence_key, evidence)
    SELECT d.profile_id, 'shared_device', md5(d.dev), jsonb_build_object('accounts', g.accounts)
    FROM (
        SELECT profile_id, fingerprint AS dev FROM public.logs
        WHERE profile_id IS NOT NULL AND NULLIF(trim(fingerprint), '') IS NOT NULL AND created_at >= v_since
        UNION
        SELECT profile_id, device_fingerprint FROM public.business_interactions
        WHERE profile_id IS NOT NULL AND NULLIF(trim(device_fingerprint), '') IS NOT NULL AND created_at >= v_since
    ) d
    JOIN (
        SELECT dev, count(DISTINCT profile_id) AS accounts FROM (
            SELECT profile_id, fingerprint AS dev FROM public.logs
            WHERE profile_id IS NOT NULL AND NULLIF(trim(fingerprint), '') IS NOT NULL AND created_at >= v_since
            UNION
            SELECT profile_id, device_fingerprint FROM public.business_interactions
            WHERE profile_id IS NOT NULL AND NULLIF(trim(device_fingerprint), '') IS NOT NULL AND created_at >= v_since
        ) x GROUP BY dev HAVING count(DISTINCT profile_id) >= 3
    ) g ON g.dev = d.dev
    ON CONFLICT (profile_id, signal_type, evidence_key) DO NOTHING;
    GET DIAGNOSTICS v_rows = ROW_COUNT; v_new_signals := v_new_signals + v_rows;

    -- b) Shared IP: ≥4 accounts from one IP address (higher bar: homes and cafés share IPs).
    INSERT INTO public.vote_audit_signals (profile_id, signal_type, evidence_key, evidence)
    SELECT bi.profile_id, 'shared_ip', md5(bi.ip_address), jsonb_build_object('accounts', g.accounts)
    FROM (SELECT DISTINCT profile_id, ip_address FROM public.business_interactions
          WHERE profile_id IS NOT NULL AND NULLIF(trim(ip_address), '') IS NOT NULL AND created_at >= v_since) bi
    JOIN (SELECT ip_address, count(DISTINCT profile_id) AS accounts FROM public.business_interactions
          WHERE profile_id IS NOT NULL AND NULLIF(trim(ip_address), '') IS NOT NULL AND created_at >= v_since
          GROUP BY ip_address HAVING count(DISTINCT profile_id) >= 4) g ON g.ip_address = bi.ip_address
    ON CONFLICT (profile_id, signal_type, evidence_key) DO NOTHING;
    GET DIAGNOSTICS v_rows = ROW_COUNT; v_new_signals := v_new_signals + v_rows;

    -- c) Coupon then vote (D-02): a vote on a business within 7 days after getting its coupon.
    INSERT INTO public.vote_audit_signals (profile_id, signal_type, evidence_key, evidence)
    SELECT DISTINCT ON (l.id) l.profile_id, 'coupon_then_vote', l.id::text,
           jsonb_build_object('business_id', l.business_id, 'channel', mc.channel,
                              'hours_after_coupon', round(extract(epoch FROM l.created_at - COALESCE(uc.generated_at, uc.created_at)) / 3600))
    FROM public.logs l
    JOIN public.user_coupons uc ON uc.user_id = l.profile_id
    JOIN public.merchant_coupons mc ON mc.id = uc.campaign_id AND mc.business_id = l.business_id
    WHERE l.profile_id IS NOT NULL
      AND l.created_at >= v_since
      AND l.created_at >= COALESCE(uc.generated_at, uc.created_at)
      AND l.created_at <= COALESCE(uc.generated_at, uc.created_at) + interval '7 days'
    ORDER BY l.id, COALESCE(uc.generated_at, uc.created_at) DESC
    ON CONFLICT (profile_id, signal_type, evidence_key) DO NOTHING;
    GET DIAGNOSTICS v_rows = ROW_COUNT; v_new_signals := v_new_signals + v_rows;

    -- d) Repeat votes: ≥3 votes on one business inside the window.
    INSERT INTO public.vote_audit_signals (profile_id, signal_type, evidence_key, evidence)
    SELECT profile_id, 'repeat_votes', business_id::text, jsonb_build_object('business_id', business_id, 'votes', count(*))
    FROM public.logs
    WHERE profile_id IS NOT NULL AND business_id IS NOT NULL AND created_at >= v_since
    GROUP BY profile_id, business_id
    HAVING count(*) >= 3
    ON CONFLICT (profile_id, signal_type, evidence_key) DO NOTHING;
    GET DIAGNOSTICS v_rows = ROW_COUNT; v_new_signals := v_new_signals + v_rows;

    -- e) Vote burst: ≥5 votes inside one hour (one signal per account per day).
    INSERT INTO public.vote_audit_signals (profile_id, signal_type, evidence_key, evidence)
    SELECT DISTINCT ON (profile_id, day) profile_id, 'vote_burst', day, jsonb_build_object('votes_in_hour', in_hour)
    FROM (
        SELECT profile_id, to_char(created_at, 'YYYY-MM-DD') AS day,
               count(*) OVER (PARTITION BY profile_id ORDER BY created_at
                              RANGE BETWEEN interval '60 minutes' PRECEDING AND CURRENT ROW) AS in_hour
        FROM public.logs
        WHERE profile_id IS NOT NULL AND created_at >= v_since
    ) w
    WHERE in_hour >= 5
    ORDER BY profile_id, day, in_hour DESC
    ON CONFLICT (profile_id, signal_type, evidence_key) DO NOTHING;
    GET DIAGNOSTICS v_rows = ROW_COUNT; v_new_signals := v_new_signals + v_rows;

    -- Cases: signals newer than the account's last decision are judged together.
    FOR r IN
        WITH last_decision AS (
            SELECT profile_id, max(decided_at) AS decided_at
            FROM public.vote_audit_cases WHERE status <> 'open' GROUP BY profile_id
        ), fresh AS (
            SELECT s.profile_id, s.signal_type, count(*) AS n
            FROM public.vote_audit_signals s
            LEFT JOIN last_decision d ON d.profile_id = s.profile_id
            WHERE s.detected_at > COALESCE(d.decided_at, '-infinity'::timestamptz)
            GROUP BY s.profile_id, s.signal_type
        )
        SELECT profile_id,
               array_agg(signal_type ORDER BY signal_type) AS types,
               sum(n)::integer AS total,
               LEAST(100, sum(CASE signal_type
                    WHEN 'shared_device' THEN 40
                    WHEN 'coupon_then_vote' THEN 40
                    WHEN 'shared_ip' THEN 25
                    WHEN 'repeat_votes' THEN 15
                    WHEN 'vote_burst' THEN 15 ELSE 0 END))::integer AS risk,
               (count(*) >= 3 AND bool_or(signal_type IN ('shared_device', 'shared_ip'))) AS auto_rule
        FROM fresh
        GROUP BY profile_id
    LOOP
        SELECT id INTO v_case_id FROM public.vote_audit_cases WHERE profile_id = r.profile_id AND status = 'open';
        IF v_case_id IS NOT NULL THEN
            UPDATE public.vote_audit_cases
            SET risk_score = r.risk, signal_types = r.types, signal_count = r.total,
                meets_auto_ban_rule = r.auto_rule, updated_at = now()
            WHERE id = v_case_id
              AND (risk_score, signal_types, signal_count, meets_auto_ban_rule)
                  IS DISTINCT FROM (r.risk, r.types, r.total, r.auto_rule);
            GET DIAGNOSTICS v_rows = ROW_COUNT; v_updated := v_updated + v_rows;
        ELSIF r.risk >= 40 THEN
            INSERT INTO public.vote_audit_cases (profile_id, risk_score, signal_types, signal_count, meets_auto_ban_rule)
            VALUES (r.profile_id, r.risk, r.types, r.total, r.auto_rule);
            v_opened := v_opened + 1;
        END IF;
    END LOOP;

    RETURN jsonb_build_object('new_signals', v_new_signals, 'cases_opened', v_opened,
                              'cases_updated', v_updated, 'window_days', COALESCE(p_window_days, 30));
END;
$function$;
REVOKE ALL ON FUNCTION public.run_vote_audit(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.run_vote_audit(integer) TO authenticated, service_role;

-- ── 6. Decisions ─────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.admin_confirm_vote_fraud(p_case_id uuid, p_note text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_case RECORD;
    v_logs jsonb;
    v_coupons jsonb;
    v_prior_status text;
BEGIN
    IF NOT public._is_vote_audit_decider() THEN
        RAISE EXCEPTION 'Only admin or super_admin can confirm vote fraud' USING ERRCODE = '42501';
    END IF;

    SELECT * INTO v_case FROM public.vote_audit_cases WHERE id = p_case_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Case not found');
    END IF;
    IF v_case.status <> 'open' THEN
        RETURN jsonb_build_object('success', false, 'error', 'Only open cases can be confirmed');
    END IF;

    -- Votes: weight 0, rows kept (D-04). Remember each prior weight.
    SELECT COALESCE(jsonb_agg(jsonb_build_object('id', id, 'weight', weight)), '[]'::jsonb) INTO v_logs
    FROM public.logs WHERE profile_id = v_case.profile_id AND COALESCE(weight, 1) <> 0;
    UPDATE public.logs SET weight = 0 WHERE profile_id = v_case.profile_id AND COALESCE(weight, 1) <> 0;

    -- Coupons: every one not already void, active and redeemed alike (D-04).
    SELECT COALESCE(jsonb_agg(jsonb_build_object('id', id, 'status', status,
                                                 'void_reason', void_reason, 'voided_at', voided_at)), '[]'::jsonb)
    INTO v_coupons
    FROM public.user_coupons WHERE user_id = v_case.profile_id AND status <> 'VOID';
    UPDATE public.user_coupons
    SET status = 'VOID', void_reason = 'vote_fraud', voided_at = now()
    WHERE user_id = v_case.profile_id AND status <> 'VOID';

    -- Ban: no new Tagdeer from this account until reversed.
    SELECT status INTO v_prior_status FROM public.profiles WHERE id = v_case.profile_id;
    UPDATE public.profiles SET status = 'Banned' WHERE id = v_case.profile_id;

    UPDATE public.vote_audit_cases
    SET status = 'confirmed', decided_at = now(), decided_by = auth.uid(), decision_note = p_note, updated_at = now()
    WHERE id = p_case_id;

    INSERT INTO public.vote_audit_actions (case_id, action, actor_id, note, details)
    VALUES (p_case_id, 'confirm', auth.uid(), p_note,
            jsonb_build_object('logs', v_logs, 'coupons', v_coupons, 'profile_status', v_prior_status));

    RETURN jsonb_build_object('success', true,
                              'votes_zeroed', jsonb_array_length(v_logs),
                              'coupons_voided', jsonb_array_length(v_coupons));
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_confirm_vote_fraud(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_confirm_vote_fraud(uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_dismiss_vote_case(p_case_id uuid, p_note text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
    IF NOT public._is_vote_audit_decider() THEN
        RAISE EXCEPTION 'Only admin or super_admin can dismiss a vote audit case' USING ERRCODE = '42501';
    END IF;

    UPDATE public.vote_audit_cases
    SET status = 'dismissed', decided_at = now(), decided_by = auth.uid(), decision_note = p_note, updated_at = now()
    WHERE id = p_case_id AND status = 'open';
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Only open cases can be dismissed');
    END IF;

    INSERT INTO public.vote_audit_actions (case_id, action, actor_id, note)
    VALUES (p_case_id, 'dismiss', auth.uid(), p_note);
    RETURN jsonb_build_object('success', true);
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_dismiss_vote_case(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_dismiss_vote_case(uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_reverse_vote_fraud(p_case_id uuid, p_note text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_case RECORD;
    v_details jsonb;
    v_item jsonb;
    v_status text;
    v_votes integer := 0;
    v_coupons integer := 0;
BEGIN
    IF NOT public._is_vote_audit_decider() THEN
        RAISE EXCEPTION 'Only admin or super_admin can reverse a vote fraud decision' USING ERRCODE = '42501';
    END IF;

    SELECT * INTO v_case FROM public.vote_audit_cases WHERE id = p_case_id FOR UPDATE;
    IF NOT FOUND OR v_case.status <> 'confirmed' THEN
        RETURN jsonb_build_object('success', false, 'error', 'Only confirmed cases can be reversed');
    END IF;

    SELECT details INTO v_details FROM public.vote_audit_actions
    WHERE case_id = p_case_id AND action = 'confirm' ORDER BY created_at DESC LIMIT 1;

    -- Votes get their weight back (unless someone changed them since).
    FOR v_item IN SELECT * FROM jsonb_array_elements(COALESCE(v_details -> 'logs', '[]'::jsonb)) LOOP
        UPDATE public.logs SET weight = (v_item ->> 'weight')::numeric
        WHERE id = (v_item ->> 'id')::bigint AND weight = 0;
        IF FOUND THEN v_votes := v_votes + 1; END IF;
    END LOOP;

    -- Coupons voided by this decision get their previous state back. An active coupon whose
    -- validity ran out meanwhile comes back as expired. Restoring "redeemed" must not tell the
    -- merchant again that a coupon was used.
    PERFORM set_config('tagdeer.vote_audit_restore', 'on', true);
    FOR v_item IN SELECT * FROM jsonb_array_elements(COALESCE(v_details -> 'coupons', '[]'::jsonb)) LOOP
        v_status := v_item ->> 'status';
        UPDATE public.user_coupons uc
        SET status = CASE WHEN v_status = 'ACTIVE' AND uc.valid_until IS NOT NULL AND uc.valid_until < now()
                          THEN 'EXPIRED' ELSE v_status END,
            void_reason = v_item ->> 'void_reason',
            voided_at = (v_item ->> 'voided_at')::timestamptz
        WHERE uc.id = (v_item ->> 'id')::uuid AND uc.status = 'VOID' AND uc.void_reason = 'vote_fraud';
        IF FOUND THEN
            v_coupons := v_coupons + 1;
            UPDATE public.code_inventory
            SET status = CASE WHEN v_status = 'REDEEMED' THEN 'struck' ELSE 'issued' END
            WHERE entitlement_id = (v_item ->> 'id')::uuid AND status = 'void';
        END IF;
    END LOOP;
    PERFORM set_config('tagdeer.vote_audit_restore', '', true);

    UPDATE public.profiles SET status = COALESCE(v_details ->> 'profile_status', 'Active')
    WHERE id = v_case.profile_id AND status = 'Banned';

    UPDATE public.vote_audit_cases
    SET status = 'reversed', decided_at = now(), decided_by = auth.uid(), decision_note = p_note, updated_at = now()
    WHERE id = p_case_id;

    INSERT INTO public.vote_audit_actions (case_id, action, actor_id, note, details)
    VALUES (p_case_id, 'reverse', auth.uid(), p_note,
            jsonb_build_object('votes_restored', v_votes, 'coupons_restored', v_coupons));

    RETURN jsonb_build_object('success', true, 'votes_restored', v_votes, 'coupons_restored', v_coupons);
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_reverse_vote_fraud(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_reverse_vote_fraud(uuid, text) TO authenticated;

-- The merchant's "coupon used" notification must not fire again when a decision is reversed.
CREATE OR REPLACE FUNCTION public.trg_coupon_redeemed_notify()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_camp RECORD;
    v_recipient_id UUID;
    v_offer_label TEXT;
BEGIN
    IF current_setting('tagdeer.vote_audit_restore', true) = 'on' THEN
        RETURN NEW;
    END IF;

    IF NEW.status = 'REDEEMED' AND (OLD.status IS NULL OR OLD.status != 'REDEEMED') THEN
        SELECT
            mc.business_id,
            mc.created_by,
            mc.offer_type,
            mc.discount_value,
            mc.item_name,
            mc.title,
            b.name AS biz_name,
            b.claimed_by
        INTO v_camp
        FROM public.merchant_coupons mc
        LEFT JOIN public.businesses b ON b.id = mc.business_id
        WHERE mc.id = NEW.campaign_id;

        v_recipient_id := COALESCE(v_camp.claimed_by, v_camp.created_by);

        IF FOUND AND v_recipient_id IS NOT NULL THEN
            v_offer_label := CASE
                WHEN UPPER(COALESCE(v_camp.offer_type, '')) = 'PERCENTAGE' THEN COALESCE(v_camp.discount_value::TEXT, '') || '%'
                WHEN UPPER(COALESCE(v_camp.offer_type, '')) = 'FIXED' THEN COALESCE(v_camp.discount_value::TEXT, '') || ' د.ل'
                WHEN UPPER(COALESCE(v_camp.offer_type, '')) = 'FREE_ITEM' THEN COALESCE(NULLIF(v_camp.item_name, ''), NULLIF(v_camp.title, ''), 'هدية مجانية')
                ELSE COALESCE(NULLIF(v_camp.title, ''), v_camp.discount_value::TEXT, 'كوبون')
            END;

            BEGIN
                INSERT INTO public.notifications (profile_id, type, title, message, metadata)
                VALUES (
                    v_recipient_id,
                    'coupon_redeemed',
                    '🎫 تم استخدام كوبون!',
                    format('تم استخدام كوبون %s في %s', v_offer_label, COALESCE(v_camp.biz_name, 'متجرك')),
                    jsonb_build_object(
                        'business_id', v_camp.business_id,
                        'campaign_id', NEW.campaign_id,
                        'coupon_id', NEW.id,
                        'serial_code', NEW.serial_code,
                        'offer_type', v_camp.offer_type,
                        'discount_value', v_camp.discount_value
                    )
                );
            EXCEPTION WHEN OTHERS THEN
                NULL;
            END;
        END IF;
    END IF;

    RETURN NEW;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.trg_coupon_redeemed_notify() FROM PUBLIC, anon, authenticated;

-- ── 7. Nightly run (03:41 Libya time) ────────────────────────────────────────
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
        PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'run_vote_audit';
        PERFORM cron.schedule('run_vote_audit', '41 1 * * *', 'SELECT public.run_vote_audit(30);');
    END IF;
END $$;

COMMIT;
