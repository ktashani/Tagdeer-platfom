-- PL-2 Fair receipt checks (owner decision D-24, 2026-12-16).
-- Receipt checks are free for every shop and apply the same way to praise and
-- complaints. Owners pick a level with set_receipt_check(); paid shields are gone.
-- Review receipt photos are kept private (admins only); the public review row
-- only says a receipt is attached. Idempotent.

-- 1. Private receipt photos ----------------------------------------------------
CREATE TABLE IF NOT EXISTS public.review_receipts (
    log_id      bigint PRIMARY KEY REFERENCES public.logs(id) ON DELETE CASCADE,
    business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    profile_id  uuid,
    object_key  text NOT NULL CHECK (object_key ~ '^review_receipts/[0-9a-f-]{36}\.(jpg|jpeg|png|webp|heic|heif)$'),
    created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS review_receipts_business_idx ON public.review_receipts (business_id, created_at DESC);
ALTER TABLE public.review_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.review_receipts FROM anon, authenticated;
GRANT SELECT ON public.review_receipts TO authenticated;
GRANT ALL ON public.review_receipts TO service_role;
DROP POLICY IF EXISTS review_receipts_admin_read ON public.review_receipts;
CREATE POLICY review_receipts_admin_read ON public.review_receipts
    FOR SELECT TO authenticated USING (public.is_platform_admin());

-- 2. Votes: the same rule for praise and complaints ----------------------------
CREATE OR REPLACE FUNCTION public.submit_vote(p_business_id uuid, p_interaction_type text, p_reason_text text DEFAULT NULL::text, p_profile_id uuid DEFAULT NULL::uuid, p_fingerprint text DEFAULT NULL::text, p_is_flagged boolean DEFAULT false, p_receipt_url text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_log_id BIGINT;
    v_weight NUMERIC := 1.0;
    v_now TIMESTAMPTZ := NOW();
    v_cooldown_count INT;
    v_anon_count INT;
    v_past_vote_count INT := 0;
    v_new_gader INT;
    v_profile_role TEXT;
    v_profile_gader INT;
    v_profile_phone_verified BOOLEAN := FALSE;
    v_shield_level INT := 0;
    v_claimed_by UUID;
    v_coupon_awarded JSONB := NULL;
    v_profile_tier TEXT := 'Guest';
    v_member_tier TEXT;
    v_gader_award NUMERIC := 0;
    v_min_reward_gader INT;
    v_real_comment BOOLEAN := FALSE;
BEGIN
    -- A0. AUTHENTICATION SPOOF GUARD
    IF p_profile_id IS NOT NULL
       AND COALESCE(auth.role(), '') <> 'service_role'
       AND (auth.uid() IS NULL OR p_profile_id <> auth.uid()) THEN
        RETURN jsonb_build_object('error', 'unauthorized_profile');
    END IF;

    -- A. PROFILE LOOKUP & MERCHANT BLOCK
    IF p_profile_id IS NOT NULL THEN
        SELECT role::TEXT, gader_points, COALESCE(phone_verified, FALSE)
        INTO v_profile_role, v_profile_gader, v_profile_phone_verified
        FROM public.profiles
        WHERE id = p_profile_id;

        IF v_profile_role = 'merchant' THEN
            RETURN jsonb_build_object('error', 'Merchant accounts cannot vote');
        END IF;

        -- G3: the member's tier (Gader plus its gate) drives weight and earning.
        v_profile_tier := COALESCE(public.member_tier_of(p_profile_id), 'Guest');
    END IF;

    -- B. RECEIPT CHECKS (D-24): free for every shop and the same rule for praise
    -- and complaints. Level 1 = signed-in member with a verified phone; level 2
    -- = that plus a receipt photo, kept private in review_receipts.
    SELECT COALESCE(b.shield_level, 0), b.claimed_by
    INTO v_shield_level, v_claimed_by
    FROM public.businesses b
    WHERE b.id = p_business_id;

    IF v_shield_level >= 1 THEN
        IF p_profile_id IS NULL OR NOT v_profile_phone_verified THEN
            RETURN jsonb_build_object('error', 'shield_requires_verification');
        END IF;
    END IF;

    IF v_shield_level >= 2 THEN
        IF p_receipt_url IS NULL OR p_receipt_url = '' THEN
            RETURN jsonb_build_object('error', 'shield_requires_receipt');
        END IF;
    END IF;

    IF p_receipt_url IS NOT NULL AND p_receipt_url <> '' THEN
        IF p_profile_id IS NULL
           OR p_receipt_url !~ '^review_receipts/[0-9a-f-]{36}\.(jpg|jpeg|png|webp|heic|heif)$' THEN
            RETURN jsonb_build_object('error', 'invalid_receipt');
        END IF;
    END IF;

    -- C. ANONYMOUS DAILY LIMIT (5 votes / 24 hours)
    IF p_profile_id IS NULL AND p_fingerprint IS NOT NULL THEN
        SELECT COUNT(*) INTO v_anon_count
        FROM public.logs
        WHERE fingerprint = p_fingerprint
          AND created_at > v_now - INTERVAL '24 hours';

        IF v_anon_count >= 5 THEN
            RETURN jsonb_build_object('error', 'anonymous_daily_limit');
        END IF;
    END IF;

    -- D. 24-HOUR SAME-BUSINESS COOLDOWN
    IF p_profile_id IS NOT NULL THEN
        SELECT COUNT(*) INTO v_cooldown_count
        FROM public.logs
        WHERE business_id = p_business_id
          AND profile_id = p_profile_id
          AND created_at > v_now - INTERVAL '24 hours';
    ELSE
        SELECT COUNT(*) INTO v_cooldown_count
        FROM public.logs
        WHERE business_id = p_business_id
          AND fingerprint = p_fingerprint
          AND created_at > v_now - INTERVAL '24 hours';
    END IF;

    IF v_cooldown_count > 0 THEN
        RETURN jsonb_build_object('error', 'cooldown_active');
    END IF;

    -- E. WEIGHT CALCULATION (Tier Multipliers & 30-Day Diminishing Returns)
    IF p_profile_id IS NOT NULL THEN
        SELECT COUNT(*) INTO v_past_vote_count
        FROM public.logs
        WHERE business_id = p_business_id
          AND profile_id = p_profile_id
          AND created_at > v_now - INTERVAL '30 days';

        IF v_past_vote_count = 0 THEN
            v_weight := 1.0;
        ELSIF v_past_vote_count = 1 THEN
            v_weight := 0.5;
        ELSE
            v_weight := 0.25;
        END IF;

        -- G3: multiplier by tier, not raw Gader.
        IF public._tier_rank(v_profile_tier) >= 3 THEN
            v_weight := v_weight * 2.5;
        ELSIF public._tier_rank(v_profile_tier) = 2 THEN
            v_weight := v_weight * 2.0;
        ELSIF public._tier_rank(v_profile_tier) = 1 THEN
            v_weight := v_weight * 1.5;
        END IF;
    ELSE
        v_weight := 0.25;
    END IF;

    -- E2. COMMENT BONUS: a real comment from a verified phone weighs more.
    -- Checked before the insert, so the new vote is not compared with itself.
    IF p_profile_id IS NOT NULL
       AND v_profile_phone_verified = TRUE
       AND NOT COALESCE(p_is_flagged, FALSE)
       AND public._is_real_comment(p_reason_text, p_profile_id, p_business_id) THEN
        v_real_comment := TRUE;
        v_weight := v_weight * public._comment_bonus_number('weight', 1.25, 1, 3);
    END IF;

    -- F. INSERT LOG
    INSERT INTO public.logs (
        business_id,
        interaction_type,
        reason_text,
        profile_id,
        fingerprint,
        weight,
        is_flagged,
        receipt_url,
        comment_bonus,
        created_at
    ) VALUES (
        p_business_id,
        p_interaction_type,
        p_reason_text,
        p_profile_id,
        p_fingerprint,
        v_weight,
        p_is_flagged,
        -- The photo key stays private; the public review only shows that one exists.
        CASE WHEN COALESCE(p_receipt_url, '') <> '' THEN 'attached' END,
        v_real_comment,
        v_now
    )
    RETURNING id INTO v_log_id;

    IF COALESCE(p_receipt_url, '') <> '' THEN
        INSERT INTO public.review_receipts (log_id, business_id, profile_id, object_key)
        VALUES (v_log_id, p_business_id, p_profile_id, p_receipt_url)
        ON CONFLICT (log_id) DO NOTHING;
    END IF;

    -- G. AWARD GADER (G3: by tier, less for repeat votes here) & NEUTRAL CROSS-DISCOVERY COUPON POOL
    v_new_gader := NULL;
    IF p_profile_id IS NOT NULL THEN
        v_gader_award := public._vote_gader_for(v_profile_tier, v_past_vote_count);
        -- Comment bonus Gader: first vote at this business only. The daily and
        -- weekly caps still apply (gader_ledger_capture), as for any vote.
        IF v_real_comment AND v_past_vote_count = 0 THEN
            v_gader_award := v_gader_award + public._comment_bonus_number('gader', 5, 0, 100);
        END IF;

        IF v_gader_award > 0 THEN
            UPDATE public.profiles
            SET gader_points = COALESCE(gader_points, 0) + v_gader_award
            WHERE id = p_profile_id
            RETURNING gader_points, vip_tier INTO v_new_gader, v_member_tier;
        ELSE
            SELECT gader_points, vip_tier INTO v_new_gader, v_member_tier
            FROM public.profiles WHERE id = p_profile_id;
        END IF;
        v_member_tier := COALESCE(v_member_tier, v_profile_tier);

        -- Coupon level: Gader needed before pool coupons start (admin setting).
        v_min_reward_gader := public.min_gader_for_rewards();
        IF v_new_gader >= v_min_reward_gader AND v_profile_phone_verified = TRUE AND NOT COALESCE(p_is_flagged, FALSE) THEN
            DECLARE
                v_weekly_logs INT;
                v_difficulty INT;
                v_coupons_this_week INT;
                v_threshold INT;
                v_max_weekly INT := 1;
                v_second_min_gader INT := 500;
                v_weekly_cap INT := 1;
                v_selected_campaign_id UUID;
                v_issue_res JSONB;
            BEGIN
                SELECT COALESCE((SELECT TRIM(BOTH '"' FROM value::TEXT)::INT FROM public.platform_config WHERE key = 'max_coupons_per_week'), 1)
                INTO v_max_weekly;

                SELECT COALESCE((SELECT TRIM(BOTH '"' FROM value::TEXT)::INT FROM public.platform_config WHERE key = 'second_coupon_min_gader'), 500)
                INTO v_second_min_gader;

                v_weekly_cap := CASE
                    WHEN v_new_gader >= v_second_min_gader THEN GREATEST(v_max_weekly, 2)
                    ELSE v_max_weekly
                END;

                -- G3: pool coupons a week by tier (pool_coupons_per_week_by_tier);
                -- the rule above is the fallback when the setting is missing.
                v_weekly_cap := GREATEST(0, public._tier_json_number(
                    public._tier_config('pool_coupons_per_week_by_tier'),
                    ARRAY[public._tier_name(public._tier_rank(v_member_tier))],
                    v_weekly_cap))::int;

                SELECT weekly_log_count, coupon_difficulty_level, coupons_earned_this_week
                INTO v_weekly_logs, v_difficulty, v_coupons_this_week
                FROM public.profiles WHERE id = p_profile_id;

                IF COALESCE(v_coupons_this_week, 0) < v_weekly_cap THEN
                    v_threshold := 3 + COALESCE(v_difficulty, 1);

                    IF COALESCE(v_weekly_logs, 0) + 1 >= v_threshold THEN
                        SELECT mc.id
                        INTO v_selected_campaign_id
                        FROM public.merchant_coupons mc
                        WHERE mc.status = 'active'
                          AND mc.remaining_quantity > 0
                          AND (mc.expiry_date IS NULL OR mc.expiry_date > v_now)
                          AND mc.distribution_rule = 'PUBLIC_POOL'
                          -- Fair Judge Anti-Bribery Rule: NEVER award a coupon for the same business just voted on
                          AND mc.business_id <> p_business_id
                          -- P4: only mechanics that become wallet coupons, within each person's limit
                          AND mc.mechanic IN ('coupon', 'promotion', 'buy_x_get_y')
                          AND NOT public._program_person_limit_reached(mc.id, p_profile_id)
                          -- G3: first look. New pool coupons go to higher tiers first (pool_early_access).
                          AND public._pool_coupon_open_to(mc.created_at, v_member_tier, v_now)
                          AND (
                              mc.target_tier = 'ALL' OR
                              (mc.target_tier = 'VIP_ONLY' AND public._tier_rank(v_member_tier) >= 3) OR
                              (mc.target_tier = 'GOLD_ONLY' AND public._tier_rank(v_member_tier) >= 2) OR
                              (mc.target_tier = 'SILVER_ONLY' AND public._tier_rank(v_member_tier) >= 1) OR
                              (mc.target_tier = 'BRONZE_ONLY' AND public._tier_rank(v_member_tier) <= 0)
                          )
                        ORDER BY
                          (EXISTS (SELECT 1 FROM public.logs l WHERE l.business_id = mc.business_id AND l.profile_id = p_profile_id)) ASC,
                          (EXISTS (SELECT 1 FROM public.user_coupons uc JOIN public.merchant_coupons mc2 ON uc.campaign_id = mc2.id WHERE mc2.business_id = mc.business_id AND uc.user_id = p_profile_id AND uc.status = 'REDEEMED')) ASC,
                          RANDOM()
                        LIMIT 1;

                        IF v_selected_campaign_id IS NOT NULL THEN
                            v_issue_res := public._issue_coupon_from_campaign(
                                v_selected_campaign_id,
                                p_profile_id,
                                'POOL',
                                'vote_reward',
                                p_business_id,
                                v_difficulty,
                                v_weight
                            );

                            IF COALESCE((v_issue_res->>'success')::BOOLEAN, FALSE) THEN
                                UPDATE public.profiles SET
                                    weekly_log_count = 0,
                                    coupon_difficulty_level = COALESCE(coupon_difficulty_level, 1) + 1,
                                    coupons_earned_this_week = COALESCE(coupons_earned_this_week, 0) + 1,
                                    total_coupons_earned = COALESCE(total_coupons_earned, 0) + 1
                                WHERE id = p_profile_id;

                                v_coupon_awarded := jsonb_build_object(
                                    'campaign_id', v_selected_campaign_id,
                                    'serial', v_issue_res->>'serial',
                                    'business', v_issue_res->>'business_name',
                                    'title', v_issue_res->>'title',
                                    'item_name', v_issue_res->>'item_name',
                                    'discount_value', v_issue_res->'discount_value',
                                    'offer_type', v_issue_res->>'offer_type'
                                );
                            ELSE
                                UPDATE public.profiles SET weekly_log_count = COALESCE(weekly_log_count, 0) + 1 WHERE id = p_profile_id;
                            END IF;
                        ELSE
                            UPDATE public.profiles SET weekly_log_count = COALESCE(weekly_log_count, 0) + 1 WHERE id = p_profile_id;
                        END IF;
                    ELSE
                        UPDATE public.profiles SET weekly_log_count = COALESCE(weekly_log_count, 0) + 1 WHERE id = p_profile_id;
                    END IF;
                ELSE
                    UPDATE public.profiles SET weekly_log_count = COALESCE(weekly_log_count, 0) + 1 WHERE id = p_profile_id;
                END IF;
            END;
        END IF;
    END IF;

    RETURN jsonb_build_object(
        'log_id', v_log_id,
        'weight', v_weight,
        'created_at', v_now,
        'new_gader_total', v_new_gader,
        'gader_awarded', v_gader_award,
        'member_tier', v_member_tier,
        'past_vote_count', v_past_vote_count,
        'reason_text', p_reason_text,
        'profile_id', p_profile_id,
        'fingerprint', p_fingerprint,
        'coupon_awarded', v_coupon_awarded,
        'comment_bonus', v_real_comment
    );
END;
$function$
;

-- 3. Owners choose the check level, free ----------------------------------------
CREATE OR REPLACE FUNCTION public.set_receipt_check(p_business_id uuid, p_level int)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_owner uuid;
BEGIN
    IF p_level IS NULL OR p_level NOT IN (0, 1, 2) THEN
        RETURN jsonb_build_object('error', 'invalid_level');
    END IF;

    SELECT claimed_by INTO v_owner FROM public.businesses WHERE id = p_business_id;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('error', 'not_found');
    END IF;

    IF COALESCE(auth.role(), '') <> 'service_role'
       AND NOT public.is_platform_admin()
       AND (auth.uid() IS NULL OR v_owner IS DISTINCT FROM auth.uid()) THEN
        RETURN jsonb_build_object('error', 'not_owner');
    END IF;

    UPDATE public.businesses
       SET shield_level = p_level,
           is_shielded = (p_level > 0)
     WHERE id = p_business_id;

    RETURN jsonb_build_object('success', true, 'level', p_level);
END;
$$;
REVOKE ALL ON FUNCTION public.set_receipt_check(uuid, int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_receipt_check(uuid, int) TO authenticated, service_role;

-- 4. Old receipt keys in public reviews become the marker ----------------------
UPDATE public.logs SET receipt_url = 'attached'
WHERE receipt_url IS NOT NULL AND receipt_url <> 'attached';
