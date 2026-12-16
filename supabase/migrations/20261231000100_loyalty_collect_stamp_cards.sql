-- L1c: collect a stamp card before visiting, starter stamps, business logo.
--
-- 1. Members can save a business's stamp card from its page before they visit
--    (saved_stamp_programs). Saving reserves nothing: the first Gader Pass
--    scan at the business starts the real card exactly as before, so nobody
--    can drain a merchant's rewards from home.
-- 2. A stamp card program may give starter stamps: rules.starter_stamps 0-2,
--    with at least 2 real visits left (stamps_required - starter_stamps >= 2).
--    Every new card starts with them; the stamp ledger still holds real
--    visits only.
-- 3. get_my_stamp_cards adds business_logo_url (storefronts.logo_url),
--    starter_stamps, and saved cards (status 'saved', id 'saved-<program>').
--
-- Idempotent: IF NOT EXISTS / CREATE OR REPLACE / DROP ... IF EXISTS.

-- ── 1. Saved cards ─────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.saved_stamp_programs (
    user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    program_id uuid NOT NULL REFERENCES public.merchant_coupons(id) ON DELETE CASCADE,
    saved_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, program_id)
);
CREATE INDEX IF NOT EXISTS idx_saved_stamp_programs_program ON public.saved_stamp_programs (program_id);

ALTER TABLE public.saved_stamp_programs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.saved_stamp_programs FROM anon, authenticated;
GRANT SELECT ON public.saved_stamp_programs TO authenticated;

DROP POLICY IF EXISTS "Members see the stamp cards they saved" ON public.saved_stamp_programs;
CREATE POLICY "Members see the stamp cards they saved" ON public.saved_stamp_programs
    FOR SELECT TO authenticated
    USING (user_id = (SELECT auth.uid()));

-- ── 2. Helpers ─────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public._starter_stamps(p_rules jsonb)
RETURNS integer
LANGUAGE sql
IMMUTABLE
SET search_path TO 'public'
AS $function$
    SELECT CASE WHEN public._is_json_int_between(p_rules -> 'starter_stamps', 0, 2)
                THEN (p_rules ->> 'starter_stamps')::numeric::integer ELSE 0 END;
$function$;

-- A stamp card program a member can start a card on now.
CREATE OR REPLACE FUNCTION public._stamp_program_open(p_program_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
    SELECT EXISTS (
        SELECT 1 FROM public.merchant_coupons mc
        WHERE mc.id = p_program_id
          AND mc.mechanic = 'stamp_card'
          AND mc.distribution_rule = 'VIP_SCAN'
          AND mc.status = 'active'
          AND (mc.expiry_date IS NULL OR mc.expiry_date > now())
          AND COALESCE(mc.remaining_quantity, 0) > 0
    );
$function$;

REVOKE ALL ON FUNCTION public._stamp_program_open(uuid) FROM PUBLIC, anon, authenticated;

-- ── 3. Starter stamps: checked beside the P4 validation ────────────────────
-- A separate trigger, so _validate_program_mechanic stays as other
-- migrations define it.
CREATE OR REPLACE FUNCTION public.validate_stamp_starter()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
DECLARE
    v_rules jsonb := COALESCE(NEW.rules, '{}'::jsonb);
BEGIN
    IF NOT (v_rules ? 'starter_stamps') THEN
        RETURN NEW;
    END IF;
    IF COALESCE(NEW.mechanic, 'coupon') <> 'stamp_card' THEN
        RAISE EXCEPTION 'Starter stamps are for stamp cards.' USING ERRCODE = '23514';
    END IF;
    IF NOT public._is_json_int_between(v_rules -> 'starter_stamps', 0, 2) THEN
        RAISE EXCEPTION 'Starter stamps must be 0, 1 or 2.' USING ERRCODE = '23514';
    END IF;
    IF public._is_json_int_between(v_rules -> 'stamps_required', 3, 20)
       AND (v_rules ->> 'stamps_required')::numeric - (v_rules ->> 'starter_stamps')::numeric < 2 THEN
        RAISE EXCEPTION 'Leave at least 2 stamps to earn by visiting.' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.validate_stamp_starter() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_validate_stamp_starter ON public.merchant_coupons;
CREATE TRIGGER trg_validate_stamp_starter
    BEFORE INSERT OR UPDATE OF rules, mechanic ON public.merchant_coupons
    FOR EACH ROW
    EXECUTE FUNCTION public.validate_stamp_starter();

-- ── 4. Scan: same as 20261217000100 plus starter stamps and saved cards ────
CREATE OR REPLACE FUNCTION public._stamp_walk_in_visit(p_visit_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_visit RECORD;
    v_prof RECORD;
    v_day date;
    v_prog RECORD;
    v_card public.stamp_cards%ROWTYPE;
    v_expires timestamptz;
BEGIN
    SELECT id, business_id, profile_id, pass_token_id, created_at
    INTO v_visit
    FROM public.business_interactions
    WHERE id = p_visit_id;

    IF NOT FOUND OR v_visit.pass_token_id IS NULL THEN
        RETURN;
    END IF;

    SELECT phone_verified, status INTO v_prof FROM public.profiles WHERE id = v_visit.profile_id;
    IF NOT COALESCE(v_prof.phone_verified, false) OR v_prof.status = 'Banned' THEN
        RETURN;
    END IF;

    v_day := (v_visit.created_at AT TIME ZONE 'Africa/Tripoli')::date;

    FOR v_prog IN
        SELECT mc.id, mc.status, mc.expiry_date, mc.remaining_quantity, mc.rules
        FROM public.merchant_coupons mc
        WHERE mc.business_id = v_visit.business_id
          AND mc.mechanic = 'stamp_card'
          AND mc.distribution_rule = 'VIP_SCAN'
        ORDER BY mc.created_at
    LOOP
        SELECT * INTO v_card
        FROM public.stamp_cards
        WHERE program_id = v_prog.id AND user_id = v_visit.profile_id AND status = 'active'
        FOR UPDATE;

        IF FOUND AND v_card.expires_at <= now() THEN
            UPDATE public.stamp_cards SET status = 'expired', updated_at = now() WHERE id = v_card.id;
            PERFORM public._release_stamp_card_stock(v_prog.id, 1);
            v_card := NULL;
        ELSIF NOT FOUND THEN
            v_card := NULL;
        END IF;

        IF v_card.id IS NULL THEN
            -- A new card needs a running program with a reward left to reserve.
            IF v_prog.status <> 'active'
               OR (v_prog.expiry_date IS NOT NULL AND v_prog.expiry_date <= now())
               OR COALESCE(v_prog.remaining_quantity, 0) <= 0 THEN
                CONTINUE;
            END IF;

            UPDATE public.merchant_coupons
            SET remaining_quantity = remaining_quantity - 1,
                status = CASE WHEN remaining_quantity - 1 <= 0 THEN 'exhausted' ELSE status END,
                updated_at = now()
            WHERE id = v_prog.id AND remaining_quantity > 0;
            IF NOT FOUND THEN
                CONTINUE;
            END IF;

            v_expires := now() + make_interval(days => (v_prog.rules ->> 'card_validity_days')::integer);
            IF v_prog.expiry_date IS NOT NULL AND v_prog.expiry_date < v_expires THEN
                v_expires := v_prog.expiry_date;
            END IF;

            -- L1c: a new card starts with the program's starter stamps (0 to 2),
            -- and a card the customer saved before visiting becomes this card.
            INSERT INTO public.stamp_cards (program_id, business_id, user_id, stamps_count, stamps_required, expires_at)
            VALUES (v_prog.id, v_visit.business_id, v_visit.profile_id,
                    public._starter_stamps(v_prog.rules),
                    (v_prog.rules ->> 'stamps_required')::integer, v_expires)
            RETURNING * INTO v_card;

            DELETE FROM public.saved_stamp_programs
            WHERE user_id = v_visit.profile_id AND program_id = v_prog.id;
        END IF;

        IF EXISTS (SELECT 1 FROM public.stamp_ledger WHERE card_id = v_card.id AND stamp_day = v_day) THEN
            CONTINUE;
        END IF;

        INSERT INTO public.stamp_ledger (card_id, visit_id, stamp_day)
        VALUES (v_card.id, p_visit_id, v_day);

        UPDATE public.stamp_cards
        SET stamps_count = stamps_count + 1, updated_at = now()
        WHERE id = v_card.id
        RETURNING * INTO v_card;

        IF v_card.stamps_count >= v_card.stamps_required THEN
            PERFORM public._issue_stamp_reward(v_card.id, p_visit_id);
        END IF;
    END LOOP;
END;
$function$;
REVOKE ALL ON FUNCTION public._stamp_walk_in_visit(uuid) FROM PUBLIC, anon, authenticated;

-- ── 5. Member actions ──────────────────────────────────────────────────────
-- Save a business's stamp card to the wallet before visiting.
CREATE OR REPLACE FUNCTION public.collect_stamp_card(p_program_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_uid uuid := auth.uid();
    v_prog RECORD;
    v_status text;
BEGIN
    IF v_uid IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Sign in to save a stamp card.');
    END IF;

    SELECT status INTO v_status FROM public.profiles WHERE id = v_uid;
    IF v_status = 'Banned' THEN
        RETURN jsonb_build_object('success', false, 'error', 'This account cannot collect stamp cards.');
    END IF;

    SELECT id, business_id INTO v_prog FROM public.merchant_coupons WHERE id = p_program_id;
    IF NOT FOUND OR NOT public._stamp_program_open(p_program_id) THEN
        RETURN jsonb_build_object('success', false, 'error', 'This stamp card is not available right now.');
    END IF;

    IF public.is_business_team_member(v_uid, v_prog.business_id) THEN
        RETURN jsonb_build_object('success', false, 'error', 'Staff cannot collect their own business''s stamp cards.');
    END IF;

    IF EXISTS (SELECT 1 FROM public.stamp_cards
               WHERE program_id = p_program_id AND user_id = v_uid AND status = 'active') THEN
        RETURN jsonb_build_object('success', true, 'state', 'active');
    END IF;

    IF (SELECT count(*) FROM public.saved_stamp_programs WHERE user_id = v_uid) >= 30
       AND NOT EXISTS (SELECT 1 FROM public.saved_stamp_programs WHERE user_id = v_uid AND program_id = p_program_id) THEN
        RETURN jsonb_build_object('success', false, 'error', 'You can keep up to 30 saved stamp cards. Remove one first.');
    END IF;

    INSERT INTO public.saved_stamp_programs (user_id, program_id)
    VALUES (v_uid, p_program_id)
    ON CONFLICT (user_id, program_id) DO NOTHING;

    RETURN jsonb_build_object('success', true, 'state', 'saved');
END;
$function$;

-- Remove a saved card that has no stamps from a visit yet.
CREATE OR REPLACE FUNCTION public.remove_saved_stamp_card(p_program_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
    IF auth.uid() IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Authentication required');
    END IF;
    DELETE FROM public.saved_stamp_programs WHERE user_id = auth.uid() AND program_id = p_program_id;
    RETURN jsonb_build_object('success', true);
END;
$function$;

-- The stamp cards a business offers now, for its public page. Signed-in
-- members also see whether they saved it or already hold a card.
CREATE OR REPLACE FUNCTION public.get_business_stamp_programs(p_business_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'program_id', mc.id,
        'title', mc.title,
        'offer_type', mc.offer_type,
        'discount_value', mc.discount_value,
        'item_name', mc.item_name,
        'stamps_required', (mc.rules ->> 'stamps_required')::integer,
        'starter_stamps', public._starter_stamps(mc.rules),
        'card_validity_days', (mc.rules ->> 'card_validity_days')::integer,
        'my_state', CASE
            WHEN auth.uid() IS NULL THEN NULL
            WHEN sc.id IS NOT NULL THEN 'active'
            WHEN ssp.program_id IS NOT NULL THEN 'saved'
            ELSE NULL END,
        'my_stamps', sc.stamps_count
    ) ORDER BY mc.created_at), '[]'::jsonb)
    FROM public.merchant_coupons mc
    LEFT JOIN public.stamp_cards sc
           ON sc.program_id = mc.id AND sc.user_id = auth.uid() AND sc.status = 'active'
    LEFT JOIN public.saved_stamp_programs ssp
           ON ssp.program_id = mc.id AND ssp.user_id = auth.uid()
    WHERE mc.business_id = p_business_id
      AND public._stamp_program_open(mc.id);
$function$;

REVOKE ALL ON FUNCTION public.collect_stamp_card(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.collect_stamp_card(uuid) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.remove_saved_stamp_card(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.remove_saved_stamp_card(uuid) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.get_business_stamp_programs(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_business_stamp_programs(uuid) TO anon, authenticated, service_role;

-- ── 6. Wallet read model: same as 20261217000100 plus logo and saved cards ─
CREATE OR REPLACE FUNCTION public.get_my_stamp_cards()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
    WITH cards AS (
    SELECT jsonb_build_object(
        'id', sc.id::text,
        'program_id', sc.program_id,
        'business_id', sc.business_id,
        'business_name', b.name,
        'title', mc.title,
        'offer_type', mc.offer_type,
        'discount_value', mc.discount_value,
        'item_name', mc.item_name,
        'stamps_count', sc.stamps_count,
        'stamps_required', sc.stamps_required,
        'status', CASE WHEN sc.status = 'active' AND sc.expires_at <= now() THEN 'expired' ELSE sc.status END,
        'started_at', sc.started_at,
        'expires_at', sc.expires_at,
        'completed_at', sc.completed_at,
        'reward_serial', uc.serial_code,
        'business_logo_url', sf.logo_url,
        'starter_stamps', public._starter_stamps(mc.rules)
    ) AS card,
    CASE WHEN sc.status = 'active' THEN 0 ELSE 2 END AS rank,
    sc.updated_at AS at
    FROM public.stamp_cards sc
    JOIN public.merchant_coupons mc ON mc.id = sc.program_id
    JOIN public.businesses b ON b.id = sc.business_id
    LEFT JOIN public.storefronts sf ON sf.business_id = sc.business_id
    LEFT JOIN public.user_coupons uc ON uc.id = sc.reward_entitlement_id
    WHERE sc.user_id = auth.uid()
      AND (sc.status = 'active' OR sc.updated_at > now() - INTERVAL '30 days')

    UNION ALL

    -- L1c: cards saved before the first visit. Nothing is reserved yet; the
    -- first scan at the business starts the real card.
    SELECT jsonb_build_object(
        'id', 'saved-' || ssp.program_id::text,
        'program_id', ssp.program_id,
        'business_id', mc.business_id,
        'business_name', b.name,
        'title', mc.title,
        'offer_type', mc.offer_type,
        'discount_value', mc.discount_value,
        'item_name', mc.item_name,
        'stamps_count', public._starter_stamps(mc.rules),
        'stamps_required', (mc.rules ->> 'stamps_required')::integer,
        'status', 'saved',
        'started_at', NULL,
        'expires_at', NULL,
        'completed_at', NULL,
        'reward_serial', NULL,
        'business_logo_url', sf.logo_url,
        'starter_stamps', public._starter_stamps(mc.rules),
        'card_validity_days', (mc.rules ->> 'card_validity_days')::integer
    ),
    1,
    ssp.saved_at
    FROM public.saved_stamp_programs ssp
    JOIN public.merchant_coupons mc ON mc.id = ssp.program_id
    JOIN public.businesses b ON b.id = mc.business_id
    LEFT JOIN public.storefronts sf ON sf.business_id = mc.business_id
    WHERE ssp.user_id = auth.uid()
      AND public._stamp_program_open(mc.id)
      AND NOT EXISTS (
          SELECT 1 FROM public.stamp_cards sc2
          WHERE sc2.program_id = ssp.program_id AND sc2.user_id = ssp.user_id AND sc2.status = 'active'
      )
    )
    SELECT COALESCE(jsonb_agg(card ORDER BY rank, at DESC), '[]'::jsonb) FROM cards;
$function$;
REVOKE ALL ON FUNCTION public.get_my_stamp_cards() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_stamp_cards() TO authenticated, service_role;
