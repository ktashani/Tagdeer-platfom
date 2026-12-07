-- ============================================================================
-- Migration: Harden Loyalty Coupon Reward Pool & Enable Free Starter Campaign
--
-- Seals 4 architectural & governance gaps:
--   1. Anti-Bribery (Fair Judge): submit_vote excludes mc.business_id <> p_business_id
--      so the neutral Community Discovery Pool can NEVER award a coupon for the exact
--      business the user just voted on.
--   2. Wallet Parity: submit_vote requires BOTH v_new_gader >= 200 AND
--      v_profile_phone_verified = TRUE before dropping pool rewards (matching WalletTab).
--   3. Free Starter Loyalty Campaign: claimed Free-tier merchants can now launch
--      1 active Starter Campaign (up to 25 coupons, target_tier = 'ALL') to drive
--      brand-new foot traffic & sales while keeping the broad community pool healthy.
--      Pro tier gets up to 3 active campaigns (all VIP tiers); Enterprise gets unlimited.
--   4. DB-level BEFORE INSERT/UPDATE trigger on public.merchant_coupons enforces tier
--      campaign limits, Free quantity cap (25), and Free target_tier = 'ALL' even if
--      called directly via PostgREST.
--
-- Idempotent: safe to re-run on Production and Staging.
-- ============================================================================

BEGIN;

-- 1. Upgrade enforce_subscription_campaign_limits with backward-compatible defaults
DROP FUNCTION IF EXISTS public.enforce_subscription_campaign_limits(uuid);
DROP FUNCTION IF EXISTS public.enforce_subscription_campaign_limits(uuid, integer, text, text);

CREATE OR REPLACE FUNCTION public.enforce_subscription_campaign_limits(
    p_business_id uuid,
    p_quantity integer DEFAULT NULL,
    p_target_tier text DEFAULT NULL,
    p_distribution_rule text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_merchant_id UUID;
    v_active_campaigns INTEGER;
    v_sub_tier TEXT;
BEGIN
    SELECT claimed_by INTO v_merchant_id
    FROM public.businesses
    WHERE id = p_business_id;

    IF v_merchant_id IS NULL THEN
        RETURN jsonb_build_object(
            'success', false,
            'error', 'Business must be claimed and verified before launching loyalty campaigns.'
        );
    END IF;

    SELECT tier INTO v_sub_tier
    FROM public.subscriptions
    WHERE profile_id = v_merchant_id
      AND status IN ('Active', 'Expiring Soon', 'Grace Period')
    ORDER BY created_at DESC
    LIMIT 1;

    v_sub_tier := COALESCE(v_sub_tier, 'Free');

    SELECT COUNT(*) INTO v_active_campaigns
    FROM public.merchant_coupons
    WHERE business_id = p_business_id
      AND status = 'active';

    -- Free Starter Tier: 1 active campaign, max 25 coupons, ALL community tier
    IF v_sub_tier = 'Free' THEN
        IF v_active_campaigns >= 1 THEN
            RETURN jsonb_build_object(
                'success', false,
                'tier', 'Free',
                'max_campaigns', 1,
                'max_quantity', 25,
                'error', 'Free Starter tier includes 1 active loyalty campaign (up to 25 coupons). Pause your current campaign or upgrade to Pro for up to 3 active campaigns.'
            );
        END IF;

        IF p_quantity IS NOT NULL AND p_quantity > 25 THEN
            RETURN jsonb_build_object(
                'success', false,
                'tier', 'Free',
                'max_campaigns', 1,
                'max_quantity', 25,
                'error', 'Free Starter loyalty campaigns support up to 25 coupons. Upgrade to Pro for larger campaigns.'
            );
        END IF;

        IF p_target_tier IS NOT NULL AND p_target_tier <> 'ALL' THEN
            RETURN jsonb_build_object(
                'success', false,
                'tier', 'Free',
                'max_campaigns', 1,
                'max_quantity', 25,
                'error', 'Free Starter campaigns target All Unlocked Community Members (ALL). Upgrade to Pro for Silver/Gold/VIP-only targeting.'
            );
        END IF;

        RETURN jsonb_build_object(
            'success', true,
            'tier', 'Free',
            'max_campaigns', 1,
            'max_quantity', 25,
            'allowed_tiers', jsonb_build_array('ALL')
        );
    END IF;

    -- Pro Tier: up to 3 active campaigns, unrestricted quantity & VIP tier targeting
    IF v_sub_tier = 'Pro' THEN
        IF v_active_campaigns >= 3 THEN
            RETURN jsonb_build_object(
                'success', false,
                'tier', 'Pro',
                'max_campaigns', 3,
                'error', 'Pro tier merchants are limited to 3 active loyalty campaigns per business. Pause a campaign or upgrade to Enterprise for unlimited campaigns.'
            );
        END IF;

        RETURN jsonb_build_object(
            'success', true,
            'tier', 'Pro',
            'max_campaigns', 3,
            'max_quantity', NULL
        );
    END IF;

    -- Enterprise Tier: Unlimited
    RETURN jsonb_build_object(
        'success', true,
        'tier', v_sub_tier,
        'max_campaigns', -1,
        'max_quantity', NULL
    );
END;
$function$;

GRANT EXECUTE ON FUNCTION public.enforce_subscription_campaign_limits(uuid, integer, text, text) TO authenticated, service_role;

-- 2. DB-level BEFORE INSERT / UPDATE trigger sealing direct PostgREST bypasses
CREATE OR REPLACE FUNCTION public.enforce_merchant_coupon_tier_rules()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_merchant_id UUID;
    v_sub_tier TEXT;
    v_other_active INT;
BEGIN
    -- Allow backend/admin service_role migrations or maintenance
    IF COALESCE(auth.role(), '') = 'service_role' THEN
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

    IF v_sub_tier = 'Free' THEN
        IF COALESCE(NEW.initial_quantity, 0) > 25 OR COALESCE(NEW.remaining_quantity, 0) > 25 THEN
            RAISE EXCEPTION 'Free Starter loyalty campaigns are limited to a maximum of 25 coupons.';
        END IF;

        IF COALESCE(NEW.target_tier, 'ALL') <> 'ALL' THEN
            RAISE EXCEPTION 'Free Starter loyalty campaigns must target ALL unlocked community members.';
        END IF;

        IF COALESCE(NEW.status, 'active') = 'active' THEN
            SELECT COUNT(*) INTO v_other_active
            FROM public.merchant_coupons
            WHERE business_id = NEW.business_id
              AND status = 'active'
              AND (TG_OP = 'INSERT' OR id <> NEW.id);

            IF v_other_active >= 1 THEN
                RAISE EXCEPTION 'Free Starter tier allows 1 active loyalty campaign per business. Pause your active campaign or upgrade to Pro.';
            END IF;
        END IF;
    ELSIF v_sub_tier = 'Pro' THEN
        IF COALESCE(NEW.status, 'active') = 'active' THEN
            SELECT COUNT(*) INTO v_other_active
            FROM public.merchant_coupons
            WHERE business_id = NEW.business_id
              AND status = 'active'
              AND (TG_OP = 'INSERT' OR id <> NEW.id);

            IF v_other_active >= 3 THEN
                RAISE EXCEPTION 'Pro tier allows up to 3 active loyalty campaigns per business. Upgrade to Enterprise for unlimited campaigns.';
            END IF;
        END IF;
    END IF;

    RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_enforce_merchant_coupon_tier_rules ON public.merchant_coupons;
CREATE TRIGGER trg_enforce_merchant_coupon_tier_rules
    BEFORE INSERT OR UPDATE ON public.merchant_coupons
    FOR EACH ROW
    EXECUTE FUNCTION public.enforce_merchant_coupon_tier_rules();

-- 3. Harden submit_vote:
--    a) Neutral Cross-Discovery Pool: mc.business_id <> p_business_id (ZERO self-review bribery)
--    b) Wallet Parity Gate: v_new_gader >= 200 AND v_profile_phone_verified = TRUE
CREATE OR REPLACE FUNCTION public.submit_vote(
    p_business_id uuid,
    p_interaction_type text,
    p_reason_text text DEFAULT NULL::text,
    p_profile_id uuid DEFAULT NULL::uuid,
    p_fingerprint text DEFAULT NULL::text,
    p_is_flagged boolean DEFAULT false,
    p_receipt_url text DEFAULT NULL::text
)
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
    END IF;

    -- B. SHIELD ENFORCEMENT
    SELECT COALESCE(b.shield_level, 0), b.claimed_by
    INTO v_shield_level, v_claimed_by
    FROM public.businesses b
    WHERE b.id = p_business_id;

    IF v_shield_level >= 1 AND p_interaction_type = 'complain' THEN
        IF p_profile_id IS NULL OR NOT v_profile_phone_verified THEN
            RETURN jsonb_build_object('error', 'shield_requires_verification');
        END IF;
    END IF;

    IF v_shield_level >= 2 AND p_interaction_type = 'complain' THEN
        IF p_receipt_url IS NULL OR p_receipt_url = '' THEN
            RETURN jsonb_build_object('error', 'shield_requires_receipt');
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

        IF v_profile_gader IS NOT NULL THEN
            IF v_profile_gader >= 20000 THEN
                v_weight := v_weight * 2.5;
            ELSIF v_profile_gader >= 5000 THEN
                v_weight := v_weight * 2.0;
            ELSIF v_profile_gader >= 1000 THEN
                v_weight := v_weight * 1.5;
            END IF;
        END IF;
    ELSE
        v_weight := 0.25;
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
        created_at
    ) VALUES (
        p_business_id,
        p_interaction_type,
        p_reason_text,
        p_profile_id,
        p_fingerprint,
        v_weight,
        p_is_flagged,
        p_receipt_url,
        v_now
    )
    RETURNING id INTO v_log_id;

    -- G. AWARD GADER POINTS (+10 per vote) & NEUTRAL CROSS-DISCOVERY COUPON POOL
    v_new_gader := NULL;
    IF p_profile_id IS NOT NULL THEN
        UPDATE public.profiles
        SET gader_points = COALESCE(gader_points, 0) + 10
        WHERE id = p_profile_id
        RETURNING gader_points INTO v_new_gader;

        -- Wallet Parity Gate: requires BOTH 200+ Gader AND verified phone (and unflagged log)
        IF v_new_gader >= 200 AND v_profile_phone_verified = TRUE AND NOT COALESCE(p_is_flagged, FALSE) THEN
            DECLARE
                v_weekly_logs INT;
                v_difficulty INT;
                v_coupons_this_week INT;
                v_threshold INT;
                v_selected_campaign_id UUID;
                v_business_name TEXT;
                v_discount_val NUMERIC;
                v_offer_type TEXT;
                v_serial TEXT;
            BEGIN
                SELECT weekly_log_count, coupon_difficulty_level, coupons_earned_this_week
                INTO v_weekly_logs, v_difficulty, v_coupons_this_week
                FROM public.profiles WHERE id = p_profile_id;

                IF COALESCE(v_coupons_this_week, 0) < 2 THEN
                    v_threshold := 3 + COALESCE(v_difficulty, 1);

                    IF COALESCE(v_weekly_logs, 0) + 1 >= v_threshold THEN
                        SELECT mc.id, b.name, mc.discount_value, mc.offer_type
                        INTO v_selected_campaign_id, v_business_name, v_discount_val, v_offer_type
                        FROM public.merchant_coupons mc
                        JOIN public.businesses b ON b.id = mc.business_id
                        WHERE mc.status = 'active'
                          AND mc.remaining_quantity > 0
                          AND (mc.expiry_date IS NULL OR mc.expiry_date > v_now)
                          AND mc.distribution_rule = 'PUBLIC_POOL'
                          -- Fair Judge Anti-Bribery Rule: NEVER award a coupon for the same business just voted on
                          AND mc.business_id <> p_business_id
                          AND (
                              mc.target_tier = 'ALL' OR
                              (mc.target_tier = 'VIP_ONLY' AND v_new_gader >= 20000) OR
                              (mc.target_tier = 'GOLD_ONLY' AND v_new_gader >= 5000) OR
                              (mc.target_tier = 'SILVER_ONLY' AND v_new_gader >= 1000) OR
                              (mc.target_tier = 'BRONZE_ONLY' AND v_new_gader < 1000)
                          )
                        ORDER BY
                          (EXISTS (SELECT 1 FROM public.logs l WHERE l.business_id = mc.business_id AND l.profile_id = p_profile_id)) ASC,
                          (EXISTS (SELECT 1 FROM public.user_coupons uc JOIN public.merchant_coupons mc2 ON uc.campaign_id = mc2.id WHERE mc2.business_id = mc.business_id AND uc.user_id = p_profile_id AND uc.status = 'REDEEMED')) ASC,
                          RANDOM()
                        LIMIT 1;

                        IF v_selected_campaign_id IS NOT NULL THEN
                            v_serial := public.generate_coupon_serial(v_business_name);

                            INSERT INTO public.user_coupons (campaign_id, user_id, serial_code, source, status, valid_until)
                            VALUES (v_selected_campaign_id, p_profile_id, v_serial, 'POOL', 'ACTIVE', v_now + INTERVAL '30 days');

                            UPDATE public.merchant_coupons
                            SET remaining_quantity = remaining_quantity - 1,
                                claimed_count = COALESCE(claimed_count, 0) + 1
                            WHERE id = v_selected_campaign_id;

                            INSERT INTO public.coupon_audit_log (coupon_id, profile_id, business_id, serial_code, trigger_type, difficulty_level, weight_at_creation)
                            VALUES (v_selected_campaign_id, p_profile_id, p_business_id, v_serial, 'vote_reward', v_difficulty, v_weight);

                            UPDATE public.profiles SET
                                weekly_log_count = 0,
                                coupon_difficulty_level = COALESCE(coupon_difficulty_level, 1) + 1,
                                coupons_earned_this_week = COALESCE(coupons_earned_this_week, 0) + 1
                            WHERE id = p_profile_id;

                            v_coupon_awarded := jsonb_build_object(
                                'campaign_id', v_selected_campaign_id,
                                'serial', v_serial,
                                'business', v_business_name,
                                'discount_value', v_discount_val,
                                'offer_type', v_offer_type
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
            END;
        END IF;
    END IF;

    RETURN jsonb_build_object(
        'log_id', v_log_id,
        'weight', v_weight,
        'created_at', v_now,
        'new_gader_total', v_new_gader,
        'past_vote_count', v_past_vote_count,
        'reason_text', p_reason_text,
        'profile_id', p_profile_id,
        'fingerprint', p_fingerprint,
        'coupon_awarded', v_coupon_awarded
    );
END;
$function$;

-- 4. Update platform_config tier_pricing so Free reflects Starter Campaign (1 campaign, up to 25 coupons) & Pro reflects 3 campaigns
UPDATE public.platform_config
SET value = (
    SELECT jsonb_agg(
        CASE
            WHEN elem->>'id' = 'free' THEN
                jsonb_set(
                    jsonb_set(
                        jsonb_set(
                            elem,
                            '{allocations,max_campaigns}',
                            '1'::jsonb
                        ),
                        '{features}',
                        '["1 Business Location", "1 Free Starter Loyalty Campaign (Up to 25 Coupons)", "Accept & Reply to Community Tagdeer", "Digital Gader Card QR Standee"]'::jsonb
                    ),
                    '{features_ar}',
                    '["فرع تجاري واحد", "حملة كوبونات ولاء مجانية للبدء (حتى 25 كوبوناً لجذب زوار جدد)", "استقبال والرد على تقديرات المجتمع", "لوحة رمز QR لبطاقة القَدْر الرقمية"]'::jsonb
                )
            WHEN elem->>'id' = 'pro' THEN
                jsonb_set(
                    jsonb_set(
                        jsonb_set(
                            elem,
                            '{allocations,max_campaigns}',
                            '3'::jsonb
                        ),
                        '{features}',
                        '["Unlimited Locations", "Up to 3 Active Loyalty Campaigns & VIP Targeting", "Team Management & Storefront Builder", "Priority Support & Analytics"]'::jsonb
                    ),
                    '{features_ar}',
                    '["فروع غير محدودة", "حتى 3 حملات كوبونات ولاء نشطة واستهداف فئات VIP", "إدارة الفريق ومنشئ الصفحة التجارية", "دعم أولوية وتحليلات متقدمة"]'::jsonb
                )
            WHEN elem->>'id' = 'enterprise' THEN
                jsonb_set(
                    elem,
                    '{features_ar}',
                    '["فروع وحملات كوبونات ولاء غير محدودة", "درع الثقة وصندوق الحلول الخاص للشكاوى", "تقارير مخصصة وربط برمجي (API)", "مدير حساب مخصص"]'::jsonb
                )
            ELSE elem
        END
    )
    FROM jsonb_array_elements(value) AS elem
),
updated_at = NOW()
WHERE key = 'tier_pricing';

COMMIT;
