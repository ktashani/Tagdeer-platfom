-- L1d: Rewards hub "Near me" tab.
--
-- get_offers_near_me(p_region) lists the counter offers a signed-in member
-- can use when they visit: walk-in promotions (including welcome and
-- quiet-hours offers), Buy X get Y, stamp cards and tier perks that are live,
-- not expired and still in stock. It returns only what the member needs to
-- read the offer (no stock counts, no merchant settings), plus two facts about
-- the member: whether they visited that business before (a welcome offer is
-- for first visits) and whether their tier meets a tier perk.
--
-- Read only. Nothing is reserved or claimed by listing an offer.

CREATE OR REPLACE FUNCTION public.get_offers_near_me(p_region text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_uid uuid := auth.uid();
    v_region text := NULLIF(btrim(COALESCE(p_region, '')), '');
BEGIN
    IF v_uid IS NULL THEN
        RETURN '[]'::jsonb;
    END IF;

    RETURN COALESCE((
        SELECT jsonb_agg(o.offer ORDER BY o.sort_group, o.created_at DESC)
        FROM (
            SELECT
                jsonb_build_object(
                    'program_id', mc.id,
                    'business_id', mc.business_id,
                    'business_name', b.name,
                    'region', b.region,
                    'category', b.category,
                    'slug', CASE WHEN sf.status = 'published' THEN sf.slug END,
                    'logo_url', sf.logo_url,
                    'mechanic', mc.mechanic,
                    'title', mc.title,
                    'offer_type', mc.offer_type,
                    'discount_value', mc.discount_value,
                    'item_name', mc.item_name,
                    'target_tier', COALESCE(mc.target_tier, 'ALL'),
                    'expiry_date', mc.expiry_date,
                    'rules', jsonb_strip_nulls(jsonb_build_object(
                        'first_visit_only', CASE WHEN jsonb_typeof(mc.rules -> 'first_visit_only') = 'boolean'
                                                 THEN mc.rules -> 'first_visit_only' END,
                        'hours', CASE WHEN jsonb_typeof(mc.rules -> 'hours') = 'object'
                                      THEN mc.rules -> 'hours' END,
                        'per_person_limit', mc.rules -> 'per_person_limit',
                        'buy_quantity', mc.rules -> 'buy_quantity',
                        'buy_item', mc.rules -> 'buy_item',
                        'get_quantity', mc.rules -> 'get_quantity',
                        'get_item', mc.rules -> 'get_item',
                        'stamps_required', mc.rules -> 'stamps_required',
                        'starter_stamps', mc.rules -> 'starter_stamps',
                        'card_validity_days', mc.rules -> 'card_validity_days'
                    )),
                    'visited_before', EXISTS (
                        SELECT 1 FROM public.business_interactions bi
                        WHERE bi.profile_id = v_uid
                          AND bi.business_id = mc.business_id
                          AND bi.pass_token_id IS NOT NULL
                    ),
                    'tier_ok', CASE WHEN mc.mechanic = 'tier_perk'
                                    THEN public._meets_target_tier_for_profile(mc.target_tier, v_uid)
                                    ELSE true END
                ) AS offer,
                CASE mc.mechanic
                    WHEN 'promotion' THEN 1
                    WHEN 'buy_x_get_y' THEN 2
                    WHEN 'stamp_card' THEN 3
                    ELSE 4
                END AS sort_group,
                mc.created_at
            FROM public.merchant_coupons mc
            JOIN public.businesses b ON b.id = mc.business_id
            LEFT JOIN public.storefronts sf ON sf.business_id = mc.business_id
            WHERE mc.distribution_rule = 'VIP_SCAN'
              AND mc.mechanic IN ('promotion', 'buy_x_get_y', 'stamp_card', 'tier_perk')
              AND mc.status = 'active'
              AND (mc.expiry_date IS NULL OR mc.expiry_date > now())
              AND COALESCE(mc.remaining_quantity, 0) > 0
              AND (v_region IS NULL OR lower(b.region) = lower(v_region))
              -- Staff don't see their own business's counter offers.
              AND NOT public.is_business_team_member(v_uid, mc.business_id)
            ORDER BY sort_group, mc.created_at DESC
            LIMIT 60
        ) o
    ), '[]'::jsonb);
END;
$function$;

REVOKE ALL ON FUNCTION public.get_offers_near_me(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_offers_near_me(text) TO authenticated, service_role;
