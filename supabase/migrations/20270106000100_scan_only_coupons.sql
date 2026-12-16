-- C: scan-only coupons.
--
-- Tagdeer coupons in My coupons no longer show a written code or QR. To use
-- one, the member shows their live Gader Pass; the cashier scans it and the
-- member's coupons for this business appear in the scanner list with a Use
-- button. This stops a coupon from being copied, sent to someone else or
-- farmed across accounts: the person at the till must be the owner.
--
--   1. platform_config coupon_redeem_needs_pass (default true). Admins can
--      switch the rule off; the wallet then shows codes again.
--   2. coupon_scan_only_enabled(): reads the switch (anyone may call it).
--   3. _pass_scanned_recently(member, business): a Gader Pass scan of the
--      member at the business in the last 10 minutes.
--   4. redeem_coupon: same as P4 (20261217000100) plus the scan check.
--      Imported codes (P5/P6, user_coupons.code_inventory_id) are exempt.
--   5. wallet_coupons_for_visit(business, member): staff see the member's
--      active coupons for this business after a scan, without their codes.
--   6. redeem_wallet_coupon(business, member, coupon, basket): staff use one
--      of those coupons; it goes through redeem_coupon and all its checks.
--
-- Idempotent: CREATE OR REPLACE and ON CONFLICT DO NOTHING only.

BEGIN;

-- 1. Setting ------------------------------------------------------------------
INSERT INTO public.platform_config (key, value)
VALUES ('coupon_redeem_needs_pass', 'true'::jsonb)
ON CONFLICT (key) DO NOTHING;

-- 2. Reader -------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.coupon_scan_only_enabled()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
    SELECT COALESCE(
        (SELECT lower(TRIM(BOTH '"' FROM value::text)) <> 'false'
           FROM public.platform_config WHERE key = 'coupon_redeem_needs_pass'),
        true);
$function$;
REVOKE ALL ON FUNCTION public.coupon_scan_only_enabled() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.coupon_scan_only_enabled() TO anon, authenticated, service_role;

-- 3. Recent scan --------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._pass_scanned_recently(p_profile_id uuid, p_business_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
    SELECT EXISTS (
        SELECT 1 FROM public.business_interactions bi
        WHERE bi.profile_id = p_profile_id
          AND bi.business_id = p_business_id
          AND bi.pass_token_id IS NOT NULL
          AND bi.created_at > now() - INTERVAL '10 minutes'
    );
$function$;
REVOKE ALL ON FUNCTION public._pass_scanned_recently(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._pass_scanned_recently(uuid, uuid) TO service_role;

-- 4. redeem_coupon ------------------------------------------------------------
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

    -- C: a Tagdeer coupon is used only with its owner's Gader Pass, scanned
    -- at this business in the last 10 minutes. A copied code alone is not
    -- enough. Imported codes (code_inventory_id) are the merchant's own codes
    -- and also work at their till, so they are left out.
    IF v_coupon_record.code_inventory_id IS NULL
       AND COALESCE(auth.role(), '') <> 'service_role'
       AND public.coupon_scan_only_enabled()
       AND NOT public._pass_scanned_recently(v_coupon_record.user_id, v_campaign_record.business_id) THEN
        RETURN jsonb_build_object(
            'success', false,
            'error_code', 'needs_pass_scan',
            'error', 'Scan the customer''s Gader Pass first. Their coupons for this business then show in the scanner list.',
            'message', 'Scan the customer''s Gader Pass first. Their coupons for this business then show in the scanner list.'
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

-- 5. The member's coupons, for the scanner list ---------------------------------
CREATE OR REPLACE FUNCTION public.wallet_coupons_for_visit(p_business_id uuid, p_customer_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_caller uuid := auth.uid();
    v_list jsonb;
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Authentication required');
    END IF;
    IF NOT public.is_business_team_member(v_caller, p_business_id) THEN
        RETURN jsonb_build_object('success', false, 'error', 'Only staff of this business can see a customer''s coupons.');
    END IF;
    IF NOT public._pass_scanned_recently(p_customer_id, p_business_id) THEN
        RETURN jsonb_build_object('success', false, 'error_code', 'no_recent_scan',
            'error', 'Scan the customer''s live Gader Pass first.');
    END IF;

    SELECT COALESCE(jsonb_agg(jsonb_build_object(
               'id', uc.id,
               'title', mc.title,
               'offer_type', mc.offer_type,
               'discount_value', mc.discount_value,
               'item_name', mc.item_name,
               'mechanic', COALESCE(mc.mechanic, 'coupon'),
               'rules', COALESCE(mc.rules, '{}'::jsonb),
               'source', uc.source,
               'valid_until', uc.valid_until
           ) ORDER BY uc.valid_until NULLS LAST, uc.generated_at), '[]'::jsonb)
      INTO v_list
      FROM public.user_coupons uc
      JOIN public.merchant_coupons mc ON mc.id = uc.campaign_id
     WHERE uc.user_id = p_customer_id
       AND mc.business_id = p_business_id
       AND uc.status = 'ACTIVE'
       AND (uc.valid_until IS NULL OR uc.valid_until > now());

    RETURN jsonb_build_object('success', true, 'coupons', v_list);
END;
$function$;
REVOKE ALL ON FUNCTION public.wallet_coupons_for_visit(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wallet_coupons_for_visit(uuid, uuid) TO authenticated, service_role;

-- 6. Use one of them ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.redeem_wallet_coupon(
    p_business_id uuid,
    p_customer_id uuid,
    p_coupon_id uuid,
    p_basket_confirmed boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_caller uuid := auth.uid();
    v_serial text;
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Authentication required');
    END IF;
    IF NOT public.is_business_team_member(v_caller, p_business_id) THEN
        RETURN jsonb_build_object('success', false, 'error', 'Only staff of this business can use its coupons.');
    END IF;

    SELECT uc.serial_code INTO v_serial
      FROM public.user_coupons uc
      JOIN public.merchant_coupons mc ON mc.id = uc.campaign_id
     WHERE uc.id = p_coupon_id
       AND uc.user_id = p_customer_id
       AND mc.business_id = p_business_id;

    IF v_serial IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'This coupon is not this customer''s coupon for this business.');
    END IF;

    -- redeem_coupon checks status, expiry, staff, the recent scan and the basket.
    RETURN public.redeem_coupon(v_serial, p_business_id, COALESCE(p_basket_confirmed, false));
END;
$function$;
REVOKE ALL ON FUNCTION public.redeem_wallet_coupon(uuid, uuid, uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.redeem_wallet_coupon(uuid, uuid, uuid, boolean) TO authenticated, service_role;

COMMIT;
