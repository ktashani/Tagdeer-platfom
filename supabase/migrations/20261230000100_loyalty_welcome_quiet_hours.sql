-- L1b: welcome offers and quiet-hours offers for walk-in programs.
--
-- Two optional rules on walk-in promotions and Buy X get Y:
--   rules.first_visit_only = true   -> only on the customer's first visit here
--   rules.hours = {"from": 14, "to": 17} -> only between those hours, Libya
--                                        time; "to" is not included and the
--                                        window may pass midnight (22 -> 2)
-- Both are checked when staff apply the offer at the counter
-- (apply_walk_in_offer). Programs without them behave as before.
-- Rules still can't change once a program is live.
--
-- Idempotent: CREATE OR REPLACE only.

-- ── 1. Helpers ─────────────────────────────────────────────────────────────

-- True when the program has no hours rule, or the time in Libya is inside it.
CREATE OR REPLACE FUNCTION public._offer_hours_open(p_rules jsonb, p_at timestamptz DEFAULT now())
RETURNS boolean
LANGUAGE plpgsql
STABLE
SET search_path TO 'public'
AS $function$
DECLARE
    v_from int;
    v_to int;
    v_hour int := extract(hour FROM (p_at AT TIME ZONE 'Africa/Tripoli'))::int;
BEGIN
    IF p_rules IS NULL OR NOT (p_rules ? 'hours')
       OR jsonb_typeof(p_rules -> 'hours') IS DISTINCT FROM 'object' THEN
        RETURN true;
    END IF;
    v_from := (p_rules -> 'hours' ->> 'from')::numeric::int;
    v_to := (p_rules -> 'hours' ->> 'to')::numeric::int;
    IF v_from IS NULL OR v_to IS NULL OR v_from = v_to THEN
        RETURN true;
    END IF;
    IF v_from < v_to THEN
        RETURN v_hour >= v_from AND v_hour < v_to;
    END IF;
    RETURN v_hour >= v_from OR v_hour < v_to;  -- passes midnight
END;
$function$;

-- True when the customer visited this business before (a scanned walk-in
-- other than p_current_visit) or used one of its coupons before.
CREATE OR REPLACE FUNCTION public._is_returning_customer(
    p_customer_id uuid,
    p_business_id uuid,
    p_current_visit uuid DEFAULT NULL
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
    SELECT EXISTS (
        SELECT 1 FROM public.business_interactions bi
        WHERE bi.profile_id = p_customer_id
          AND bi.business_id = p_business_id
          AND bi.pass_token_id IS NOT NULL
          AND bi.id IS DISTINCT FROM p_current_visit
    ) OR EXISTS (
        SELECT 1 FROM public.user_coupons uc
        JOIN public.merchant_coupons mc ON mc.id = uc.campaign_id
        WHERE uc.user_id = p_customer_id
          AND mc.business_id = p_business_id
          AND uc.status = 'REDEEMED'
    );
$function$;

REVOKE ALL ON FUNCTION public._offer_hours_open(jsonb, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public._offer_hours_open(jsonb, timestamptz) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public._is_returning_customer(uuid, uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._is_returning_customer(uuid, uuid, uuid) TO service_role;

-- ── 2. Validation: same as 20261217000100 plus the two optional rules ─────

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

    -- L1b: optional welcome (first visit only) and quiet-hours rules.
    -- Only walk-in promotions and Buy X get Y: they are checked when staff
    -- apply the offer at the counter, so other channels could not keep them.
    IF v_rules ? 'first_visit_only' OR v_rules ? 'hours' THEN
        IF COALESCE(p_mechanic, 'coupon') NOT IN ('promotion', 'buy_x_get_y')
           OR p_distribution_rule IS DISTINCT FROM 'VIP_SCAN' THEN
            RETURN 'Welcome and quiet-hours rules are for walk-in promotions and Buy X get Y.';
        END IF;
    END IF;
    IF v_rules ? 'first_visit_only'
       AND jsonb_typeof(v_rules -> 'first_visit_only') IS DISTINCT FROM 'boolean' THEN
        RETURN 'First visit only must be yes or no.';
    END IF;
    IF v_rules ? 'hours' THEN
        IF jsonb_typeof(v_rules -> 'hours') IS DISTINCT FROM 'object'
           OR NOT public._is_json_int_between(v_rules -> 'hours' -> 'from', 0, 23)
           OR NOT public._is_json_int_between(v_rules -> 'hours' -> 'to', 0, 23)
           OR (v_rules -> 'hours' ->> 'from')::numeric = (v_rules -> 'hours' ->> 'to')::numeric THEN
            RETURN 'Offer hours need a start and an end hour from 0 to 23, and they can''t be the same.';
        END IF;
    END IF;

    RETURN NULL;
END;
$function$;

-- ── 3. apply_walk_in_offer: same as 20261220000100 plus the two checks ─────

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

    IF NOT public._meets_target_tier_for_profile(v_prog.target_tier, v_cust.id) THEN  -- G3: tier, not raw Gader
        RETURN jsonb_build_object('success', false, 'error_code', 'tier_not_met',
            'error', CASE v_prog.target_tier
                WHEN 'SILVER_ONLY' THEN 'This offer is for Silver members and above.'
                WHEN 'GOLD_ONLY' THEN 'This offer is for Gold members and above.'
                WHEN 'VIP_ONLY' THEN 'This offer is for VIP members.'
                ELSE 'This offer is for Bronze members.' END);
    END IF;

    -- L1b: quiet-hours offers only run inside their hours (Libya time).
    IF NOT public._offer_hours_open(v_prog.rules) THEN
        RETURN jsonb_build_object('success', false, 'error_code', 'outside_hours',
            'error', format('This offer only runs from %s:00 to %s:00 (Libya time).',
                lpad(v_prog.rules -> 'hours' ->> 'from', 2, '0'),
                lpad(v_prog.rules -> 'hours' ->> 'to', 2, '0')));
    END IF;

    -- L1b: welcome offers are for a customer's first visit to this business.
    IF COALESCE((v_prog.rules ->> 'first_visit_only')::boolean, false)
       AND public._is_returning_customer(p_customer_id, v_prog.business_id, v_visit_id) THEN
        RETURN jsonb_build_object('success', false, 'error_code', 'not_first_visit',
            'error', 'This welcome offer is only for a customer''s first visit here.');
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
