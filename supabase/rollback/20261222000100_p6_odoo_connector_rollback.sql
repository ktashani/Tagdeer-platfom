-- Rollback for 20261222000100_p6_odoo_connector.sql
-- Removes the Odoo connection, its stored keys and the schedule, and puts the
-- three P5 functions back. Codes that came from Odoo stay in their campaigns.

BEGIN;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
        BEGIN PERFORM cron.unschedule('odoo_sync'); EXCEPTION WHEN others THEN NULL; END;
    END IF;
END $$;

DELETE FROM vault.secrets
WHERE id IN (SELECT api_key_secret_id FROM public.merchant_integrations WHERE api_key_secret_id IS NOT NULL);

DROP TRIGGER IF EXISTS trg_check_odoo_campaign_link ON public.merchant_coupons;
DROP FUNCTION IF EXISTS public.check_odoo_campaign_link();
DROP FUNCTION IF EXISTS public.odoo_sync_kick();
DROP FUNCTION IF EXISTS public.odoo_record_check(uuid, boolean, text, text);
DROP FUNCTION IF EXISTS public.odoo_finish_run(uuid, integer, text);
DROP FUNCTION IF EXISTS public.odoo_apply_cards(uuid, jsonb, text);
DROP FUNCTION IF EXISTS public.odoo_due_integrations(integer);
DROP FUNCTION IF EXISTS public.odoo_sync_target(uuid);
DROP FUNCTION IF EXISTS public.disconnect_odoo(uuid);
DROP FUNCTION IF EXISTS public.odoo_connection_status(uuid);
DROP FUNCTION IF EXISTS public.set_odoo_program(uuid, integer, text);
DROP FUNCTION IF EXISTS public.save_odoo_connection(uuid, text, text, text, text);
DROP FUNCTION IF EXISTS public._odoo_has_open_campaign(uuid);
DROP FUNCTION IF EXISTS public._normalize_odoo_url(text);
DROP FUNCTION IF EXISTS public._can_manage_odoo(uuid);

DROP INDEX IF EXISTS public.idx_code_inventory_odoo_ref;
DROP INDEX IF EXISTS public.idx_merchant_coupons_odoo_integration;
ALTER TABLE public.merchant_coupons DROP COLUMN IF EXISTS odoo_integration_id;
DROP TABLE IF EXISTS public.odoo_sync_runs;
DROP TABLE IF EXISTS public.merchant_integrations;

-- P5 versions.
CREATE OR REPLACE FUNCTION public.stock_imported_codes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_available int;
    v_stocked int;
    v_mark int;
    v_owner uuid;
    v_biz_name text;
    v_old_remaining int;
BEGIN
    IF TG_OP = 'INSERT'
       AND NEW.source = 'merchant_import'
       AND COALESCE(auth.role(), '') <> 'service_role'
       AND public._business_plan_tier(NEW.business_id) = 'Free' THEN
        RAISE EXCEPTION 'Imported codes need the Pro plan.' USING ERRCODE = 'P0001';
    END IF;

    IF jsonb_typeof(NEW.imported_codes) = 'array' AND jsonb_array_length(NEW.imported_codes) > 0 THEN
        INSERT INTO public.code_inventory (program_id, business_id, code, source)
        SELECT NEW.id, NEW.business_id, s.code, 'imported'
        FROM public._sort_import_codes(
                 NEW.business_id,
                 ARRAY(SELECT jsonb_array_elements_text(NEW.imported_codes))
             ) s
        WHERE s.problem IS NULL
        ORDER BY s.ord
        ON CONFLICT (program_id, code) DO NOTHING;
    END IF;
    NEW.imported_codes := '[]'::jsonb;

    -- Stamp cards reserve stock when a card starts, so their counts stay as they are.
    IF NEW.source <> 'merchant_import' OR NEW.mechanic = 'stamp_card' THEN
        RETURN NEW;
    END IF;

    SELECT count(*) FILTER (WHERE ci.status = 'available'), count(*)
    INTO v_available, v_stocked
    FROM public.code_inventory ci
    WHERE ci.program_id = NEW.id;

    IF TG_OP = 'INSERT' AND v_available = 0 THEN
        RAISE EXCEPTION 'None of these codes can be used. They are empty, too long, repeated, or already in Tagdeer.'
            USING ERRCODE = 'P0001';
    END IF;

    v_old_remaining := CASE WHEN TG_OP = 'UPDATE' THEN COALESCE(OLD.remaining_quantity, 0) END;
    NEW.remaining_quantity := v_available;
    NEW.initial_quantity := v_stocked;

    IF NEW.status = 'active' AND v_available = 0 THEN
        NEW.status := 'exhausted';
    END IF;

    -- One note to the owner when stock drops to the low mark, and one when it runs out.
    IF TG_OP = 'UPDATE' AND v_old_remaining > v_available THEN
        v_mark := public._code_low_stock_mark(v_stocked);
        IF (v_available = 0) OR (v_old_remaining > v_mark AND v_available <= v_mark) THEN
            SELECT b.claimed_by, b.name INTO v_owner, v_biz_name
            FROM public.businesses b WHERE b.id = NEW.business_id;
            v_owner := COALESCE(v_owner, NEW.created_by);
            IF v_owner IS NOT NULL THEN
                BEGIN
                    INSERT INTO public.notifications (profile_id, type, title, message, metadata)
                    VALUES (
                        v_owner,
                        'codes_low_stock',
                        CASE WHEN v_available = 0 THEN 'نفدت الأكواد المستوردة' ELSE 'الأكواد المستوردة قاربت على النفاد' END,
                        CASE WHEN v_available = 0
                             THEN format('حملة %s توقفت لأن أكوادها نفدت. أضف أكوادًا جديدة لتعمل مجددًا.',
                                         COALESCE(NULLIF(NEW.title, ''), COALESCE(v_biz_name, '')))
                             ELSE format('بقي %s كود فقط في حملة %s.', v_available,
                                         COALESCE(NULLIF(NEW.title, ''), COALESCE(v_biz_name, '')))
                        END,
                        jsonb_build_object(
                            'business_id', NEW.business_id,
                            'campaign_id', NEW.id,
                            'codes_left', v_available,
                            'codes_stocked', v_stocked
                        )
                    );
                EXCEPTION WHEN OTHERS THEN
                    NULL;
                END;
            END IF;
        END IF;
    END IF;

    RETURN NEW;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.stock_imported_codes() FROM PUBLIC, anon, authenticated;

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
    ELSIF NEW.status = 'EXPIRED' AND OLD.status = 'ACTIVE'
          AND COALESCE(current_setting('tagdeer.vote_audit_restore', true), '') <> 'on' THEN
        -- P5: an unused code can go back to stock, if the merchant chose that.
        IF EXISTS (
            SELECT 1 FROM public.merchant_coupons mc
            WHERE mc.id = NEW.campaign_id AND mc.return_expired_codes
        ) THEN
            UPDATE public.code_inventory
            SET status = 'available', entitlement_id = NULL, issued_at = NULL
            WHERE entitlement_id = NEW.id AND status = 'issued';
            IF FOUND THEN
                -- serial_code is unique across all coupons, so the expired coupon
                -- keeps a marked copy and the code itself is free to give again.
                UPDATE public.user_coupons
                SET serial_code = left(serial_code, 100) || '-RET-' || substr(md5(NEW.id::text), 1, 6)
                WHERE id = NEW.id;
                UPDATE public.merchant_coupons SET updated_at = now() WHERE id = NEW.campaign_id;
                PERFORM public._try_resume_import_program(NEW.campaign_id);
            END IF;
        END IF;
    END IF;
    RETURN NEW;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.record_entitlement_status_change() FROM PUBLIC, anon, authenticated;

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

    -- P5: codes the merchant reports as used at their own till are not news to them.
    IF (NEW.redemption_metadata ->> 'source') = 'till_upload' THEN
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

COMMIT;
