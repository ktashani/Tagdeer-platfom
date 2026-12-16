-- L1g: one scan, one list at the counter.
--
-- After staff scan a member's Gader Pass, the scanner asks this function what
-- the member can get on this visit: every active walk-in program of the
-- business (stamp cards excepted, they fill up by themselves on the scan),
-- each marked ready, done (already applied or given on this visit) or
-- blocked with the reason. Staff then apply each ready one with the existing
-- apply_walk_in_offer / grant_direct_coupon, which still check everything.
--
-- Read-only. It mirrors the checks of apply_walk_in_offer (20261230000100)
-- and grant_direct_coupon (20261217000100) so the list matches what those
-- functions will accept. Needs _offer_hours_open and _is_returning_customer
-- from 20261230000100.
--
-- Idempotent: CREATE OR REPLACE only.

CREATE OR REPLACE FUNCTION public.counter_offers_for_visit(
    p_business_id uuid,
    p_customer_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_caller uuid := auth.uid();
    v_is_service boolean := COALESCE(auth.role(), '') = 'service_role';
    v_cust RECORD;
    v_visit_id uuid;
    v_today date := (now() AT TIME ZONE 'Africa/Tripoli')::date;
    v_returning boolean;
    v_offers jsonb;
BEGIN
    IF v_caller IS NULL AND NOT v_is_service THEN
        RETURN jsonb_build_object('success', false, 'error', 'Authentication required');
    END IF;

    IF NOT v_is_service AND NOT public.is_business_team_member(v_caller, p_business_id) THEN
        RETURN jsonb_build_object('success', false, 'error', 'Only staff of this business can see its counter offers.');
    END IF;

    SELECT id, phone_verified, status
    INTO v_cust
    FROM public.profiles
    WHERE id = p_customer_id;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Customer not found');
    END IF;

    IF v_cust.id = v_caller OR public.is_business_team_member(v_cust.id, p_business_id) THEN
        RETURN jsonb_build_object('success', false, 'error_code', 'staff',
            'error', 'Staff cannot apply offers to themselves.');
    END IF;

    IF NOT COALESCE(v_cust.phone_verified, false) THEN
        RETURN jsonb_build_object('success', false, 'error_code', 'not_verified',
            'error', 'The customer needs a verified phone to receive offers.');
    END IF;

    IF v_cust.status = 'Banned' THEN
        RETURN jsonb_build_object('success', false, 'error_code', 'banned',
            'error', 'This account cannot receive offers.');
    END IF;

    SELECT bi.id INTO v_visit_id
    FROM public.business_interactions bi
    WHERE bi.profile_id = p_customer_id
      AND bi.business_id = p_business_id
      AND bi.pass_token_id IS NOT NULL
      AND bi.created_at > now() - INTERVAL '10 minutes'
    ORDER BY bi.created_at DESC
    LIMIT 1;

    IF v_visit_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error_code', 'no_recent_scan',
            'error', 'Scan the customer''s live Gader Pass first. Counter offers can only be applied within 10 minutes of a scan.');
    END IF;

    v_returning := public._is_returning_customer(p_customer_id, p_business_id, v_visit_id);

    WITH progs AS (
        SELECT mc.*,
               CASE WHEN mc.mechanic = 'coupon' THEN 'give' ELSE 'apply' END AS action
        FROM public.merchant_coupons mc
        WHERE mc.business_id = p_business_id
          AND mc.distribution_rule = 'VIP_SCAN'
          AND mc.status = 'active'
          AND COALESCE(mc.mechanic, 'coupon') IN ('coupon', 'promotion', 'buy_x_get_y', 'tier_perk')
          AND COALESCE(mc.remaining_quantity, 0) > 0
          AND (mc.expiry_date IS NULL OR mc.expiry_date > now())
    ),
    judged AS (
        SELECT p.*,
            CASE
                WHEN EXISTS (
                    SELECT 1 FROM public.user_coupons uc
                    WHERE uc.campaign_id = p.id AND uc.user_id = p_customer_id
                      AND uc.anchor_visit_id = v_visit_id AND uc.status <> 'VOID'
                ) THEN 'done'
                WHEN p.action = 'give' AND EXISTS (
                    SELECT 1 FROM public.user_coupons uc
                    WHERE uc.campaign_id = p.id AND uc.user_id = p_customer_id AND uc.status = 'ACTIVE'
                ) THEN 'has_active'
                WHEN NOT public._meets_target_tier_for_profile(p.target_tier, p_customer_id) THEN 'tier_not_met'
                WHEN NOT public._offer_hours_open(p.rules) THEN 'outside_hours'
                WHEN COALESCE((p.rules ->> 'first_visit_only')::boolean, false) AND v_returning THEN 'not_first_visit'
                WHEN p.mechanic = 'tier_perk' AND EXISTS (
                    SELECT 1 FROM public.user_coupons uc
                    WHERE uc.campaign_id = p.id AND uc.user_id = p_customer_id AND uc.source = 'COUNTER'
                      AND uc.status = 'REDEEMED'
                      AND (uc.redeemed_at AT TIME ZONE 'Africa/Tripoli')::date = v_today
                ) THEN 'used_today'
                WHEN public._program_person_limit_reached(p.id, p_customer_id) THEN 'per_person_limit'
                ELSE NULL
            END AS reason_code
        FROM progs p
    )
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
               'id', j.id,
               'title', j.title,
               'mechanic', COALESCE(j.mechanic, 'coupon'),
               'action', j.action,
               'offer_type', j.offer_type,
               'discount_value', j.discount_value,
               'item_name', j.item_name,
               'rules', COALESCE(j.rules, '{}'::jsonb),
               'target_tier', j.target_tier,
               'remaining_quantity', j.remaining_quantity,
               'state', CASE WHEN j.reason_code IS NULL THEN 'ready'
                             WHEN j.reason_code = 'done' THEN 'done'
                             ELSE 'blocked' END,
               'reason_code', NULLIF(j.reason_code, 'done'),
               'reason', CASE j.reason_code
                   WHEN 'has_active' THEN 'They already have this coupon and have not used it yet.'
                   WHEN 'tier_not_met' THEN CASE j.target_tier
                       WHEN 'SILVER_ONLY' THEN 'For Silver members and above.'
                       WHEN 'GOLD_ONLY' THEN 'For Gold members and above.'
                       WHEN 'VIP_ONLY' THEN 'For VIP members.'
                       ELSE 'Not for this member''s tier.' END
                   WHEN 'outside_hours' THEN format('Runs %s:00 to %s:00 Libya time.',
                       lpad(j.rules -> 'hours' ->> 'from', 2, '0'), lpad(j.rules -> 'hours' ->> 'to', 2, '0'))
                   WHEN 'not_first_visit' THEN 'Welcome offer: only on a first visit, and they have been here before.'
                   WHEN 'used_today' THEN 'Perk already used today.'
                   WHEN 'per_person_limit' THEN 'They have used this offer as many times as it allows.'
                   ELSE NULL END
           ) ORDER BY CASE WHEN j.reason_code IS NULL THEN 0 WHEN j.reason_code = 'done' THEN 1 ELSE 2 END,
                      j.created_at, j.id), '[]'::jsonb)
    INTO v_offers
    FROM judged j;

    RETURN jsonb_build_object('success', true, 'visit_id', v_visit_id, 'offers', v_offers);
END;
$function$;

REVOKE ALL ON FUNCTION public.counter_offers_for_visit(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.counter_offers_for_visit(uuid, uuid) TO authenticated, service_role;
