-- V1: business gift vouchers.
--
-- Owner asked 2026-12-16 ("Build V1" of the gift vouchers plan): a free voucher
-- worth a fixed amount in LYD, used once, at the business that gave it.
--
-- A gift voucher is an ordinary coupon program (mechanic 'coupon',
-- offer_type 'fixed') with rules.gift_voucher = true, so it is issued the way
-- coupons already are: the community pool, a walk-in grant at the till after
-- a Gader Pass scan, or a dispute apology (D-01). It never goes to followers
-- or a hand-picked list (D-01, D-20).
--
-- At the till staff enter the bill. The voucher pays up to its value in one
-- visit; anything left is lost: no change, no cash, no second visit (D-10,
-- D-18). The bill, the part used and the part lost go into the redemption
-- record (redemption_events.metadata, via redemption_metadata).
--
-- Gader: unchanged. Only pool redemptions pay Gader (D-06).
--
-- Idempotent: safe to run twice.

BEGIN;

-- ── 1. What a gift voucher may be ───────────────────────────────────────────
ALTER TABLE public.merchant_coupons DROP CONSTRAINT IF EXISTS merchant_coupons_gift_voucher_check;
ALTER TABLE public.merchant_coupons ADD CONSTRAINT merchant_coupons_gift_voucher_check CHECK (
    NOT (rules ? 'gift_voucher')
    OR (
        jsonb_typeof(rules -> 'gift_voucher') = 'boolean'
        AND (
            (rules ->> 'gift_voucher') = 'false'
            OR (
                mechanic = 'coupon'
                AND offer_type = 'fixed'
                AND discount_value > 0
                AND discount_value <= 1000
                AND COALESCE(source, 'tagdeer_generated') <> 'merchant_import'
            )
        )
    )
);

-- ── 2. redeem_coupon takes the bill for a gift voucher ──────────────────────
-- A new optional argument means a new signature, so the old one goes first
-- (two overloads with defaults would make plain calls ambiguous).
DROP FUNCTION IF EXISTS public.redeem_coupon(text, uuid, boolean);

-- 4. redeem_coupon ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.redeem_coupon(
    p_serial_code text,
    p_merchant_id uuid,
    p_basket_confirmed boolean DEFAULT false,
    p_bill_amount numeric DEFAULT NULL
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
    v_gift boolean := false;
    v_value numeric;
    v_used numeric;
    v_unused numeric;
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

    -- Gift voucher: a fixed LYD value for one visit. Staff enter the bill;
    -- the voucher pays up to its value and the rest is lost (no change, no cash).
    v_gift := COALESCE(v_campaign_record.rules ->> 'gift_voucher', 'false') = 'true';
    IF v_gift THEN
        IF p_bill_amount IS NULL OR p_bill_amount <= 0 OR p_bill_amount > 1000000 THEN
            RETURN jsonb_build_object(
                'success', false,
                'error_code', 'bill_amount_required',
                'error', 'Enter the bill amount to use this gift voucher.',
                'message', 'Enter the bill amount to use this gift voucher.',
                'voucher_value', v_campaign_record.discount_value
            );
        END IF;
        v_value  := v_campaign_record.discount_value;
        v_used   := round(LEAST(v_value, p_bill_amount), 3);
        v_unused := round(v_value - v_used, 3);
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
        ) || CASE WHEN v_gift THEN jsonb_build_object(
            'gift_voucher', true,
            'voucher_value', v_value,
            'bill_amount', round(p_bill_amount, 3),
            'value_used', v_used,
            'value_unused', v_unused
        ) ELSE '{}'::jsonb END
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
        'gift_voucher', v_gift,
        'voucher_value', v_value,
        'bill_amount', CASE WHEN v_gift THEN round(p_bill_amount, 3) END,
        'value_used', v_used,
        'value_unused', v_unused,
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


REVOKE ALL ON FUNCTION public.redeem_coupon(text, uuid, boolean, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.redeem_coupon(text, uuid, boolean, numeric) TO authenticated, service_role;

-- ── 3. The scanner list passes the bill through ─────────────────────────────
DROP FUNCTION IF EXISTS public.redeem_wallet_coupon(uuid, uuid, uuid, boolean);

CREATE OR REPLACE FUNCTION public.redeem_wallet_coupon(
    p_business_id uuid,
    p_customer_id uuid,
    p_coupon_id uuid,
    p_basket_confirmed boolean DEFAULT false,
    p_bill_amount numeric DEFAULT NULL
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

    -- redeem_coupon checks status, expiry, staff, the recent scan, the basket
    -- and a gift voucher's bill amount.
    RETURN public.redeem_coupon(v_serial, p_business_id, COALESCE(p_basket_confirmed, false), p_bill_amount);
END;
$function$;
REVOKE ALL ON FUNCTION public.redeem_wallet_coupon(uuid, uuid, uuid, boolean, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.redeem_wallet_coupon(uuid, uuid, uuid, boolean, numeric) TO authenticated, service_role;

COMMIT;
