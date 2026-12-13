-- Rollback for 20261215000200_vote_audit_p3b.sql. Only if the owner asks.
-- Puts back the P3a versions of run_vote_audit, admin_confirm_vote_fraud and
-- admin_reverse_vote_fraud (no auto-confirm, no Gader clawback), and removes the P3b helpers,
-- the decided_automatically column and the vote_audit_auto_confirm switch.
-- WARNING: reverse confirmed cases in /admin/vote-audit FIRST. The P3a reverse does not give
-- back Gader taken by P3b, so a case reversed after this rollback keeps its Gader taken.
-- Afterwards: DELETE FROM supabase_migrations.schema_migrations WHERE version = '20261215000200';

BEGIN;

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

DROP FUNCTION IF EXISTS public._confirm_vote_fraud(uuid, uuid, text, boolean);
DROP FUNCTION IF EXISTS public._vote_fraud_gader_earned(uuid);
ALTER TABLE public.vote_audit_cases DROP COLUMN IF EXISTS decided_automatically;
DELETE FROM public.platform_config WHERE key = 'vote_audit_auto_confirm';

COMMIT;
