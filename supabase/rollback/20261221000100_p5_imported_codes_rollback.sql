-- Rollback for 20261221000100_p5_imported_codes.sql
-- Puts back the P1/P4 versions of the functions P5 changed and removes what P5 added.
-- Codes already returned to stock, struck from the till, or marked "-RET-" on
-- expired coupons stay as they are (they are true records).
-- Imported campaigns keep their current counts; issuing falls back to TAG- codes again.

BEGIN;

DROP FUNCTION IF EXISTS public.check_import_codes(uuid, text[]);
DROP FUNCTION IF EXISTS public.add_program_codes(uuid, text[]);
DROP FUNCTION IF EXISTS public.mark_codes_used_at_till(uuid, text[]);
DROP FUNCTION IF EXISTS public.program_code_stock(uuid);

-- P1 stock trigger: only stocks codes, only on insert or a change of imported_codes.
CREATE OR REPLACE FUNCTION public.stock_imported_codes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
    IF jsonb_typeof(NEW.imported_codes) = 'array' AND jsonb_array_length(NEW.imported_codes) > 0 THEN
        INSERT INTO public.code_inventory (program_id, business_id, code, source)
        SELECT NEW.id, NEW.business_id, c.code, 'imported'
        FROM (
            SELECT DISTINCT ON (trim(e.value)) trim(e.value) AS code, e.ord
            FROM jsonb_array_elements_text(NEW.imported_codes) WITH ORDINALITY AS e(value, ord)
            WHERE trim(e.value) <> ''
            ORDER BY trim(e.value), e.ord
        ) c
        ORDER BY c.ord
        ON CONFLICT (program_id, code) DO NOTHING;
    END IF;
    NEW.imported_codes := '[]'::jsonb;
    RETURN NEW;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.stock_imported_codes() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_stock_imported_codes ON public.merchant_coupons;
CREATE TRIGGER trg_stock_imported_codes
    BEFORE INSERT OR UPDATE OF imported_codes ON public.merchant_coupons
    FOR EACH ROW
    EXECUTE FUNCTION public.stock_imported_codes();

-- P4 issue path (falls back to a TAG- code).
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

-- P1 status trigger (no return on expiry).
CREATE OR REPLACE FUNCTION public.record_entitlement_status_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_program RECORD;
    v_meta jsonb := COALESCE(NEW.redemption_metadata, '{}'::jsonb);
    v_scanner uuid;
BEGIN
    IF NEW.status = 'REDEEMED' AND OLD.status IS DISTINCT FROM 'REDEEMED' THEN
        SELECT id, business_id, channel INTO v_program
        FROM public.merchant_coupons WHERE id = NEW.campaign_id;

        -- Only a real profile can attest (redeem_coupon may record a business id).
        IF (v_meta ->> 'scanned_by') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
            SELECT p.id INTO v_scanner FROM public.profiles p WHERE p.id = (v_meta ->> 'scanned_by')::uuid;
        END IF;

        INSERT INTO public.redemption_events (
            entitlement_id, program_id, business_id, channel, source, attested_by,
            gader_awarded, metadata, redeemed_at
        )
        VALUES (
            NEW.id, NEW.campaign_id, v_program.business_id, v_program.channel,
            CASE WHEN (v_meta ->> 'scanned_by') IS NOT NULL THEN 'tagdeer_scan' ELSE 'manual' END,
            v_scanner,
            CASE WHEN (v_meta ->> 'points_awarded') ~ '^-?[0-9]{1,9}$' THEN (v_meta ->> 'points_awarded')::int ELSE 0 END,
            v_meta,
            COALESCE(NEW.redeemed_at, now())
        )
        ON CONFLICT (entitlement_id) DO NOTHING;

        UPDATE public.code_inventory
        SET status = 'struck', struck_at = COALESCE(NEW.redeemed_at, now()),
            struck_source = CASE WHEN (v_meta ->> 'scanned_by') IS NOT NULL THEN 'tagdeer_scan' ELSE 'manual' END
        WHERE entitlement_id = NEW.id AND status = 'issued';
    ELSIF NEW.status = 'VOID' AND OLD.status IS DISTINCT FROM 'VOID' THEN
        UPDATE public.code_inventory
        SET status = 'void'
        WHERE entitlement_id = NEW.id AND status IN ('issued', 'struck');
    END IF;
    RETURN NEW;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.record_entitlement_status_change() FROM PUBLIC, anon, authenticated;

-- P4 redeemed notification (no till_upload check).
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

DROP FUNCTION IF EXISTS public._try_resume_import_program(uuid);
DROP FUNCTION IF EXISTS public._can_manage_codes(uuid);
DROP FUNCTION IF EXISTS public._sort_import_codes(uuid, text[]);
DROP FUNCTION IF EXISTS public._import_code_problem(uuid, text);
DROP FUNCTION IF EXISTS public._code_low_stock_mark(integer);

DROP INDEX IF EXISTS public.idx_code_inventory_business_code;
ALTER TABLE public.merchant_coupons DROP COLUMN IF EXISTS return_expired_codes;
DELETE FROM public.platform_config WHERE key = 'imported_codes_low_stock';
-- The codes_low_stock notification type stays allowed so old notifications remain valid.

COMMIT;
