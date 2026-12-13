-- Rollback for 20261214000100_loyalty_p1_program_model.sql
-- Only run when the owner asks. One transaction; safe to run twice.
--
-- What it does:
--   * Puts every still-available imported code back into merchant_coupons.imported_codes
--     (in upload order) so the P0 issue path can use them again.
--   * Restores the P0 versions of _issue_coupon_from_campaign and
--     enforce_merchant_coupon_tier_rules.
--   * Drops the P1 views, triggers, functions, tables and columns.
-- What it loses: redemption_events rows and code_inventory history (issued/struck
-- codes). The wallet (user_coupons) and campaigns are untouched.
-- Afterwards delete the version row:
--   DELETE FROM supabase_migrations.schema_migrations WHERE version = '20261214000100';

BEGIN;

-- 1. Codes back into the JSON column (bypass the stocking trigger first).
DROP TRIGGER IF EXISTS trg_stock_imported_codes ON public.merchant_coupons;

DO $$
BEGIN
    IF to_regclass('public.code_inventory') IS NOT NULL THEN
        PERFORM set_config('request.jwt.claims', '{"role":"service_role"}', true);
        PERFORM set_config('request.jwt.claim.role', 'service_role', true);
        UPDATE public.merchant_coupons mc
        SET imported_codes = COALESCE(mc.imported_codes, '[]'::jsonb) || c.codes
        FROM (
            SELECT program_id, jsonb_agg(code ORDER BY seq) AS codes
            FROM public.code_inventory
            WHERE status = 'available'
            GROUP BY program_id
        ) c
        WHERE c.program_id = mc.id;
        PERFORM set_config('request.jwt.claims', '', true);
        PERFORM set_config('request.jwt.claim.role', '', true);
    END IF;
END $$;

-- 2. P0 issue path (reads imported_codes).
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
    v_valid_until TIMESTAMPTZ;
    v_new_remaining INT;
    v_imported JSONB;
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
    IF v_mc.expiry_date IS NOT NULL AND v_mc.expiry_date <= v_now THEN
        UPDATE public.merchant_coupons SET status = 'expired', updated_at = v_now WHERE id = p_campaign_id;
        RETURN jsonb_build_object('success', false, 'error', 'Campaign has expired');
    END IF;
    IF COALESCE(v_mc.remaining_quantity, 0) <= 0 THEN
        UPDATE public.merchant_coupons SET status = 'exhausted', updated_at = v_now WHERE id = p_campaign_id;
        RETURN jsonb_build_object('success', false, 'error', 'No coupons remaining in this campaign');
    END IF;

    v_imported := COALESCE(v_mc.imported_codes, '[]'::jsonb);
    IF v_mc.source = 'merchant_import' AND jsonb_typeof(v_imported) = 'array' AND jsonb_array_length(v_imported) > 0 THEN
        v_serial := NULLIF(TRIM(v_imported ->> 0), '');
        v_imported := v_imported - 0;
    END IF;
    IF v_serial IS NULL THEN
        v_serial := public.generate_coupon_serial(v_mc.business_name);
    END IF;

    v_valid_until := v_now + make_interval(days => COALESCE(v_mc.validity_days, 30));
    IF v_mc.expiry_date IS NOT NULL AND v_mc.expiry_date < v_valid_until THEN
        v_valid_until := v_mc.expiry_date;
    END IF;

    INSERT INTO public.user_coupons (campaign_id, user_id, serial_code, source, status, valid_until)
    VALUES (p_campaign_id, p_target_user_id, v_serial, p_source, 'ACTIVE', v_valid_until)
    RETURNING id INTO v_coupon_id;

    v_new_remaining := GREATEST(0, v_mc.remaining_quantity - 1);
    UPDATE public.merchant_coupons
    SET remaining_quantity = v_new_remaining,
        claimed_count = COALESCE(claimed_count, 0) + 1,
        imported_codes = v_imported,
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
        'success', true, 'coupon_id', v_coupon_id, 'serial', v_serial, 'valid_until', v_valid_until,
        'business_id', v_mc.business_id, 'business_name', v_mc.business_name, 'title', v_mc.title,
        'item_name', v_mc.item_name, 'offer_type', v_mc.offer_type, 'discount_value', v_mc.discount_value
    );
END;
$function$;
REVOKE ALL ON FUNCTION public._issue_coupon_from_campaign(uuid, uuid, text, text, uuid, integer, numeric) FROM PUBLIC, anon, authenticated;

-- 3. P0 plan trigger (checks every update of an active campaign).
CREATE OR REPLACE FUNCTION public.enforce_merchant_coupon_tier_rules()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_merchant_id UUID;
    v_sub_tier TEXT;
    v_limit INTEGER;
    v_other_active INT;
BEGIN
    IF COALESCE(auth.role(), '') = 'service_role' THEN
        RETURN NEW;
    END IF;
    IF TG_OP = 'UPDATE' AND COALESCE(NEW.status, '') <> 'active' THEN
        RETURN NEW;
    END IF;
    SELECT claimed_by INTO v_merchant_id FROM public.businesses WHERE id = NEW.business_id;
    IF v_merchant_id IS NULL THEN
        RAISE EXCEPTION 'Business must be claimed before creating loyalty coupon campaigns.';
    END IF;
    SELECT tier INTO v_sub_tier
    FROM public.subscriptions
    WHERE profile_id = v_merchant_id AND status IN ('Active', 'Expiring Soon', 'Grace Period')
    ORDER BY created_at DESC LIMIT 1;
    v_sub_tier := COALESCE(v_sub_tier, 'Free');
    v_limit := public._campaign_channel_limit(v_sub_tier);
    IF v_sub_tier = 'Free' THEN
        IF COALESCE(NEW.initial_quantity, 0) > 25 OR COALESCE(NEW.remaining_quantity, 0) > 25 THEN
            RAISE EXCEPTION 'Free Starter loyalty campaigns are limited to a maximum of 25 coupons.';
        END IF;
        IF COALESCE(NEW.target_tier, 'ALL') <> 'ALL' THEN
            RAISE EXCEPTION 'Free Starter loyalty campaigns must target ALL unlocked community members.';
        END IF;
    END IF;
    IF COALESCE(NEW.status, 'active') = 'active'
       AND COALESCE(NEW.distribution_rule, 'PUBLIC_POOL') <> 'RESOLUTION_ONLY'
       AND v_limit >= 0
       AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'active'
            OR OLD.distribution_rule IS DISTINCT FROM NEW.distribution_rule) THEN
        SELECT COUNT(*) INTO v_other_active
        FROM public.merchant_coupons
        WHERE business_id = NEW.business_id AND status = 'active'
          AND distribution_rule = COALESCE(NEW.distribution_rule, 'PUBLIC_POOL')
          AND (TG_OP = 'INSERT' OR id <> NEW.id);
        IF v_other_active >= v_limit THEN
            RAISE EXCEPTION '% plan allows % active % campaign(s) per business. Pause one or upgrade your plan.',
                v_sub_tier, v_limit,
                CASE NEW.distribution_rule WHEN 'VIP_SCAN' THEN 'walk-in' ELSE 'community pool' END;
        END IF;
    END IF;
    RETURN NEW;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.enforce_merchant_coupon_tier_rules() FROM PUBLIC, anon, authenticated;

-- 4. Drop P1 objects.
DROP VIEW IF EXISTS public.visit_events;
DROP VIEW IF EXISTS public.entitlements;
DROP VIEW IF EXISTS public.loyalty_programs;
DROP TRIGGER IF EXISTS trg_record_entitlement_status_change ON public.user_coupons;
DROP FUNCTION IF EXISTS public.record_entitlement_status_change();
DROP TABLE IF EXISTS public.redemption_events;
DROP FUNCTION IF EXISTS public.redemption_events_append_only();
ALTER TABLE public.user_coupons DROP COLUMN IF EXISTS code_inventory_id;
DROP TABLE IF EXISTS public.code_inventory;
DROP FUNCTION IF EXISTS public.stock_imported_codes();
DROP INDEX IF EXISTS public.idx_merchant_coupons_business_channel;
ALTER TABLE public.merchant_coupons
    DROP CONSTRAINT IF EXISTS merchant_coupons_mechanic_check,
    DROP CONSTRAINT IF EXISTS merchant_coupons_rules_object_check,
    DROP COLUMN IF EXISTS rules,
    DROP COLUMN IF EXISTS mechanic,
    DROP COLUMN IF EXISTS channel;

COMMIT;
