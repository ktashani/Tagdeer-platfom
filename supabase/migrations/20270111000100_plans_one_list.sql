-- Plans: one list, one set of limits (owner decision D-24, 2026-12-16).
--
-- Before this file there were two plan lists that disagreed:
--   * platform_config.tier_pricing  (edited in admin settings, read by the grant route)
--   * subscription_tiers            (read by payment confirmation and the upgrade form)
-- and a paid plan's limits were copied once, at payment time, from the second.
--
-- After this file:
--   1. platform_config.tier_pricing is the only list an admin edits. A trigger copies
--      it into subscription_tiers and switches off rows that are no longer in it
--      (the old "Growth" row).
--   2. The plan split the owner approved: Free / Pro 99 LYD / Business 299 LYD
--      (internal name stays "Enterprise", shown as "Business"), yearly = 10 months.
--      Paid plans sell growth tools; receipt checks (shields) are no longer sold.
--   3. A subscription's quotas always come from its plan: set on insert and on a
--      plan change, refreshed for live subscriptions when the plan list changes.
--   4. owner_quota(profile, key) = plan limit + active add-ons, used by the branch,
--      claim, campaign, ribbon and team limits.
--   5. Payment confirmation handles add-ons (they no longer replace the plan),
--      yearly payments (12 months) and renewals (time is added to what is left).
--
-- Idempotent. Rollback: supabase/rollback/20270111000100_plans_one_list_rollback.sql

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. The plan list
-- ---------------------------------------------------------------------------
INSERT INTO public.platform_config (key, value)
VALUES ('tier_pricing', $json$[
  {
    "id": "free", "name": "Free", "label": "Free", "name_ar": "مجانية",
    "price": 0, "price_yearly": 0, "duration": "monthly",
    "isActive": true, "isPopular": false, "isFree": true, "isFreebie": false, "originalPrice": null,
    "gracePeriodDays": 3,
    "description": "Everything a shop needs to look after its reputation.",
    "description_ar": "كل ما يحتاجه المحل للعناية بسمعته.",
    "features": [
      "1 branch",
      "Claim your page, reply to reviews and message reviewers",
      "Dispute unfair reviews",
      "Free receipt checks, applied the same way to praise and complaints",
      "1 starter coupon campaign (up to 25 coupons)",
      "Gader card QR standee"
    ],
    "features_ar": [
      "فرع واحد",
      "استلام صفحتك والرد على التقديرات ومراسلة أصحابها",
      "الاعتراض على التقديرات غير العادلة",
      "تحقق مجاني بالفاتورة، بنفس القواعد للمديح والشكاوى",
      "حملة كوبونات ابتدائية واحدة (حتى 25 كوبوناً)",
      "لوحة QR لبطاقة القَدْر"
    ],
    "allocations": {"max_locations": 1, "max_campaigns": 1, "max_ribbons": 0, "max_storefronts": 0, "max_team": 0, "max_shields": 0, "gader_points": 5}
  },
  {
    "id": "pro", "name": "Pro", "label": "Pro", "name_ar": "برو",
    "price": 99, "price_yearly": 990, "duration": "monthly",
    "isActive": true, "isPopular": true, "isFree": false, "isFreebie": false, "originalPrice": null,
    "gracePeriodDays": 3,
    "description": "Growth tools for a shop that wants more regulars.",
    "description_ar": "أدوات نمو للمحل الذي يريد زبائن دائمين أكثر.",
    "features": [
      "Up to 3 branches",
      "Every loyalty type: promotions, buy X get Y, stamp cards, tier perks",
      "3 campaigns per channel with no coupon cap, and VIP targeting",
      "Your own coupon codes",
      "Team members (up to 5) and a storefront page",
      "1 ribbon on your card",
      "Analytics"
    ],
    "features_ar": [
      "حتى 3 فروع",
      "كل أنواع الولاء: عروض، اشترِ واحصل، بطاقات الأختام، مزايا الفئات",
      "3 حملات لكل قناة بلا حد للكوبونات، واستهداف فئات VIP",
      "أكواد كوبوناتك الخاصة",
      "أعضاء فريق (حتى 5) وصفحة متجر",
      "شريط واحد على بطاقتك",
      "تحليلات"
    ],
    "allocations": {"max_locations": 3, "max_campaigns": 3, "max_ribbons": 1, "max_storefronts": 1, "max_team": 5, "max_shields": 0, "gader_points": 15}
  },
  {
    "id": "enterprise", "name": "Enterprise", "label": "Business", "name_ar": "أعمال",
    "price": 299, "price_yearly": 2990, "duration": "monthly",
    "isActive": true, "isPopular": false, "isFree": false, "isFreebie": false, "originalPrice": null,
    "gracePeriodDays": 3,
    "description": "For chains and shops that run on Odoo.",
    "description_ar": "للسلاسل والمحلات التي تعمل على أودو.",
    "features": [
      "Unlimited branches and campaigns",
      "Everything in Pro",
      "Odoo connector",
      "Report exports",
      "3 ribbons",
      "Dedicated account manager"
    ],
    "features_ar": [
      "فروع وحملات غير محدودة",
      "كل ما في برو",
      "ربط أودو",
      "تصدير التقارير",
      "3 أشرطة",
      "مدير حساب مخصص"
    ],
    "allocations": {"max_locations": -1, "max_campaigns": -1, "max_ribbons": 3, "max_storefronts": -1, "max_team": -1, "max_shields": 0, "gader_points": 30}
  }
]$json$::jsonb)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;

-- ---------------------------------------------------------------------------
-- 2. Limits of a plan, read from the plan list
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.plan_allocations(p_tier text)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    WITH plans AS (
        SELECT e
        FROM public.platform_config c,
             LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(c.value) = 'array' THEN c.value ELSE '[]'::jsonb END) e
        WHERE c.key = 'tier_pricing'
    ), hit AS (
        SELECT e FROM plans
        WHERE lower(e->>'name') = lower(COALESCE(p_tier, 'Free'))
           OR lower(e->>'id')   = lower(COALESCE(p_tier, 'Free'))
        LIMIT 1
    ), free AS (
        SELECT e FROM plans WHERE lower(e->>'id') = 'free' LIMIT 1
    )
    SELECT COALESCE(
        (SELECT COALESCE(e->'allocations', '{}'::jsonb)
                || jsonb_build_object('gracePeriodDays', COALESCE((e->>'gracePeriodDays')::int, 3))
         FROM hit),
        (SELECT COALESCE(e->'allocations', '{}'::jsonb)
                || jsonb_build_object('gracePeriodDays', COALESCE((e->>'gracePeriodDays')::int, 3))
         FROM free),
        '{"max_locations":1,"max_campaigns":1,"max_ribbons":0,"max_storefronts":0,"max_team":0,"max_shields":0,"gader_points":5,"gracePeriodDays":3}'::jsonb
    );
$$;

REVOKE ALL ON FUNCTION public.plan_allocations(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.plan_allocations(text) TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 3. A subscription's quotas follow its plan
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.apply_plan_quotas()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF TG_OP = 'INSERT'
       OR NEW.tier IS DISTINCT FROM OLD.tier
       OR NEW.quotas IS NULL
       OR NEW.quotas = '{}'::jsonb THEN
        NEW.quotas := public.plan_allocations(NEW.tier);
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_apply_plan_quotas ON public.subscriptions;
CREATE TRIGGER trg_apply_plan_quotas
    BEFORE INSERT OR UPDATE OF tier, quotas ON public.subscriptions
    FOR EACH ROW EXECUTE FUNCTION public.apply_plan_quotas();

-- ---------------------------------------------------------------------------
-- 4. Copy the plan list into subscription_tiers and refresh live quotas
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.sync_plan_list()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_plan jsonb;
    v_i int := 0;
BEGIN
    IF NEW.key <> 'tier_pricing' OR jsonb_typeof(NEW.value) <> 'array' THEN
        RETURN NEW;
    END IF;

    FOR v_plan IN SELECT e FROM jsonb_array_elements(NEW.value) e LOOP
        v_i := v_i + 1;
        UPDATE public.subscription_tiers
        SET name_ar        = COALESCE(v_plan->>'name_ar', name_ar),
            description    = v_plan->>'description',
            description_ar = v_plan->>'description_ar',
            price          = COALESCE(round((v_plan->>'price')::numeric)::int, 0),
            duration       = COALESCE(v_plan->>'duration', 'monthly'),
            features       = COALESCE(v_plan->'features', '[]'::jsonb),
            features_ar    = COALESCE(v_plan->'features_ar', '[]'::jsonb),
            allocations    = COALESCE(v_plan->'allocations', '{}'::jsonb),
            is_active      = COALESCE((v_plan->>'isActive')::boolean, true),
            is_popular     = COALESCE((v_plan->>'isPopular')::boolean, false),
            sort_order     = v_i,
            updated_at     = now()
        WHERE lower(name) = lower(v_plan->>'name');

        IF NOT FOUND THEN
            INSERT INTO public.subscription_tiers
                (name, name_ar, description, description_ar, price, duration,
                 features, features_ar, allocations, is_active, is_popular, sort_order)
            VALUES
                (v_plan->>'name', v_plan->>'name_ar', v_plan->>'description', v_plan->>'description_ar',
                 COALESCE(round((v_plan->>'price')::numeric)::int, 0), COALESCE(v_plan->>'duration', 'monthly'),
                 COALESCE(v_plan->'features', '[]'::jsonb), COALESCE(v_plan->'features_ar', '[]'::jsonb),
                 COALESCE(v_plan->'allocations', '{}'::jsonb),
                 COALESCE((v_plan->>'isActive')::boolean, true), COALESCE((v_plan->>'isPopular')::boolean, false), v_i);
        END IF;
    END LOOP;

    UPDATE public.subscription_tiers st
    SET is_active = false, updated_at = now()
    WHERE st.is_active
      AND NOT EXISTS (
          SELECT 1 FROM jsonb_array_elements(NEW.value) e
          WHERE lower(e->>'name') = lower(st.name)
      );

    UPDATE public.subscriptions s
    SET quotas = public.plan_allocations(s.tier)
    WHERE s.status IN ('Active', 'Expiring Soon', 'Grace Period')
      AND s.quotas IS DISTINCT FROM public.plan_allocations(s.tier);

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_plan_list ON public.platform_config;
CREATE TRIGGER trg_sync_plan_list
    AFTER INSERT OR UPDATE OF value ON public.platform_config
    FOR EACH ROW
    WHEN (NEW.key = 'tier_pricing')
    EXECUTE FUNCTION public.sync_plan_list();

-- ---------------------------------------------------------------------------
-- 5. Plan limit + active add-ons for one owner
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.owner_quota(p_profile_id uuid, p_key text)
RETURNS integer
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_tier   text;
    v_quotas jsonb;
    v_base   int;
    v_addon  text;
    v_extra  int;
BEGIN
    SELECT s.tier, s.quotas INTO v_tier, v_quotas
    FROM public.subscriptions s
    WHERE s.profile_id = p_profile_id
      AND s.status IN ('Active', 'Expiring Soon', 'Grace Period')
    ORDER BY s.created_at DESC
    LIMIT 1;

    IF v_quotas IS NULL OR NOT (v_quotas ? p_key) THEN
        v_quotas := public.plan_allocations(COALESCE(v_tier, 'Free'));
    END IF;

    v_base := COALESCE((v_quotas->>p_key)::int, 0);
    IF v_base = -1 THEN
        RETURN -1;
    END IF;

    v_addon := CASE p_key
        WHEN 'max_locations'   THEN 'location'
        WHEN 'max_campaigns'   THEN 'campaign'
        WHEN 'max_ribbons'     THEN 'ribbon'
        WHEN 'max_storefronts' THEN 'storefront'
        WHEN 'max_team'        THEN 'team'
    END;

    SELECT COALESCE(SUM(a.quantity), 0) INTO v_extra
    FROM public.merchant_addons a
    WHERE a.profile_id = p_profile_id
      AND a.addon_type = v_addon
      AND a.status = 'active'
      AND (a.expires_at IS NULL OR a.expires_at > now());

    RETURN v_base + v_extra;
END;
$$;

REVOKE ALL ON FUNCTION public.owner_quota(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.owner_quota(uuid, text) TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 6. Branch and claim limits use plan + add-ons
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.enforce_location_quota()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_current_count INTEGER;
    v_max_locations INTEGER;
BEGIN
    IF NEW.claimed_by IS NULL THEN
        RETURN NEW;
    END IF;
    IF TG_OP = 'UPDATE' AND OLD.claimed_by IS NOT DISTINCT FROM NEW.claimed_by THEN
        RETURN NEW;
    END IF;

    -- Platform admins can assign businesses freely (imports, manual fixes).
    IF EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = NEW.claimed_by
          AND role IN ('super_admin', 'admin', 'assistant_admin')
    ) THEN
        RETURN NEW;
    END IF;

    SELECT COUNT(*) INTO v_current_count
    FROM public.businesses
    WHERE claimed_by = NEW.claimed_by
      AND id IS DISTINCT FROM NEW.id;

    v_max_locations := public.owner_quota(NEW.claimed_by, 'max_locations');
    IF v_max_locations = -1 THEN
        RETURN NEW;
    END IF;

    IF v_current_count >= v_max_locations THEN
        RAISE EXCEPTION 'Location quota exceeded: you have % of % allowed locations. Upgrade your plan or add a branch.',
            v_current_count, v_max_locations
        USING ERRCODE = 'P0001',
              HINT = 'Upgrade your plan or buy an extra branch add-on.';
    END IF;

    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.enforce_claim_quota()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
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

    v_max_locations := public.owner_quota(NEW.user_id, 'max_locations');
    IF v_max_locations = -1 THEN
        RETURN NEW;
    END IF;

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
$$;

-- ---------------------------------------------------------------------------
-- 7. Ribbons: Free 0, Pro 1, Business 3, more as an add-on
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.enforce_ribbon_quota()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_owner uuid;
    v_max   int;
    v_used  int;
BEGIN
    -- Direct database work (no signed-in user), the service role and admins are not limited.
    IF auth.uid() IS NULL OR COALESCE(auth.role(), '') = 'service_role' OR public.is_platform_admin() THEN
        RETURN NEW;
    END IF;
    IF NOT COALESCE(NEW.is_active, false)
       OR COALESCE(NEW.source, 'merchant') <> 'merchant'
       OR (NEW.expires_at IS NOT NULL AND NEW.expires_at <= now()) THEN
        RETURN NEW;
    END IF;
    IF TG_OP = 'UPDATE' AND COALESCE(OLD.is_active, false)
       AND OLD.business_id = NEW.business_id THEN
        RETURN NEW;
    END IF;

    SELECT claimed_by INTO v_owner FROM public.businesses WHERE id = NEW.business_id;
    IF v_owner IS NULL THEN
        RAISE EXCEPTION 'Only a claimed business can show a ribbon.' USING ERRCODE = 'P0001';
    END IF;

    v_max := public.owner_quota(v_owner, 'max_ribbons');
    IF v_max = -1 THEN
        RETURN NEW;
    END IF;

    SELECT count(*) INTO v_used
    FROM public.business_ribbons r
    JOIN public.businesses b ON b.id = r.business_id
    WHERE b.claimed_by = v_owner
      AND r.is_active
      AND COALESCE(r.source, 'merchant') = 'merchant'
      AND (r.expires_at IS NULL OR r.expires_at > now())
      AND r.id IS DISTINCT FROM NEW.id;

    IF v_used >= v_max THEN
        RAISE EXCEPTION 'RIBBON_LIMIT: your plan includes % ribbon(s). Upgrade or add a ribbon add-on.', v_max
            USING ERRCODE = 'P0001';
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_ribbon_quota ON public.business_ribbons;
CREATE TRIGGER trg_enforce_ribbon_quota
    BEFORE INSERT OR UPDATE OF is_active, business_id, source ON public.business_ribbons
    FOR EACH ROW EXECUTE FUNCTION public.enforce_ribbon_quota();

-- ---------------------------------------------------------------------------
-- 8. Team members: Free 0, Pro 5, Business unlimited
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.enforce_team_quota()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_owner uuid;
    v_max   int;
    v_used  int;
BEGIN
    -- Direct database work (no signed-in user), the service role and admins are not limited.
    IF auth.uid() IS NULL OR COALESCE(auth.role(), '') = 'service_role' OR public.is_platform_admin() THEN
        RETURN NEW;
    END IF;

    SELECT claimed_by INTO v_owner FROM public.businesses WHERE id = NEW.business_id;
    IF v_owner IS NULL THEN
        RETURN NEW;
    END IF;

    v_max := public.owner_quota(v_owner, 'max_team');
    IF v_max = -1 THEN
        RETURN NEW;
    END IF;

    SELECT count(DISTINCT m.profile_id) INTO v_used
    FROM public.business_team_members m
    JOIN public.businesses b ON b.id = m.business_id
    WHERE b.claimed_by = v_owner
      AND m.profile_id IS DISTINCT FROM NEW.profile_id;

    IF v_used >= v_max THEN
        RAISE EXCEPTION 'TEAM_LIMIT: your plan includes % team member(s). Upgrade to add more.', v_max
            USING ERRCODE = 'P0001';
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_team_quota ON public.business_team_members;
CREATE TRIGGER trg_enforce_team_quota
    BEFORE INSERT ON public.business_team_members
    FOR EACH ROW EXECUTE FUNCTION public.enforce_team_quota();

-- ---------------------------------------------------------------------------
-- 9. Payment confirmation: add-ons, yearly, renewals
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_confirm_payment(p_txn_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_txn RECORD;
    v_sub RECORD;
    v_duration_days INTEGER;
    v_duration_text TEXT;
    v_n INTEGER;
    v_addon_type TEXT;
    v_start TIMESTAMPTZ;
    v_expires TIMESTAMPTZ;
    v_kind TEXT;
BEGIN
    IF NOT public.is_platform_admin() THEN
        RAISE EXCEPTION 'Unauthorized' USING ERRCODE = 'P0001';
    END IF;

    SELECT * INTO v_txn FROM public.transactions WHERE id = p_txn_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Transaction not found' USING ERRCODE = 'P0002';
    END IF;
    IF v_txn.status != 'pending' THEN
        RAISE EXCEPTION 'Transaction is not pending (status: %)', v_txn.status USING ERRCODE = 'P0003';
    END IF;

    -- Length: "Year 1" / "12 Months" / "1 Month" / "30 Days"
    v_duration_text := COALESCE(v_txn.duration, '1 Month');
    v_n := COALESCE((regexp_match(v_duration_text, '(\d+)'))[1]::int, 1);
    v_duration_days := CASE
        WHEN v_duration_text ~* 'year' THEN v_n * 365
        WHEN v_duration_text ~* 'day'  THEN v_n
        ELSE v_n * 30
    END;
    IF v_duration_days >= 360 AND v_duration_text !~* '(day|year)' THEN
        v_duration_days := (v_duration_days / 360) * 365 + (v_duration_days % 360);
    END IF;

    UPDATE public.transactions
    SET status = 'completed', confirmed_by = auth.uid(), confirmed_at = NOW(), updated_at = NOW()
    WHERE id = p_txn_id;

    IF v_txn.requested_tier ~* 'add-?on\s*$' THEN
        -- Add-on: never touches the plan.
        v_kind := 'addon';
        v_addon_type := CASE
            WHEN v_txn.requested_tier ~* '(branch|location)'  THEN 'location'
            WHEN v_txn.requested_tier ~* 'campaign'           THEN 'campaign'
            WHEN v_txn.requested_tier ~* 'ribbon'             THEN 'ribbon'
            WHEN v_txn.requested_tier ~* 'storefront'         THEN 'storefront'
            WHEN v_txn.requested_tier ~* 'team'               THEN 'team'
            ELSE NULL  -- retired shield add-ons: receipt checks are free now
        END;
        v_expires := NOW() + (v_duration_days || ' days')::interval;
        IF v_addon_type IS NOT NULL THEN
            INSERT INTO public.merchant_addons (profile_id, addon_type, quantity, status, expires_at)
            VALUES (v_txn.owner_id, v_addon_type, 1, 'active', v_expires);
        END IF;
    ELSE
        v_kind := 'plan';
        SELECT * INTO v_sub FROM public.subscriptions WHERE profile_id = v_txn.owner_id;
        -- A renewal of the same plan adds time to what is left.
        v_start := NOW();
        IF FOUND AND lower(v_sub.tier) = lower(v_txn.requested_tier)
           AND v_sub.status IN ('Active', 'Expiring Soon', 'Grace Period')
           AND v_sub.expires_at > NOW() THEN
            v_start := v_sub.expires_at;
        END IF;
        v_expires := v_start + (v_duration_days || ' days')::interval;

        INSERT INTO public.subscriptions (business_id, profile_id, tier, status, expires_at, is_trial)
        VALUES (v_txn.business_id, v_txn.owner_id, v_txn.requested_tier, 'Active', v_expires, false)
        ON CONFLICT (profile_id)
        DO UPDATE SET
            tier = EXCLUDED.tier,
            status = 'Active',
            expires_at = EXCLUDED.expires_at,
            business_id = COALESCE(EXCLUDED.business_id, public.subscriptions.business_id),
            is_trial = false;
        -- quotas are filled by trg_apply_plan_quotas
    END IF;

    INSERT INTO public.payment_audit_log (entity_type, entity_id, action, actor_id, metadata)
    VALUES ('transaction', p_txn_id, 'confirmed', auth.uid(),
            jsonb_build_object(
                'kind', v_kind,
                'tier', v_txn.requested_tier,
                'addon_type', v_addon_type,
                'amount', v_txn.amount,
                'duration_days', v_duration_days,
                'expires_at', v_expires,
                'merchant_id', v_txn.owner_id
            ));

    BEGIN
        INSERT INTO public.notifications (user_id, type, title, body)
        VALUES (v_txn.owner_id, 'payment_confirmed',
                'تمت الموافقة على طلبك ✅',
                CASE WHEN v_kind = 'addon'
                     THEN 'تم تفعيل الإضافة لمدة ' || v_duration_days || ' يوم.'
                     ELSE 'تم تفعيل اشتراك ' || v_txn.requested_tier || ' حتى ' || to_char(v_expires, 'YYYY-MM-DD') || '.'
                END);
    EXCEPTION WHEN undefined_table THEN NULL;
              WHEN undefined_column THEN NULL;
    END;

    RETURN jsonb_build_object(
        'success', true,
        'txn_id', p_txn_id,
        'kind', v_kind,
        'tier', v_txn.requested_tier,
        'addon_type', v_addon_type,
        'duration_days', v_duration_days,
        'expires_at', v_expires
    );
END;
$$;

-- ---------------------------------------------------------------------------
-- 10. Campaign limits per channel use plan + campaign add-ons
--     (bodies unchanged apart from the v_limit line)
-- ---------------------------------------------------------------------------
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
    v_limit := public.owner_quota(v_merchant_id, 'max_campaigns');  -- plan + campaign add-ons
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
    v_limit := public.owner_quota(v_merchant_id, 'max_campaigns');  -- plan + campaign add-ons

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

-- ---------------------------------------------------------------------------
-- 11. Data fixes
-- ---------------------------------------------------------------------------
-- An add-on confirmed before this file replaced the owner's plan with a plan
-- called "... Addon". Those rows go back to Free (no add-on was recorded).
UPDATE public.subscriptions
SET tier = 'Free'
WHERE tier ~* 'add-?on\s*$';

-- Run the sync once now (the INSERT above may not have changed the value).
UPDATE public.platform_config SET value = value WHERE key = 'tier_pricing';

COMMIT;
