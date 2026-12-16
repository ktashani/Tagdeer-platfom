-- Rollback for 20270111000100_plans_one_list.sql
-- Removes the plan-list sync, the quota triggers and owner_quota, and puts back
-- the earlier bodies of the functions this file replaced. The plan list
-- (platform_config.tier_pricing) and subscription_tiers rows are left as they
-- are; edit them in admin settings if the old wording is wanted back.

BEGIN;

DROP TRIGGER IF EXISTS trg_sync_plan_list ON public.platform_config;
DROP TRIGGER IF EXISTS trg_apply_plan_quotas ON public.subscriptions;
DROP TRIGGER IF EXISTS trg_enforce_ribbon_quota ON public.business_ribbons;
DROP TRIGGER IF EXISTS trg_enforce_team_quota ON public.business_team_members;

CREATE OR REPLACE FUNCTION public.admin_confirm_payment(p_txn_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
    v_txn RECORD;
    v_quotas JSONB;
    v_duration_days INTEGER;
    v_duration_text TEXT;
BEGIN
    IF NOT public.is_platform_admin() THEN
        RAISE EXCEPTION 'Unauthorized' USING ERRCODE = 'P0001';
    END IF;

    SELECT * INTO v_txn FROM public.transactions WHERE id = p_txn_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Transaction not found' USING ERRCODE = 'P0002';
    END IF;
    IF v_txn.status != 'pending' THEN
        RAISE EXCEPTION 'Transaction is not pending (status: %)', v_txn.status USING ERRCODE = 'P0003';
    END IF;

    BEGIN
        SELECT allocations INTO v_quotas
        FROM public.subscription_tiers
        WHERE LOWER(name) = LOWER(v_txn.requested_tier)
        LIMIT 1;
    EXCEPTION WHEN undefined_table THEN
        v_quotas := NULL;
    END;
    v_quotas := COALESCE(v_quotas, '{}'::jsonb);

    v_duration_text := COALESCE(v_txn.duration, 'Month 1');
    v_duration_days := CASE
        WHEN v_duration_text ~* '(\d+)' THEN
            (regexp_match(v_duration_text, '(\d+)'))[1]::INTEGER * 30
        ELSE 30
    END;
    IF v_duration_text ~* 'day' THEN
        v_duration_days := (regexp_match(v_duration_text, '(\d+)'))[1]::INTEGER;
    END IF;

    UPDATE public.transactions
    SET status = 'completed',
        confirmed_by = auth.uid(),
        confirmed_at = NOW(),
        updated_at = NOW()
    WHERE id = p_txn_id;

    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema='public' AND table_name='subscriptions' AND column_name='profile_id'
    ) THEN
        IF EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema='public' AND table_name='subscriptions' AND column_name='quotas'
        ) THEN
            INSERT INTO public.subscriptions (business_id, profile_id, tier, status, expires_at, quotas)
            VALUES (v_txn.business_id, v_txn.owner_id, v_txn.requested_tier,
                    'Active', NOW() + (v_duration_days || ' days')::interval, v_quotas)
            ON CONFLICT (profile_id)
            DO UPDATE SET
                tier = EXCLUDED.tier,
                status = 'Active',
                expires_at = EXCLUDED.expires_at,
                business_id = EXCLUDED.business_id,
                quotas = EXCLUDED.quotas;
        ELSE
            INSERT INTO public.subscriptions (business_id, profile_id, tier, status, expires_at)
            VALUES (v_txn.business_id, v_txn.owner_id, v_txn.requested_tier,
                    'Active', NOW() + (v_duration_days || ' days')::interval)
            ON CONFLICT (profile_id)
            DO UPDATE SET
                tier = EXCLUDED.tier,
                status = 'Active',
                expires_at = EXCLUDED.expires_at,
                business_id = EXCLUDED.business_id;
        END IF;
    ELSE
        INSERT INTO public.subscriptions (business_id, tier, status, expires_at)
        VALUES (v_txn.business_id, v_txn.requested_tier,
                'Active', NOW() + (v_duration_days || ' days')::interval)
        ON CONFLICT (business_id)
        DO UPDATE SET
            tier = EXCLUDED.tier,
            status = 'Active',
            expires_at = EXCLUDED.expires_at;
    END IF;

    INSERT INTO public.payment_audit_log (entity_type, entity_id, action, actor_id, metadata)
    VALUES ('transaction', p_txn_id, 'confirmed', auth.uid(),
            jsonb_build_object(
                'tier', v_txn.requested_tier,
                'amount', v_txn.amount,
                'duration_days', v_duration_days,
                'merchant_id', v_txn.owner_id
            ));

    BEGIN
        INSERT INTO public.notifications (user_id, type, title, body)
        VALUES (v_txn.owner_id, 'payment_confirmed',
                'تمت الموافقة على طلب الترقية ✅',
                'تم تفعيل اشتراك ' || v_txn.requested_tier || ' لمدة ' || v_duration_days || ' يوم. مبروك!');
    EXCEPTION WHEN undefined_table THEN NULL;
              WHEN undefined_column THEN NULL;
    END;

    RETURN jsonb_build_object(
        'success', true,
        'txn_id', p_txn_id,
        'tier', v_txn.requested_tier,
        'duration_days', v_duration_days,
        'expires_at', NOW() + (v_duration_days || ' days')::interval
    );
END;
$function$;

CREATE OR REPLACE FUNCTION public.enforce_location_quota()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
    v_current_count INTEGER;
    v_max_locations INTEGER;
    v_quotas JSONB;
BEGIN
    -- Only trigger when claimed_by is being set to a non-NULL value
    IF NEW.claimed_by IS NULL THEN
        RETURN NEW;
    END IF;

    -- Skip if claimed_by isn't actually changing (UPDATE with same value)
    IF TG_OP = 'UPDATE' AND OLD.claimed_by IS NOT DISTINCT FROM NEW.claimed_by THEN
        RETURN NEW;
    END IF;

    -- Admin bypass: platform admins can assign businesses freely
    -- (e.g., during bulk imports or manual overrides)
    IF EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = NEW.claimed_by
        AND role IN ('super_admin', 'admin', 'assistant_admin')
    ) THEN
        RETURN NEW;
    END IF;

    -- Count how many businesses this user already claims
    -- (exclude the current row if this is an UPDATE)
    SELECT COUNT(*) INTO v_current_count
    FROM public.businesses
    WHERE claimed_by = NEW.claimed_by
      AND id IS DISTINCT FROM NEW.id;

    -- Look up their subscription quota
    SELECT quotas INTO v_quotas
    FROM public.subscriptions
    WHERE profile_id = NEW.claimed_by
      AND status IN ('Active', 'Expiring Soon', 'Grace Period')
    ORDER BY
        CASE status
            WHEN 'Active' THEN 1
            WHEN 'Expiring Soon' THEN 2
            WHEN 'Grace Period' THEN 3
        END
    LIMIT 1;

    -- Extract max_locations from JSONB, default to 1 (Free tier)
    v_max_locations := COALESCE((v_quotas->>'max_locations')::INTEGER, 1);

    -- -1 means unlimited (Enterprise tier)
    IF v_max_locations = -1 THEN
        RETURN NEW;
    END IF;

    -- Enforce the limit
    IF v_current_count >= v_max_locations THEN
        RAISE EXCEPTION 'Location quota exceeded: you have % of % allowed locations. Upgrade your plan to add more.',
            v_current_count, v_max_locations
        USING ERRCODE = 'P0001',
              HINT = 'Upgrade your subscription tier to increase the location quota.';
    END IF;

    RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.enforce_claim_quota()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
    v_max_locations integer;
    v_current_count integer;
BEGIN
    IF NEW.status <> 'pending' THEN
        RETURN NEW;
    END IF;
    IF TG_OP = 'UPDATE' AND OLD.status IN ('pending', 'missing_docs', 'approved') THEN
        RETURN NEW;
    END IF;

    SELECT COALESCE((s.quotas->>'max_locations')::int, 1)
    INTO v_max_locations
    FROM public.subscriptions s
    WHERE s.profile_id = NEW.user_id
      AND s.status IN ('Active', 'Expiring Soon', 'Grace Period')
    ORDER BY s.expires_at DESC NULLS LAST
    LIMIT 1;

    v_max_locations := COALESCE(v_max_locations, 1);

    SELECT count(*) INTO v_current_count
    FROM public.business_claims
    WHERE user_id = NEW.user_id
      AND status IN ('pending', 'missing_docs', 'approved')
      AND id <> NEW.id;

    IF v_current_count >= v_max_locations THEN
        RAISE EXCEPTION 'QUOTA_EXCEEDED: You have reached your tier limit of % locations', v_max_locations
            USING ERRCODE = '23514';
    END IF;

    RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.enforce_subscription_campaign_limits(p_business_id uuid, p_quantity integer DEFAULT NULL::integer, p_target_tier text DEFAULT NULL::text, p_distribution_rule text DEFAULT NULL::text, p_mechanic text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_merchant_id UUID;
    v_active_same_channel INTEGER;
    v_sub_tier TEXT;
    v_limit INTEGER;
    v_rule TEXT := COALESCE(p_distribution_rule, 'PUBLIC_POOL');
    v_mechanic TEXT := COALESCE(p_mechanic, 'coupon');
    v_err TEXT;
    v_allowed_mechanics jsonb;
BEGIN
    SELECT claimed_by INTO v_merchant_id
    FROM public.businesses
    WHERE id = p_business_id;

    IF v_merchant_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Business must be claimed and verified before launching loyalty campaigns.');
    END IF;

    SELECT tier INTO v_sub_tier
    FROM public.subscriptions
    WHERE profile_id = v_merchant_id
      AND status IN ('Active', 'Expiring Soon', 'Grace Period')
    ORDER BY created_at DESC
    LIMIT 1;
    v_sub_tier := COALESCE(v_sub_tier, 'Free');
    v_limit := public._campaign_channel_limit(v_sub_tier);
    v_allowed_mechanics := CASE WHEN v_sub_tier = 'Free'
        THEN jsonb_build_array('coupon')
        ELSE jsonb_build_array('coupon', 'promotion', 'buy_x_get_y', 'stamp_card', 'tier_perk')
    END;

    v_err := public._mechanic_channel_error(v_mechanic, v_rule);
    IF v_err IS NOT NULL THEN
        RETURN jsonb_build_object('success', false, 'tier', v_sub_tier, 'channel', v_rule,
            'mechanic', v_mechanic, 'allowed_mechanics', v_allowed_mechanics, 'error', v_err);
    END IF;

    IF v_sub_tier = 'Free' AND v_mechanic <> 'coupon' THEN
        RETURN jsonb_build_object('success', false, 'tier', 'Free', 'max_campaigns', v_limit, 'max_quantity', 25,
            'mechanic', v_mechanic, 'allowed_mechanics', v_allowed_mechanics,
            'error', 'Promotions, Buy X get Y, stamp cards and tier perks need the Pro plan.');
    END IF;

    IF v_sub_tier = 'Free' THEN
        IF p_quantity IS NOT NULL AND p_quantity > 25 THEN
            RETURN jsonb_build_object('success', false, 'tier', 'Free', 'max_campaigns', v_limit, 'max_quantity', 25,
                'error', 'Free Starter loyalty campaigns support up to 25 coupons. Upgrade to Pro for larger campaigns.');
        END IF;
        IF p_target_tier IS NOT NULL AND p_target_tier <> 'ALL' THEN
            RETURN jsonb_build_object('success', false, 'tier', 'Free', 'max_campaigns', v_limit, 'max_quantity', 25,
                'error', 'Free Starter campaigns target All Unlocked Community Members (ALL). Upgrade to Pro for Silver/Gold/VIP-only targeting.');
        END IF;
    END IF;

    -- Apology (RESOLUTION_ONLY) campaigns are never counted against the plan.
    IF v_rule <> 'RESOLUTION_ONLY' AND v_limit >= 0 THEN
        SELECT COUNT(*) INTO v_active_same_channel
        FROM public.merchant_coupons
        WHERE business_id = p_business_id
          AND status = 'active'
          AND distribution_rule = v_rule;

        IF v_active_same_channel >= v_limit THEN
            RETURN jsonb_build_object(
                'success', false,
                'tier', v_sub_tier,
                'max_campaigns', v_limit,
                'channel', v_rule,
                'error', format(
                    '%s plan allows %s active %s campaign(s) per business. Pause one or upgrade your plan.',
                    v_sub_tier, v_limit,
                    CASE v_rule WHEN 'VIP_SCAN' THEN 'walk-in' ELSE 'community pool' END
                )
            );
        END IF;
    END IF;

    RETURN jsonb_build_object(
        'success', true,
        'tier', v_sub_tier,
        'max_campaigns', v_limit,
        'channel', v_rule,
        'mechanic', v_mechanic,
        'allowed_mechanics', v_allowed_mechanics,
        'max_quantity', CASE WHEN v_sub_tier = 'Free' THEN 25 ELSE NULL END,
        'allowed_tiers', CASE WHEN v_sub_tier = 'Free' THEN jsonb_build_array('ALL') ELSE NULL END
    );
END;
$function$;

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

DROP FUNCTION IF EXISTS public.sync_plan_list();
DROP FUNCTION IF EXISTS public.apply_plan_quotas();
DROP FUNCTION IF EXISTS public.enforce_ribbon_quota();
DROP FUNCTION IF EXISTS public.enforce_team_quota();
DROP FUNCTION IF EXISTS public.owner_quota(uuid, text);
DROP FUNCTION IF EXISTS public.plan_allocations(text);

COMMIT;
