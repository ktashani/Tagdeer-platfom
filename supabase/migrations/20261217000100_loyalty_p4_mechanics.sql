-- ============================================================================
-- Migration: 20261217000100_loyalty_p4_mechanics.sql
-- Loyalty P4: the four mechanics beyond the single-use coupon.
--
--   * promotion    - time-boxed offer with a per-person limit (pool or walk-in)
--   * buy_x_get_y  - "buy 2, get 1": the merchant confirms the basket (pool or walk-in)
--   * stamp_card   - N verified walk-ins (signed Gader Pass scans, one a day) earn a
--                    reward coupon (walk-in only)
--   * tier_perk    - standing benefit for Silver / Gold / VIP members, applied at
--                    the counter inside the scan's grant window (walk-in only)
--
-- Programs stay in merchant_coupons (mechanic + rules); the offer columns
-- (offer_type, discount_value, item_name) describe what the customer gets.
-- Pool offers still reach wallets only through _issue_coupon_from_campaign.
-- Walk-in promotions, Buy X get Y and tier perks are applied at the counter by
-- apply_walk_in_offer(): an entitlement with source COUNTER is issued and
-- redeemed in one step, so redemption_events records it. Counter offers never
-- pay Gader (D-06). Plans: Free keeps the coupon mechanic only; Pro and
-- Enterprise get all five (D-08).
--
-- Idempotent. Rollback: supabase/rollback/20261217000100_loyalty_p4_rollback.sql
-- Tests: supabase/tests/loyalty_p4.test.sql
-- ============================================================================

BEGIN;

-- ── 1. Program model: mechanics and entitlement sources ─────────────────────
ALTER TABLE public.merchant_coupons DROP CONSTRAINT IF EXISTS merchant_coupons_mechanic_check;
ALTER TABLE public.merchant_coupons
    ADD CONSTRAINT merchant_coupons_mechanic_check
    CHECK (mechanic IN ('coupon', 'promotion', 'buy_x_get_y', 'stamp_card', 'tier_perk'));

-- COUNTER: an offer applied at the counter (issued and redeemed in one step).
ALTER TABLE public.user_coupons DROP CONSTRAINT IF EXISTS user_coupons_source_check;
ALTER TABLE public.user_coupons
    ADD CONSTRAINT user_coupons_source_check
    CHECK (source = ANY (ARRAY['POOL'::text, 'VIP_SCAN'::text, 'RESOLUTION'::text, 'DIRECT'::text, 'COUNTER'::text]));

-- Member tier from Gader, same thresholds as the pool's target_tier matching.
CREATE OR REPLACE FUNCTION public._gader_tier_rank(p_gader numeric)
RETURNS integer
LANGUAGE sql
IMMUTABLE
SET search_path TO 'public'
AS $function$
    SELECT CASE
        WHEN COALESCE(p_gader, 0) >= 20000 THEN 3  -- VIP
        WHEN COALESCE(p_gader, 0) >= 5000 THEN 2   -- Gold
        WHEN COALESCE(p_gader, 0) >= 1000 THEN 1   -- Silver
        ELSE 0                                      -- Bronze
    END;
$function$;

-- Does a member with this Gader meet a program's target_tier?
-- SILVER_ONLY / GOLD_ONLY / VIP_ONLY mean "this tier and above", as in the pool.
CREATE OR REPLACE FUNCTION public._meets_target_tier(p_target_tier text, p_gader numeric)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path TO 'public'
AS $function$
    SELECT CASE COALESCE(p_target_tier, 'ALL')
        WHEN 'ALL' THEN true
        WHEN 'BRONZE_ONLY' THEN public._gader_tier_rank(p_gader) = 0
        WHEN 'SILVER_ONLY' THEN public._gader_tier_rank(p_gader) >= 1
        WHEN 'GOLD_ONLY' THEN public._gader_tier_rank(p_gader) >= 2
        WHEN 'VIP_ONLY' THEN public._gader_tier_rank(p_gader) >= 3
        ELSE false
    END;
$function$;

CREATE OR REPLACE FUNCTION public._business_plan_tier(p_business_id uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
    SELECT COALESCE((
        SELECT s.tier
        FROM public.businesses b
        JOIN public.subscriptions s ON s.profile_id = b.claimed_by
        WHERE b.id = p_business_id
          AND s.status IN ('Active', 'Expiring Soon', 'Grace Period')
        ORDER BY s.created_at DESC
        LIMIT 1
    ), 'Free');
$function$;
REVOKE ALL ON FUNCTION public._business_plan_tier(uuid) FROM PUBLIC, anon, authenticated;

-- Which channels each mechanic runs on (the spec's mechanics matrix).
CREATE OR REPLACE FUNCTION public._mechanic_channel_error(p_mechanic text, p_distribution_rule text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path TO 'public'
AS $function$
    SELECT CASE
        WHEN COALESCE(p_mechanic, 'coupon') NOT IN ('coupon', 'promotion', 'buy_x_get_y', 'stamp_card', 'tier_perk')
            THEN 'Unknown program type.'
        WHEN COALESCE(p_mechanic, 'coupon') = 'coupon' THEN NULL
        WHEN p_mechanic IN ('promotion', 'buy_x_get_y')
             AND COALESCE(p_distribution_rule, 'PUBLIC_POOL') NOT IN ('PUBLIC_POOL', 'VIP_SCAN')
            THEN 'Promotions and Buy X get Y run in the community pool or at walk-in, not as apology coupons.'
        WHEN p_mechanic IN ('stamp_card', 'tier_perk')
             AND COALESCE(p_distribution_rule, 'PUBLIC_POOL') <> 'VIP_SCAN'
            THEN 'Stamp cards and tier perks are walk-in programs.'
        ELSE NULL
    END;
$function$;

CREATE OR REPLACE FUNCTION public._is_json_int_between(p_value jsonb, p_min integer, p_max integer)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path TO 'public'
AS $function$
    SELECT p_value IS NOT NULL
       AND jsonb_typeof(p_value) = 'number'
       AND (p_value #>> '{}')::numeric = trunc((p_value #>> '{}')::numeric)
       AND (p_value #>> '{}')::numeric BETWEEN p_min AND p_max;
$function$;

-- Returns NULL when the program is valid, otherwise a message for the merchant.
CREATE OR REPLACE FUNCTION public._validate_program_mechanic(
    p_mechanic text,
    p_distribution_rule text,
    p_rules jsonb,
    p_target_tier text,
    p_expiry_date timestamptz
)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path TO 'public'
AS $function$
DECLARE
    v_rules jsonb := COALESCE(p_rules, '{}'::jsonb);
    v_err text;
BEGIN
    v_err := public._mechanic_channel_error(p_mechanic, p_distribution_rule);
    IF v_err IS NOT NULL THEN
        RETURN v_err;
    END IF;

    CASE COALESCE(p_mechanic, 'coupon')
    WHEN 'promotion' THEN
        IF p_expiry_date IS NULL THEN
            RETURN 'A promotion needs an end date.';
        END IF;
        IF v_rules ? 'per_person_limit'
           AND NOT public._is_json_int_between(v_rules -> 'per_person_limit', 1, 10) THEN
            RETURN 'Uses per person must be a whole number from 1 to 10.';
        END IF;
    WHEN 'buy_x_get_y' THEN
        IF NOT public._is_json_int_between(v_rules -> 'buy_quantity', 1, 20) THEN
            RETURN 'Buy quantity must be a whole number from 1 to 20.';
        END IF;
        IF NOT public._is_json_int_between(v_rules -> 'get_quantity', 1, 10) THEN
            RETURN 'Get quantity must be a whole number from 1 to 10.';
        END IF;
        IF jsonb_typeof(v_rules -> 'buy_item') IS DISTINCT FROM 'string'
           OR length(trim(v_rules ->> 'buy_item')) NOT BETWEEN 1 AND 80 THEN
            RETURN 'Say what the customer buys (up to 80 characters).';
        END IF;
        IF v_rules ? 'get_item'
           AND (jsonb_typeof(v_rules -> 'get_item') <> 'string' OR length(v_rules ->> 'get_item') > 80) THEN
            RETURN 'What the customer gets can be up to 80 characters.';
        END IF;
    WHEN 'stamp_card' THEN
        IF NOT public._is_json_int_between(v_rules -> 'stamps_required', 3, 20) THEN
            RETURN 'A stamp card needs from 3 to 20 stamps.';
        END IF;
        IF NOT public._is_json_int_between(v_rules -> 'card_validity_days', 14, 365) THEN
            RETURN 'A stamp card lasts from 14 to 365 days.';
        END IF;
    WHEN 'tier_perk' THEN
        IF COALESCE(p_target_tier, 'ALL') NOT IN ('SILVER_ONLY', 'GOLD_ONLY', 'VIP_ONLY') THEN
            RETURN 'A tier perk is for Silver, Gold or VIP members.';
        END IF;
    ELSE
        NULL;
    END CASE;

    RETURN NULL;
END;
$function$;

-- Validates every program, gates the new mechanics by plan, and freezes the
-- mechanic and its rules once a program is live or has issued anything.
CREATE OR REPLACE FUNCTION public.validate_program_mechanic()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_err text;
    v_plan text;
BEGIN
    v_err := public._validate_program_mechanic(
        NEW.mechanic, NEW.distribution_rule, NEW.rules, NEW.target_tier, NEW.expiry_date
    );
    IF v_err IS NOT NULL THEN
        RAISE EXCEPTION '%', v_err USING ERRCODE = '23514';
    END IF;

    IF TG_OP = 'UPDATE'
       AND (NEW.mechanic IS DISTINCT FROM OLD.mechanic OR NEW.rules IS DISTINCT FROM OLD.rules)
       AND (
           OLD.status = 'active'
           OR EXISTS (SELECT 1 FROM public.user_coupons WHERE campaign_id = OLD.id)
           OR EXISTS (SELECT 1 FROM public.stamp_cards WHERE program_id = OLD.id)
       ) THEN
        RAISE EXCEPTION 'The program type and its rules cannot change once the program is live or has reached customers. Create a new program instead.'
            USING ERRCODE = 'P0001';
    END IF;

    IF COALESCE(auth.role(), '') <> 'service_role'
       AND NEW.mechanic <> 'coupon'
       AND COALESCE(NEW.status, 'active') = 'active'
       AND (TG_OP = 'INSERT'
            OR OLD.status IS DISTINCT FROM 'active'
            OR OLD.mechanic IS DISTINCT FROM NEW.mechanic) THEN
        v_plan := public._business_plan_tier(NEW.business_id);
        IF v_plan = 'Free' THEN
            RAISE EXCEPTION 'Promotions, Buy X get Y, stamp cards and tier perks need the Pro plan.'
                USING ERRCODE = 'P0001';
        END IF;
    END IF;

    RETURN NEW;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.validate_program_mechanic() FROM PUBLIC, anon, authenticated;


-- ── 2. Stamp cards ────────────────────────────────────────────────────────────
-- One card per customer per stamp-card program at a time. Starting a card
-- reserves one reward from the program's stock, so a full card is always paid.
CREATE TABLE IF NOT EXISTS public.stamp_cards (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    program_id uuid NOT NULL REFERENCES public.merchant_coupons(id) ON DELETE CASCADE,
    business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    stamps_count integer NOT NULL DEFAULT 0 CHECK (stamps_count >= 0),
    stamps_required integer NOT NULL CHECK (stamps_required BETWEEN 3 AND 20),
    status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'expired', 'void')),
    started_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL,
    completed_at timestamptz,
    reward_entitlement_id uuid REFERENCES public.user_coupons(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS stamp_cards_one_active_per_program
    ON public.stamp_cards (program_id, user_id) WHERE status = 'active';
CREATE INDEX IF NOT EXISTS idx_stamp_cards_user ON public.stamp_cards (user_id, status);
CREATE INDEX IF NOT EXISTS idx_stamp_cards_business ON public.stamp_cards (business_id, status);
CREATE INDEX IF NOT EXISTS idx_stamp_cards_expiry ON public.stamp_cards (expires_at) WHERE status = 'active';

-- Append-only: one row per stamp, at most one stamp per card per Libyan day.
CREATE TABLE IF NOT EXISTS public.stamp_ledger (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    card_id uuid NOT NULL REFERENCES public.stamp_cards(id) ON DELETE CASCADE,
    visit_id uuid NOT NULL REFERENCES public.business_interactions(id) ON DELETE CASCADE,
    stamp_day date NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT stamp_ledger_one_per_day UNIQUE (card_id, stamp_day),
    CONSTRAINT stamp_ledger_one_per_visit UNIQUE (card_id, visit_id)
);
CREATE INDEX IF NOT EXISTS idx_stamp_ledger_visit ON public.stamp_ledger (visit_id);

ALTER TABLE public.stamp_cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stamp_ledger ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.stamp_cards, public.stamp_ledger FROM anon, authenticated;
GRANT SELECT ON public.stamp_cards, public.stamp_ledger TO authenticated;

DROP POLICY IF EXISTS "Customers and business staff can view stamp cards" ON public.stamp_cards;
CREATE POLICY "Customers and business staff can view stamp cards" ON public.stamp_cards
    FOR SELECT TO authenticated
    USING (
        user_id = (SELECT auth.uid())
        OR public.is_business_team_member((SELECT auth.uid()), business_id)
        OR public.is_platform_admin()
    );

DROP POLICY IF EXISTS "Customers and business staff can view stamps" ON public.stamp_ledger;
CREATE POLICY "Customers and business staff can view stamps" ON public.stamp_ledger
    FOR SELECT TO authenticated
    USING (EXISTS (
        SELECT 1 FROM public.stamp_cards sc
        WHERE sc.id = stamp_ledger.card_id
          AND (sc.user_id = (SELECT auth.uid())
               OR public.is_business_team_member((SELECT auth.uid()), sc.business_id)
               OR public.is_platform_admin())
    ));

CREATE OR REPLACE FUNCTION public.stamp_ledger_append_only()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
BEGIN
    -- Cascades from deleting a card, visit or business are allowed.
    IF TG_OP = 'DELETE' AND pg_trigger_depth() > 1 THEN
        RETURN OLD;
    END IF;
    RAISE EXCEPTION 'stamp_ledger is append-only' USING ERRCODE = '42501';
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.stamp_ledger_append_only() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_stamp_ledger_append_only ON public.stamp_ledger;
CREATE TRIGGER trg_stamp_ledger_append_only
    BEFORE UPDATE OR DELETE ON public.stamp_ledger
    FOR EACH ROW
    EXECUTE FUNCTION public.stamp_ledger_append_only();

-- Puts reserved rewards back into a program's stock (a card ended unfilled).
-- Runs as service_role for the plan-limit trigger, then restores the caller.
CREATE OR REPLACE FUNCTION public._release_stamp_card_stock(p_program_id uuid, p_count integer)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_prev_role text := current_setting('request.jwt.claim.role', true);
BEGIN
    IF COALESCE(p_count, 0) <= 0 THEN
        RETURN;
    END IF;
    PERFORM set_config('request.jwt.claim.role', 'service_role', true);
    UPDATE public.merchant_coupons
    SET remaining_quantity = LEAST(initial_quantity, remaining_quantity + p_count),
        updated_at = now()
    WHERE id = p_program_id;
    PERFORM set_config('request.jwt.claim.role', COALESCE(v_prev_role, ''), true);
END;
$function$;
REVOKE ALL ON FUNCTION public._release_stamp_card_stock(uuid, integer) FROM PUBLIC, anon, authenticated;

-- Issues a full card's reward. Stock was reserved when the card started, so
-- this does not touch remaining_quantity.
CREATE OR REPLACE FUNCTION public._issue_stamp_reward(p_card_id uuid, p_visit_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_card public.stamp_cards%ROWTYPE;
    v_mc RECORD;
    v_serial text;
    v_inventory_id uuid;
    v_valid_until timestamptz;
    v_coupon_id uuid;
BEGIN
    SELECT * INTO v_card FROM public.stamp_cards WHERE id = p_card_id FOR UPDATE;

    SELECT mc.*, b.name AS business_name
    INTO v_mc
    FROM public.merchant_coupons mc
    JOIN public.businesses b ON b.id = mc.business_id
    WHERE mc.id = v_card.program_id
    FOR UPDATE OF mc;

    IF v_mc.source = 'merchant_import' THEN
        SELECT ci.id, ci.code INTO v_inventory_id, v_serial
        FROM public.code_inventory ci
        WHERE ci.program_id = v_card.program_id AND ci.status = 'available'
        ORDER BY ci.seq
        LIMIT 1
        FOR UPDATE SKIP LOCKED;
    END IF;
    IF v_serial IS NULL THEN
        v_serial := public.generate_coupon_serial(v_mc.business_name);
    END IF;

    -- The reward keeps its own validity, even if the program has ended since.
    v_valid_until := now() + make_interval(days => COALESCE(v_mc.validity_days, 14));

    INSERT INTO public.user_coupons (
        campaign_id, user_id, serial_code, source, status, valid_until, code_inventory_id, anchor_visit_id
    )
    VALUES (
        v_card.program_id, v_card.user_id, v_serial, 'DIRECT', 'ACTIVE', v_valid_until, v_inventory_id, p_visit_id
    )
    RETURNING id INTO v_coupon_id;

    IF v_inventory_id IS NOT NULL THEN
        UPDATE public.code_inventory
        SET status = 'issued', entitlement_id = v_coupon_id, issued_at = now()
        WHERE id = v_inventory_id;
    END IF;

    UPDATE public.merchant_coupons
    SET claimed_count = COALESCE(claimed_count, 0) + 1, updated_at = now()
    WHERE id = v_card.program_id;

    INSERT INTO public.coupon_audit_log (
        coupon_id, profile_id, business_id, serial_code, trigger_type, difficulty_level, weight_at_creation
    )
    VALUES (v_card.program_id, v_card.user_id, v_card.business_id, v_serial, 'stamp_card_reward', NULL, 1.0);

    UPDATE public.stamp_cards
    SET status = 'completed', completed_at = now(), reward_entitlement_id = v_coupon_id, updated_at = now()
    WHERE id = p_card_id;

    RETURN jsonb_build_object('coupon_id', v_coupon_id, 'serial', v_serial, 'valid_until', v_valid_until);
END;
$function$;
REVOKE ALL ON FUNCTION public._issue_stamp_reward(uuid, uuid) FROM PUBLIC, anon, authenticated;

-- One stamp per stamp-card program for a fresh, signed Gader Pass scan.
-- Called by scan_gader_pass; never raises for an ordinary "no stamp" case.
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

            INSERT INTO public.stamp_cards (program_id, business_id, user_id, stamps_required, expires_at)
            VALUES (v_prog.id, v_visit.business_id, v_visit.profile_id,
                    (v_prog.rules ->> 'stamps_required')::integer, v_expires)
            RETURNING * INTO v_card;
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

-- What the scanner shows after a scan: each stamp card the customer holds at
-- this business, and whether this visit stamped it.
CREATE OR REPLACE FUNCTION public._stamp_summary_for_visit(p_visit_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'program_id', sc.program_id,
        'card_id', sc.id,
        'title', mc.title,
        'stamps_count', sc.stamps_count,
        'stamps_required', sc.stamps_required,
        'status', sc.status,
        'stamped_this_visit', EXISTS (SELECT 1 FROM public.stamp_ledger sl WHERE sl.card_id = sc.id AND sl.visit_id = bi.id),
        'reward_serial', uc.serial_code,
        'expires_at', sc.expires_at
    ) ORDER BY mc.created_at), '[]'::jsonb)
    FROM public.business_interactions bi
    JOIN public.stamp_cards sc ON sc.business_id = bi.business_id AND sc.user_id = bi.profile_id
    JOIN public.merchant_coupons mc ON mc.id = sc.program_id
    LEFT JOIN public.user_coupons uc ON uc.id = sc.reward_entitlement_id
    WHERE bi.id = p_visit_id
      AND (sc.status = 'active'
           OR EXISTS (SELECT 1 FROM public.stamp_ledger sl WHERE sl.card_id = sc.id AND sl.visit_id = bi.id));
$function$;
REVOKE ALL ON FUNCTION public._stamp_summary_for_visit(uuid) FROM PUBLIC, anon, authenticated;

-- Wallet read model: the caller's own stamp cards with program and business names.
CREATE OR REPLACE FUNCTION public.get_my_stamp_cards()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'id', sc.id,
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
        'reward_serial', uc.serial_code
    ) ORDER BY (sc.status = 'active') DESC, sc.updated_at DESC), '[]'::jsonb)
    FROM public.stamp_cards sc
    JOIN public.merchant_coupons mc ON mc.id = sc.program_id
    JOIN public.businesses b ON b.id = sc.business_id
    LEFT JOIN public.user_coupons uc ON uc.id = sc.reward_entitlement_id
    WHERE sc.user_id = auth.uid()
      AND (sc.status = 'active' OR sc.updated_at > now() - INTERVAL '30 days');
$function$;
REVOKE ALL ON FUNCTION public.get_my_stamp_cards() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_stamp_cards() TO authenticated, service_role;

-- Hourly: end unfilled cards past their date and return their reserved rewards.
CREATE OR REPLACE FUNCTION public.expire_stamp_cards()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_row RECORD;
    v_total integer := 0;
BEGIN
    FOR v_row IN
        WITH ended AS (
            UPDATE public.stamp_cards
            SET status = 'expired', updated_at = now()
            WHERE status = 'active' AND expires_at <= now()
            RETURNING program_id
        )
        SELECT program_id, count(*)::integer AS n FROM ended GROUP BY program_id
    LOOP
        PERFORM public._release_stamp_card_stock(v_row.program_id, v_row.n);
        v_total := v_total + v_row.n;
    END LOOP;
    RETURN v_total;
END;
$function$;
REVOKE ALL ON FUNCTION public.expire_stamp_cards() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.expire_stamp_cards() TO service_role;

DROP TRIGGER IF EXISTS trg_validate_program_mechanic ON public.merchant_coupons;
CREATE TRIGGER trg_validate_program_mechanic
    BEFORE INSERT OR UPDATE ON public.merchant_coupons
    FOR EACH ROW
    EXECUTE FUNCTION public.validate_program_mechanic();


-- The UI's pre-check gains the program type. Dropped and re-created because a
-- second overload with a default would make named calls ambiguous.
DROP FUNCTION IF EXISTS public.enforce_subscription_campaign_limits(uuid, integer, text, text);

CREATE OR REPLACE FUNCTION public.enforce_subscription_campaign_limits(
    p_business_id uuid,
    p_quantity integer DEFAULT NULL,
    p_target_tier text DEFAULT NULL,
    p_distribution_rule text DEFAULT NULL,
    p_mechanic text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_merchant_id UUID;
    v_active_same_channel INTEGER;
    v_sub_tier TEXT;
    v_limit INTEGER;
    v_rule TEXT := COALESCE(p_distribution_rule, 'PUBLIC_POOL');
    v_mechanic TEXT := COALESCE(p_mechanic, 'coupon');
    v_err TEXT;
    v_allowed_mechanics jsonb;
BEGIN
    SELECT claimed_by INTO v_merchant_id
    FROM public.businesses
    WHERE id = p_business_id;

    IF v_merchant_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Business must be claimed and verified before launching loyalty campaigns.');
    END IF;

    SELECT tier INTO v_sub_tier
    FROM public.subscriptions
    WHERE profile_id = v_merchant_id
      AND status IN ('Active', 'Expiring Soon', 'Grace Period')
    ORDER BY created_at DESC
    LIMIT 1;
    v_sub_tier := COALESCE(v_sub_tier, 'Free');
    v_limit := public._campaign_channel_limit(v_sub_tier);
    v_allowed_mechanics := CASE WHEN v_sub_tier = 'Free'
        THEN jsonb_build_array('coupon')
        ELSE jsonb_build_array('coupon', 'promotion', 'buy_x_get_y', 'stamp_card', 'tier_perk')
    END;

    v_err := public._mechanic_channel_error(v_mechanic, v_rule);
    IF v_err IS NOT NULL THEN
        RETURN jsonb_build_object('success', false, 'tier', v_sub_tier, 'channel', v_rule,
            'mechanic', v_mechanic, 'allowed_mechanics', v_allowed_mechanics, 'error', v_err);
    END IF;

    IF v_sub_tier = 'Free' AND v_mechanic <> 'coupon' THEN
        RETURN jsonb_build_object('success', false, 'tier', 'Free', 'max_campaigns', v_limit, 'max_quantity', 25,
            'mechanic', v_mechanic, 'allowed_mechanics', v_allowed_mechanics,
            'error', 'Promotions, Buy X get Y, stamp cards and tier perks need the Pro plan.');
    END IF;

    IF v_sub_tier = 'Free' THEN
        IF p_quantity IS NOT NULL AND p_quantity > 25 THEN
            RETURN jsonb_build_object('success', false, 'tier', 'Free', 'max_campaigns', v_limit, 'max_quantity', 25,
                'error', 'Free Starter loyalty campaigns support up to 25 coupons. Upgrade to Pro for larger campaigns.');
        END IF;
        IF p_target_tier IS NOT NULL AND p_target_tier <> 'ALL' THEN
            RETURN jsonb_build_object('success', false, 'tier', 'Free', 'max_campaigns', v_limit, 'max_quantity', 25,
                'error', 'Free Starter campaigns target All Unlocked Community Members (ALL). Upgrade to Pro for Silver/Gold/VIP-only targeting.');
        END IF;
    END IF;

    -- Apology (RESOLUTION_ONLY) campaigns are never counted against the plan.
    IF v_rule <> 'RESOLUTION_ONLY' AND v_limit >= 0 THEN
        SELECT COUNT(*) INTO v_active_same_channel
        FROM public.merchant_coupons
        WHERE business_id = p_business_id
          AND status = 'active'
          AND distribution_rule = v_rule;

        IF v_active_same_channel >= v_limit THEN
            RETURN jsonb_build_object(
                'success', false,
                'tier', v_sub_tier,
                'max_campaigns', v_limit,
                'channel', v_rule,
                'error', format(
                    '%s plan allows %s active %s campaign(s) per business. Pause one or upgrade your plan.',
                    v_sub_tier, v_limit,
                    CASE v_rule WHEN 'VIP_SCAN' THEN 'walk-in' ELSE 'community pool' END
                )
            );
        END IF;
    END IF;

    RETURN jsonb_build_object(
        'success', true,
        'tier', v_sub_tier,
        'max_campaigns', v_limit,
        'channel', v_rule,
        'mechanic', v_mechanic,
        'allowed_mechanics', v_allowed_mechanics,
        'max_quantity', CASE WHEN v_sub_tier = 'Free' THEN 25 ELSE NULL END,
        'allowed_tiers', CASE WHEN v_sub_tier = 'Free' THEN jsonb_build_array('ALL') ELSE NULL END
    );
END;
$function$;

REVOKE ALL ON FUNCTION public.enforce_subscription_campaign_limits(uuid, integer, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.enforce_subscription_campaign_limits(uuid, integer, text, text, text) TO authenticated, service_role;

-- Per-person limit (promotions): VOID entitlements don't count.
CREATE OR REPLACE FUNCTION public._program_person_limit_reached(p_program_id uuid, p_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_limit integer;
BEGIN
    -- A promotion without an explicit limit allows one use per person.
    SELECT CASE WHEN public._is_json_int_between(rules -> 'per_person_limit', 1, 10)
                THEN (rules ->> 'per_person_limit')::integer
                WHEN mechanic = 'promotion' THEN 1 END
    INTO v_limit
    FROM public.merchant_coupons
    WHERE id = p_program_id;

    IF v_limit IS NULL OR p_user_id IS NULL THEN
        RETURN false;
    END IF;

    RETURN (
        SELECT count(*) FROM public.user_coupons
        WHERE campaign_id = p_program_id AND user_id = p_user_id AND status <> 'VOID'
    ) >= v_limit;
END;
$function$;
REVOKE ALL ON FUNCTION public._program_person_limit_reached(uuid, uuid) FROM PUBLIC, anon, authenticated;


-- ── 3. One issue path, now for every mechanic that becomes a coupon ──────────
CREATE OR REPLACE FUNCTION public._issue_coupon_from_campaign(
    p_campaign_id uuid,
    p_target_user_id uuid,
    p_source text,
    p_trigger_type text,
    p_audit_business_id uuid DEFAULT NULL,
    p_difficulty integer DEFAULT NULL,
    p_weight numeric DEFAULT 1.0
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_mc RECORD;
    v_now TIMESTAMPTZ := NOW();
    v_serial TEXT;
    v_inventory_id UUID;
    v_valid_until TIMESTAMPTZ;
    v_new_remaining INT;
    v_coupon_id UUID;
BEGIN
    SELECT mc.*, b.name AS business_name
    INTO v_mc
    FROM public.merchant_coupons mc
    JOIN public.businesses b ON b.id = mc.business_id
    WHERE mc.id = p_campaign_id
    FOR UPDATE OF mc;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Campaign not found');
    END IF;

    IF v_mc.status <> 'active' THEN
        RETURN jsonb_build_object('success', false, 'error', 'Campaign is not active');
    END IF;

    -- Coupons go through every channel; pool promotions and Buy X get Y reach
    -- wallets from the pool; counter offers (incl. tier perks) via COUNTER.
    -- Stamp-card rewards have their own path (_issue_stamp_reward).
    IF NOT (
        v_mc.mechanic = 'coupon'
        OR (v_mc.mechanic IN ('promotion', 'buy_x_get_y') AND p_source IN ('POOL', 'COUNTER'))
        OR (v_mc.mechanic = 'tier_perk' AND p_source = 'COUNTER')
    ) THEN
        RETURN jsonb_build_object('success', false, 'error', 'This program type is not issued this way');
    END IF;

    IF public._program_person_limit_reached(p_campaign_id, p_target_user_id) THEN
        RETURN jsonb_build_object('success', false, 'error_code', 'per_person_limit',
            'error', 'This customer has already used this offer the allowed number of times');
    END IF;

    IF v_mc.expiry_date IS NOT NULL AND v_mc.expiry_date <= v_now THEN
        UPDATE public.merchant_coupons SET status = 'expired', updated_at = v_now WHERE id = p_campaign_id;
        RETURN jsonb_build_object('success', false, 'error', 'Campaign has expired');
    END IF;

    IF COALESCE(v_mc.remaining_quantity, 0) <= 0 THEN
        UPDATE public.merchant_coupons SET status = 'exhausted', updated_at = v_now WHERE id = p_campaign_id;
        RETURN jsonb_build_object('success', false, 'error', 'No coupons remaining in this campaign');
    END IF;

    IF v_mc.source = 'merchant_import' THEN
        SELECT ci.id, ci.code INTO v_inventory_id, v_serial
        FROM public.code_inventory ci
        WHERE ci.program_id = p_campaign_id AND ci.status = 'available'
        ORDER BY ci.seq
        LIMIT 1
        FOR UPDATE SKIP LOCKED;
    END IF;

    IF v_serial IS NULL THEN
        v_serial := public.generate_coupon_serial(v_mc.business_name);
    END IF;

    v_valid_until := v_now + make_interval(days => COALESCE(v_mc.validity_days, 14));
    IF v_mc.expiry_date IS NOT NULL AND v_mc.expiry_date < v_valid_until THEN
        v_valid_until := v_mc.expiry_date;
    END IF;

    INSERT INTO public.user_coupons (campaign_id, user_id, serial_code, source, status, valid_until, code_inventory_id)
    VALUES (p_campaign_id, p_target_user_id, v_serial, p_source, 'ACTIVE', v_valid_until, v_inventory_id)
    RETURNING id INTO v_coupon_id;

    IF v_inventory_id IS NOT NULL THEN
        UPDATE public.code_inventory
        SET status = 'issued', entitlement_id = v_coupon_id, issued_at = v_now
        WHERE id = v_inventory_id;
    END IF;

    v_new_remaining := GREATEST(0, v_mc.remaining_quantity - 1);

    UPDATE public.merchant_coupons
    SET remaining_quantity = v_new_remaining,
        claimed_count = COALESCE(claimed_count, 0) + 1,
        status = CASE WHEN v_new_remaining <= 0 THEN 'exhausted' ELSE status END,
        updated_at = v_now
    WHERE id = p_campaign_id;

    INSERT INTO public.coupon_audit_log (
        coupon_id, profile_id, business_id, serial_code, trigger_type, difficulty_level, weight_at_creation
    )
    VALUES (
        p_campaign_id, p_target_user_id, COALESCE(p_audit_business_id, v_mc.business_id),
        v_serial, p_trigger_type, p_difficulty, p_weight
    );

    RETURN jsonb_build_object(
        'success', true,
        'coupon_id', v_coupon_id,
        'serial', v_serial,
        'valid_until', v_valid_until,
        'business_id', v_mc.business_id,
        'business_name', v_mc.business_name,
        'title', v_mc.title,
        'mechanic', v_mc.mechanic,
        'rules', v_mc.rules,
        'item_name', v_mc.item_name,
        'offer_type', v_mc.offer_type,
        'discount_value', v_mc.discount_value
    );
END;
$function$;
REVOKE ALL ON FUNCTION public._issue_coupon_from_campaign(uuid, uuid, text, text, uuid, integer, numeric) FROM PUBLIC, anon, authenticated;

-- ── 4. Pool pick: only coupon-like mechanics, honouring per-person limits ────
-- Same as 20261210000200 except the two P4 lines in the campaign pick.
CREATE OR REPLACE FUNCTION public.submit_vote(
    p_business_id uuid,
    p_interaction_type text,
    p_reason_text text DEFAULT NULL::text,
    p_profile_id uuid DEFAULT NULL::uuid,
    p_fingerprint text DEFAULT NULL::text,
    p_is_flagged boolean DEFAULT false,
    p_receipt_url text DEFAULT NULL::text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_log_id BIGINT;
    v_weight NUMERIC := 1.0;
    v_now TIMESTAMPTZ := NOW();
    v_cooldown_count INT;
    v_anon_count INT;
    v_past_vote_count INT := 0;
    v_new_gader INT;
    v_profile_role TEXT;
    v_profile_gader INT;
    v_profile_phone_verified BOOLEAN := FALSE;
    v_shield_level INT := 0;
    v_claimed_by UUID;
    v_coupon_awarded JSONB := NULL;
BEGIN
    -- A0. AUTHENTICATION SPOOF GUARD
    IF p_profile_id IS NOT NULL
       AND COALESCE(auth.role(), '') <> 'service_role'
       AND (auth.uid() IS NULL OR p_profile_id <> auth.uid()) THEN
        RETURN jsonb_build_object('error', 'unauthorized_profile');
    END IF;

    -- A. PROFILE LOOKUP & MERCHANT BLOCK
    IF p_profile_id IS NOT NULL THEN
        SELECT role::TEXT, gader_points, COALESCE(phone_verified, FALSE)
        INTO v_profile_role, v_profile_gader, v_profile_phone_verified
        FROM public.profiles
        WHERE id = p_profile_id;

        IF v_profile_role = 'merchant' THEN
            RETURN jsonb_build_object('error', 'Merchant accounts cannot vote');
        END IF;
    END IF;

    -- B. SHIELD ENFORCEMENT
    SELECT COALESCE(b.shield_level, 0), b.claimed_by
    INTO v_shield_level, v_claimed_by
    FROM public.businesses b
    WHERE b.id = p_business_id;

    IF v_shield_level >= 1 AND p_interaction_type = 'complain' THEN
        IF p_profile_id IS NULL OR NOT v_profile_phone_verified THEN
            RETURN jsonb_build_object('error', 'shield_requires_verification');
        END IF;
    END IF;

    IF v_shield_level >= 2 AND p_interaction_type = 'complain' THEN
        IF p_receipt_url IS NULL OR p_receipt_url = '' THEN
            RETURN jsonb_build_object('error', 'shield_requires_receipt');
        END IF;
    END IF;

    -- C. ANONYMOUS DAILY LIMIT (5 votes / 24 hours)
    IF p_profile_id IS NULL AND p_fingerprint IS NOT NULL THEN
        SELECT COUNT(*) INTO v_anon_count
        FROM public.logs
        WHERE fingerprint = p_fingerprint
          AND created_at > v_now - INTERVAL '24 hours';

        IF v_anon_count >= 5 THEN
            RETURN jsonb_build_object('error', 'anonymous_daily_limit');
        END IF;
    END IF;

    -- D. 24-HOUR SAME-BUSINESS COOLDOWN
    IF p_profile_id IS NOT NULL THEN
        SELECT COUNT(*) INTO v_cooldown_count
        FROM public.logs
        WHERE business_id = p_business_id
          AND profile_id = p_profile_id
          AND created_at > v_now - INTERVAL '24 hours';
    ELSE
        SELECT COUNT(*) INTO v_cooldown_count
        FROM public.logs
        WHERE business_id = p_business_id
          AND fingerprint = p_fingerprint
          AND created_at > v_now - INTERVAL '24 hours';
    END IF;

    IF v_cooldown_count > 0 THEN
        RETURN jsonb_build_object('error', 'cooldown_active');
    END IF;

    -- E. WEIGHT CALCULATION (Tier Multipliers & 30-Day Diminishing Returns)
    IF p_profile_id IS NOT NULL THEN
        SELECT COUNT(*) INTO v_past_vote_count
        FROM public.logs
        WHERE business_id = p_business_id
          AND profile_id = p_profile_id
          AND created_at > v_now - INTERVAL '30 days';

        IF v_past_vote_count = 0 THEN
            v_weight := 1.0;
        ELSIF v_past_vote_count = 1 THEN
            v_weight := 0.5;
        ELSE
            v_weight := 0.25;
        END IF;

        IF v_profile_gader IS NOT NULL THEN
            IF v_profile_gader >= 20000 THEN
                v_weight := v_weight * 2.5;
            ELSIF v_profile_gader >= 5000 THEN
                v_weight := v_weight * 2.0;
            ELSIF v_profile_gader >= 1000 THEN
                v_weight := v_weight * 1.5;
            END IF;
        END IF;
    ELSE
        v_weight := 0.25;
    END IF;

    -- F. INSERT LOG
    INSERT INTO public.logs (
        business_id,
        interaction_type,
        reason_text,
        profile_id,
        fingerprint,
        weight,
        is_flagged,
        receipt_url,
        created_at
    ) VALUES (
        p_business_id,
        p_interaction_type,
        p_reason_text,
        p_profile_id,
        p_fingerprint,
        v_weight,
        p_is_flagged,
        p_receipt_url,
        v_now
    )
    RETURNING id INTO v_log_id;

    -- G. AWARD GADER POINTS (+10 per vote) & NEUTRAL CROSS-DISCOVERY COUPON POOL
    v_new_gader := NULL;
    IF p_profile_id IS NOT NULL THEN
        UPDATE public.profiles
        SET gader_points = COALESCE(gader_points, 0) + 10
        WHERE id = p_profile_id
        RETURNING gader_points INTO v_new_gader;

        IF v_new_gader >= 200 AND v_profile_phone_verified = TRUE AND NOT COALESCE(p_is_flagged, FALSE) THEN
            DECLARE
                v_weekly_logs INT;
                v_difficulty INT;
                v_coupons_this_week INT;
                v_threshold INT;
                v_max_weekly INT := 1;
                v_second_min_gader INT := 500;
                v_weekly_cap INT := 1;
                v_selected_campaign_id UUID;
                v_issue_res JSONB;
            BEGIN
                SELECT COALESCE((SELECT TRIM(BOTH '"' FROM value::TEXT)::INT FROM public.platform_config WHERE key = 'max_coupons_per_week'), 1)
                INTO v_max_weekly;

                SELECT COALESCE((SELECT TRIM(BOTH '"' FROM value::TEXT)::INT FROM public.platform_config WHERE key = 'second_coupon_min_gader'), 500)
                INTO v_second_min_gader;

                v_weekly_cap := CASE
                    WHEN v_new_gader >= v_second_min_gader THEN GREATEST(v_max_weekly, 2)
                    ELSE v_max_weekly
                END;

                SELECT weekly_log_count, coupon_difficulty_level, coupons_earned_this_week
                INTO v_weekly_logs, v_difficulty, v_coupons_this_week
                FROM public.profiles WHERE id = p_profile_id;

                IF COALESCE(v_coupons_this_week, 0) < v_weekly_cap THEN
                    v_threshold := 3 + COALESCE(v_difficulty, 1);

                    IF COALESCE(v_weekly_logs, 0) + 1 >= v_threshold THEN
                        SELECT mc.id
                        INTO v_selected_campaign_id
                        FROM public.merchant_coupons mc
                        WHERE mc.status = 'active'
                          AND mc.remaining_quantity > 0
                          AND (mc.expiry_date IS NULL OR mc.expiry_date > v_now)
                          AND mc.distribution_rule = 'PUBLIC_POOL'
                          -- Fair Judge Anti-Bribery Rule: NEVER award a coupon for the same business just voted on
                          AND mc.business_id <> p_business_id
                          -- P4: only mechanics that become wallet coupons, within each person's limit
                          AND mc.mechanic IN ('coupon', 'promotion', 'buy_x_get_y')
                          AND NOT public._program_person_limit_reached(mc.id, p_profile_id)
                          AND (
                              mc.target_tier = 'ALL' OR
                              (mc.target_tier = 'VIP_ONLY' AND v_new_gader >= 20000) OR
                              (mc.target_tier = 'GOLD_ONLY' AND v_new_gader >= 5000) OR
                              (mc.target_tier = 'SILVER_ONLY' AND v_new_gader >= 1000) OR
                              (mc.target_tier = 'BRONZE_ONLY' AND v_new_gader < 1000)
                          )
                        ORDER BY
                          (EXISTS (SELECT 1 FROM public.logs l WHERE l.business_id = mc.business_id AND l.profile_id = p_profile_id)) ASC,
                          (EXISTS (SELECT 1 FROM public.user_coupons uc JOIN public.merchant_coupons mc2 ON uc.campaign_id = mc2.id WHERE mc2.business_id = mc.business_id AND uc.user_id = p_profile_id AND uc.status = 'REDEEMED')) ASC,
                          RANDOM()
                        LIMIT 1;

                        IF v_selected_campaign_id IS NOT NULL THEN
                            v_issue_res := public._issue_coupon_from_campaign(
                                v_selected_campaign_id,
                                p_profile_id,
                                'POOL',
                                'vote_reward',
                                p_business_id,
                                v_difficulty,
                                v_weight
                            );

                            IF COALESCE((v_issue_res->>'success')::BOOLEAN, FALSE) THEN
                                UPDATE public.profiles SET
                                    weekly_log_count = 0,
                                    coupon_difficulty_level = COALESCE(coupon_difficulty_level, 1) + 1,
                                    coupons_earned_this_week = COALESCE(coupons_earned_this_week, 0) + 1,
                                    total_coupons_earned = COALESCE(total_coupons_earned, 0) + 1
                                WHERE id = p_profile_id;

                                v_coupon_awarded := jsonb_build_object(
                                    'campaign_id', v_selected_campaign_id,
                                    'serial', v_issue_res->>'serial',
                                    'business', v_issue_res->>'business_name',
                                    'title', v_issue_res->>'title',
                                    'item_name', v_issue_res->>'item_name',
                                    'discount_value', v_issue_res->'discount_value',
                                    'offer_type', v_issue_res->>'offer_type'
                                );
                            ELSE
                                UPDATE public.profiles SET weekly_log_count = COALESCE(weekly_log_count, 0) + 1 WHERE id = p_profile_id;
                            END IF;
                        ELSE
                            UPDATE public.profiles SET weekly_log_count = COALESCE(weekly_log_count, 0) + 1 WHERE id = p_profile_id;
                        END IF;
                    ELSE
                        UPDATE public.profiles SET weekly_log_count = COALESCE(weekly_log_count, 0) + 1 WHERE id = p_profile_id;
                    END IF;
                ELSE
                    UPDATE public.profiles SET weekly_log_count = COALESCE(weekly_log_count, 0) + 1 WHERE id = p_profile_id;
                END IF;
            END;
        END IF;
    END IF;

    RETURN jsonb_build_object(
        'log_id', v_log_id,
        'weight', v_weight,
        'created_at', v_now,
        'new_gader_total', v_new_gader,
        'past_vote_count', v_past_vote_count,
        'reason_text', p_reason_text,
        'profile_id', p_profile_id,
        'fingerprint', p_fingerprint,
        'coupon_awarded', v_coupon_awarded
    );
END;
$function$;

-- Walk-in grants stay for the coupon mechanic.
CREATE OR REPLACE FUNCTION public.grant_direct_coupon(
    p_campaign_id uuid,
    p_target_user_id uuid,
    p_merchant_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_campaign RECORD;
    v_target_profile RECORD;
    v_visit_id uuid;
    v_issue_res JSONB;
BEGIN
    IF COALESCE(auth.role(), '') <> 'service_role'
       AND (auth.uid() IS NULL OR auth.uid() <> p_merchant_id) THEN
        RETURN jsonb_build_object('success', false, 'error', 'Unauthorized caller');
    END IF;

    SELECT mc.*, b.name AS business_name, b.claimed_by
    INTO v_campaign
    FROM public.merchant_coupons mc
    JOIN public.businesses b ON b.id = mc.business_id
    WHERE mc.id = p_campaign_id;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Campaign not found');
    END IF;

    IF v_campaign.claimed_by IS NULL
       OR NOT public.is_business_team_member(p_merchant_id, v_campaign.business_id) THEN
        RETURN jsonb_build_object('success', false, 'error', 'Not authorized — you do not own this business');
    END IF;

    IF v_campaign.distribution_rule <> 'VIP_SCAN' THEN
        RETURN jsonb_build_object('success', false, 'error', 'Only walk-in (Gader Card) campaigns can be granted at the counter. Pool and apology campaigns have their own channels.');
    END IF;

    IF v_campaign.mechanic <> 'coupon' THEN
        RETURN jsonb_build_object('success', false, 'error', CASE v_campaign.mechanic
            WHEN 'stamp_card' THEN 'Stamp cards fill up by themselves when you scan the customer''s Gader Pass.'
            ELSE 'This program is applied at the counter, not given as a wallet coupon.' END);
    END IF;

    SELECT id, phone_verified, full_name, status
    INTO v_target_profile
    FROM public.profiles
    WHERE id = p_target_user_id;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Target user not found');
    END IF;

    IF NOT COALESCE(v_target_profile.phone_verified, FALSE) THEN
        RETURN jsonb_build_object('success', false, 'error', 'User must have a verified phone to receive coupons');
    END IF;

    IF v_target_profile.status = 'Banned' THEN
        RETURN jsonb_build_object('success', false, 'error', 'This account cannot receive coupons');
    END IF;

    SELECT bi.id INTO v_visit_id
    FROM public.business_interactions bi
    WHERE bi.profile_id = p_target_user_id
      AND bi.business_id = v_campaign.business_id
      AND bi.pass_token_id IS NOT NULL
      AND bi.created_at > now() - INTERVAL '10 minutes'
    ORDER BY bi.created_at DESC
    LIMIT 1;

    IF v_visit_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Scan the customer''s live Gader Pass first. Walk-in coupons can only be granted within 10 minutes of a scan.');
    END IF;

    IF EXISTS (
        SELECT 1 FROM public.user_coupons
        WHERE campaign_id = p_campaign_id
          AND user_id = p_target_user_id
          AND status = 'ACTIVE'
    ) THEN
        RETURN jsonb_build_object('success', false, 'error', 'User already has an active coupon from this campaign');
    END IF;

    v_issue_res := public._issue_coupon_from_campaign(
        p_campaign_id, p_target_user_id, 'DIRECT', 'merchant_direct', v_campaign.business_id, NULL, 1.0
    );

    IF NOT COALESCE((v_issue_res->>'success')::BOOLEAN, FALSE) THEN
        RETURN v_issue_res;
    END IF;

    UPDATE public.user_coupons
    SET anchor_visit_id = v_visit_id
    WHERE id = (v_issue_res->>'coupon_id')::uuid;

    RETURN jsonb_build_object(
        'success', true,
        'serial', v_issue_res->>'serial',
        'campaign_name', CASE
            WHEN v_campaign.offer_type = 'free_item' THEN COALESCE(NULLIF(v_campaign.item_name, ''), NULLIF(v_campaign.title, ''), 'Free Item')
            ELSE v_campaign.discount_value || CASE WHEN v_campaign.offer_type = 'percentage' THEN '%' ELSE ' LYD' END || ' Off'
        END,
        'business_name', v_campaign.business_name,
        'valid_until', v_issue_res->>'valid_until',
        'user_name', COALESCE(v_target_profile.full_name, 'Tagdeer User')
    );
END;
$function$;

-- ── 5. Counter offers: walk-in promotions, Buy X get Y and tier perks ───────
-- Staff apply the offer inside the 10-minute window after scanning the
-- customer's live Gader Pass. The entitlement is issued (stock, codes and audit
-- as for any coupon) and redeemed at once, so redemption_events records it.
CREATE OR REPLACE FUNCTION public.apply_walk_in_offer(
    p_program_id uuid,
    p_customer_id uuid,
    p_basket_confirmed boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_caller uuid := auth.uid();
    v_is_service boolean := COALESCE(auth.role(), '') = 'service_role';
    v_prog RECORD;
    v_cust RECORD;
    v_visit_id uuid;
    v_today date := (now() AT TIME ZONE 'Africa/Tripoli')::date;
    v_issue jsonb;
    v_entitlement uuid;
BEGIN
    IF v_caller IS NULL AND NOT v_is_service THEN
        RETURN jsonb_build_object('success', false, 'error', 'Authentication required');
    END IF;

    SELECT mc.*, b.name AS business_name
    INTO v_prog
    FROM public.merchant_coupons mc
    JOIN public.businesses b ON b.id = mc.business_id
    WHERE mc.id = p_program_id;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Program not found');
    END IF;

    IF NOT v_is_service AND NOT public.is_business_team_member(v_caller, v_prog.business_id) THEN
        RETURN jsonb_build_object('success', false, 'error', 'Only staff of this business can apply its offers.');
    END IF;

    IF v_prog.distribution_rule <> 'VIP_SCAN' THEN
        RETURN jsonb_build_object('success', false, 'error', 'Only walk-in programs are applied at the counter.');
    END IF;

    IF v_prog.mechanic NOT IN ('promotion', 'buy_x_get_y', 'tier_perk') THEN
        RETURN jsonb_build_object('success', false, 'error', CASE v_prog.mechanic
            WHEN 'stamp_card' THEN 'Stamp cards fill up by themselves when you scan the customer''s Gader Pass.'
            ELSE 'Walk-in coupons are given to the customer''s wallet, not applied at the counter.' END);
    END IF;

    IF v_prog.status <> 'active' THEN
        RETURN jsonb_build_object('success', false, 'error', 'This program is not active.');
    END IF;

    SELECT id, full_name, phone_verified, status, COALESCE(gader_points, 0) AS gader_points
    INTO v_cust
    FROM public.profiles
    WHERE id = p_customer_id;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Customer not found');
    END IF;

    IF v_cust.id = v_caller OR public.is_business_team_member(v_cust.id, v_prog.business_id) THEN
        RETURN jsonb_build_object('success', false, 'error', 'Staff cannot apply offers to themselves.');
    END IF;

    IF NOT COALESCE(v_cust.phone_verified, false) THEN
        RETURN jsonb_build_object('success', false, 'error', 'The customer needs a verified phone to receive offers.');
    END IF;

    IF v_cust.status = 'Banned' THEN
        RETURN jsonb_build_object('success', false, 'error', 'This account cannot receive offers.');
    END IF;

    SELECT bi.id INTO v_visit_id
    FROM public.business_interactions bi
    WHERE bi.profile_id = p_customer_id
      AND bi.business_id = v_prog.business_id
      AND bi.pass_token_id IS NOT NULL
      AND bi.created_at > now() - INTERVAL '10 minutes'
    ORDER BY bi.created_at DESC
    LIMIT 1;

    IF v_visit_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Scan the customer''s live Gader Pass first. Counter offers can only be applied within 10 minutes of a scan.');
    END IF;

    IF NOT public._meets_target_tier(v_prog.target_tier, v_cust.gader_points) THEN
        RETURN jsonb_build_object('success', false, 'error_code', 'tier_not_met',
            'error', CASE v_prog.target_tier
                WHEN 'SILVER_ONLY' THEN 'This offer is for Silver members and above.'
                WHEN 'GOLD_ONLY' THEN 'This offer is for Gold members and above.'
                WHEN 'VIP_ONLY' THEN 'This offer is for VIP members.'
                ELSE 'This offer is for Bronze members.' END);
    END IF;

    IF v_prog.mechanic = 'buy_x_get_y' AND NOT COALESCE(p_basket_confirmed, false) THEN
        RETURN jsonb_build_object('success', false, 'error_code', 'basket_confirmation_required',
            'error', format('Confirm the basket first: the customer buys %s × %s.',
                v_prog.rules ->> 'buy_quantity', v_prog.rules ->> 'buy_item'),
            'rules', v_prog.rules);
    END IF;

    IF EXISTS (
        SELECT 1 FROM public.user_coupons
        WHERE campaign_id = p_program_id AND anchor_visit_id = v_visit_id AND source = 'COUNTER'
    ) THEN
        RETURN jsonb_build_object('success', false, 'error', 'This offer was already applied on this visit.');
    END IF;

    IF v_prog.mechanic = 'tier_perk' AND EXISTS (
        SELECT 1 FROM public.user_coupons
        WHERE campaign_id = p_program_id AND user_id = p_customer_id AND source = 'COUNTER'
          AND status = 'REDEEMED'
          AND (redeemed_at AT TIME ZONE 'Africa/Tripoli')::date = v_today
    ) THEN
        RETURN jsonb_build_object('success', false, 'error', 'This perk was already used today.');
    END IF;

    v_issue := public._issue_coupon_from_campaign(
        p_program_id, p_customer_id, 'COUNTER', 'counter_offer', v_prog.business_id, NULL, 1.0
    );
    IF NOT COALESCE((v_issue ->> 'success')::boolean, false) THEN
        RETURN v_issue;
    END IF;
    v_entitlement := (v_issue ->> 'coupon_id')::uuid;

    UPDATE public.user_coupons
    SET anchor_visit_id = v_visit_id,
        status = 'REDEEMED',
        redeemed_at = now(),
        merchant_verified_at = now(),
        redemption_metadata = jsonb_build_object(
            'scanned_by', v_caller,
            'business_id', v_prog.business_id,
            'hot_coupon', false,
            'points_awarded', 0,
            'source', 'COUNTER',
            'mechanic', v_prog.mechanic,
            'applied_at_counter', true,
            'basket_confirmed', COALESCE(p_basket_confirmed, false)
        )
    WHERE id = v_entitlement;

    RETURN jsonb_build_object(
        'success', true,
        'entitlement_id', v_entitlement,
        'serial', v_issue ->> 'serial',
        'mechanic', v_prog.mechanic,
        'title', v_prog.title,
        'offer_type', v_prog.offer_type,
        'discount_value', v_prog.discount_value,
        'item_name', v_prog.item_name,
        'rules', v_prog.rules,
        'business_name', v_prog.business_name,
        'user_name', COALESCE(v_cust.full_name, 'Tagdeer Member')
    );
END;
$function$;

REVOKE ALL ON FUNCTION public.apply_walk_in_offer(uuid, uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.apply_walk_in_offer(uuid, uuid, boolean) TO authenticated, service_role;


-- ── 6. Redeeming: Buy X get Y needs the basket confirmed ────────────────────
DROP FUNCTION IF EXISTS public.redeem_coupon(text, uuid);
CREATE OR REPLACE FUNCTION public.redeem_coupon(
    p_serial_code text,
    p_merchant_id uuid,
    p_basket_confirmed boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_coupon_record RECORD;
    v_campaign_record RECORD;
    v_caller_id UUID := auth.uid();
    v_is_authorized BOOLEAN := FALSE;
    v_hot_coupon BOOLEAN;
    v_pts_awarded INTEGER := 0;
BEGIN
    SELECT * INTO v_coupon_record
    FROM public.user_coupons
    WHERE UPPER(serial_code) = UPPER(TRIM(p_serial_code))
      AND status = 'ACTIVE'
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Invalid or inactive coupon', 'message', 'Invalid or inactive coupon');
    END IF;

    IF v_coupon_record.valid_until IS NOT NULL AND v_coupon_record.valid_until < NOW() THEN
        UPDATE public.user_coupons SET status = 'EXPIRED' WHERE id = v_coupon_record.id;
        RETURN jsonb_build_object('success', false, 'error', 'Coupon has expired', 'message', 'Coupon has expired');
    END IF;

    SELECT mc.*, b.claimed_by AS business_owner_id, b.name AS business_name
    INTO v_campaign_record
    FROM public.merchant_coupons mc
    JOIN public.businesses b ON b.id = mc.business_id
    WHERE mc.id = v_coupon_record.campaign_id;

    IF v_campaign_record.business_id <> p_merchant_id
       AND v_campaign_record.created_by <> p_merchant_id
       AND v_campaign_record.business_owner_id IS DISTINCT FROM p_merchant_id THEN
        RETURN jsonb_build_object(
            'success', false,
            'error', 'Unauthorized scanner: Merchant does not own this campaign',
            'message', 'Unauthorized scanner: Merchant does not own this campaign'
        );
    END IF;

    IF COALESCE(auth.role(), '') = 'service_role' THEN
        v_is_authorized := TRUE;
    ELSIF v_caller_id IS NOT NULL THEN
        v_is_authorized := (
            v_caller_id = v_campaign_record.created_by
            OR v_caller_id = v_campaign_record.business_owner_id
            OR public.is_business_team_member(v_caller_id, v_campaign_record.business_id)
        );
    END IF;

    IF NOT v_is_authorized THEN
        RETURN jsonb_build_object(
            'success', false,
            'error', 'Unauthorized scanner: Merchant does not own this campaign',
            'message', 'Unauthorized scanner: Merchant does not own this campaign'
        );
    END IF;

    IF v_coupon_record.user_id = COALESCE(v_caller_id, p_merchant_id) THEN
        RETURN jsonb_build_object(
            'success', false,
            'error', 'Fraud Prevention: Merchants cannot redeem their own coupons',
            'message', 'Fraud Prevention: Merchants cannot redeem their own coupons'
        );
    END IF;

    -- Buy X get Y: the merchant confirms the basket before the reward is given.
    IF v_campaign_record.mechanic = 'buy_x_get_y' AND NOT COALESCE(p_basket_confirmed, false) THEN
        RETURN jsonb_build_object(
            'success', false,
            'error_code', 'basket_confirmation_required',
            'error', format('Confirm the basket first: the customer buys %s × %s.',
                v_campaign_record.rules ->> 'buy_quantity', v_campaign_record.rules ->> 'buy_item'),
            'message', format('Confirm the basket first: the customer buys %s × %s.',
                v_campaign_record.rules ->> 'buy_quantity', v_campaign_record.rules ->> 'buy_item'),
            'mechanic', v_campaign_record.mechanic,
            'rules', v_campaign_record.rules
        );
    END IF;

    v_hot_coupon := (NOW() - COALESCE(v_coupon_record.generated_at, v_coupon_record.created_at)) <= INTERVAL '48 hours';

    -- Decided rule: only community pool coupons pay Gader on redemption.
    IF v_coupon_record.source = 'POOL' THEN
        v_pts_awarded := CASE WHEN v_hot_coupon THEN 15 ELSE 10 END;
    ELSE
        v_pts_awarded := 0;
        v_hot_coupon := FALSE;
    END IF;

    UPDATE public.user_coupons
    SET status = 'REDEEMED',
        redeemed_at = NOW(),
        merchant_verified_at = NOW(),
        redemption_metadata = jsonb_build_object(
            'scanned_by', COALESCE(v_caller_id, p_merchant_id),
            'business_id', v_campaign_record.business_id,
            'hot_coupon', v_hot_coupon,
            'points_awarded', v_pts_awarded,
            'source', v_coupon_record.source,
            'mechanic', v_campaign_record.mechanic,
            'basket_confirmed', COALESCE(p_basket_confirmed, false)
        )
    WHERE id = v_coupon_record.id;

    IF v_pts_awarded > 0 THEN
        UPDATE public.profiles
        SET gader_points = COALESCE(gader_points, 0) + v_pts_awarded
        WHERE id = v_coupon_record.user_id;
    END IF;

    RETURN jsonb_build_object(
        'success', true,
        'points_awarded', v_pts_awarded,
        'hot_coupon', v_hot_coupon,
        'verified_at', NOW(),
        'business_name', v_campaign_record.business_name,
        'coupon_details', jsonb_build_object(
            'title', v_campaign_record.title,
            'item_name', v_campaign_record.item_name,
            'offer_type', v_campaign_record.offer_type,
            'discount_value', v_campaign_record.discount_value,
            'business_name', v_campaign_record.business_name,
            'source', v_coupon_record.source,
            'mechanic', v_campaign_record.mechanic,
            'rules', v_campaign_record.rules
        )
    );
END;
$function$;
REVOKE ALL ON FUNCTION public.redeem_coupon(text, uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.redeem_coupon(text, uuid, boolean) TO authenticated, service_role;


-- ── 7. Scanning a Gader Pass stamps the customer's cards ────────────────────
CREATE OR REPLACE FUNCTION public.scan_gader_pass(
    p_pass text,
    p_business_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_caller uuid := auth.uid();
    v_is_service boolean := COALESCE(auth.role(), '') = 'service_role';
    v_clean text := trim(COALESCE(p_pass, ''));
    v_tok public.gader_pass_tokens%ROWTYPE;
    v_res jsonb;
    v_prof jsonb;
BEGIN
    IF v_caller IS NULL AND NOT v_is_service THEN
        RETURN jsonb_build_object('success', false, 'error', 'Authentication required');
    END IF;

    IF NOT v_is_service AND NOT public.is_business_team_member(v_caller, p_business_id) THEN
        RETURN jsonb_build_object('success', false, 'error', 'Only staff of this business can scan Gader Passes.');
    END IF;

    IF position('/verify-user/' IN v_clean) > 0 THEN
        v_clean := split_part(v_clean, '/verify-user/', 2);
    END IF;
    IF v_clean LIKE 'p-%' THEN
        v_clean := substr(v_clean, 3);
    END IF;
    IF v_clean = '' OR length(v_clean) > 64 THEN
        RETURN jsonb_build_object('success', false, 'error', 'Invalid Gader Pass');
    END IF;

    SELECT * INTO v_tok
    FROM public.gader_pass_tokens
    WHERE token = v_clean OR short_code = upper(v_clean)
    LIMIT 1
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Invalid Gader Pass');
    END IF;

    IF v_tok.used_at IS NOT NULL THEN
        -- Same scanner re-opening the same pass (page refresh) inside the window.
        IF v_tok.used_by IS NOT DISTINCT FROM v_caller
           AND v_tok.used_business_id = p_business_id
           AND v_tok.used_at > now() - INTERVAL '10 minutes' THEN
            v_res := jsonb_build_object(
                'success', true,
                'replay', true,
                'visit_id', v_tok.visit_id,
                'points_awarded', 0,
                'grant_window_until', v_tok.used_at + INTERVAL '10 minutes'
            );
        ELSE
            RETURN jsonb_build_object('success', false, 'error', 'This Gader Pass was already used. Ask the customer to refresh it.');
        END IF;
    ELSE
        IF v_tok.expires_at < now() THEN
            RETURN jsonb_build_object('success', false, 'error', 'This Gader Pass has expired. Ask the customer to refresh it.');
        END IF;

        v_res := public._record_walk_in_scan(
            v_tok.user_id, p_business_id, v_caller, v_tok.id, v_tok.device_fingerprint, v_tok.ip_hash
        );

        IF NOT COALESCE((v_res ->> 'success')::boolean, false) THEN
            RETURN v_res;
        END IF;

        UPDATE public.gader_pass_tokens
        SET used_at = now(),
            used_by = v_caller,
            used_business_id = p_business_id,
            visit_id = (v_res ->> 'visit_id')::uuid
        WHERE id = v_tok.id;

        -- P4: stamp cards. A stamping problem never fails the scan.
        BEGIN
            PERFORM public._stamp_walk_in_visit((v_res ->> 'visit_id')::uuid);
        EXCEPTION WHEN others THEN
            RAISE WARNING 'Stamp cards skipped for a walk-in visit: %', SQLERRM;
        END;
    END IF;

    -- to_jsonb: profiles.user_id (member number) exists on hosted projects only.
    SELECT to_jsonb(p) INTO v_prof
    FROM public.profiles p
    WHERE p.id = v_tok.user_id;

    RETURN v_res || jsonb_build_object(
        'stamps', public._stamp_summary_for_visit((v_res ->> 'visit_id')::uuid),
        'customer', jsonb_build_object(
            'id', v_prof ->> 'id',
            'member_id', v_prof ->> 'user_id',
            'full_name', COALESCE(v_prof ->> 'full_name', 'Tagdeer Member'),
            'avatar_url', v_prof ->> 'avatar_url',
            'gader_points', COALESCE((v_prof ->> 'gader_points')::numeric, 0),
            'vip_tier', v_prof ->> 'vip_tier',
            'phone_verified', COALESCE((v_prof ->> 'phone_verified')::boolean, false)
        )
    );
END;
$function$;


-- ── 8. Merchant "coupon used" notifications skip counter offers ────────────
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

    -- Counter offers are applied by the merchant's own staff: no notification.
    IF NEW.source = 'COUNTER' THEN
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


-- ── 9. Schedule stamp-card expiry (minute 27, after the coupon jobs) ─────────
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
        RAISE NOTICE 'pg_cron is not enabled here; expire_stamp_cards not scheduled.';
        RETURN;
    END IF;
    BEGIN PERFORM cron.unschedule('expire_stamp_cards'); EXCEPTION WHEN others THEN NULL; END;
    PERFORM cron.schedule('expire_stamp_cards', '27 * * * *', 'SELECT public.expire_stamp_cards()');
EXCEPTION WHEN others THEN
    RAISE NOTICE 'Scheduling expire_stamp_cards failed: %', SQLERRM;
END $$;

COMMIT;
