-- F2: public promotion codes.
--
-- Owner asked 2026-12-16: one code with many uses that the business can share
-- openly, with an end date and details of use, shown as a "promotion running"
-- mark on Discover and as a swipe list of promotion cards on the business
-- page; members sign up to see the code; Tagdeer still prefers the Gader Pass
-- scan. Then "Construct the whole thing".
--
-- A public promotion is an ordinary walk-in promotion (mechanic 'promotion',
-- distribution 'VIP_SCAN') that also has a written code:
--   * members scan their Gader Pass and staff apply it from the counter list,
--     as before (per-person limit, tier, hours all checked, member credited);
--   * or the customer says the code and staff type it into the scanner's
--     "Promotion code" box (use_promotion_code). That use is anonymous: it
--     counts against the same cap, but no member is credited.
--
-- The code lives in its own table, never in merchant_coupons: anyone can read
-- active rows of merchant_coupons ("Public can view active coupons"), so a code
-- there would reach visitors who haven't signed up.
--
-- No Gader is paid for a promotion, by code or by pass (D-06).
--
-- Idempotent: safe to run twice.

-- ── 1. Tables ───────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.promotion_codes (
    program_id        uuid PRIMARY KEY REFERENCES public.merchant_coupons(id) ON DELETE CASCADE,
    business_id       uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    code              text NOT NULL CHECK (code ~ '^[A-Z0-9-]{4,20}$'),
    low_alert_sent_at timestamptz,
    created_by        uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at        timestamptz NOT NULL DEFAULT now(),
    updated_at        timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_promotion_codes_business_code
    ON public.promotion_codes (business_id, code);

CREATE TABLE IF NOT EXISTS public.promotion_code_uses (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    program_id  uuid NOT NULL REFERENCES public.merchant_coupons(id) ON DELETE CASCADE,
    business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    staff_id    uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    used_at     timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_promotion_code_uses_program
    ON public.promotion_code_uses (program_id, used_at DESC);

-- Read and written only through the functions below.
ALTER TABLE public.promotion_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.promotion_code_uses ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.promotion_codes FROM anon, authenticated;
REVOKE ALL ON public.promotion_code_uses FROM anon, authenticated;

-- ── 2. Helpers ──────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public._normalize_promotion_code(p_code text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $function$
    SELECT NULLIF(upper(regexp_replace(COALESCE(p_code, ''), '\s', '', 'g')), '');
$function$;

-- A promotion that a member could use right now, by pass or by code.
CREATE OR REPLACE FUNCTION public._promotion_live(p_status text, p_expiry timestamptz, p_remaining integer)
RETURNS boolean
LANGUAGE sql
STABLE
AS $function$
    SELECT p_status = 'active'
       AND (p_expiry IS NULL OR p_expiry > now())
       AND COALESCE(p_remaining, 0) > 0;
$function$;

-- ── 3. Merchant: set or clear the code ──────────────────────────────────────
CREATE OR REPLACE FUNCTION public.set_promotion_code(p_program_id uuid, p_code text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_caller uuid := auth.uid();
    v_prog   RECORD;
    v_code   text := public._normalize_promotion_code(p_code);
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Authentication required');
    END IF;

    SELECT id, business_id, mechanic, distribution_rule, status, rules, expiry_date, target_tier
      INTO v_prog
      FROM public.merchant_coupons
     WHERE id = p_program_id;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Program not found');
    END IF;
    IF NOT public.is_business_team_member(v_caller, v_prog.business_id) THEN
        RETURN jsonb_build_object('success', false, 'error', 'Only staff of this business can change its promotion code.');
    END IF;

    -- No code: the promotion goes back to Gader Pass only.
    IF v_code IS NULL THEN
        DELETE FROM public.promotion_codes WHERE program_id = p_program_id;
        RETURN jsonb_build_object('success', true, 'code', NULL);
    END IF;

    IF v_prog.mechanic <> 'promotion' OR v_prog.distribution_rule <> 'VIP_SCAN' THEN
        RETURN jsonb_build_object('success', false, 'error_code', 'not_promotion',
            'error', 'Only walk-in promotions can have a public code.');
    END IF;
    IF v_prog.status = 'archived' THEN
        RETURN jsonb_build_object('success', false, 'error', 'This program is archived.');
    END IF;
    IF v_prog.expiry_date IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error_code', 'needs_end_date',
            'error', 'A public promotion needs an end date.');
    END IF;
    -- A code can't tell a first visit from a return visit.
    IF COALESCE((v_prog.rules ->> 'first_visit_only')::boolean, false) THEN
        RETURN jsonb_build_object('success', false, 'error_code', 'welcome_offer',
            'error', 'Welcome offers work with the Gader Pass only, so they can''t have a public code.');
    END IF;
    -- A code can't tell a Gold member from anyone else.
    IF COALESCE(v_prog.target_tier, 'ALL') <> 'ALL' THEN
        RETURN jsonb_build_object('success', false, 'error_code', 'tier_only',
            'error', 'Promotions for one member level work with the Gader Pass only, so they can''t have a public code.');
    END IF;
    IF v_code !~ '^[A-Z0-9-]{4,20}$' THEN
        RETURN jsonb_build_object('success', false, 'error_code', 'bad_code',
            'error', 'Use 4 to 20 letters (A-Z), numbers or dashes.');
    END IF;
    IF v_code LIKE 'TAG-%' THEN
        RETURN jsonb_build_object('success', false, 'error_code', 'bad_code',
            'error', 'Codes starting with TAG- are kept for Tagdeer coupons.');
    END IF;
    IF EXISTS (SELECT 1 FROM public.promotion_codes
                WHERE business_id = v_prog.business_id AND code = v_code AND program_id <> p_program_id) THEN
        RETURN jsonb_build_object('success', false, 'error_code', 'code_taken',
            'error', 'Another promotion of yours already uses this code.');
    END IF;

    INSERT INTO public.promotion_codes (program_id, business_id, code, created_by)
    VALUES (p_program_id, v_prog.business_id, v_code, v_caller)
    ON CONFLICT (program_id) DO UPDATE
        SET code = EXCLUDED.code, updated_at = now();

    RETURN jsonb_build_object('success', true, 'code', v_code);
END;
$function$;

-- ── 4. Business page: the promotion cards ───────────────────────────────────
-- Anyone sees the offer, its end date and how much it has been used; only
-- signed-in members get the code.
CREATE OR REPLACE FUNCTION public.get_business_promotions(p_business_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'program_id', mc.id,
        'title', mc.title,
        'offer_type', mc.offer_type,
        'discount_value', mc.discount_value,
        'item_name', mc.item_name,
        'ends_at', mc.expiry_date,
        'target_tier', mc.target_tier,
        'per_person_limit', COALESCE((mc.rules ->> 'per_person_limit')::int, 1),
        'hours', mc.rules -> 'hours',
        'uses', GREATEST(0, COALESCE(mc.initial_quantity, 0) - COALESCE(mc.remaining_quantity, 0)),
        'uses_left', COALESCE(mc.remaining_quantity, 0),
        'code', CASE WHEN auth.uid() IS NOT NULL THEN pc.code END,
        'code_hidden', auth.uid() IS NULL
    ) ORDER BY mc.expiry_date, mc.created_at), '[]'::jsonb)
    FROM public.merchant_coupons mc
    JOIN public.promotion_codes pc ON pc.program_id = mc.id
    WHERE mc.business_id = p_business_id
      AND public._promotion_live(mc.status, mc.expiry_date, mc.remaining_quantity);
$function$;

-- Discover: which businesses have a public promotion running.
CREATE OR REPLACE FUNCTION public.businesses_with_public_promotions()
RETURNS SETOF uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
    SELECT DISTINCT mc.business_id
    FROM public.merchant_coupons mc
    JOIN public.promotion_codes pc ON pc.program_id = mc.id
    WHERE public._promotion_live(mc.status, mc.expiry_date, mc.remaining_quantity);
$function$;

-- Merchant studio: codes and how often each was typed in at the till.
CREATE OR REPLACE FUNCTION public.promotion_codes_for_business(p_business_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
    IF auth.uid() IS NULL OR NOT public.is_business_team_member(auth.uid(), p_business_id) THEN
        RETURN '[]'::jsonb;
    END IF;
    RETURN (
        SELECT COALESCE(jsonb_agg(jsonb_build_object(
            'program_id', pc.program_id,
            'code', pc.code,
            'code_uses', (SELECT count(*) FROM public.promotion_code_uses u WHERE u.program_id = pc.program_id)
        )), '[]'::jsonb)
        FROM public.promotion_codes pc
        WHERE pc.business_id = p_business_id
    );
END;
$function$;

-- ── 5. Cashier: use a code at the till ──────────────────────────────────────
CREATE OR REPLACE FUNCTION public.use_promotion_code(p_business_id uuid, p_code text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_caller   uuid := auth.uid();
    v_code     text := public._normalize_promotion_code(p_code);
    v_prog     RECORD;
    v_left     integer;
    v_owner    uuid;
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Authentication required');
    END IF;
    IF NOT public.is_business_team_member(v_caller, p_business_id) THEN
        RETURN jsonb_build_object('success', false, 'error', 'Only staff of this business can use its promotion codes.');
    END IF;

    SELECT mc.*, pc.low_alert_sent_at
      INTO v_prog
      FROM public.promotion_codes pc
      JOIN public.merchant_coupons mc ON mc.id = pc.program_id
     WHERE pc.business_id = p_business_id
       AND pc.code = v_code
     FOR UPDATE OF mc;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error_code', 'unknown_code',
            'error', 'No promotion of this business has that code.');
    END IF;

    IF v_prog.expiry_date IS NOT NULL AND v_prog.expiry_date <= now() THEN
        UPDATE public.merchant_coupons SET status = 'expired', updated_at = now()
         WHERE id = v_prog.id AND status = 'active';
        RETURN jsonb_build_object('success', false, 'error_code', 'ended', 'error', 'This promotion has ended.');
    END IF;
    IF v_prog.status <> 'active' THEN
        RETURN jsonb_build_object('success', false, 'error_code', 'not_active',
            'error', CASE v_prog.status WHEN 'exhausted' THEN 'This promotion has been used up.'
                                        WHEN 'expired' THEN 'This promotion has ended.'
                                        ELSE 'This promotion is not running.' END);
    END IF;
    IF COALESCE(v_prog.remaining_quantity, 0) <= 0 THEN
        UPDATE public.merchant_coupons SET status = 'exhausted', updated_at = now() WHERE id = v_prog.id;
        RETURN jsonb_build_object('success', false, 'error_code', 'not_active', 'error', 'This promotion has been used up.');
    END IF;
    IF NOT public._offer_hours_open(v_prog.rules) THEN
        RETURN jsonb_build_object('success', false, 'error_code', 'outside_hours',
            'error', format('This promotion only runs from %s:00 to %s:00 (Libya time).',
                lpad(v_prog.rules -> 'hours' ->> 'from', 2, '0'),
                lpad(v_prog.rules -> 'hours' ->> 'to', 2, '0')));
    END IF;

    v_left := v_prog.remaining_quantity - 1;
    UPDATE public.merchant_coupons
       SET remaining_quantity = v_left,
           claimed_count = COALESCE(claimed_count, 0) + 1,
           status = CASE WHEN v_left <= 0 THEN 'exhausted' ELSE status END,
           updated_at = now()
     WHERE id = v_prog.id;

    INSERT INTO public.promotion_code_uses (program_id, business_id, staff_id)
    VALUES (v_prog.id, p_business_id, v_caller);

    -- Heads-up to the owner once, when a fifth or less of the uses is left.
    IF v_prog.low_alert_sent_at IS NULL
       AND v_left > 0
       AND v_left <= GREATEST(1, ceil(COALESCE(v_prog.initial_quantity, 0) * 0.2)::int) THEN
        SELECT claimed_by INTO v_owner FROM public.businesses WHERE id = p_business_id;
        IF v_owner IS NOT NULL THEN
            BEGIN
                INSERT INTO public.notifications (profile_id, type, title, message, metadata)
                VALUES (v_owner, 'codes_low_stock',
                        '⚠️ عرضك قارب على الانتهاء',
                        format('عرض «%s» بقي له %s استخدامات. زِد العدد إذا أردت أن يستمر.', v_prog.title, v_left),
                        jsonb_build_object('campaign_id', v_prog.id, 'business_id', p_business_id,
                                           'kind', 'promotion_uses', 'uses_left', v_left));
            EXCEPTION WHEN OTHERS THEN
                NULL;  -- never fail the till because of the heads-up
            END;
        END IF;
        UPDATE public.promotion_codes SET low_alert_sent_at = now() WHERE program_id = v_prog.id;
    END IF;

    RETURN jsonb_build_object(
        'success', true,
        'program_id', v_prog.id,
        'title', v_prog.title,
        'offer_type', v_prog.offer_type,
        'discount_value', v_prog.discount_value,
        'item_name', v_prog.item_name,
        'uses_left', v_left,
        'ends_at', v_prog.expiry_date
    );
END;
$function$;

-- ── 6. Grants ───────────────────────────────────────────────────────────────
REVOKE ALL ON FUNCTION public._normalize_promotion_code(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._promotion_live(text, timestamptz, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.set_promotion_code(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_promotion_code(uuid, text) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.get_business_promotions(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_business_promotions(uuid) TO anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.businesses_with_public_promotions() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.businesses_with_public_promotions() TO anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.promotion_codes_for_business(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.promotion_codes_for_business(uuid) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.use_promotion_code(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.use_promotion_code(uuid, text) TO authenticated, service_role;
