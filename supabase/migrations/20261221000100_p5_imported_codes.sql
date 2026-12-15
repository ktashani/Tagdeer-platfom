-- P5: imported codes done right.
--
--   1. A campaign of imported codes stops when its codes run out. It never makes
--      Tagdeer codes of its own any more (P1 fell back to a TAG- code).
--      remaining_quantity of an imported campaign is now always the number of
--      codes still in stock, and initial_quantity the number of codes stocked.
--   2. The owner gets one "running low" notification when stock drops to the
--      low-stock mark (platform_config imported_codes_low_stock: 10 % of the
--      codes, at least 5) and one when the codes run out.
--   3. Safer upload. Codes are trimmed; empty, too long (over 128 characters),
--      repeated in the file, or already known to Tagdeer (in any campaign or as
--      any coupon) are left out. check_import_codes() reports what would be left
--      out before the campaign is made; add_program_codes() tops a campaign up
--      and reports the same way.
--   4. Unused codes can come back. With return_expired_codes on (the merchant's
--      choice, off by default), a coupon that expires unused puts its code back
--      in stock. The expired coupon keeps a marked copy of the code, because a
--      code is unique across all coupons.
--   5. Codes used at the till. mark_codes_used_at_till() takes the codes a
--      merchant's own till or shop system shows as used: a code a customer holds
--      is marked redeemed, a code still in stock is taken out of it, and a
--      report counts each case. The owner is not notified for these.
--   6. program_code_stock() gives each imported campaign's counts: in stock,
--      with customers, used, void, and whether it is running low.
--   7. Imported codes need the Pro or Enterprise plan for new campaigns (D-08).
--      Existing campaigns keep working.
--
-- Rollback: supabase/rollback/20261221000100_p5_imported_codes_rollback.sql

BEGIN;

-- ── 0. Settings and columns ──────────────────────────────────────────────────
INSERT INTO public.platform_config (key, value) VALUES
    ('imported_codes_low_stock', '{"percent": 10, "min": 5}'::jsonb)
ON CONFLICT (key) DO NOTHING;

ALTER TABLE public.merchant_coupons
    ADD COLUMN IF NOT EXISTS return_expired_codes boolean NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_code_inventory_business_code
    ON public.code_inventory (business_id, code);

-- New notification type for the owner.
DO $$
DECLARE v_def text;
BEGIN
    SELECT pg_get_constraintdef(oid) INTO v_def
    FROM pg_constraint
    WHERE conrelid = 'public.notifications'::regclass AND conname = 'notifications_type_check';

    IF v_def IS NOT NULL AND position('codes_low_stock' IN v_def) = 0 THEN
        IF position('ARRAY[' IN v_def) = 0 THEN
            RAISE EXCEPTION 'Unexpected notifications_type_check shape: %', v_def;
        END IF;
        ALTER TABLE public.notifications DROP CONSTRAINT notifications_type_check;
        EXECUTE 'ALTER TABLE public.notifications ADD CONSTRAINT notifications_type_check '
             || replace(v_def, 'ARRAY[', 'ARRAY[''codes_low_stock''::text, ');
    END IF;
END $$;

-- ── 1. Helpers ───────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public._code_low_stock_mark(p_stocked integer)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
    SELECT GREATEST(
        COALESCE((SELECT (value ->> 'min')::int FROM public.platform_config WHERE key = 'imported_codes_low_stock'), 5),
        ceil(COALESCE(p_stocked, 0)
             * COALESCE((SELECT (value ->> 'percent')::numeric FROM public.platform_config WHERE key = 'imported_codes_low_stock'), 10)
             / 100.0)::int
    );
$function$;
REVOKE ALL ON FUNCTION public._code_low_stock_mark(integer) FROM PUBLIC, anon, authenticated;

-- Why a code can't be stocked for this business, or NULL if it can.
-- p_code must already be trimmed.
CREATE OR REPLACE FUNCTION public._import_code_problem(p_business_id uuid, p_code text)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
    SELECT CASE
        WHEN p_code IS NULL OR p_code = '' THEN 'empty'
        WHEN length(p_code) > 128 THEN 'too_long'
        WHEN EXISTS (SELECT 1 FROM public.code_inventory ci WHERE ci.business_id = p_business_id AND ci.code = p_code)
            THEN 'already_imported'
        WHEN EXISTS (SELECT 1 FROM public.code_inventory ci WHERE ci.code = p_code)
          OR EXISTS (SELECT 1 FROM public.user_coupons uc WHERE uc.serial_code = p_code)
            THEN 'already_in_use'
        ELSE NULL
    END;
$function$;
REVOKE ALL ON FUNCTION public._import_code_problem(uuid, text) FROM PUBLIC, anon, authenticated;

-- Splits a list into codes that can be stocked and a report of the rest.
CREATE OR REPLACE FUNCTION public._sort_import_codes(p_business_id uuid, p_codes text[])
RETURNS TABLE (code text, ord bigint, problem text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
    WITH raw AS (
        SELECT btrim(e.value) AS code, e.ord
        FROM unnest(COALESCE(p_codes, ARRAY[]::text[])) WITH ORDINALITY AS e(value, ord)
    ),
    marked AS (
        SELECT r.code, r.ord,
               row_number() OVER (PARTITION BY r.code ORDER BY r.ord) AS nth
        FROM raw r
        WHERE r.code IS NOT NULL AND r.code <> ''
    )
    SELECT m.code, m.ord,
           CASE WHEN m.nth > 1 THEN 'duplicate_in_file'
                ELSE public._import_code_problem(p_business_id, m.code) END
    FROM marked m
    ORDER BY m.ord;
$function$;
REVOKE ALL ON FUNCTION public._sort_import_codes(uuid, text[]) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public._can_manage_codes(p_business_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
    SELECT (SELECT auth.uid()) IS NOT NULL
       AND (public.is_business_team_member((SELECT auth.uid()), p_business_id) OR public.is_platform_admin());
$function$;
REVOKE ALL ON FUNCTION public._can_manage_codes(uuid) FROM PUBLIC, anon, authenticated;

-- Puts an exhausted imported campaign back to active when it has codes again
-- and has not ended. Goes through the normal plan checks; if they refuse
-- (for example, too many active campaigns), it stays paused for the merchant.
CREATE OR REPLACE FUNCTION public._try_resume_import_program(p_program_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
    UPDATE public.merchant_coupons
    SET status = 'active', updated_at = now()
    WHERE id = p_program_id
      AND status = 'exhausted'
      AND source = 'merchant_import'
      AND archived_at IS NULL
      AND (expiry_date IS NULL OR expiry_date > now())
      AND EXISTS (SELECT 1 FROM public.code_inventory ci
                  WHERE ci.program_id = p_program_id AND ci.status = 'available');
    RETURN FOUND;
EXCEPTION WHEN OTHERS THEN
    RETURN false;
END;
$function$;
REVOKE ALL ON FUNCTION public._try_resume_import_program(uuid) FROM PUBLIC, anon, authenticated;

-- ── 2. Stock follows the codes ───────────────────────────────────────────────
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

-- Fires on every insert and update now, so the counts can never drift.
DROP TRIGGER IF EXISTS trg_stock_imported_codes ON public.merchant_coupons;
CREATE TRIGGER trg_stock_imported_codes
    BEFORE INSERT OR UPDATE ON public.merchant_coupons
    FOR EACH ROW
    EXECUTE FUNCTION public.stock_imported_codes();

-- ── 3. One issue path: an imported campaign stops when its codes run out ─────
-- Same as 20261217000100 except the P5 block after the code pick.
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

        -- P5: an imported campaign never makes Tagdeer codes of its own.
        IF v_serial IS NULL THEN
            UPDATE public.merchant_coupons
            SET status = 'exhausted', updated_at = v_now
            WHERE id = p_campaign_id AND status = 'active';
            RETURN jsonb_build_object('success', false, 'error_code', 'codes_exhausted',
                'error', 'This campaign has no imported codes left');
        END IF;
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

-- ── 4. Expired coupons can put their code back; status trigger ─────────────
-- Same as 20261214000100 plus the EXPIRED branch.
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

-- ── 5. No owner notification for codes reported from the till ─────────────
-- Same as 20261217000100 plus the till_upload check.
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

-- ── 6. What the merchant calls ───────────────────────────────────────────────
-- Before a campaign is made: what would be left out of this file, and why.
CREATE OR REPLACE FUNCTION public.check_import_codes(p_business_id uuid, p_codes text[])
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_ok int;
    v_rejected jsonb;
    v_rejected_count int;
BEGIN
    IF NOT public._can_manage_codes(p_business_id) THEN
        RETURN jsonb_build_object('success', false, 'error', 'Not allowed');
    END IF;
    IF COALESCE(array_length(p_codes, 1), 0) > 20000 THEN
        RETURN jsonb_build_object('success', false, 'error', 'Upload at most 20,000 codes at a time');
    END IF;

    SELECT count(*) FILTER (WHERE s.problem IS NULL),
           count(*) FILTER (WHERE s.problem IS NOT NULL),
           COALESCE(jsonb_agg(jsonb_build_object('code', left(s.code, 64), 'reason', s.problem) ORDER BY s.ord)
                    FILTER (WHERE s.problem IS NOT NULL), '[]'::jsonb)
    INTO v_ok, v_rejected_count, v_rejected
    FROM public._sort_import_codes(p_business_id, p_codes) s;

    RETURN jsonb_build_object(
        'success', true,
        'ok_count', v_ok,
        'rejected_count', v_rejected_count,
        'rejected', (SELECT COALESCE(jsonb_agg(x), '[]'::jsonb)
                     FROM (SELECT x FROM jsonb_array_elements(v_rejected) x LIMIT 200) t),
        'plan', public._business_plan_tier(p_business_id)
    );
END;
$function$;
REVOKE ALL ON FUNCTION public.check_import_codes(uuid, text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.check_import_codes(uuid, text[]) TO authenticated;

-- Tops up an imported campaign and reports what was left out.
CREATE OR REPLACE FUNCTION public.add_program_codes(p_program_id uuid, p_codes text[])
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_mc RECORD;
    v_added int;
    v_rejected jsonb;
    v_rejected_count int;
    v_resumed boolean := false;
    v_left int;
BEGIN
    SELECT id, business_id, source, mechanic, status, archived_at, expiry_date
    INTO v_mc
    FROM public.merchant_coupons WHERE id = p_program_id;

    IF NOT FOUND OR NOT public._can_manage_codes(v_mc.business_id) THEN
        RETURN jsonb_build_object('success', false, 'error', 'Not allowed');
    END IF;
    IF v_mc.source <> 'merchant_import' OR v_mc.mechanic = 'stamp_card' THEN
        RETURN jsonb_build_object('success', false, 'error', 'Codes can only be added to a campaign of imported codes');
    END IF;
    IF v_mc.archived_at IS NOT NULL OR v_mc.status = 'expired'
       OR (v_mc.expiry_date IS NOT NULL AND v_mc.expiry_date <= now()) THEN
        RETURN jsonb_build_object('success', false, 'error', 'This campaign has ended');
    END IF;
    IF public._business_plan_tier(v_mc.business_id) = 'Free' THEN
        RETURN jsonb_build_object('success', false, 'error', 'Imported codes need the Pro plan.');
    END IF;
    IF COALESCE(array_length(p_codes, 1), 0) > 20000 THEN
        RETURN jsonb_build_object('success', false, 'error', 'Upload at most 20,000 codes at a time');
    END IF;

    PERFORM 1 FROM public.merchant_coupons WHERE id = p_program_id FOR UPDATE;

    CREATE TEMP TABLE IF NOT EXISTS _p5_sorted (code text, ord bigint, problem text) ON COMMIT DROP;
    TRUNCATE _p5_sorted;
    INSERT INTO _p5_sorted SELECT * FROM public._sort_import_codes(v_mc.business_id, p_codes);

    INSERT INTO public.code_inventory (program_id, business_id, code, source)
    SELECT p_program_id, v_mc.business_id, s.code, 'imported'
    FROM _p5_sorted s
    WHERE s.problem IS NULL
    ORDER BY s.ord
    ON CONFLICT (program_id, code) DO NOTHING;
    GET DIAGNOSTICS v_added = ROW_COUNT;

    SELECT count(*),
           COALESCE((SELECT jsonb_agg(jsonb_build_object('code', left(t.code, 64), 'reason', t.problem) ORDER BY t.ord)
                     FROM (SELECT * FROM _p5_sorted WHERE problem IS NOT NULL ORDER BY ord LIMIT 200) t), '[]'::jsonb)
    INTO v_rejected_count, v_rejected
    FROM _p5_sorted WHERE problem IS NOT NULL;

    -- The trigger recounts stock.
    UPDATE public.merchant_coupons SET updated_at = now() WHERE id = p_program_id;
    IF v_added > 0 THEN
        v_resumed := public._try_resume_import_program(p_program_id);
    END IF;

    SELECT remaining_quantity INTO v_left FROM public.merchant_coupons WHERE id = p_program_id;

    RETURN jsonb_build_object(
        'success', true,
        'added', v_added,
        'rejected_count', v_rejected_count,
        'rejected', v_rejected,
        'codes_left', v_left,
        'resumed', v_resumed
    );
END;
$function$;
REVOKE ALL ON FUNCTION public.add_program_codes(uuid, text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.add_program_codes(uuid, text[]) TO authenticated;

-- Codes a merchant's own till or shop system shows as used.
CREATE OR REPLACE FUNCTION public.mark_codes_used_at_till(p_business_id uuid, p_codes text[])
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_uid uuid := (SELECT auth.uid());
    v_code text;
    v_row RECORD;
    v_found boolean;
    v_redeemed int := 0;
    v_taken_out int := 0;
    v_used_after_expiry int := 0;
    v_already int := 0;
    v_not_found int := 0;
    v_not_found_list text[] := ARRAY[]::text[];
    v_programs uuid[] := ARRAY[]::uuid[];
BEGIN
    IF NOT public._can_manage_codes(p_business_id) THEN
        RETURN jsonb_build_object('success', false, 'error', 'Not allowed');
    END IF;
    IF COALESCE(array_length(p_codes, 1), 0) > 20000 THEN
        RETURN jsonb_build_object('success', false, 'error', 'Upload at most 20,000 codes at a time');
    END IF;

    FOR v_code IN
        SELECT DISTINCT btrim(c) FROM unnest(COALESCE(p_codes, ARRAY[]::text[])) c
        WHERE btrim(c) <> ''
    LOOP
        v_found := false;
        FOR v_row IN
            SELECT ci.id, ci.program_id, ci.status, ci.entitlement_id, uc.status AS coupon_status
            FROM public.code_inventory ci
            LEFT JOIN public.user_coupons uc ON uc.id = ci.entitlement_id
            WHERE ci.business_id = p_business_id AND ci.code = v_code
            FOR UPDATE OF ci
        LOOP
            v_found := true;
            v_programs := v_programs || v_row.program_id;

            IF v_row.status = 'issued' AND v_row.coupon_status = 'ACTIVE' THEN
                -- The status trigger records the redemption and strikes the code.
                UPDATE public.user_coupons
                SET status = 'REDEEMED',
                    redeemed_at = now(),
                    redemption_metadata = jsonb_build_object('source', 'till_upload', 'marked_by', v_uid)
                WHERE id = v_row.entitlement_id;
                v_redeemed := v_redeemed + 1;
            ELSIF v_row.status = 'issued' THEN
                UPDATE public.code_inventory
                SET status = 'struck', struck_at = now(), struck_source = 'manual'
                WHERE id = v_row.id;
                v_used_after_expiry := v_used_after_expiry + 1;
            ELSIF v_row.status = 'available' THEN
                UPDATE public.code_inventory
                SET status = 'struck', struck_at = now(), struck_source = 'manual'
                WHERE id = v_row.id;
                v_taken_out := v_taken_out + 1;
            ELSE
                v_already := v_already + 1;
            END IF;
        END LOOP;

        IF NOT v_found THEN
            v_not_found := v_not_found + 1;
            IF array_length(v_not_found_list, 1) IS NULL OR array_length(v_not_found_list, 1) < 100 THEN
                v_not_found_list := v_not_found_list || left(v_code, 64);
            END IF;
        END IF;
    END LOOP;

    -- Recount the campaigns that changed.
    UPDATE public.merchant_coupons SET updated_at = now()
    WHERE id = ANY (v_programs);

    RETURN jsonb_build_object(
        'success', true,
        'redeemed', v_redeemed,
        'taken_out_of_stock', v_taken_out,
        'used_after_expiry', v_used_after_expiry,
        'already_used', v_already,
        'not_found', v_not_found,
        'not_found_codes', to_jsonb(v_not_found_list)
    );
END;
$function$;
REVOKE ALL ON FUNCTION public.mark_codes_used_at_till(uuid, text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_codes_used_at_till(uuid, text[]) TO authenticated;

-- Stock counts for each imported campaign of a business.
CREATE OR REPLACE FUNCTION public.program_code_stock(p_business_id uuid)
RETURNS TABLE (
    program_id uuid,
    in_stock bigint,
    with_customers bigint,
    used_count bigint,
    voided bigint,
    low_stock_mark integer,
    running_low boolean
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
    IF NOT public._can_manage_codes(p_business_id) THEN
        RETURN;
    END IF;

    RETURN QUERY
    SELECT ci.program_id,
           count(*) FILTER (WHERE ci.status = 'available'),
           count(*) FILTER (WHERE ci.status = 'issued'),
           count(*) FILTER (WHERE ci.status = 'struck'),
           count(*) FILTER (WHERE ci.status = 'void'),
           public._code_low_stock_mark(count(*)::int),
           count(*) FILTER (WHERE ci.status = 'available') <= public._code_low_stock_mark(count(*)::int)
    FROM public.code_inventory ci
    WHERE ci.business_id = p_business_id
    GROUP BY ci.program_id;
END;
$function$;
REVOKE ALL ON FUNCTION public.program_code_stock(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.program_code_stock(uuid) TO authenticated;

-- ── 7. Bring existing imported campaigns in line with their stock ────────────
UPDATE public.merchant_coupons
SET updated_at = updated_at
WHERE source = 'merchant_import' AND mechanic IS DISTINCT FROM 'stamp_card';

COMMIT;
