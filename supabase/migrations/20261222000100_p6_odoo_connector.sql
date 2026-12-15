-- P6: Odoo connector (Odoo 17 and later), mode A.
--
--   1. A business owner on the Enterprise plan connects one Odoo database:
--      address, database name, login and API key. The API key is kept in
--      Supabase Vault. Nobody can read it back through the API; only the
--      odoo-sync service (service role) reads it to call Odoo.
--   2. The owner picks one Odoo coupon program (loyalty.program of type
--      "coupons" or "next_order_coupons") and links one Tagdeer imported-codes
--      campaign to it. The campaign may start with no codes; the first sync
--      fills it.
--   3. Every 15 minutes (pg_cron -> odoo-sync) and on "Sync now":
--        - unused Odoo coupons with no customer on them come into the linked
--          campaign's stock (source 'odoo', external_ref = loyalty.card id);
--        - a coupon used in Odoo (points at 0) is marked used in Tagdeer: a
--          customer's coupon is redeemed, a code still in stock leaves it;
--        - a code redeemed through Tagdeer is marked used in Odoo (points 0);
--        - a code in stock that expired in Odoo, or that Odoo no longer lists
--          as free, is taken out of stock (void).
--      Tagdeer never sends a customer's identity to Odoo and never reads
--      Odoo customers: it only reads and writes loyalty.card code and points.
--
-- Rollback: supabase/rollback/20261222000100_p6_odoo_connector_rollback.sql

BEGIN;

CREATE EXTENSION IF NOT EXISTS supabase_vault WITH SCHEMA vault;

-- ── 0. Tables ────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.merchant_integrations (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    provider text NOT NULL DEFAULT 'odoo' CHECK (provider IN ('odoo')),
    base_url text NOT NULL CHECK (base_url ~ '^https://[a-z0-9]([a-z0-9.-]{0,251}[a-z0-9])?(:[0-9]{1,5})?$'),
    db_name text NOT NULL CHECK (length(db_name) BETWEEN 1 AND 128),
    login text NOT NULL CHECK (length(login) BETWEEN 1 AND 254),
    api_key_secret_id uuid,
    odoo_program_id integer CHECK (odoo_program_id > 0),
    odoo_program_name text CHECK (length(odoo_program_name) <= 200),
    enabled boolean NOT NULL DEFAULT true,
    status text NOT NULL DEFAULT 'not_tested' CHECK (status IN ('not_tested', 'ok', 'error')),
    last_error text CHECK (length(last_error) <= 500),
    last_sync_at timestamptz,
    created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT merchant_integrations_business_provider_key UNIQUE (business_id, provider)
);

-- Read and written only through the functions below.
ALTER TABLE public.merchant_integrations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.merchant_integrations FROM PUBLIC, anon, authenticated;

CREATE TABLE IF NOT EXISTS public.odoo_sync_runs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    integration_id uuid NOT NULL REFERENCES public.merchant_integrations(id) ON DELETE CASCADE,
    trigger text NOT NULL CHECK (trigger IN ('schedule', 'manual')),
    started_at timestamptz NOT NULL DEFAULT now(),
    finished_at timestamptz,
    ok boolean,
    stocked integer NOT NULL DEFAULT 0,
    used_in_odoo integer NOT NULL DEFAULT 0,
    sent_to_odoo integer NOT NULL DEFAULT 0,
    removed integer NOT NULL DEFAULT 0,
    error text CHECK (length(error) <= 500)
);
CREATE INDEX IF NOT EXISTS idx_odoo_sync_runs_integration ON public.odoo_sync_runs (integration_id, started_at DESC);
ALTER TABLE public.odoo_sync_runs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.odoo_sync_runs FROM PUBLIC, anon, authenticated;

ALTER TABLE public.merchant_coupons
    ADD COLUMN IF NOT EXISTS odoo_integration_id uuid
        REFERENCES public.merchant_integrations(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_merchant_coupons_odoo_integration
    ON public.merchant_coupons (odoo_integration_id) WHERE odoo_integration_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_code_inventory_odoo_ref
    ON public.code_inventory (business_id, external_ref) WHERE source = 'odoo';

-- ── 1. Helpers ───────────────────────────────────────────────────────────────
-- Only the owner (or a platform admin) manages the Odoo connection.
CREATE OR REPLACE FUNCTION public._can_manage_odoo(p_business_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
    SELECT (SELECT auth.uid()) IS NOT NULL
       AND (EXISTS (SELECT 1 FROM public.businesses b
                    WHERE b.id = p_business_id AND b.claimed_by = (SELECT auth.uid()))
            OR public.is_platform_admin());
$function$;
REVOKE ALL ON FUNCTION public._can_manage_odoo(uuid) FROM PUBLIC, anon, authenticated;

-- Turns what the owner typed into https://host[:port], or NULL if it is not a
-- public https address (no user info, no path, no IP literal, no local names).
CREATE OR REPLACE FUNCTION public._normalize_odoo_url(p_url text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path TO 'public'
AS $function$
DECLARE
    v text := lower(btrim(COALESCE(p_url, '')));
    v_host text;
    v_port text;
BEGIN
    IF v = '' THEN RETURN NULL; END IF;
    IF v !~ '^[a-z][a-z0-9+.-]*://' THEN
        v := 'https://' || v;
    END IF;
    IF v !~ '^https://' THEN RETURN NULL; END IF;
    v := substr(v, 9);
    v := split_part(split_part(split_part(v, '/', 1), '?', 1), '#', 1);
    IF v = '' OR position('@' IN v) > 0 THEN RETURN NULL; END IF;
    v_host := split_part(v, ':', 1);
    v_port := NULLIF(split_part(v, ':', 2), '');
    IF v_port IS NOT NULL AND (v_port !~ '^[0-9]{1,5}$' OR v_port::int NOT BETWEEN 1 AND 65535) THEN
        RETURN NULL;
    END IF;
    IF v_host !~ '^[a-z0-9]([a-z0-9.-]{0,251}[a-z0-9])?$'
       OR position('.' IN v_host) = 0
       OR v_host ~ '^[0-9.]+$'
       OR v_host ~ '(^|\.)(localhost|local|internal|localdomain|lan|home|corp)$'
       OR v_host ~ '\.\.' THEN
        RETURN NULL;
    END IF;
    RETURN 'https://' || v_host || COALESCE(':' || NULLIF(v_port, '443'), '');
END;
$function$;
REVOKE ALL ON FUNCTION public._normalize_odoo_url(text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public._odoo_has_open_campaign(p_integration_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
    SELECT EXISTS (
        SELECT 1 FROM public.merchant_coupons mc
        WHERE mc.odoo_integration_id = p_integration_id
          AND mc.archived_at IS NULL
          AND (mc.expiry_date IS NULL OR mc.expiry_date > now())
    );
$function$;
REVOKE ALL ON FUNCTION public._odoo_has_open_campaign(uuid) FROM PUBLIC, anon, authenticated;

-- ── 2. Owner functions ───────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.save_odoo_connection(
    p_business_id uuid,
    p_base_url text,
    p_db_name text,
    p_login text,
    p_api_key text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_url text := public._normalize_odoo_url(p_base_url);
    v_db text := btrim(COALESCE(p_db_name, ''));
    v_login text := btrim(COALESCE(p_login, ''));
    v_key text := btrim(COALESCE(p_api_key, ''));
    v_row public.merchant_integrations%ROWTYPE;
    v_changed boolean;
BEGIN
    IF NOT public._can_manage_odoo(p_business_id) THEN
        RETURN jsonb_build_object('success', false, 'error', 'Only the business owner can connect Odoo.');
    END IF;
    IF public._business_plan_tier(p_business_id) <> 'Enterprise' AND NOT public.is_platform_admin() THEN
        RETURN jsonb_build_object('success', false, 'error', 'Connecting Odoo needs the Enterprise plan.');
    END IF;
    IF v_url IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Enter your Odoo address, starting with https://');
    END IF;
    IF v_db = '' OR length(v_db) > 128 OR v_login = '' OR length(v_login) > 254 THEN
        RETURN jsonb_build_object('success', false, 'error', 'Enter the database name and the login.');
    END IF;
    IF length(v_key) > 256 THEN
        RETURN jsonb_build_object('success', false, 'error', 'That API key is too long.');
    END IF;

    SELECT * INTO v_row FROM public.merchant_integrations
    WHERE business_id = p_business_id AND provider = 'odoo'
    FOR UPDATE;

    IF NOT FOUND THEN
        IF v_key = '' THEN
            RETURN jsonb_build_object('success', false, 'error', 'Enter the API key from your Odoo user.');
        END IF;
        INSERT INTO public.merchant_integrations (business_id, provider, base_url, db_name, login, created_by)
        VALUES (p_business_id, 'odoo', v_url, v_db, v_login, (SELECT auth.uid()))
        RETURNING * INTO v_row;
        v_row.api_key_secret_id := vault.create_secret(v_key, 'odoo_api_key_' || v_row.id::text,
                                                       'Odoo API key for one Tagdeer business');
        UPDATE public.merchant_integrations SET api_key_secret_id = v_row.api_key_secret_id WHERE id = v_row.id;
    ELSE
        v_changed := v_row.base_url IS DISTINCT FROM v_url OR v_row.db_name IS DISTINCT FROM v_db;
        IF v_changed AND public._odoo_has_open_campaign(v_row.id) THEN
            RETURN jsonb_build_object('success', false, 'error',
                'A campaign still takes codes from this Odoo database. End or archive it before you change the address or database.');
        END IF;
        IF v_key <> '' THEN
            IF v_row.api_key_secret_id IS NOT NULL
               AND EXISTS (SELECT 1 FROM vault.secrets s WHERE s.id = v_row.api_key_secret_id) THEN
                PERFORM vault.update_secret(v_row.api_key_secret_id, v_key);
            ELSE
                DELETE FROM vault.secrets WHERE name = 'odoo_api_key_' || v_row.id::text;
                v_row.api_key_secret_id := vault.create_secret(v_key, 'odoo_api_key_' || v_row.id::text,
                                                               'Odoo API key for one Tagdeer business');
            END IF;
        ELSIF v_row.api_key_secret_id IS NULL THEN
            RETURN jsonb_build_object('success', false, 'error', 'Enter the API key from your Odoo user.');
        END IF;
        UPDATE public.merchant_integrations
        SET base_url = v_url,
            db_name = v_db,
            login = v_login,
            api_key_secret_id = v_row.api_key_secret_id,
            -- Another database means another program list.
            odoo_program_id = CASE WHEN v_changed THEN NULL ELSE odoo_program_id END,
            odoo_program_name = CASE WHEN v_changed THEN NULL ELSE odoo_program_name END,
            status = 'not_tested',
            last_error = NULL,
            updated_at = now()
        WHERE id = v_row.id;
    END IF;

    RETURN jsonb_build_object('success', true, 'integration_id', v_row.id, 'base_url', v_url);
END;
$function$;
REVOKE ALL ON FUNCTION public.save_odoo_connection(uuid, text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_odoo_connection(uuid, text, text, text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.set_odoo_program(p_business_id uuid, p_program_id integer, p_program_name text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
    IF NOT public._can_manage_odoo(p_business_id) THEN
        RETURN jsonb_build_object('success', false, 'error', 'Only the business owner can change the Odoo connection.');
    END IF;
    IF p_program_id IS NULL OR p_program_id <= 0 THEN
        RETURN jsonb_build_object('success', false, 'error', 'Pick an Odoo coupon program.');
    END IF;
    IF EXISTS (
        SELECT 1 FROM public.merchant_integrations mi
        WHERE mi.business_id = p_business_id AND mi.provider = 'odoo'
          AND mi.odoo_program_id IS DISTINCT FROM p_program_id
          AND public._odoo_has_open_campaign(mi.id)
    ) THEN
        RETURN jsonb_build_object('success', false, 'error',
            'A campaign still takes codes from the current Odoo program. End or archive it before you switch programs.');
    END IF;
    UPDATE public.merchant_integrations
    SET odoo_program_id = p_program_id,
        odoo_program_name = left(btrim(COALESCE(p_program_name, '')), 200),
        updated_at = now()
    WHERE business_id = p_business_id AND provider = 'odoo';
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Connect Odoo first.');
    END IF;
    RETURN jsonb_build_object('success', true);
END;
$function$;
REVOKE ALL ON FUNCTION public.set_odoo_program(uuid, integer, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_odoo_program(uuid, integer, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.odoo_connection_status(p_business_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_row public.merchant_integrations%ROWTYPE;
    v_campaign jsonb;
    v_runs jsonb;
BEGIN
    IF NOT public._can_manage_odoo(p_business_id) THEN
        RETURN jsonb_build_object('success', false, 'error', 'Not allowed');
    END IF;

    SELECT * INTO v_row FROM public.merchant_integrations
    WHERE business_id = p_business_id AND provider = 'odoo';
    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'success', true,
            'connected', false,
            'plan_ok', public._business_plan_tier(p_business_id) = 'Enterprise' OR public.is_platform_admin()
        );
    END IF;

    SELECT jsonb_build_object('id', mc.id, 'title', mc.title, 'status', mc.status)
    INTO v_campaign
    FROM public.merchant_coupons mc
    WHERE mc.odoo_integration_id = v_row.id AND mc.archived_at IS NULL
    ORDER BY mc.created_at DESC
    LIMIT 1;

    SELECT COALESCE(jsonb_agg(r ORDER BY r.started_at DESC), '[]'::jsonb) INTO v_runs
    FROM (
        SELECT started_at, finished_at, trigger, ok, stocked, used_in_odoo, sent_to_odoo, removed, error
        FROM public.odoo_sync_runs
        WHERE integration_id = v_row.id
        ORDER BY started_at DESC
        LIMIT 5
    ) r;

    RETURN jsonb_build_object(
        'success', true,
        'connected', true,
        'plan_ok', public._business_plan_tier(p_business_id) = 'Enterprise' OR public.is_platform_admin(),
        'integration_id', v_row.id,
        'base_url', v_row.base_url,
        'db_name', v_row.db_name,
        'login', v_row.login,
        'has_key', v_row.api_key_secret_id IS NOT NULL,
        'program_id', v_row.odoo_program_id,
        'program_name', v_row.odoo_program_name,
        'enabled', v_row.enabled,
        'status', v_row.status,
        'last_error', v_row.last_error,
        'last_sync_at', v_row.last_sync_at,
        'campaign', v_campaign,
        'runs', v_runs
    );
END;
$function$;
REVOKE ALL ON FUNCTION public.odoo_connection_status(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.odoo_connection_status(uuid) TO authenticated;

-- Removes the connection and its key. A linked campaign keeps the codes it has
-- and becomes an ordinary imported-codes campaign.
CREATE OR REPLACE FUNCTION public.disconnect_odoo(p_business_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_row public.merchant_integrations%ROWTYPE;
BEGIN
    IF NOT public._can_manage_odoo(p_business_id) THEN
        RETURN jsonb_build_object('success', false, 'error', 'Only the business owner can disconnect Odoo.');
    END IF;
    DELETE FROM public.merchant_integrations
    WHERE business_id = p_business_id AND provider = 'odoo'
    RETURNING * INTO v_row;
    IF FOUND AND v_row.api_key_secret_id IS NOT NULL THEN
        DELETE FROM vault.secrets WHERE id = v_row.api_key_secret_id;
    END IF;
    RETURN jsonb_build_object('success', true, 'removed', FOUND);
END;
$function$;
REVOKE ALL ON FUNCTION public.disconnect_odoo(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.disconnect_odoo(uuid) TO authenticated;

-- ── 3. A campaign linked to Odoo ─────────────────────────────────────────────
-- Checks the link before the stock trigger runs (triggers fire by name).
CREATE OR REPLACE FUNCTION public.check_odoo_campaign_link()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_int public.merchant_integrations%ROWTYPE;
BEGIN
    IF NEW.odoo_integration_id IS NULL THEN
        RETURN NEW;
    END IF;
    IF TG_OP = 'UPDATE' AND NEW.odoo_integration_id IS NOT DISTINCT FROM OLD.odoo_integration_id THEN
        RETURN NEW;
    END IF;

    SELECT * INTO v_int FROM public.merchant_integrations WHERE id = NEW.odoo_integration_id;
    IF NOT FOUND OR v_int.business_id <> NEW.business_id THEN
        RAISE EXCEPTION 'This Odoo connection belongs to another business.' USING ERRCODE = 'P0001';
    END IF;
    IF NEW.source <> 'merchant_import' OR COALESCE(NEW.mechanic, 'coupon') = 'stamp_card' THEN
        RAISE EXCEPTION 'Only an imported-codes coupon campaign can take codes from Odoo.' USING ERRCODE = 'P0001';
    END IF;
    IF v_int.odoo_program_id IS NULL THEN
        RAISE EXCEPTION 'Pick an Odoo coupon program first.' USING ERRCODE = 'P0001';
    END IF;
    IF COALESCE(auth.role(), '') <> 'service_role'
       AND public._business_plan_tier(NEW.business_id) <> 'Enterprise'
       AND NOT public.is_platform_admin() THEN
        RAISE EXCEPTION 'Codes from Odoo need the Enterprise plan.' USING ERRCODE = 'P0001';
    END IF;
    IF EXISTS (
        SELECT 1 FROM public.merchant_coupons mc
        WHERE mc.odoo_integration_id = NEW.odoo_integration_id
          AND mc.id <> NEW.id
          AND mc.archived_at IS NULL
          AND (mc.expiry_date IS NULL OR mc.expiry_date > now())
    ) THEN
        RAISE EXCEPTION 'Another campaign already takes codes from your Odoo program. End or archive it first.'
            USING ERRCODE = 'P0001';
    END IF;
    RETURN NEW;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.check_odoo_campaign_link() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_check_odoo_campaign_link ON public.merchant_coupons;
CREATE TRIGGER trg_check_odoo_campaign_link
    BEFORE INSERT OR UPDATE OF odoo_integration_id ON public.merchant_coupons
    FOR EACH ROW
    EXECUTE FUNCTION public.check_odoo_campaign_link();

-- Same as P5, except that a campaign linked to Odoo may start with no codes.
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

    -- P6: a campaign linked to Odoo may start empty; its first sync fills it.
    IF TG_OP = 'INSERT' AND v_available = 0 AND NEW.odoo_integration_id IS NULL THEN
        RAISE EXCEPTION 'None of these codes can be used. They are empty, too long, repeated, or already in Tagdeer.'
            USING ERRCODE = 'P0001';
    END IF;

    v_old_remaining := CASE WHEN TG_OP = 'UPDATE' THEN COALESCE(OLD.remaining_quantity, 0) END;
    NEW.remaining_quantity := v_available;
    -- An Odoo campaign waiting for its first sync has no codes yet; the column must stay above 0.
    NEW.initial_quantity := CASE WHEN v_stocked = 0 THEN GREATEST(COALESCE(NEW.initial_quantity, 1), 1) ELSE v_stocked END;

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

-- ── 4. No owner notification for coupons used in Odoo ────────────────────────
-- Same as 20261221000100 plus odoo_pos.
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

    -- P5/P6: codes used at the merchant's own till (an upload, or their Odoo
    -- point of sale) are not news to them.
    IF (NEW.redemption_metadata ->> 'source') IN ('till_upload', 'odoo_pos') THEN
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

-- A coupon used in Odoo is recorded as odoo_pos. Same as 20261221000100 otherwise.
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
            CASE WHEN (v_meta ->> 'scanned_by') IS NOT NULL THEN 'tagdeer_scan'
                 WHEN (v_meta ->> 'source') = 'odoo_pos' THEN 'odoo_pos'
                 ELSE 'manual' END,
            v_scanner,
            CASE WHEN (v_meta ->> 'points_awarded') ~ '^-?[0-9]{1,9}$' THEN (v_meta ->> 'points_awarded')::int ELSE 0 END,
            v_meta,
            COALESCE(NEW.redeemed_at, now())
        )
        ON CONFLICT (entitlement_id) DO NOTHING;

        UPDATE public.code_inventory
        SET status = 'struck', struck_at = COALESCE(NEW.redeemed_at, now()),
            struck_source = CASE WHEN (v_meta ->> 'scanned_by') IS NOT NULL THEN 'tagdeer_scan'
                                 WHEN (v_meta ->> 'source') = 'odoo_pos' THEN 'odoo_pos'
                                 ELSE 'manual' END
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

-- ── 5. The sync (called by the odoo-sync service with the service role) ──────
-- Connection details with the decrypted API key. Service role only.
CREATE OR REPLACE FUNCTION public.odoo_sync_target(p_integration_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_row public.merchant_integrations%ROWTYPE;
    v_key text;
    v_campaign uuid;
BEGIN
    SELECT * INTO v_row FROM public.merchant_integrations WHERE id = p_integration_id;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Unknown connection');
    END IF;
    SELECT ds.decrypted_secret INTO v_key
    FROM vault.decrypted_secrets ds WHERE ds.id = v_row.api_key_secret_id;

    SELECT mc.id INTO v_campaign
    FROM public.merchant_coupons mc
    WHERE mc.odoo_integration_id = v_row.id AND mc.archived_at IS NULL
      AND (mc.expiry_date IS NULL OR mc.expiry_date > now())
    ORDER BY mc.created_at DESC
    LIMIT 1;

    RETURN jsonb_build_object(
        'success', true,
        'integration_id', v_row.id,
        'business_id', v_row.business_id,
        'base_url', v_row.base_url,
        'db_name', v_row.db_name,
        'login', v_row.login,
        'api_key', v_key,
        'program_id', v_row.odoo_program_id,
        'enabled', v_row.enabled,
        'campaign_id', v_campaign,
        'last_sync_at', v_row.last_sync_at
    );
END;
$function$;
REVOKE ALL ON FUNCTION public.odoo_sync_target(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.odoo_sync_target(uuid) TO service_role;

-- Connections the 15-minute job should sync now.
CREATE OR REPLACE FUNCTION public.odoo_due_integrations(p_limit integer DEFAULT 20)
RETURNS SETOF uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
    SELECT mi.id
    FROM public.merchant_integrations mi
    WHERE mi.provider = 'odoo'
      AND mi.enabled
      AND mi.odoo_program_id IS NOT NULL
      AND mi.api_key_secret_id IS NOT NULL
      AND (mi.last_sync_at IS NULL OR mi.last_sync_at < now() - interval '10 minutes')
      -- The schedule stops if the plan lapses; nothing is deleted.
      AND public._business_plan_tier(mi.business_id) = 'Enterprise'
      AND EXISTS (
          SELECT 1 FROM public.merchant_coupons mc
          WHERE mc.odoo_integration_id = mi.id AND mc.archived_at IS NULL
            AND (mc.expiry_date IS NULL OR mc.expiry_date > now())
      )
    ORDER BY mi.last_sync_at NULLS FIRST
    LIMIT LEAST(GREATEST(COALESCE(p_limit, 20), 1), 100);
$function$;
REVOKE ALL ON FUNCTION public.odoo_due_integrations(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.odoo_due_integrations(integer) TO service_role;

-- Takes every coupon of the chosen Odoo program as
-- [{"id": <loyalty.card id>, "code": "...", "points": n, "expired": bool, "free": bool}]
-- where free means no customer is set on it in Odoo (who it is never comes here),
-- and brings Tagdeer in line. Returns the Odoo card ids that Tagdeer used and
-- Odoo still shows as unused (push_refs), for the service to mark used in Odoo.
CREATE OR REPLACE FUNCTION public.odoo_apply_cards(p_integration_id uuid, p_cards jsonb, p_trigger text DEFAULT 'schedule')
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_int public.merchant_integrations%ROWTYPE;
    v_campaign uuid;
    v_run uuid;
    v_stocked int := 0;
    v_used int := 0;
    v_removed int := 0;
    v_push jsonb;
    v_row RECORD;
BEGIN
    SELECT * INTO v_int FROM public.merchant_integrations WHERE id = p_integration_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Unknown connection');
    END IF;
    IF jsonb_typeof(p_cards) IS DISTINCT FROM 'array' THEN
        RETURN jsonb_build_object('success', false, 'error', 'Cards must be a list');
    END IF;
    IF jsonb_array_length(p_cards) > 20000 THEN
        RETURN jsonb_build_object('success', false, 'error', 'More than 20,000 coupons in one program');
    END IF;

    SELECT mc.id INTO v_campaign
    FROM public.merchant_coupons mc
    WHERE mc.odoo_integration_id = v_int.id AND mc.archived_at IS NULL
      AND (mc.expiry_date IS NULL OR mc.expiry_date > now())
    ORDER BY mc.created_at DESC
    LIMIT 1;

    CREATE TEMP TABLE IF NOT EXISTS pg_temp.odoo_cards (
        ref text PRIMARY KEY, code text, points numeric, expired boolean, free boolean
    ) ON COMMIT DROP;
    TRUNCATE pg_temp.odoo_cards;
    INSERT INTO pg_temp.odoo_cards (ref, code, points, expired, free)
    SELECT DISTINCT ON (c.id) c.id::text, btrim(COALESCE(c.code, '')), COALESCE(c.points, 0),
           COALESCE(c.expired, false), COALESCE(c.free, false)
    FROM jsonb_to_recordset(p_cards) AS c(id bigint, code text, points numeric, expired boolean, free boolean)
    WHERE c.id IS NOT NULL AND c.id > 0
    ORDER BY c.id;

    -- 1. Used in Odoo: the coupon's points are gone.
    FOR v_row IN
        SELECT ci.id, ci.status, ci.entitlement_id, uc.status AS coupon_status
        FROM public.code_inventory ci
        JOIN pg_temp.odoo_cards oc ON oc.ref = ci.external_ref
        LEFT JOIN public.user_coupons uc ON uc.id = ci.entitlement_id
        WHERE ci.business_id = v_int.business_id
          AND ci.source = 'odoo'
          AND oc.points <= 0
          AND ci.status IN ('available', 'issued')
        FOR UPDATE OF ci
    LOOP
        IF v_row.status = 'issued' AND v_row.coupon_status = 'ACTIVE' THEN
            -- The status trigger records the redemption and strikes the code.
            UPDATE public.user_coupons
            SET status = 'REDEEMED',
                redeemed_at = now(),
                redemption_metadata = jsonb_build_object('source', 'odoo_pos')
            WHERE id = v_row.entitlement_id;
        END IF;
        UPDATE public.code_inventory
        SET status = 'struck', struck_at = COALESCE(struck_at, now()), struck_source = 'odoo_pos'
        WHERE id = v_row.id;
        v_used := v_used + 1;
    END LOOP;

    -- 2. No longer free in Odoo (expired, given to a customer there, or gone):
    --    take it out of stock. Codes customers already hold are left alone.
    IF v_campaign IS NOT NULL THEN
        WITH gone AS (
            UPDATE public.code_inventory ci
            SET status = 'void'
            WHERE ci.program_id = v_campaign
              AND ci.source = 'odoo'
              AND ci.status = 'available'
              AND NOT EXISTS (
                  SELECT 1 FROM pg_temp.odoo_cards oc
                  WHERE oc.ref = ci.external_ref AND oc.points > 0 AND NOT oc.expired AND oc.free
              )
            RETURNING 1
        )
        SELECT count(*) INTO v_removed FROM gone;

        -- 3. New unused coupons come into stock, oldest first.
        WITH fresh AS (
            INSERT INTO public.code_inventory (program_id, business_id, code, source, external_ref)
            SELECT v_campaign, v_int.business_id, x.code, 'odoo', x.ref
            FROM (
                SELECT DISTINCT ON (oc.code) oc.code, oc.ref
                FROM pg_temp.odoo_cards oc
                WHERE oc.points > 0 AND NOT oc.expired AND oc.free
                  AND NOT EXISTS (
                      SELECT 1 FROM public.code_inventory ci
                      WHERE ci.business_id = v_int.business_id AND ci.source = 'odoo'
                        AND ci.external_ref = oc.ref
                  )
                  AND public._import_code_problem(v_int.business_id, oc.code) IS NULL
                ORDER BY oc.code, oc.ref::bigint
            ) x
            ORDER BY x.ref::bigint
            ON CONFLICT (program_id, code) DO NOTHING
            RETURNING 1
        )
        SELECT count(*) INTO v_stocked FROM fresh;
    END IF;

    -- 4. Used through Tagdeer, still unused in Odoo: the service marks these used there.
    SELECT COALESCE(jsonb_agg(x.ref::bigint), '[]'::jsonb) INTO v_push
    FROM (
        SELECT ci.external_ref AS ref
        FROM public.code_inventory ci
        JOIN pg_temp.odoo_cards oc ON oc.ref = ci.external_ref
        WHERE ci.business_id = v_int.business_id
          AND ci.source = 'odoo'
          AND ci.status = 'struck'
          AND ci.struck_source IS DISTINCT FROM 'odoo_pos'
          AND oc.points > 0
        ORDER BY ci.struck_at NULLS LAST
        LIMIT 1000
    ) x;

    -- 5. Recount the linked campaigns; a paused one starts again if it has codes.
    UPDATE public.merchant_coupons SET updated_at = now()
    WHERE odoo_integration_id = v_int.id AND archived_at IS NULL;
    IF v_campaign IS NOT NULL THEN
        PERFORM public._try_resume_import_program(v_campaign);
    END IF;

    INSERT INTO public.odoo_sync_runs (integration_id, trigger, stocked, used_in_odoo, removed)
    VALUES (v_int.id, CASE WHEN p_trigger = 'manual' THEN 'manual' ELSE 'schedule' END, v_stocked, v_used, v_removed)
    RETURNING id INTO v_run;

    UPDATE public.merchant_integrations
    SET status = 'ok', last_error = NULL, last_sync_at = now(), updated_at = now()
    WHERE id = v_int.id;

    DELETE FROM public.odoo_sync_runs r
    WHERE r.integration_id = v_int.id
      AND r.id NOT IN (SELECT r2.id FROM public.odoo_sync_runs r2
                       WHERE r2.integration_id = v_int.id
                       ORDER BY r2.started_at DESC LIMIT 50);

    RETURN jsonb_build_object(
        'success', true,
        'run_id', v_run,
        'campaign_id', v_campaign,
        'stocked', v_stocked,
        'used_in_odoo', v_used,
        'removed', v_removed,
        'push_refs', v_push
    );
END;
$function$;
REVOKE ALL ON FUNCTION public.odoo_apply_cards(uuid, jsonb, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.odoo_apply_cards(uuid, jsonb, text) TO service_role;

-- After the service has marked codes used in Odoo (or failed to).
CREATE OR REPLACE FUNCTION public.odoo_finish_run(p_run_id uuid, p_sent integer, p_error text DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_integration uuid;
BEGIN
    UPDATE public.odoo_sync_runs
    SET finished_at = now(),
        sent_to_odoo = GREATEST(COALESCE(p_sent, 0), 0),
        ok = p_error IS NULL,
        error = left(p_error, 500)
    WHERE id = p_run_id
    RETURNING integration_id INTO v_integration;

    IF v_integration IS NOT NULL AND p_error IS NOT NULL THEN
        UPDATE public.merchant_integrations
        SET status = 'error', last_error = left(p_error, 500), updated_at = now()
        WHERE id = v_integration;
    END IF;
END;
$function$;
REVOKE ALL ON FUNCTION public.odoo_finish_run(uuid, integer, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.odoo_finish_run(uuid, integer, text) TO service_role;

-- A test, or a sync that failed before anything changed in Tagdeer.
CREATE OR REPLACE FUNCTION public.odoo_record_check(
    p_integration_id uuid,
    p_ok boolean,
    p_error text DEFAULT NULL,
    p_trigger text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
    UPDATE public.merchant_integrations
    SET status = CASE WHEN p_ok THEN 'ok' ELSE 'error' END,
        last_error = CASE WHEN p_ok THEN NULL ELSE left(COALESCE(p_error, 'Odoo did not answer'), 500) END,
        -- A failed sync waits for the next round like a good one.
        last_sync_at = CASE WHEN p_trigger IS NOT NULL THEN now() ELSE last_sync_at END,
        updated_at = now()
    WHERE id = p_integration_id;

    IF p_trigger IS NOT NULL AND NOT p_ok THEN
        INSERT INTO public.odoo_sync_runs (integration_id, trigger, finished_at, ok, error)
        VALUES (p_integration_id, CASE WHEN p_trigger = 'manual' THEN 'manual' ELSE 'schedule' END,
                now(), false, left(COALESCE(p_error, 'Odoo did not answer'), 500));
    END IF;
END;
$function$;
REVOKE ALL ON FUNCTION public.odoo_record_check(uuid, boolean, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.odoo_record_check(uuid, boolean, text, text) TO service_role;

-- ── 6. Every 15 minutes ──────────────────────────────────────────────────────
-- Calls the odoo-sync service when a connection is due. Needs the Vault
-- secrets project_url (already set for push) and odoo_sync_secret (the same
-- value as the service's ODOO_SYNC_SECRET); without them it does nothing.
CREATE OR REPLACE FUNCTION public.odoo_sync_kick()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_url text;
    v_secret text;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM public.odoo_due_integrations(1)) THEN
        RETURN;
    END IF;
    IF to_regclass('vault.decrypted_secrets') IS NULL
       OR NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_net') THEN
        RETURN;
    END IF;
    SELECT decrypted_secret INTO v_url FROM vault.decrypted_secrets WHERE name = 'project_url' LIMIT 1;
    SELECT decrypted_secret INTO v_secret FROM vault.decrypted_secrets WHERE name = 'odoo_sync_secret' LIMIT 1;
    IF NULLIF(btrim(COALESCE(v_url, '')), '') IS NULL OR NULLIF(btrim(COALESCE(v_secret, '')), '') IS NULL THEN
        RETURN;
    END IF;
    PERFORM net.http_post(
        url     := rtrim(v_url, '/') || '/functions/v1/odoo-sync',
        headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_secret),
        body    := jsonb_build_object('mode', 'schedule'),
        timeout_milliseconds := 120000
    );
EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'odoo_sync_kick failed: %', SQLERRM;
END;
$function$;
REVOKE ALL ON FUNCTION public.odoo_sync_kick() FROM PUBLIC, anon, authenticated;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
        RAISE NOTICE 'pg_cron is not installed; odoo_sync_kick is not scheduled';
        RETURN;
    END IF;
    BEGIN PERFORM cron.unschedule('odoo_sync'); EXCEPTION WHEN others THEN NULL; END;
    PERFORM cron.schedule('odoo_sync', '*/15 * * * *', 'SELECT public.odoo_sync_kick()');
EXCEPTION WHEN others THEN
    RAISE NOTICE 'Scheduling odoo_sync failed: %', SQLERRM;
END $$;

COMMIT;
