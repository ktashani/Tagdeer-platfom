-- Loyalty P1: split the model into programs / code inventory / entitlements /
-- redemption events, without breaking anything that reads the old tables.
--
-- Design: "Tagdeer loyalty target design", roadmap P1. Owner decisions D-01..D-10
-- in docs/PROGRESS.md. Nothing is dropped:
--   * merchant_coupons stays the program store and gains channel / mechanic / rules;
--     loyalty_programs is a view over it.
--   * user_coupons stays the wallet store and gains code_inventory_id;
--     entitlements is a view over it.
--   * business_interactions scans are exposed as visit_events (view).
--   * NEW code_inventory: one row per imported (later: Odoo) code. Codes are no
--     longer kept in merchant_coupons.imported_codes, which the public could read.
--   * NEW redemption_events: append-only, one row per redeemed entitlement,
--     written by a trigger so every redemption path is covered.
--
-- Behaviour kept on purpose (changes belong to later phases):
--   * When an imported campaign runs out of codes, issuing still falls back to a
--     TAG- code (P5 will stop instead).
--   * Expired coupons don't return codes to stock (P5 policy).
--
-- Idempotent. Rollback: supabase/rollback/20261214000100_loyalty_p1_rollback.sql

BEGIN;

-- ── 1. Programs: channel, mechanic, rules on merchant_coupons ──────────────────
ALTER TABLE public.merchant_coupons
    ADD COLUMN IF NOT EXISTS channel text GENERATED ALWAYS AS (
        CASE distribution_rule
            WHEN 'PUBLIC_POOL' THEN 'pool'
            WHEN 'VIP_SCAN' THEN 'walk_in'
            WHEN 'RESOLUTION_ONLY' THEN 'apology'
        END
    ) STORED,
    ADD COLUMN IF NOT EXISTS mechanic text NOT NULL DEFAULT 'coupon',
    ADD COLUMN IF NOT EXISTS rules jsonb NOT NULL DEFAULT '{}'::jsonb;

-- Only single-use coupons exist today. P4 widens this list together with the
-- code that honours each mechanic, so an inert program can't be created early.
ALTER TABLE public.merchant_coupons DROP CONSTRAINT IF EXISTS merchant_coupons_mechanic_check;
ALTER TABLE public.merchant_coupons
    ADD CONSTRAINT merchant_coupons_mechanic_check CHECK (mechanic IN ('coupon'));

ALTER TABLE public.merchant_coupons DROP CONSTRAINT IF EXISTS merchant_coupons_rules_object_check;
ALTER TABLE public.merchant_coupons
    ADD CONSTRAINT merchant_coupons_rules_object_check CHECK (jsonb_typeof(rules) = 'object');

CREATE INDEX IF NOT EXISTS idx_merchant_coupons_business_channel
    ON public.merchant_coupons (business_id, channel, status);

-- ── 2. Code inventory ──────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.code_inventory (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    seq bigint GENERATED ALWAYS AS IDENTITY,
    -- Deferred so the BEFORE INSERT trigger on merchant_coupons can stock codes
    -- for the program row that is being inserted.
    program_id uuid NOT NULL REFERENCES public.merchant_coupons(id) ON DELETE CASCADE
        DEFERRABLE INITIALLY DEFERRED,
    business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    code text NOT NULL CHECK (length(code) BETWEEN 1 AND 128),
    source text NOT NULL DEFAULT 'imported' CHECK (source IN ('imported', 'odoo')),
    external_ref text,
    status text NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'issued', 'struck', 'void')),
    entitlement_id uuid,
    created_at timestamptz NOT NULL DEFAULT now(),
    issued_at timestamptz,
    struck_at timestamptz,
    struck_source text CHECK (struck_source IN ('tagdeer_scan', 'odoo_pos', 'manual')),
    CONSTRAINT code_inventory_program_code_key UNIQUE (program_id, code)
);

CREATE INDEX IF NOT EXISTS idx_code_inventory_next
    ON public.code_inventory (program_id, seq) WHERE status = 'available';
CREATE INDEX IF NOT EXISTS idx_code_inventory_business ON public.code_inventory (business_id, status);

ALTER TABLE public.code_inventory ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.code_inventory FROM anon, authenticated;
GRANT SELECT ON public.code_inventory TO authenticated;

DROP POLICY IF EXISTS "Business staff can view their code inventory" ON public.code_inventory;
CREATE POLICY "Business staff can view their code inventory" ON public.code_inventory
    FOR SELECT TO authenticated
    USING (public.is_business_team_member((SELECT auth.uid()), business_id) OR public.is_platform_admin());

ALTER TABLE public.user_coupons
    ADD COLUMN IF NOT EXISTS code_inventory_id uuid REFERENCES public.code_inventory(id) ON DELETE SET NULL;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'code_inventory_entitlement_id_fkey') THEN
        ALTER TABLE public.code_inventory
            ADD CONSTRAINT code_inventory_entitlement_id_fkey
            FOREIGN KEY (entitlement_id) REFERENCES public.user_coupons(id) ON DELETE SET NULL;
    END IF;
END $$;

-- Move codes out of the publicly readable JSON column into the inventory.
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

-- Backfill: existing campaigns' remaining codes become inventory, in order.
INSERT INTO public.code_inventory (program_id, business_id, code, source)
SELECT c.program_id, c.business_id, c.code, 'imported'
FROM (
    SELECT DISTINCT ON (mc.id, trim(e.value))
           mc.id AS program_id, mc.business_id, trim(e.value) AS code, e.ord
    FROM public.merchant_coupons mc
    CROSS JOIN LATERAL jsonb_array_elements_text(
        CASE WHEN jsonb_typeof(mc.imported_codes) = 'array' THEN mc.imported_codes ELSE '[]'::jsonb END
    ) WITH ORDINALITY AS e(value, ord)
    WHERE trim(e.value) <> ''
    ORDER BY mc.id, trim(e.value), e.ord
) c
ORDER BY c.program_id, c.ord
ON CONFLICT (program_id, code) DO NOTHING;

-- Runs the trigger above, which clears the column (codes already stocked).
-- As service_role so plan-limit triggers don't re-judge grandfathered campaigns.
SELECT set_config('request.jwt.claims', '{"role":"service_role"}', true),
       set_config('request.jwt.claim.role', 'service_role', true);
UPDATE public.merchant_coupons
SET imported_codes = '[]'::jsonb
WHERE imported_codes IS DISTINCT FROM '[]'::jsonb;
SELECT set_config('request.jwt.claims', '', true),
       set_config('request.jwt.claim.role', '', true);

-- Codes already issued before P1 are matched to their wallet rows.
UPDATE public.code_inventory ci
SET status = CASE WHEN uc.status = 'REDEEMED' THEN 'struck' WHEN uc.status = 'VOID' THEN 'void' ELSE 'issued' END,
    entitlement_id = uc.id,
    issued_at = COALESCE(uc.generated_at, uc.created_at),
    struck_at = CASE WHEN uc.status = 'REDEEMED' THEN uc.redeemed_at END,
    struck_source = CASE WHEN uc.status = 'REDEEMED' THEN 'tagdeer_scan' END
FROM public.user_coupons uc
WHERE uc.campaign_id = ci.program_id
  AND uc.serial_code = ci.code
  AND ci.status = 'available';

UPDATE public.user_coupons uc
SET code_inventory_id = ci.id
FROM public.code_inventory ci
WHERE ci.entitlement_id = uc.id AND uc.code_inventory_id IS NULL;

-- ── 3. One issue path, now drawing imported codes from the inventory ──────────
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

    IF v_mc.mechanic <> 'coupon' THEN
        RETURN jsonb_build_object('success', false, 'error', 'This program type cannot issue coupons yet');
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
        'item_name', v_mc.item_name,
        'offer_type', v_mc.offer_type,
        'discount_value', v_mc.discount_value
    );
END;
$function$;
REVOKE ALL ON FUNCTION public._issue_coupon_from_campaign(uuid, uuid, text, text, uuid, integer, numeric) FROM PUBLIC, anon, authenticated;

-- ── 4. Redemption events (append-only) ───────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.redemption_events (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    entitlement_id uuid NOT NULL REFERENCES public.user_coupons(id) ON DELETE CASCADE,
    program_id uuid NOT NULL REFERENCES public.merchant_coupons(id) ON DELETE CASCADE,
    business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    channel text,
    source text NOT NULL CHECK (source IN ('tagdeer_scan', 'odoo_pos', 'manual')),
    attested_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    gader_awarded integer NOT NULL DEFAULT 0,
    external_ref text,
    metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
    redeemed_at timestamptz NOT NULL DEFAULT now(),
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT redemption_events_entitlement_key UNIQUE (entitlement_id)
);

CREATE INDEX IF NOT EXISTS idx_redemption_events_business ON public.redemption_events (business_id, redeemed_at DESC);
CREATE INDEX IF NOT EXISTS idx_redemption_events_program ON public.redemption_events (program_id);

ALTER TABLE public.redemption_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.redemption_events FROM anon, authenticated;
GRANT SELECT ON public.redemption_events TO authenticated;

DROP POLICY IF EXISTS "Customers and business staff can view redemptions" ON public.redemption_events;
CREATE POLICY "Customers and business staff can view redemptions" ON public.redemption_events
    FOR SELECT TO authenticated
    USING (
        public.is_business_team_member((SELECT auth.uid()), business_id)
        OR public.is_platform_admin()
        OR EXISTS (SELECT 1 FROM public.user_coupons uc
                   WHERE uc.id = redemption_events.entitlement_id AND uc.user_id = (SELECT auth.uid()))
    );

-- Append-only, even for the table owner's API roles.
CREATE OR REPLACE FUNCTION public.redemption_events_append_only()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
BEGIN
    RAISE EXCEPTION 'redemption_events is append-only' USING ERRCODE = '42501';
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.redemption_events_append_only() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_redemption_events_append_only ON public.redemption_events;
CREATE TRIGGER trg_redemption_events_append_only
    BEFORE UPDATE ON public.redemption_events
    FOR EACH ROW
    EXECUTE FUNCTION public.redemption_events_append_only();

-- Every move to REDEEMED or VOID is mirrored here, whichever function made it.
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

DROP TRIGGER IF EXISTS trg_record_entitlement_status_change ON public.user_coupons;
CREATE TRIGGER trg_record_entitlement_status_change
    AFTER UPDATE OF status ON public.user_coupons
    FOR EACH ROW
    EXECUTE FUNCTION public.record_entitlement_status_change();

-- Backfill events for coupons redeemed before P1.
INSERT INTO public.redemption_events (
    entitlement_id, program_id, business_id, channel, source, attested_by, gader_awarded, metadata, redeemed_at
)
SELECT uc.id, uc.campaign_id, mc.business_id, mc.channel,
       CASE WHEN (uc.redemption_metadata ->> 'scanned_by') IS NOT NULL THEN 'tagdeer_scan' ELSE 'manual' END,
       CASE WHEN (uc.redemption_metadata ->> 'scanned_by') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
                 AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (uc.redemption_metadata ->> 'scanned_by')::uuid)
            THEN (uc.redemption_metadata ->> 'scanned_by')::uuid END,
       CASE WHEN (uc.redemption_metadata ->> 'points_awarded') ~ '^-?[0-9]{1,9}$'
            THEN (uc.redemption_metadata ->> 'points_awarded')::int ELSE 0 END,
       COALESCE(uc.redemption_metadata, '{}'::jsonb) || jsonb_build_object('backfilled', true),
       COALESCE(uc.redeemed_at, uc.merchant_verified_at, uc.created_at, now())
FROM public.user_coupons uc
JOIN public.merchant_coupons mc ON mc.id = uc.campaign_id
WHERE uc.status = 'REDEEMED'
ON CONFLICT (entitlement_id) DO NOTHING;

-- ── 5. Read models (views follow the underlying tables' row security) ─────────
CREATE OR REPLACE VIEW public.loyalty_programs
WITH (security_invoker = true) AS
SELECT
    mc.id,
    mc.business_id,
    mc.channel,
    mc.mechanic,
    CASE mc.source WHEN 'merchant_import' THEN 'imported' ELSE 'tagdeer' END AS code_source,
    mc.title,
    mc.offer_type,
    mc.discount_value,
    mc.item_name,
    mc.target_tier,
    mc.validity_days,
    mc.initial_quantity,
    mc.remaining_quantity,
    mc.claimed_count,
    mc.rules,
    mc.status,
    mc.expiry_date AS ends_at,
    mc.archived_at,
    mc.created_by,
    mc.created_at,
    mc.updated_at
FROM public.merchant_coupons mc;

CREATE OR REPLACE VIEW public.entitlements
WITH (security_invoker = true) AS
SELECT
    uc.id,
    uc.campaign_id AS program_id,
    uc.user_id,
    mc.business_id,
    mc.channel,
    uc.source AS issue_source,
    uc.serial_code AS code,
    uc.code_inventory_id,
    uc.status,
    uc.valid_until,
    COALESCE(uc.generated_at, uc.created_at) AS issued_at,
    uc.redeemed_at,
    uc.voided_at,
    uc.void_reason,
    CASE
        WHEN uc.anchor_visit_id IS NOT NULL THEN 'visit'
        WHEN uc.anchor_thread_id IS NOT NULL THEN 'resolution_thread'
        WHEN uc.source = 'POOL' THEN 'pool_meter'
    END AS anchor_type,
    COALESCE(uc.anchor_visit_id, uc.anchor_thread_id) AS anchor_id
FROM public.user_coupons uc
JOIN public.merchant_coupons mc ON mc.id = uc.campaign_id;

CREATE OR REPLACE VIEW public.visit_events
WITH (security_invoker = true) AS
SELECT
    bi.id,
    bi.business_id,
    bi.profile_id AS user_id,
    bi.scanned_by,
    bi.pass_token_id,
    bi.earned_points AS counted,
    bi.gader_awarded,
    bi.created_at
FROM public.business_interactions bi
WHERE bi.interaction_type = 'scan';

REVOKE ALL ON public.loyalty_programs, public.entitlements, public.visit_events FROM anon, authenticated;
GRANT SELECT ON public.loyalty_programs TO anon, authenticated;
GRANT SELECT ON public.entitlements, public.visit_events TO authenticated;

-- ── 6. Plan trigger: judge merchant changes, not the engine's stock counting ──
-- Before: every UPDATE of an active campaign re-ran the Free limits. Issuing a
-- coupon updates remaining_quantity, so after a Pro → Free downgrade a running
-- campaign over 25 coupons (or with a tier target) made each customer's vote fail
-- inside submit_vote. Now the limits are re-checked only when the merchant
-- changes what they govern; re-activation re-checks everything.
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
    v_full_check BOOLEAN;
BEGIN
    IF COALESCE(auth.role(), '') = 'service_role' THEN
        RETURN NEW;
    END IF;

    IF TG_OP = 'UPDATE' AND COALESCE(NEW.status, '') <> 'active' THEN
        RETURN NEW;
    END IF;

    v_full_check := TG_OP = 'INSERT'
        OR OLD.status IS DISTINCT FROM 'active'
        OR OLD.distribution_rule IS DISTINCT FROM NEW.distribution_rule;

    IF NOT v_full_check
       AND COALESCE(NEW.initial_quantity, 0) <= COALESCE(OLD.initial_quantity, 0)
       AND COALESCE(NEW.remaining_quantity, 0) <= COALESCE(OLD.remaining_quantity, 0)
       AND NEW.target_tier IS NOT DISTINCT FROM OLD.target_tier THEN
        RETURN NEW;
    END IF;

    SELECT claimed_by INTO v_merchant_id
    FROM public.businesses
    WHERE id = NEW.business_id;

    IF v_merchant_id IS NULL THEN
        RAISE EXCEPTION 'Business must be claimed before creating loyalty coupon campaigns.';
    END IF;

    SELECT tier INTO v_sub_tier
    FROM public.subscriptions
    WHERE profile_id = v_merchant_id
      AND status IN ('Active', 'Expiring Soon', 'Grace Period')
    ORDER BY created_at DESC
    LIMIT 1;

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

    IF v_full_check
       AND COALESCE(NEW.status, 'active') = 'active'
       AND COALESCE(NEW.distribution_rule, 'PUBLIC_POOL') <> 'RESOLUTION_ONLY'
       AND v_limit >= 0 THEN
        SELECT COUNT(*) INTO v_other_active
        FROM public.merchant_coupons
        WHERE business_id = NEW.business_id
          AND status = 'active'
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

DO $$
DECLARE f regprocedure;
BEGIN
    FOR f IN SELECT oid::regprocedure FROM pg_proc
             WHERE proname = 'distribute_coupon_on_quota' AND pronamespace = 'public'::regnamespace LOOP
        EXECUTE format('COMMENT ON FUNCTION %s IS %L', f,
            'LEGACY: not called by anything (pool coupons are issued by submit_vote via _issue_coupon_from_campaign). Service role only. Do not use.');
    END LOOP;
END $$;

COMMIT;
