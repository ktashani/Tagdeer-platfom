-- =============================================================================
-- D3: Optional Draw Image (image_url) for Verified Draws (D-25)
--
-- Adds draws.image_url (nullable), validates safe image URLs / R2 draw_images/
-- keys, updates draw create/read RPCs to accept and return image_url while
-- keeping all existing 14-arg callers working via DEFAULT NULL.
--
-- Idempotent. Rollback: supabase/rollback/20270116000100_draw_image_url_rollback.sql
-- Tests:    supabase/tests/draw_image_url.test.sql
-- =============================================================================

BEGIN;

ALTER TABLE public.draws
    ADD COLUMN IF NOT EXISTS image_url text;

ALTER TABLE public.draws DROP CONSTRAINT IF EXISTS draws_image_url_check;
ALTER TABLE public.draws ADD CONSTRAINT draws_image_url_check
    CHECK (
        image_url IS NULL
        OR (
            char_length(image_url) <= 500
            AND (
                image_url ~ '^https://'
                OR image_url ~ '^/api/storage/view\?key=draw_images/'
                OR image_url ~ '^draw_images/'
            )
        )
    );

-- Helper: sanitize optional image_url input
CREATE OR REPLACE FUNCTION public._draw_sanitize_image_url(p_url text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
DECLARE
    v_clean text := NULLIF(btrim(COALESCE(p_url, '')), '');
BEGIN
    IF v_clean IS NULL THEN
        RETURN NULL;
    END IF;
    IF v_clean ~ '^draw_images/[A-Za-z0-9._-]+$' THEN
        RETURN '/api/storage/view?key=' || v_clean;
    END IF;
    IF char_length(v_clean) > 500 THEN
        RAISE EXCEPTION 'BAD_IMAGE_URL: Image URL is too long' USING ERRCODE = '22023';
    END IF;
    IF v_clean ~ '^https://' OR v_clean ~ '^/api/storage/view\?key=draw_images/' THEN
        RETURN v_clean;
    END IF;
    RAISE EXCEPTION 'BAD_IMAGE_URL: Use an uploaded draw image or an https:// URL' USING ERRCODE = '22023';
END;
$$;
REVOKE ALL ON FUNCTION public._draw_sanitize_image_url(text) FROM PUBLIC, anon, authenticated;

-- Drop old 14-arg signatures before adding optional trailing p_image_url
DROP FUNCTION IF EXISTS public.create_business_draw(
    uuid, text, text, timestamptz, text, text, jsonb, text, integer, integer, integer, text, text, text
);

CREATE OR REPLACE FUNCTION public.create_business_draw(
    p_business_id uuid,
    p_title_ar text,
    p_prize_title_ar text,
    p_ends_at timestamptz,
    p_entry_mode text DEFAULT 'follow_opt_in',
    p_chance_mode text DEFAULT 'equal',
    p_tier_weights jsonb DEFAULT NULL,
    p_min_tier text DEFAULT 'ALL',
    p_winner_count integer DEFAULT 1,
    p_max_entries_per_person integer DEFAULT 1,
    p_claim_deadline_days integer DEFAULT 7,
    p_title_en text DEFAULT NULL,
    p_prize_title_en text DEFAULT NULL,
    p_prize_description text DEFAULT NULL,
    p_image_url text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_uid          uuid := auth.uid();
    v_owner        uuid;
    v_biz_name     text;
    v_limit        int;
    v_active_count int;
    v_weights      jsonb;
    v_max_per      int;
    v_image_url    text;
    v_draw         public.draws%ROWTYPE;
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'NOT_SIGNED_IN: Please sign in first' USING ERRCODE = '42501';
    END IF;

    SELECT claimed_by, name INTO v_owner, v_biz_name
    FROM public.businesses WHERE id = p_business_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'BUSINESS_NOT_FOUND: Business does not exist' USING ERRCODE = 'P0002';
    END IF;
    IF v_owner IS DISTINCT FROM v_uid AND NOT public.is_platform_admin() THEN
        RAISE EXCEPTION 'NOT_OWNER: Only the business owner can create draws' USING ERRCODE = '42501';
    END IF;

    IF NOT public.is_platform_admin() THEN
        v_limit := public._draw_plan_limit(v_owner);
        IF v_limit <= 0 THEN
            RAISE EXCEPTION 'PLAN_REQUIRED: Verified draws require the Pro or Business plan' USING ERRCODE = '42501';
        END IF;
        SELECT count(*) INTO v_active_count
        FROM public.draws d
        JOIN public.businesses b ON b.id = d.business_id
        WHERE b.claimed_by = v_owner AND d.status = 'active';
        IF v_active_count >= v_limit THEN
            RAISE EXCEPTION 'DRAW_LIMIT: Your plan allows % active draw(s) at a time', v_limit USING ERRCODE = '23514';
        END IF;
    END IF;

    IF p_entry_mode NOT IN ('follow_opt_in', 'walk_in_scan') THEN
        RAISE EXCEPTION 'BAD_ENTRY_MODE: Merchant draws allow follow_opt_in or walk_in_scan only' USING ERRCODE = '22023';
    END IF;
    IF p_chance_mode NOT IN ('equal', 'tier_weighted') THEN
        RAISE EXCEPTION 'BAD_CHANCE_MODE: Choose equal or tier_weighted' USING ERRCODE = '22023';
    END IF;
    IF p_min_tier NOT IN ('ALL', 'SILVER_ONLY', 'GOLD_ONLY', 'VIP_ONLY') THEN
        RAISE EXCEPTION 'BAD_MIN_TIER: Invalid minimum tier' USING ERRCODE = '22023';
    END IF;
    IF p_winner_count < 1 OR p_winner_count > 10 THEN
        RAISE EXCEPTION 'BAD_WINNERS: Choose 1 to 10 winners' USING ERRCODE = '22023';
    END IF;
    IF p_ends_at IS NULL OR p_ends_at <= now() + interval '1 hour' OR p_ends_at > now() + interval '60 days' THEN
        RAISE EXCEPTION 'BAD_END_DATE: Draw must end between 1 hour and 60 days from now' USING ERRCODE = '22023';
    END IF;

    v_weights := public._draw_sanitize_tier_weights(COALESCE(p_tier_weights, '{"Bronze":1,"Silver":2,"Gold":3,"VIP":5}'::jsonb));
    v_max_per := CASE WHEN p_entry_mode = 'follow_opt_in' THEN 1 ELSE LEAST(30, GREATEST(1, COALESCE(p_max_entries_per_person, 10))) END;
    v_image_url := public._draw_sanitize_image_url(p_image_url);

    INSERT INTO public.draws (
        scope, business_id, created_by,
        title_ar, title_en, prize_title_ar, prize_title_en, prize_description, image_url,
        entry_mode, chance_mode, tier_weights, min_tier,
        winner_count, max_entries_per_person, claim_deadline_days, ends_at
    ) VALUES (
        'business', p_business_id, v_uid,
        btrim(p_title_ar), NULLIF(btrim(COALESCE(p_title_en, '')), ''),
        btrim(p_prize_title_ar), NULLIF(btrim(COALESCE(p_prize_title_en, '')), ''),
        NULLIF(btrim(COALESCE(p_prize_description, '')), ''), v_image_url,
        p_entry_mode, p_chance_mode, v_weights, p_min_tier,
        p_winner_count, v_max_per, LEAST(60, GREATEST(3, COALESCE(p_claim_deadline_days, 7))), p_ends_at
    ) RETURNING * INTO v_draw;

    BEGIN
        INSERT INTO public.notifications (profile_id, type, title, message, metadata)
        SELECT bf.profile_id,
               'draw_open',
               'سحب جديد من ' || COALESCE(v_biz_name, 'نشاط تتابعه') || ' 🎁',
               v_draw.prize_title_ar,
               jsonb_build_object('draw_id', v_draw.id, 'business_id', p_business_id, 'url', '/draws/' || v_draw.id::text)
        FROM public.business_follows bf
        WHERE bf.business_id = p_business_id
          AND bf.profile_id <> v_uid;
    EXCEPTION WHEN others THEN NULL;
    END;

    RETURN jsonb_build_object('success', true, 'draw_id', v_draw.id, 'ends_at', v_draw.ends_at, 'image_url', v_draw.image_url);
END;
$$;
REVOKE ALL ON FUNCTION public.create_business_draw(uuid, text, text, timestamptz, text, text, jsonb, text, integer, integer, integer, text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_business_draw(uuid, text, text, timestamptz, text, text, jsonb, text, integer, integer, integer, text, text, text, text) TO authenticated, service_role;

DROP FUNCTION IF EXISTS public.admin_create_platform_draw(
    uuid, text, text, timestamptz, text, text, jsonb, text, integer, integer, integer, text, text, text
);

CREATE OR REPLACE FUNCTION public.admin_create_platform_draw(
    p_admin_id uuid,
    p_title_ar text,
    p_prize_title_ar text,
    p_ends_at timestamptz,
    p_entry_mode text DEFAULT 'free_opt_in',
    p_chance_mode text DEFAULT 'tier_weighted',
    p_tier_weights jsonb DEFAULT NULL,
    p_min_tier text DEFAULT 'ALL',
    p_winner_count integer DEFAULT 3,
    p_max_entries_per_person integer DEFAULT 1,
    p_claim_deadline_days integer DEFAULT 14,
    p_title_en text DEFAULT NULL,
    p_prize_title_en text DEFAULT NULL,
    p_prize_description text DEFAULT NULL,
    p_image_url text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_role      text;
    v_weights   jsonb;
    v_max_per   int;
    v_image_url text;
    v_draw      public.draws%ROWTYPE;
BEGIN
    SELECT role::text INTO v_role FROM public.profiles WHERE id = p_admin_id;
    IF v_role IS NULL OR v_role NOT IN ('super_admin', 'admin') THEN
        RAISE EXCEPTION 'NOT_ADMIN: Only admins can create platform draws' USING ERRCODE = '42501';
    END IF;
    IF p_entry_mode NOT IN ('free_opt_in', 'community_votes') THEN
        RAISE EXCEPTION 'BAD_ENTRY_MODE: Platform draws use free_opt_in or community_votes' USING ERRCODE = '22023';
    END IF;
    IF p_chance_mode NOT IN ('equal', 'tier_weighted') THEN
        RAISE EXCEPTION 'BAD_CHANCE_MODE: Choose equal or tier_weighted' USING ERRCODE = '22023';
    END IF;
    IF p_min_tier NOT IN ('ALL', 'SILVER_ONLY', 'GOLD_ONLY', 'VIP_ONLY') THEN
        RAISE EXCEPTION 'BAD_MIN_TIER: Invalid minimum tier' USING ERRCODE = '22023';
    END IF;
    IF p_winner_count < 1 OR p_winner_count > 20 THEN
        RAISE EXCEPTION 'BAD_WINNERS: Choose 1 to 20 winners' USING ERRCODE = '22023';
    END IF;
    IF p_ends_at IS NULL OR p_ends_at <= now() + interval '5 minutes' OR p_ends_at > now() + interval '180 days' THEN
        RAISE EXCEPTION 'BAD_END_DATE: Draw must end between 5 minutes and 180 days from now' USING ERRCODE = '22023';
    END IF;

    v_weights := public._draw_sanitize_tier_weights(COALESCE(p_tier_weights, '{"Bronze":1,"Silver":2,"Gold":3,"VIP":5}'::jsonb));
    v_max_per := CASE WHEN p_entry_mode = 'free_opt_in' THEN 1 ELSE LEAST(30, GREATEST(1, COALESCE(p_max_entries_per_person, 15))) END;
    v_image_url := public._draw_sanitize_image_url(p_image_url);

    INSERT INTO public.draws (
        scope, business_id, created_by,
        title_ar, title_en, prize_title_ar, prize_title_en, prize_description, image_url,
        entry_mode, chance_mode, tier_weights, min_tier,
        winner_count, max_entries_per_person, claim_deadline_days, ends_at
    ) VALUES (
        'platform', NULL, p_admin_id,
        btrim(p_title_ar), NULLIF(btrim(COALESCE(p_title_en, '')), ''),
        btrim(p_prize_title_ar), NULLIF(btrim(COALESCE(p_prize_title_en, '')), ''),
        NULLIF(btrim(COALESCE(p_prize_description, '')), ''), v_image_url,
        p_entry_mode, p_chance_mode, v_weights, p_min_tier,
        p_winner_count, v_max_per, LEAST(60, GREATEST(3, COALESCE(p_claim_deadline_days, 14))), p_ends_at
    ) RETURNING * INTO v_draw;

    RETURN jsonb_build_object('success', true, 'draw_id', v_draw.id, 'ends_at', v_draw.ends_at, 'image_url', v_draw.image_url);
END;
$$;
REVOKE ALL ON FUNCTION public.admin_create_platform_draw(uuid, text, text, timestamptz, text, text, jsonb, text, integer, integer, integer, text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_create_platform_draw(uuid, text, text, timestamptz, text, text, jsonb, text, integer, integer, integer, text, text, text, text) TO service_role;

-- Update read RPCs to return image_url
CREATE OR REPLACE FUNCTION public.admin_list_draws(p_admin_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_role text;
BEGIN
    SELECT role::text INTO v_role FROM public.profiles WHERE id = p_admin_id;
    IF v_role IS NULL OR v_role NOT IN ('super_admin', 'admin') THEN
        RAISE EXCEPTION 'NOT_ADMIN: Only admins can view draws' USING ERRCODE = '42501';
    END IF;
    RETURN COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
            'id', d.id, 'scope', d.scope, 'business_id', d.business_id, 'business_name', b.name,
            'title_ar', d.title_ar, 'title_en', d.title_en, 'prize_title_ar', d.prize_title_ar,
            'prize_title_en', d.prize_title_en, 'prize_description', d.prize_description, 'image_url', d.image_url,
            'entry_mode', d.entry_mode, 'chance_mode', d.chance_mode, 'tier_weights', d.tier_weights,
            'min_tier', d.min_tier, 'winner_count', d.winner_count, 'max_entries_per_person', d.max_entries_per_person,
            'claim_deadline_days', d.claim_deadline_days, 'status', d.status, 'starts_at', d.starts_at,
            'ends_at', d.ends_at, 'drawn_at', d.drawn_at, 'audit_hash', d.audit_hash,
            'participants', (SELECT count(DISTINCT e.profile_id) FROM public.draw_entries e WHERE e.draw_id = d.id),
            'tickets', (SELECT COALESCE(SUM(e.weight), 0) FROM public.draw_entries e WHERE e.draw_id = d.id),
            'winners', COALESCE((
                SELECT jsonb_agg(jsonb_build_object(
                    'id', w.id, 'rank', w.rank, 'masked_name', w.masked_name, 'member_code', w.member_code,
                    'ticket_code', w.ticket_code, 'claim_code', w.claim_code, 'status', w.status,
                    'claim_expires_at', w.claim_expires_at, 'claimed_at', w.claimed_at
                ) ORDER BY w.rank)
                FROM public.draw_winners w WHERE w.draw_id = d.id
            ), '[]'::jsonb)
        ) ORDER BY d.created_at DESC)
        FROM public.draws d LEFT JOIN public.businesses b ON b.id = d.business_id
    ), '[]'::jsonb);
END; $$;
REVOKE ALL ON FUNCTION public.admin_list_draws(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_list_draws(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.list_public_draws(p_business_id uuid DEFAULT NULL, p_scope text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_uid uuid := auth.uid();
BEGIN
    RETURN COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
            'id', d.id, 'scope', d.scope, 'business_id', d.business_id, 'business_name', b.name,
            'business_slug', sf.slug, 'business_region', b.region, 'title_ar', d.title_ar, 'title_en', d.title_en,
            'prize_title_ar', d.prize_title_ar, 'prize_title_en', d.prize_title_en, 'prize_description', d.prize_description, 'image_url', d.image_url,
            'entry_mode', d.entry_mode, 'chance_mode', d.chance_mode, 'tier_weights', d.tier_weights,
            'min_tier', d.min_tier, 'winner_count', d.winner_count, 'max_entries_per_person', d.max_entries_per_person,
            'claim_deadline_days', d.claim_deadline_days, 'status', d.status, 'starts_at', d.starts_at,
            'ends_at', d.ends_at, 'drawn_at', d.drawn_at, 'audit_hash', d.audit_hash,
            'participants', CASE WHEN d.status = 'drawn' THEN d.eligible_participants ELSE (SELECT count(DISTINCT e.profile_id) FROM public.draw_entries e WHERE e.draw_id = d.id) END,
            'tickets', CASE WHEN d.status = 'drawn' THEN d.eligible_tickets ELSE (SELECT COALESCE(SUM(e.weight), 0) FROM public.draw_entries e WHERE e.draw_id = d.id) END,
            'my_entries', CASE WHEN v_uid IS NULL THEN 0 ELSE (SELECT count(*) FROM public.draw_entries e WHERE e.draw_id = d.id AND e.profile_id = v_uid) END,
            'my_weight', CASE WHEN v_uid IS NULL THEN 0 ELSE (SELECT COALESCE(SUM(e.weight), 0) FROM public.draw_entries e WHERE e.draw_id = d.id AND e.profile_id = v_uid) END,
            'my_ticket_code', CASE WHEN v_uid IS NULL THEN NULL ELSE (SELECT e.ticket_code FROM public.draw_entries e WHERE e.draw_id = d.id AND e.profile_id = v_uid ORDER BY e.created_at DESC LIMIT 1) END,
            'my_win', CASE WHEN v_uid IS NULL THEN NULL ELSE (SELECT jsonb_build_object('rank', w.rank, 'claim_code', w.claim_code, 'status', w.status, 'claim_expires_at', w.claim_expires_at) FROM public.draw_winners w WHERE w.draw_id = d.id AND w.profile_id = v_uid LIMIT 1) END,
            'winners', COALESCE((SELECT jsonb_agg(jsonb_build_object('rank', w.rank, 'masked_name', w.masked_name, 'member_code', w.member_code, 'ticket_code', w.ticket_code, 'status', w.status) ORDER BY w.rank) FROM public.draw_winners w WHERE w.draw_id = d.id AND w.status <> 'redrawn'), '[]'::jsonb)
        ) ORDER BY CASE WHEN d.status = 'active' THEN 0 ELSE 1 END, CASE WHEN d.scope = 'platform' THEN 0 ELSE 1 END, d.ends_at ASC)
        FROM public.draws d
        LEFT JOIN public.businesses b ON b.id = d.business_id
        LEFT JOIN public.storefronts sf ON sf.business_id = d.business_id AND sf.status = 'published'
        WHERE (d.status = 'active' OR (d.status = 'drawn' AND d.drawn_at > now() - interval '30 days'))
          AND (p_business_id IS NULL OR d.business_id = p_business_id)
          AND (p_scope IS NULL OR d.scope = p_scope)
    ), '[]'::jsonb);
END; $$;
REVOKE ALL ON FUNCTION public.list_public_draws(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_public_draws(uuid, text) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.get_draw_details(p_draw_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_uid uuid := auth.uid(); v_draw public.draws%ROWTYPE; v_biz record; v_slug text; v_is_host boolean := false;
BEGIN
    SELECT * INTO v_draw FROM public.draws WHERE id = p_draw_id;
    IF NOT FOUND THEN RETURN NULL; END IF;
    IF v_draw.status = 'cancelled' AND NOT public.is_platform_admin() THEN
        IF v_draw.business_id IS NULL OR NOT EXISTS (SELECT 1 FROM public.businesses b WHERE b.id = v_draw.business_id AND b.claimed_by = v_uid) THEN RETURN NULL; END IF;
    END IF;
    IF v_draw.business_id IS NOT NULL THEN
        SELECT name, region, category, claimed_by INTO v_biz FROM public.businesses WHERE id = v_draw.business_id;
        SELECT slug INTO v_slug FROM public.storefronts WHERE business_id = v_draw.business_id AND status = 'published' LIMIT 1;
        v_is_host := (v_uid IS NOT NULL AND (v_biz.claimed_by = v_uid OR public.is_platform_admin()));
    ELSE
        v_is_host := public.is_platform_admin();
    END IF;
    RETURN jsonb_build_object(
        'id', v_draw.id, 'scope', v_draw.scope, 'business_id', v_draw.business_id, 'business_name', v_biz.name,
        'business_slug', v_slug, 'business_region', v_biz.region, 'title_ar', v_draw.title_ar, 'title_en', v_draw.title_en,
        'prize_title_ar', v_draw.prize_title_ar, 'prize_title_en', v_draw.prize_title_en, 'prize_description', v_draw.prize_description, 'image_url', v_draw.image_url,
        'entry_mode', v_draw.entry_mode, 'chance_mode', v_draw.chance_mode, 'tier_weights', v_draw.tier_weights,
        'min_tier', v_draw.min_tier, 'winner_count', v_draw.winner_count, 'max_entries_per_person', v_draw.max_entries_per_person,
        'claim_deadline_days', v_draw.claim_deadline_days, 'status', v_draw.status, 'starts_at', v_draw.starts_at,
        'ends_at', v_draw.ends_at, 'drawn_at', v_draw.drawn_at,
        'draw_seed', CASE WHEN v_draw.status = 'drawn' THEN v_draw.draw_seed ELSE NULL END,
        'audit_hash', v_draw.audit_hash,
        'participants', CASE WHEN v_draw.status = 'drawn' THEN v_draw.eligible_participants ELSE (SELECT count(DISTINCT e.profile_id) FROM public.draw_entries e WHERE e.draw_id = v_draw.id) END,
        'tickets', CASE WHEN v_draw.status = 'drawn' THEN v_draw.eligible_tickets ELSE (SELECT COALESCE(SUM(e.weight), 0) FROM public.draw_entries e WHERE e.draw_id = v_draw.id) END,
        'my_entries', CASE WHEN v_uid IS NULL THEN 0 ELSE (SELECT count(*) FROM public.draw_entries e WHERE e.draw_id = v_draw.id AND e.profile_id = v_uid) END,
        'my_weight', CASE WHEN v_uid IS NULL THEN 0 ELSE (SELECT COALESCE(SUM(e.weight), 0) FROM public.draw_entries e WHERE e.draw_id = v_draw.id AND e.profile_id = v_uid) END,
        'my_ticket_code', CASE WHEN v_uid IS NULL THEN NULL ELSE (SELECT e.ticket_code FROM public.draw_entries e WHERE e.draw_id = v_draw.id AND e.profile_id = v_uid ORDER BY e.created_at DESC LIMIT 1) END,
        'my_win', CASE WHEN v_uid IS NULL THEN NULL ELSE (SELECT jsonb_build_object('rank', w.rank, 'claim_code', w.claim_code, 'status', w.status, 'claim_expires_at', w.claim_expires_at) FROM public.draw_winners w WHERE w.draw_id = v_draw.id AND w.profile_id = v_uid LIMIT 1) END,
        'winners', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', w.id, 'rank', w.rank, 'masked_name', w.masked_name, 'member_code', w.member_code, 'ticket_code', w.ticket_code, 'status', w.status, 'claim_expires_at', w.claim_expires_at, 'claimed_at', w.claimed_at, 'redraw_of', w.redraw_of, 'claim_code', CASE WHEN v_is_host OR (v_uid IS NOT NULL AND w.profile_id = v_uid) THEN w.claim_code ELSE NULL END) ORDER BY w.rank, w.drawn_at) FROM public.draw_winners w WHERE w.draw_id = v_draw.id), '[]'::jsonb)
    );
END; $$;
REVOKE ALL ON FUNCTION public.get_draw_details(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_draw_details(uuid) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.merchant_list_draws(p_business_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_uid uuid := auth.uid(); v_owner uuid; v_is_staff boolean := false; v_plan_limit int := 0; v_active_count int := 0;
BEGIN
    IF v_uid IS NULL THEN RAISE EXCEPTION 'NOT_SIGNED_IN: Please sign in first' USING ERRCODE = '42501'; END IF;
    SELECT claimed_by INTO v_owner FROM public.businesses WHERE id = p_business_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'BUSINESS_NOT_FOUND: Business not found' USING ERRCODE = 'P0002'; END IF;
    v_is_staff := (v_owner = v_uid OR EXISTS (SELECT 1 FROM public.business_team_members m WHERE m.business_id = p_business_id AND m.profile_id = v_uid) OR public.is_platform_admin());
    IF NOT COALESCE(v_is_staff, false) THEN RAISE EXCEPTION 'NOT_OWNER: You do not have access to this business' USING ERRCODE = '42501'; END IF;
    v_plan_limit := CASE WHEN v_owner IS NULL THEN 0 ELSE public._draw_plan_limit(v_owner) END;
    SELECT count(*) INTO v_active_count FROM public.draws d JOIN public.businesses b ON b.id = d.business_id WHERE b.claimed_by = v_owner AND d.status = 'active';
    RETURN jsonb_build_object(
        'plan_limit', v_plan_limit, 'active_count', v_active_count,
        'draws', COALESCE((
            SELECT jsonb_agg(jsonb_build_object(
                'id', d.id, 'scope', d.scope, 'business_id', d.business_id,
                'title_ar', d.title_ar, 'title_en', d.title_en, 'prize_title_ar', d.prize_title_ar,
                'prize_title_en', d.prize_title_en, 'prize_description', d.prize_description, 'image_url', d.image_url,
                'entry_mode', d.entry_mode, 'chance_mode', d.chance_mode, 'tier_weights', d.tier_weights,
                'min_tier', d.min_tier, 'winner_count', d.winner_count, 'max_entries_per_person', d.max_entries_per_person,
                'claim_deadline_days', d.claim_deadline_days, 'status', d.status, 'starts_at', d.starts_at,
                'ends_at', d.ends_at, 'drawn_at', d.drawn_at, 'audit_hash', d.audit_hash,
                'participants', CASE WHEN d.status = 'drawn' THEN d.eligible_participants ELSE (SELECT count(DISTINCT e.profile_id) FROM public.draw_entries e WHERE e.draw_id = d.id) END,
                'tickets', CASE WHEN d.status = 'drawn' THEN d.eligible_tickets ELSE (SELECT COALESCE(SUM(e.weight), 0) FROM public.draw_entries e WHERE e.draw_id = d.id) END,
                'winners', COALESCE((
                    SELECT jsonb_agg(jsonb_build_object(
                        'id', w.id, 'rank', w.rank, 'masked_name', w.masked_name, 'member_code', w.member_code,
                        'ticket_code', w.ticket_code, 'claim_code', w.claim_code, 'status', w.status,
                        'claim_expires_at', w.claim_expires_at, 'claimed_at', w.claimed_at
                    ) ORDER BY w.rank, w.drawn_at)
                    FROM public.draw_winners w WHERE w.draw_id = d.id
                ), '[]'::jsonb)
            ) ORDER BY d.created_at DESC)
            FROM public.draws d WHERE d.business_id = p_business_id
        ), '[]'::jsonb)
    );
END; $$;
REVOKE ALL ON FUNCTION public.merchant_list_draws(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.merchant_list_draws(uuid) TO authenticated, service_role;

COMMIT;
NOTIFY pgrst, 'reload schema';
