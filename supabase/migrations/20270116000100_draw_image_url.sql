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

-- ── Fix case-sensitive profiles.status checks (production/staging use 'Active') ─
-- Tagdeer profiles use 'Active' (capital A), 'Banned', or 'Restricted'.
-- Normalize with lower(COALESCE(status, 'active')) = 'active' so real active
-- accounts are never falsely rejected as ACCOUNT_SUSPENDED, while Banned /
-- Restricted / suspended accounts remain strictly blocked.
CREATE OR REPLACE FUNCTION public.join_draw(p_draw_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    v_uid uuid := auth.uid(); v_draw public.draws%ROWTYPE; v_profile record;
    v_tier text; v_weight int; v_existing int;
    v_today date := (now() AT TIME ZONE 'Africa/Tripoli')::date;
    v_ticket text; v_total_p int; v_total_t int;
BEGIN
    IF v_uid IS NULL THEN RAISE EXCEPTION 'NOT_SIGNED_IN: Please sign in first' USING ERRCODE = '42501'; END IF;
    SELECT * INTO v_draw FROM public.draws WHERE id = p_draw_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'DRAW_NOT_FOUND: This draw does not exist' USING ERRCODE = 'P0002'; END IF;
    IF v_draw.status <> 'active' OR v_draw.ends_at <= now() THEN RAISE EXCEPTION 'DRAW_CLOSED: Entries for this draw are closed' USING ERRCODE = '22023'; END IF;
    IF v_draw.entry_mode = 'walk_in_scan' THEN RAISE EXCEPTION 'SCAN_ONLY: Visit the counter and scan your Gader Pass to enter this draw' USING ERRCODE = '22023'; END IF;
    SELECT status, COALESCE(phone_verified, false) AS phone_verified, role::text AS role INTO v_profile FROM public.profiles WHERE id = v_uid;
    IF lower(COALESCE(v_profile.status, 'active')) <> 'active' THEN RAISE EXCEPTION 'ACCOUNT_SUSPENDED: Suspended accounts cannot join draws' USING ERRCODE = '42501'; END IF;
    IF NOT v_profile.phone_verified THEN RAISE EXCEPTION 'PHONE_NOT_VERIFIED: Verify your phone on WhatsApp to join draws' USING ERRCODE = '42501'; END IF;
    IF v_draw.scope = 'business' AND EXISTS (SELECT 1 FROM public.businesses b WHERE b.id = v_draw.business_id AND b.claimed_by = v_uid) THEN
        RAISE EXCEPTION 'OWNER_CANNOT_JOIN: Business owners cannot enter their own draw' USING ERRCODE = '42501';
    END IF;
    v_tier := COALESCE(public.member_tier_of(v_uid), 'Bronze');
    IF NOT public._draw_tier_meets_min(v_tier, v_draw.min_tier) THEN
        RAISE EXCEPTION 'TIER_REQUIRED: Higher Gader tier is required for this draw' USING ERRCODE = '42501';
    END IF;
    SELECT count(*) INTO v_existing FROM public.draw_entries WHERE draw_id = p_draw_id AND profile_id = v_uid;
    IF v_existing > 0 AND v_draw.entry_mode IN ('free_opt_in', 'follow_opt_in') THEN
        SELECT ticket_code, weight INTO v_ticket, v_weight FROM public.draw_entries WHERE draw_id = p_draw_id AND profile_id = v_uid ORDER BY created_at DESC LIMIT 1;
        SELECT count(DISTINCT profile_id), COALESCE(SUM(weight), 0) INTO v_total_p, v_total_t FROM public.draw_entries WHERE draw_id = p_draw_id;
        RETURN jsonb_build_object('success', true, 'already_entered', true, 'ticket_code', v_ticket, 'weight', v_weight, 'participants', v_total_p, 'tickets', v_total_t);
    END IF;
    IF v_existing >= v_draw.max_entries_per_person THEN RAISE EXCEPTION 'MAX_ENTRIES: You already reached the maximum entries for this draw' USING ERRCODE = '22023'; END IF;
    IF EXISTS (SELECT 1 FROM public.draw_entries WHERE draw_id = p_draw_id AND profile_id = v_uid AND entry_day = v_today) THEN
        SELECT ticket_code, weight INTO v_ticket, v_weight FROM public.draw_entries WHERE draw_id = p_draw_id AND profile_id = v_uid AND entry_day = v_today LIMIT 1;
        RETURN jsonb_build_object('success', true, 'already_entered', true, 'ticket_code', v_ticket, 'weight', v_weight);
    END IF;
    IF v_draw.scope = 'business' AND v_draw.entry_mode = 'follow_opt_in' THEN
        INSERT INTO public.business_follows (profile_id, business_id) VALUES (v_uid, v_draw.business_id) ON CONFLICT (profile_id, business_id) DO NOTHING;
    END IF;
    v_weight := public._draw_entry_weight(v_draw.chance_mode, v_draw.tier_weights, v_tier);
    v_ticket := public._draw_make_code('TG-DRW');
    INSERT INTO public.draw_entries (draw_id, profile_id, source, entry_day, weight, ticket_code) VALUES (p_draw_id, v_uid, 'opt_in', v_today, v_weight, v_ticket);
    SELECT count(DISTINCT profile_id), COALESCE(SUM(weight), 0) INTO v_total_p, v_total_t FROM public.draw_entries WHERE draw_id = p_draw_id;
    RETURN jsonb_build_object('success', true, 'already_entered', false, 'ticket_code', v_ticket, 'weight', v_weight, 'tier', v_tier, 'participants', v_total_p, 'tickets', v_total_t);
END; $$;
REVOKE ALL ON FUNCTION public.join_draw(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.join_draw(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.award_walk_in_draw_entry(p_draw_id uuid, p_customer_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    v_staff uuid := auth.uid(); v_draw public.draws%ROWTYPE; v_is_staff boolean; v_profile record;
    v_tier text; v_weight int; v_existing int;
    v_today date := (now() AT TIME ZONE 'Africa/Tripoli')::date; v_ticket text;
BEGIN
    IF v_staff IS NULL THEN RAISE EXCEPTION 'NOT_SIGNED_IN: Please sign in first' USING ERRCODE = '42501'; END IF;
    SELECT * INTO v_draw FROM public.draws WHERE id = p_draw_id;
    IF NOT FOUND OR v_draw.scope <> 'business' OR v_draw.entry_mode <> 'walk_in_scan' THEN RETURN jsonb_build_object('success', false, 'error', 'not_a_walk_in_draw'); END IF;
    IF v_draw.status <> 'active' OR v_draw.ends_at <= now() THEN RETURN jsonb_build_object('success', false, 'error', 'draw_closed'); END IF;
    SELECT (b.claimed_by = v_staff OR EXISTS (SELECT 1 FROM public.business_team_members m WHERE m.business_id = b.id AND m.profile_id = v_staff) OR public.is_platform_admin())
    INTO v_is_staff FROM public.businesses b WHERE b.id = v_draw.business_id;
    IF NOT COALESCE(v_is_staff, false) THEN RETURN jsonb_build_object('success', false, 'error', 'not_business_staff'); END IF;
    IF NOT public._pass_scanned_recently(p_customer_id, v_draw.business_id) THEN RETURN jsonb_build_object('success', false, 'error', 'scan_required'); END IF;
    SELECT status, COALESCE(phone_verified, false) AS phone_verified INTO v_profile FROM public.profiles WHERE id = p_customer_id;
    IF lower(COALESCE(v_profile.status, 'active')) <> 'active' THEN RETURN jsonb_build_object('success', false, 'error', 'account_suspended'); END IF;
    IF NOT v_profile.phone_verified THEN RETURN jsonb_build_object('success', false, 'error', 'phone_not_verified'); END IF;
    v_tier := COALESCE(public.member_tier_of(p_customer_id), 'Bronze');
    IF NOT public._draw_tier_meets_min(v_tier, v_draw.min_tier) THEN RETURN jsonb_build_object('success', false, 'error', 'tier_required'); END IF;
    IF EXISTS (SELECT 1 FROM public.draw_entries WHERE draw_id = p_draw_id AND profile_id = p_customer_id AND entry_day = v_today) THEN
        RETURN jsonb_build_object('success', false, 'error', 'already_entered_today');
    END IF;
    SELECT count(*) INTO v_existing FROM public.draw_entries WHERE draw_id = p_draw_id AND profile_id = p_customer_id;
    IF v_existing >= v_draw.max_entries_per_person THEN RETURN jsonb_build_object('success', false, 'error', 'max_entries_reached'); END IF;
    v_weight := public._draw_entry_weight(v_draw.chance_mode, v_draw.tier_weights, v_tier);
    v_ticket := public._draw_make_code('TG-DRW');
    INSERT INTO public.draw_entries (draw_id, profile_id, source, entry_day, weight, ticket_code) VALUES (p_draw_id, p_customer_id, 'walk_in_scan', v_today, v_weight, v_ticket);
    RETURN jsonb_build_object('success', true, 'ticket_code', v_ticket, 'weight', v_weight, 'entries_total', v_existing + 1);
END; $$;
REVOKE ALL ON FUNCTION public.award_walk_in_draw_entry(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.award_walk_in_draw_entry(uuid, uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.platform_draw_on_vote()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_profile record; v_tier text; v_today date := (now() AT TIME ZONE 'Africa/Tripoli')::date; d public.draws%ROWTYPE; v_cnt int; v_weight int;
BEGIN
    IF NEW.profile_id IS NULL OR COALESCE(NEW.is_flagged, false) THEN RETURN NEW; END IF;
    SELECT status, COALESCE(phone_verified, false) AS phone_verified INTO v_profile FROM public.profiles WHERE id = NEW.profile_id;
    IF lower(COALESCE(v_profile.status, 'active')) <> 'active' OR NOT v_profile.phone_verified THEN RETURN NEW; END IF;
    v_tier := COALESCE(public.member_tier_of(NEW.profile_id), 'Bronze');
    FOR d IN SELECT * FROM public.draws WHERE scope = 'platform' AND entry_mode = 'community_votes' AND status = 'active' AND ends_at > now() LOOP
        IF NOT public._draw_tier_meets_min(v_tier, d.min_tier) THEN CONTINUE; END IF;
        SELECT count(*) INTO v_cnt FROM public.draw_entries WHERE draw_id = d.id AND profile_id = NEW.profile_id;
        IF v_cnt >= d.max_entries_per_person THEN CONTINUE; END IF;
        v_weight := public._draw_entry_weight(d.chance_mode, d.tier_weights, v_tier);
        INSERT INTO public.draw_entries (draw_id, profile_id, source, entry_day, weight, ticket_code)
        VALUES (d.id, NEW.profile_id, 'community_vote', v_today, v_weight, public._draw_make_code('TG-DRW'))
        ON CONFLICT (draw_id, profile_id, entry_day) DO NOTHING;
    END LOOP;
    RETURN NEW;
EXCEPTION WHEN others THEN RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.platform_draw_on_vote() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.execute_draw(p_draw_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    v_draw public.draws%ROWTYPE; v_seed text; v_elig_people int := 0; v_elig_tickets int := 0;
    v_rank int := 0; v_claim_exp timestamptz; v_winner_ids text := ''; v_audit_hash text;
    v_biz_owner uuid; v_biz_name text; w record; v_claim_code text;
BEGIN
    SELECT * INTO v_draw FROM public.draws WHERE id = p_draw_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'DRAW_NOT_FOUND: Draw not found' USING ERRCODE = 'P0002'; END IF;
    IF v_draw.status <> 'active' THEN RETURN jsonb_build_object('success', false, 'status', v_draw.status, 'reason', 'not_active'); END IF;
    v_seed := encode(sha256(convert_to(p_draw_id::text || ':' || gen_random_uuid()::text || ':' || clock_timestamp()::text, 'UTF8')), 'hex');
    v_claim_exp := now() + make_interval(days => v_draw.claim_deadline_days);
    SELECT count(DISTINCT e.profile_id), COALESCE(SUM(e.weight), 0) INTO v_elig_people, v_elig_tickets
    FROM public.draw_entries e JOIN public.profiles p ON p.id = e.profile_id
    WHERE e.draw_id = p_draw_id AND lower(COALESCE(p.status, 'active')) = 'active' AND COALESCE(p.phone_verified, false) = true;
    FOR w IN
        WITH agg AS (
            SELECT e.profile_id, SUM(e.weight)::double precision AS total_weight,
                   (ARRAY_AGG(e.id ORDER BY e.created_at ASC))[1] AS first_entry_id,
                   (ARRAY_AGG(e.ticket_code ORDER BY e.created_at ASC))[1] AS ticket_code,
                   p.full_name, p.user_id AS member_code
            FROM public.draw_entries e JOIN public.profiles p ON p.id = e.profile_id
            WHERE e.draw_id = p_draw_id AND lower(COALESCE(p.status, 'active')) = 'active' AND COALESCE(p.phone_verified, false) = true
            GROUP BY e.profile_id, p.full_name, p.user_id
        ),
        scored AS (
            SELECT a.*, ((('x' || substr(encode(sha256(convert_to(v_seed || ':' || a.profile_id::text, 'UTF8')), 'hex'), 1, 8))::bit(32)::bigint + 1.0) / 4294967297.0) AS u
            FROM agg a
        )
        SELECT profile_id, first_entry_id, ticket_code, full_name, member_code, (-ln(u) / GREATEST(total_weight, 1.0)) AS ares_key
        FROM scored ORDER BY ares_key ASC, profile_id ASC LIMIT v_draw.winner_count
    LOOP
        v_rank := v_rank + 1;
        v_claim_code := public._draw_make_code('WIN');
        v_winner_ids := v_winner_ids || CASE WHEN v_winner_ids = '' THEN '' ELSE ',' END || w.profile_id::text;
        INSERT INTO public.draw_winners (draw_id, profile_id, entry_id, rank, masked_name, member_code, ticket_code, claim_code, status, claim_expires_at)
        VALUES (p_draw_id, w.profile_id, w.first_entry_id, v_rank, public._mask_winner_name(w.full_name), w.member_code, w.ticket_code, v_claim_code, 'pending_claim', v_claim_exp);
        INSERT INTO public.notifications (profile_id, type, title, message, metadata)
        VALUES (w.profile_id, 'draw_won', 'مبروك! فزت في السحب الموثّق 🎉',
                'فزت بجائزة «' || v_draw.prize_title_ar || '» — كود الاستلام: ' || v_claim_code || '. افتح صفحة السحب للتفاصيل.',
                jsonb_build_object('draw_id', p_draw_id, 'rank', v_rank, 'claim_code', v_claim_code, 'url', '/draws/' || p_draw_id::text));
    END LOOP;
    v_audit_hash := encode(sha256(convert_to(p_draw_id::text || '|' || v_seed || '|' || v_elig_people::text || '|' || v_elig_tickets::text || '|' || v_winner_ids, 'UTF8')), 'hex');
    UPDATE public.draws SET status = 'drawn', drawn_at = now(), draw_seed = v_seed, audit_hash = v_audit_hash,
        eligible_participants = v_elig_people, eligible_tickets = v_elig_tickets, updated_at = now()
    WHERE id = p_draw_id;
    IF v_draw.scope = 'business' AND v_draw.business_id IS NOT NULL THEN
        SELECT claimed_by, name INTO v_biz_owner, v_biz_name FROM public.businesses WHERE id = v_draw.business_id;
        IF v_biz_owner IS NOT NULL THEN
            INSERT INTO public.notifications (profile_id, type, title, message, metadata)
            VALUES (v_biz_owner, 'draw_completed', 'تم سحب الفائزين تلقائياً ✅',
                    'اكتمل سحب «' || v_draw.title_ar || '» (' || v_rank || ' فائز من ' || v_elig_people || ' مشارك). اعرض النتيجة الموثّقة الآن.',
                    jsonb_build_object('draw_id', p_draw_id, 'business_id', v_draw.business_id, 'winners_count', v_rank, 'url', '/merchant/draws/' || p_draw_id::text || '/live', 'target_app', 'merchant'));
        END IF;
    END IF;
    RETURN jsonb_build_object('success', true, 'draw_id', p_draw_id, 'winners_drawn', v_rank, 'eligible_participants', v_elig_people, 'eligible_tickets', v_elig_tickets, 'audit_hash', v_audit_hash);
END; $$;
REVOKE ALL ON FUNCTION public.execute_draw(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.execute_draw(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.redraw_expired_winner(p_winner_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_uid uuid := auth.uid(); v_old public.draw_winners%ROWTYPE; v_draw public.draws%ROWTYPE; v_allowed boolean := false; v_seed text; v_pick record; v_claim_code text; v_claim_exp timestamptz;
BEGIN
    SELECT * INTO v_old FROM public.draw_winners WHERE id = p_winner_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'WINNER_NOT_FOUND: Winner record not found' USING ERRCODE = 'P0002'; END IF;
    SELECT * INTO v_draw FROM public.draws WHERE id = v_old.draw_id FOR UPDATE;
    IF COALESCE(auth.role(), '') = 'service_role' OR current_user IN ('service_role', 'postgres') OR public.is_platform_admin() THEN
        v_allowed := true;
    ELSIF v_draw.scope = 'business' AND v_uid IS NOT NULL THEN
        SELECT (b.claimed_by = v_uid) INTO v_allowed FROM public.businesses b WHERE b.id = v_draw.business_id;
    END IF;
    IF NOT COALESCE(v_allowed, false) THEN RAISE EXCEPTION 'UNAUTHORIZED: Only the host or admin can redraw' USING ERRCODE = '42501'; END IF;
    IF v_old.status = 'pending_claim' AND v_old.claim_expires_at <= now() THEN
        UPDATE public.draw_winners SET status = 'expired' WHERE id = v_old.id;
        v_old.status := 'expired';
    END IF;
    IF v_old.status <> 'expired' THEN RAISE EXCEPTION 'NOT_EXPIRED: Only an expired unclaimed winner can be redrawn' USING ERRCODE = '22023'; END IF;
    v_seed := encode(sha256(convert_to(v_old.id::text || ':' || gen_random_uuid()::text || ':' || clock_timestamp()::text, 'UTF8')), 'hex');
    WITH agg AS (
        SELECT e.profile_id, SUM(e.weight)::double precision AS total_weight,
               (ARRAY_AGG(e.id ORDER BY e.created_at ASC))[1] AS first_entry_id,
               (ARRAY_AGG(e.ticket_code ORDER BY e.created_at ASC))[1] AS ticket_code,
               p.full_name, p.user_id AS member_code
        FROM public.draw_entries e JOIN public.profiles p ON p.id = e.profile_id
        WHERE e.draw_id = v_draw.id AND lower(COALESCE(p.status, 'active')) = 'active' AND COALESCE(p.phone_verified, false) = true
          AND NOT EXISTS (SELECT 1 FROM public.draw_winners w WHERE w.draw_id = v_draw.id AND w.profile_id = e.profile_id)
        GROUP BY e.profile_id, p.full_name, p.user_id
    ),
    scored AS (
        SELECT a.*, ((('x' || substr(encode(sha256(convert_to(v_seed || ':' || a.profile_id::text, 'UTF8')), 'hex'), 1, 8))::bit(32)::bigint + 1.0) / 4294967297.0) AS u
        FROM agg a
    )
    SELECT profile_id, first_entry_id, ticket_code, full_name, member_code INTO v_pick
    FROM scored ORDER BY (-ln(u) / GREATEST(total_weight, 1.0)) ASC, profile_id ASC LIMIT 1;
    IF NOT FOUND THEN RETURN jsonb_build_object('success', false, 'error', 'no_remaining_eligible_participants'); END IF;
    UPDATE public.draw_winners SET status = 'redrawn' WHERE id = v_old.id;
    v_claim_code := public._draw_make_code('WIN');
    v_claim_exp := now() + make_interval(days => v_draw.claim_deadline_days);
    INSERT INTO public.draw_winners (draw_id, profile_id, entry_id, rank, masked_name, member_code, ticket_code, claim_code, status, claim_expires_at, redraw_of)
    VALUES (v_draw.id, v_pick.profile_id, v_pick.first_entry_id, v_old.rank, public._mask_winner_name(v_pick.full_name), v_pick.member_code, v_pick.ticket_code, v_claim_code, 'pending_claim', v_claim_exp, v_old.id);
    INSERT INTO public.notifications (profile_id, type, title, message, metadata)
    VALUES (v_pick.profile_id, 'draw_won', 'مبروك! فزت في إعادة السحب الموثّق 🎉',
            'فزت بجائزة «' || v_draw.prize_title_ar || '» — كود الاستلام: ' || v_claim_code,
            jsonb_build_object('draw_id', v_draw.id, 'rank', v_old.rank, 'claim_code', v_claim_code, 'url', '/draws/' || v_draw.id::text));
    RETURN jsonb_build_object('success', true, 'new_masked_name', public._mask_winner_name(v_pick.full_name), 'ticket_code', v_pick.ticket_code);
END; $$;
REVOKE ALL ON FUNCTION public.redraw_expired_winner(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.redraw_expired_winner(uuid) TO authenticated, service_role;

COMMIT;
NOTIFY pgrst, 'reload schema';
