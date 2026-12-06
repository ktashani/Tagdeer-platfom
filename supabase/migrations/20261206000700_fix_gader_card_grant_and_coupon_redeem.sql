-- ============================================================
-- Fix Digital Gader Card Coupon Grant & Merchant Coupon Redemption
--
-- 1. Allow 'DIRECT' in user_coupons_source_check so grant_direct_coupon
--    ("Grant Recognition" on /verify-user/[id]) succeeds cleanly.
-- 2. Harden grant_direct_coupon to verify auth.uid() matches p_merchant_id.
-- 3. Fix redeem_coupon to accept either merchant user UUID or business_id
--    while enforcing caller ownership/team membership via auth.uid(),
--    and include coupon_details in response for ScannerModal toast.
-- ============================================================

-- 1. Expand user_coupons_source_check to include 'DIRECT'
ALTER TABLE public.user_coupons
    DROP CONSTRAINT IF EXISTS user_coupons_source_check;

ALTER TABLE public.user_coupons
    ADD CONSTRAINT user_coupons_source_check
    CHECK (source = ANY (ARRAY['POOL'::text, 'VIP_SCAN'::text, 'RESOLUTION'::text, 'DIRECT'::text]));

-- 2. Harden grant_direct_coupon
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
    v_serial TEXT;
    v_now TIMESTAMPTZ := NOW();
BEGIN
    IF COALESCE(auth.role(), '') <> 'service_role'
       AND (auth.uid() IS NULL OR auth.uid() <> p_merchant_id) THEN
        RETURN jsonb_build_object('success', false, 'error', 'Unauthorized caller');
    END IF;

    SELECT mc.*, b.name AS business_name, b.claimed_by
    INTO v_campaign
    FROM merchant_coupons mc
    JOIN businesses b ON b.id = mc.business_id
    WHERE mc.id = p_campaign_id;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Campaign not found');
    END IF;

    IF v_campaign.claimed_by IS NULL OR v_campaign.claimed_by <> p_merchant_id THEN
        RETURN jsonb_build_object('success', false, 'error', 'Not authorized — you do not own this business');
    END IF;

    IF v_campaign.status <> 'active' THEN
        RETURN jsonb_build_object('success', false, 'error', 'Campaign is not active');
    END IF;

    IF v_campaign.remaining_quantity <= 0 THEN
        RETURN jsonb_build_object('success', false, 'error', 'No coupons remaining in this campaign');
    END IF;

    SELECT id, phone_verified, full_name, gader_points, vip_tier
    INTO v_target_profile
    FROM profiles
    WHERE id = p_target_user_id;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Target user not found');
    END IF;

    IF NOT COALESCE(v_target_profile.phone_verified, FALSE) THEN
        RETURN jsonb_build_object('success', false, 'error', 'User must have a verified phone to receive coupons');
    END IF;

    IF EXISTS (
        SELECT 1 FROM user_coupons
        WHERE campaign_id = p_campaign_id
          AND user_id = p_target_user_id
          AND status = 'ACTIVE'
    ) THEN
        RETURN jsonb_build_object('success', false, 'error', 'User already has an active coupon from this campaign');
    END IF;

    v_serial := generate_coupon_serial(v_campaign.business_name);

    INSERT INTO user_coupons (campaign_id, user_id, serial_code, source, status, valid_until)
    VALUES (p_campaign_id, p_target_user_id, v_serial, 'DIRECT', 'ACTIVE', v_now + INTERVAL '30 days');

    UPDATE merchant_coupons
    SET remaining_quantity = remaining_quantity - 1,
        claimed_count = COALESCE(claimed_count, 0) + 1
    WHERE id = p_campaign_id;

    INSERT INTO coupon_audit_log (coupon_id, profile_id, business_id, serial_code, trigger_type, weight_at_creation)
    VALUES (p_campaign_id, p_target_user_id, v_campaign.business_id, v_serial, 'merchant_direct', 1.0);

    RETURN jsonb_build_object(
        'success', true,
        'serial', v_serial,
        'campaign_name', CASE
            WHEN v_campaign.offer_type = 'free_item' THEN v_campaign.item_name
            ELSE v_campaign.discount_value || CASE WHEN v_campaign.offer_type = 'percentage' THEN '%' ELSE ' LYD' END || ' Off'
        END,
        'business_name', v_campaign.business_name,
        'valid_until', (v_now + INTERVAL '30 days')::TEXT,
        'user_name', COALESCE(v_target_profile.full_name, 'Tagdeer User')
    );
END;
$function$;

-- 3. Fix & harden redeem_coupon (accepts either business_id or merchant user_id + enforces auth.uid())
CREATE OR REPLACE FUNCTION public.redeem_coupon(
    p_serial_code text,
    p_merchant_id uuid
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
    WHERE serial_code = p_serial_code AND status = 'ACTIVE';

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Invalid or inactive coupon', 'message', 'Invalid or inactive coupon');
    END IF;

    IF v_coupon_record.valid_until < NOW() THEN
        UPDATE public.user_coupons SET status = 'EXPIRED' WHERE id = v_coupon_record.id;
        RETURN jsonb_build_object('success', false, 'error', 'Coupon has expired', 'message', 'Coupon has expired');
    END IF;

    SELECT mc.*, b.claimed_by AS business_owner_id, b.name AS business_name
    INTO v_campaign_record
    FROM public.merchant_coupons mc
    JOIN public.businesses b ON b.id = mc.business_id
    WHERE mc.id = v_coupon_record.campaign_id;

    -- Verify p_merchant_id matches either the business_id or the owner/creator user_id
    IF v_campaign_record.business_id <> p_merchant_id
       AND v_campaign_record.created_by <> p_merchant_id
       AND v_campaign_record.business_owner_id <> p_merchant_id THEN
        RETURN jsonb_build_object(
            'success', false,
            'error', 'Unauthorized scanner: Merchant does not own this campaign',
            'message', 'Unauthorized scanner: Merchant does not own this campaign'
        );
    END IF;

    -- Verify authenticated caller owns the business or is an active team member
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

    -- Prevent self-redemption fraud
    IF v_coupon_record.user_id = COALESCE(v_caller_id, p_merchant_id) THEN
        RETURN jsonb_build_object(
            'success', false,
            'error', 'Fraud Prevention: Merchants cannot redeem their own coupons',
            'message', 'Fraud Prevention: Merchants cannot redeem their own coupons'
        );
    END IF;

    -- Hot Coupon Logic (Redeemed within 48h = 15 Gader vs 10 Gader)
    v_hot_coupon := (NOW() - COALESCE(v_coupon_record.generated_at, v_coupon_record.created_at)) <= INTERVAL '48 hours';
    v_pts_awarded := CASE WHEN v_hot_coupon THEN 15 ELSE 10 END;

    UPDATE public.user_coupons
    SET status = 'REDEEMED',
        redeemed_at = NOW(),
        redemption_metadata = jsonb_build_object(
            'scanned_by', COALESCE(v_caller_id, p_merchant_id),
            'business_id', v_campaign_record.business_id,
            'hot_coupon', v_hot_coupon,
            'points_awarded', v_pts_awarded
        )
    WHERE id = v_coupon_record.id;

    UPDATE public.profiles
    SET gader_points = COALESCE(gader_points, 0) + v_pts_awarded
    WHERE id = v_coupon_record.user_id;

    RETURN jsonb_build_object(
        'success', true,
        'points_awarded', v_pts_awarded,
        'hot_coupon', v_hot_coupon,
        'coupon_details', jsonb_build_object(
            'title', v_campaign_record.title,
            'item_name', v_campaign_record.item_name,
            'offer_type', v_campaign_record.offer_type,
            'discount_value', v_campaign_record.discount_value,
            'business_name', v_campaign_record.business_name
        )
    );
END;
$function$;

REVOKE ALL ON FUNCTION public.grant_direct_coupon(uuid, uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.grant_direct_coupon(uuid, uuid, uuid) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.redeem_coupon(text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.redeem_coupon(text, uuid) TO authenticated, service_role;
