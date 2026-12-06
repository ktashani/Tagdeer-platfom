-- ==============================================================================
-- Migration: 20261206000800_fix_user_coupons_notification_triggers.sql
-- Purpose:
--   Fix runtime crashes in trg_coupon_granted_notify() and trg_coupon_redeemed_notify()
--   on public.user_coupons. Both triggers previously referenced nonexistent columns
--   (NEW.business_id, NEW.discount_value, NEW.discount_type) directly on user_coupons,
--   which caused redeem_coupon() to fail with:
--     record "new" has no field "business_id"
--   and prevented grant notifications from firing for source IN ('DIRECT', 'VIP_SCAN', 'POOL').
--
--   Campaign and business metadata live on public.merchant_coupons (joined via
--   NEW.campaign_id) and public.businesses. Both notification inserts are wrapped
--   in exception guards so notification failures can never roll back coupon grants
--   or redemptions.
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.trg_coupon_granted_notify()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
    v_camp RECORD;
    v_offer_label TEXT;
BEGIN
    IF NEW.user_id IS NOT NULL
       AND NEW.source IN ('DIRECT', 'VIP_SCAN', 'POOL', 'grant_recognition')
    THEN
        SELECT
            mc.business_id,
            mc.offer_type,
            mc.discount_value,
            mc.item_name,
            mc.title,
            b.name AS biz_name
        INTO v_camp
        FROM public.merchant_coupons mc
        LEFT JOIN public.businesses b ON b.id = mc.business_id
        WHERE mc.id = NEW.campaign_id;

        IF FOUND THEN
            v_offer_label := CASE
                WHEN UPPER(COALESCE(v_camp.offer_type, '')) = 'PERCENTAGE' THEN COALESCE(v_camp.discount_value::TEXT, '') || '%'
                WHEN UPPER(COALESCE(v_camp.offer_type, '')) = 'FIXED' THEN COALESCE(v_camp.discount_value::TEXT, '') || ' د.ل'
                WHEN UPPER(COALESCE(v_camp.offer_type, '')) = 'FREE_ITEM' THEN COALESCE(NULLIF(v_camp.item_name, ''), NULLIF(v_camp.title, ''), 'هدية مجانية')
                ELSE COALESCE(NULLIF(v_camp.title, ''), v_camp.discount_value::TEXT, 'مكافأة')
            END;

            BEGIN
                INSERT INTO public.notifications (profile_id, type, title, message, metadata)
                VALUES (
                    NEW.user_id,
                    'coupon_granted',
                    '🎁 حصلت على مكافأة قَدْر!',
                    format(
                        'منحك %s كوبون %s. تحقق من محفظة الكوبونات.',
                        COALESCE(v_camp.biz_name, 'تاجر'),
                        v_offer_label
                    ),
                    jsonb_build_object(
                        'business_id', v_camp.business_id,
                        'campaign_id', NEW.campaign_id,
                        'coupon_id', NEW.id,
                        'serial_code', NEW.serial_code,
                        'source', NEW.source,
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

CREATE OR REPLACE FUNCTION public.trg_coupon_redeemed_notify()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
    v_camp RECORD;
    v_recipient_id UUID;
    v_offer_label TEXT;
BEGIN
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
                    format(
                        'تم استخدام كوبون %s في %s',
                        v_offer_label,
                        COALESCE(v_camp.biz_name, 'متجرك')
                    ),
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
