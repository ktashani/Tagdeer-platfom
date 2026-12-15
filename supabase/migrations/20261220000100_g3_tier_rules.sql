-- G3: tier rules. A longer, fairer path to Silver, Gold and VIP.
--
--   1. Tier gates. A tier needs its Gader AND:
--        Silver: verified phone, account 14+ days old, votes at 5+ businesses
--        Gold:   verified phone, account 60+ days old, votes at 25+ businesses
--        VIP:    verified phone, account 180+ days old, votes at 75+ businesses
--      (platform_config tier_gates). VIP now starts at 30,000 Gader
--      (vip_thresholds.vip, was 20,000). Guest below 20 Gader, as before.
--   2. One source of truth for the tier: profiles.vip_tier is set by a trigger
--      whenever gader_points or phone_verified changes (after the G1 ledger
--      trigger has applied caps), and by refresh_member_tiers() once a day for
--      the account-age gate. Old labels such as "Bronze Tier" are normalised.
--   3. Votes earn by tier and by repeat: 10 Gader for Guest/Bronze, 7 Silver,
--      5 Gold, 3 VIP (vote_gader_by_tier); the second vote at the same business
--      within 30 days earns at most 3, the third and later 0 (repeat_vote_gader).
--   4. Vote weight, pool coupon targeting and walk-in tier offers read the tier
--      instead of raw Gader, so a gate counts everywhere.
--   5. member_tier_status() tells a member what is left for the next tier.
--   6. Tier advantages (Kosay, Dec 15):
--        higher earning caps per tier (gader_earn_caps_by_tier; Bronze and Guest
--        keep gader_daily_earn_cap / gader_weekly_earn_cap),
--        more pool coupons a week (pool_coupons_per_week_by_tier: 1/1/2/3/4,
--        replacing "a second coupon at 500 Gader"),
--        a 24-hour first look at new pool coupons for Gold and VIP (pool_early_access).
--
-- All numbers are settings in platform_config. Rollback:
-- supabase/rollback/20261220000100_g3_tier_rules_rollback.sql

BEGIN;

-- 1. Settings ---------------------------------------------------------------
INSERT INTO public.platform_config (key, value) VALUES
    ('vip_thresholds', '{"guest": 0, "bronze": 20, "silver": 1000, "gold": 5000, "vip": 30000}'::jsonb),
    ('tier_gates', '{
        "silver": {"phone_verified": true, "account_days": 14,  "businesses": 5},
        "gold":   {"phone_verified": true, "account_days": 60,  "businesses": 25},
        "vip":    {"phone_verified": true, "account_days": 180, "businesses": 75}
     }'::jsonb),
    ('vote_gader_by_tier', '{"Guest": 10, "Bronze": 10, "Silver": 7, "Gold": 5, "VIP": 3}'::jsonb),
    ('repeat_vote_gader', '{"second": 3, "later": 0}'::jsonb),
    ('gader_earn_caps_by_tier', '{
        "Silver": {"daily": 100, "weekly": 400},
        "Gold":   {"daily": 120, "weekly": 500},
        "VIP":    {"daily": 150, "weekly": 600}
     }'::jsonb),
    ('pool_coupons_per_week_by_tier', '{"Guest": 1, "Bronze": 1, "Silver": 2, "Gold": 3, "VIP": 4}'::jsonb),
    ('pool_early_access', '{"hours": 24, "min_tier": "Gold"}'::jsonb)
ON CONFLICT (key) DO NOTHING;

-- VIP moves from 20,000 to 30,000 (only if nobody changed it yet).
UPDATE public.platform_config
   SET value = jsonb_set(value, '{vip}', '30000'::jsonb)
 WHERE key = 'vip_thresholds'
   AND jsonb_typeof(value) = 'object'
   AND (value ->> 'vip') IN ('20000', '20000.0');

-- Distinct businesses per member are counted often; keep it an index scan.
CREATE INDEX IF NOT EXISTS idx_logs_profile_business
    ON public.logs (profile_id, business_id)
    WHERE profile_id IS NOT NULL;

-- 2. Helpers ----------------------------------------------------------------
-- Number from a jsonb object path, or the default.
CREATE OR REPLACE FUNCTION public._tier_json_number(p_json jsonb, p_path text[], p_default numeric)
RETURNS numeric
LANGUAGE plpgsql
IMMUTABLE
AS $function$
BEGIN
    IF p_json IS NULL OR (p_json #> p_path) IS NULL OR jsonb_typeof(p_json #> p_path) = 'null' THEN
        RETURN p_default;
    END IF;
    RETURN (p_json #>> p_path)::numeric;
EXCEPTION WHEN others THEN
    RETURN p_default;
END;
$function$;

CREATE OR REPLACE FUNCTION public._tier_config(p_key text)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $function$
    SELECT value FROM public.platform_config WHERE key = p_key;
$function$;

-- "Silver Tier", "silver", "SILVER_ONLY" -> rank. Guest -1, Bronze 0, Silver 1, Gold 2, VIP 3.
CREATE OR REPLACE FUNCTION public._tier_rank(p_tier text)
RETURNS integer
LANGUAGE sql
IMMUTABLE
AS $function$
    SELECT CASE split_part(lower(trim(COALESCE(p_tier, ''))), ' ', 1)
        WHEN 'vip' THEN 3 WHEN 'vip_only' THEN 3
        WHEN 'gold' THEN 2 WHEN 'gold_only' THEN 2
        WHEN 'silver' THEN 1 WHEN 'silver_only' THEN 1
        WHEN 'bronze' THEN 0 WHEN 'bronze_only' THEN 0
        ELSE -1
    END;
$function$;

CREATE OR REPLACE FUNCTION public._tier_name(p_rank integer)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $function$
    SELECT CASE p_rank WHEN 3 THEN 'VIP' WHEN 2 THEN 'Gold' WHEN 1 THEN 'Silver' WHEN 0 THEN 'Bronze' ELSE 'Guest' END;
$function$;

-- Rank from Gader alone, with the thresholds in vip_thresholds.
CREATE OR REPLACE FUNCTION public._gader_tier_rank(p_gader numeric)
RETURNS integer
LANGUAGE plpgsql
STABLE
SET search_path = public
AS $function$
DECLARE
    th jsonb := public._tier_config('vip_thresholds');
    g  numeric := COALESCE(p_gader, 0);
BEGIN
    IF g >= public._tier_json_number(th, '{vip}', 30000) THEN RETURN 3; END IF;
    IF g >= public._tier_json_number(th, '{gold}', 5000) THEN RETURN 2; END IF;
    IF g >= public._tier_json_number(th, '{silver}', 1000) THEN RETURN 1; END IF;
    IF g >= public._tier_json_number(th, '{bronze}', 20) THEN RETURN 0; END IF;
    RETURN -1;
END;
$function$;

-- Businesses a member has voted at (any time).
CREATE OR REPLACE FUNCTION public._member_business_count(p_profile_id uuid)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $function$
    SELECT COUNT(DISTINCT business_id)::integer
    FROM public.logs
    WHERE profile_id = p_profile_id AND business_id IS NOT NULL;
$function$;

-- Does a member meet the extra gate for a tier rank (1 Silver, 2 Gold, 3 VIP)?
CREATE OR REPLACE FUNCTION public._meets_tier_gate(
    p_rank integer, p_phone_verified boolean, p_created_at timestamptz, p_businesses integer)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SET search_path = public
AS $function$
DECLARE
    g      jsonb;
    v_key  text := CASE p_rank WHEN 1 THEN 'silver' WHEN 2 THEN 'gold' WHEN 3 THEN 'vip' END;
BEGIN
    IF v_key IS NULL THEN
        RETURN true;  -- Guest and Bronze have no gate
    END IF;
    g := public._tier_config('tier_gates') -> v_key;
    IF g IS NULL THEN
        RETURN true;
    END IF;
    IF lower(COALESCE(g ->> 'phone_verified', 'false')) IN ('true', '1') AND NOT COALESCE(p_phone_verified, false) THEN
        RETURN false;
    END IF;
    IF COALESCE(p_created_at, now()) > now() - make_interval(days => public._tier_json_number(g, '{account_days}', 0)::int) THEN
        RETURN false;
    END IF;
    IF COALESCE(p_businesses, 0) < public._tier_json_number(g, '{businesses}', 0) THEN
        RETURN false;
    END IF;
    RETURN true;
END;
$function$;

-- The member's tier: the highest tier whose Gader AND gate are met.
CREATE OR REPLACE FUNCTION public._compute_member_tier(
    p_gader numeric, p_phone_verified boolean, p_created_at timestamptz, p_businesses integer)
RETURNS text
LANGUAGE plpgsql
STABLE
SET search_path = public
AS $function$
DECLARE
    r integer := public._gader_tier_rank(p_gader);
BEGIN
    WHILE r >= 1 AND NOT public._meets_tier_gate(r, p_phone_verified, p_created_at, p_businesses) LOOP
        r := r - 1;
    END LOOP;
    RETURN public._tier_name(r);
END;
$function$;

CREATE OR REPLACE FUNCTION public.member_tier_of(p_profile_id uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $function$
    SELECT public._compute_member_tier(p.gader_points, p.phone_verified, p.created_at,
                                       public._member_business_count(p.id))
    FROM public.profiles p WHERE p.id = p_profile_id;
$function$;

-- 3. Keep profiles.vip_tier true -------------------------------------------
-- Named zzz_ so it runs after zz_gader_ledger (BEFORE triggers fire by name)
-- and sees the balance after caps.
CREATE OR REPLACE FUNCTION public.member_tier_sync()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
BEGIN
    BEGIN
        NEW.vip_tier := public._compute_member_tier(
            NEW.gader_points, NEW.phone_verified, NEW.created_at,
            CASE WHEN TG_OP = 'INSERT' THEN 0 ELSE public._member_business_count(NEW.id) END);
    EXCEPTION WHEN others THEN
        NULL;  -- never block a balance change over the tier label
    END;
    RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION public.member_tier_sync() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS zzz_member_tier ON public.profiles;
CREATE TRIGGER zzz_member_tier
    BEFORE UPDATE OF gader_points, phone_verified ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.member_tier_sync();

DROP TRIGGER IF EXISTS zzz_member_tier_insert ON public.profiles;
CREATE TRIGGER zzz_member_tier_insert
    BEFORE INSERT ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.member_tier_sync();

-- Daily pass for the account-age gate and any label written another way.
CREATE OR REPLACE FUNCTION public.refresh_member_tiers()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
    n integer;
BEGIN
    UPDATE public.profiles p
       SET vip_tier = t.tier
      FROM (
        SELECT p2.id, public._compute_member_tier(p2.gader_points, p2.phone_verified, p2.created_at,
                                                  COALESCE(b.n, 0)) AS tier
        FROM public.profiles p2
        LEFT JOIN (SELECT profile_id, COUNT(DISTINCT business_id)::int AS n
                   FROM public.logs WHERE profile_id IS NOT NULL AND business_id IS NOT NULL
                   GROUP BY profile_id) b ON b.profile_id = p2.id
      ) t
     WHERE p.id = t.id AND p.vip_tier IS DISTINCT FROM t.tier;
    GET DIAGNOSTICS n = ROW_COUNT;
    RETURN n;
END;
$function$;
REVOKE ALL ON FUNCTION public.refresh_member_tiers() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.refresh_member_tiers() TO service_role;

-- 4. What is left for the next tier (for the member, or an admin) -----------
CREATE OR REPLACE FUNCTION public.member_tier_status(p_profile_id uuid DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
    v_id     uuid := COALESCE(p_profile_id, auth.uid());
    p        RECORD;
    v_biz    integer;
    v_rank   integer;
    v_next   integer;
    v_key    text;
    th       jsonb := public._tier_config('vip_thresholds');
    g        jsonb;
    v_need_gader numeric;
    v_days   integer;
    v_age    integer;
    v_missing jsonb := '[]'::jsonb;
BEGIN
    IF v_id IS NULL THEN
        RETURN jsonb_build_object('error', 'not_signed_in');
    END IF;
    IF v_id IS DISTINCT FROM auth.uid()
       AND COALESCE(auth.role(), '') <> 'service_role'
       AND NOT public.is_platform_admin() THEN
        RETURN jsonb_build_object('error', 'unauthorized');
    END IF;

    SELECT id, gader_points, phone_verified, created_at INTO p FROM public.profiles WHERE id = v_id;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('error', 'not_found');
    END IF;

    v_biz  := public._member_business_count(v_id);
    v_rank := public._tier_rank(public._compute_member_tier(p.gader_points, p.phone_verified, p.created_at, v_biz));
    v_age  := GREATEST(0, floor(extract(epoch FROM (now() - COALESCE(p.created_at, now()))) / 86400)::int);

    IF v_rank < 3 THEN
        v_next := v_rank + 1;
        v_key  := CASE v_next WHEN 0 THEN 'bronze' WHEN 1 THEN 'silver' WHEN 2 THEN 'gold' ELSE 'vip' END;
        v_need_gader := public._tier_json_number(th, ARRAY[v_key],
                          CASE v_next WHEN 0 THEN 20 WHEN 1 THEN 1000 WHEN 2 THEN 5000 ELSE 30000 END);
        IF COALESCE(p.gader_points, 0) < v_need_gader THEN
            v_missing := v_missing || jsonb_build_object('kind', 'gader', 'need', v_need_gader,
                                                         'have', COALESCE(p.gader_points, 0));
        END IF;
        g := public._tier_config('tier_gates') -> v_key;
        IF g IS NOT NULL THEN
            IF lower(COALESCE(g ->> 'phone_verified', 'false')) IN ('true', '1') AND NOT COALESCE(p.phone_verified, false) THEN
                v_missing := v_missing || jsonb_build_object('kind', 'phone_verified');
            END IF;
            v_days := public._tier_json_number(g, '{account_days}', 0)::int;
            IF v_age < v_days THEN
                v_missing := v_missing || jsonb_build_object('kind', 'account_days', 'need', v_days, 'have', v_age);
            END IF;
            IF v_biz < public._tier_json_number(g, '{businesses}', 0) THEN
                v_missing := v_missing || jsonb_build_object('kind', 'businesses',
                    'need', public._tier_json_number(g, '{businesses}', 0), 'have', v_biz);
            END IF;
        END IF;
    END IF;

    RETURN jsonb_build_object(
        'tier', public._tier_name(v_rank),
        'next_tier', CASE WHEN v_next IS NULL THEN NULL ELSE public._tier_name(v_next) END,
        'gader', COALESCE(p.gader_points, 0),
        'next_tier_gader', v_need_gader,
        'businesses', v_biz,
        'account_days', v_age,
        'phone_verified', COALESCE(p.phone_verified, false),
        'missing', v_missing
    );
END;
$function$;
REVOKE ALL ON FUNCTION public.member_tier_status(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.member_tier_status(uuid) TO authenticated, service_role;

-- Walk-in tier offers use the member's tier.
CREATE OR REPLACE FUNCTION public._meets_target_tier_for_profile(p_target_tier text, p_profile_id uuid)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
    r integer := public._tier_rank(public.member_tier_of(p_profile_id));
BEGIN
    RETURN CASE COALESCE(p_target_tier, 'ALL')
        WHEN 'ALL' THEN true
        WHEN 'BRONZE_ONLY' THEN r <= 0
        WHEN 'SILVER_ONLY' THEN r >= 1
        WHEN 'GOLD_ONLY' THEN r >= 2
        WHEN 'VIP_ONLY' THEN r >= 3
        ELSE false
    END;
END;
$function$;
REVOKE ALL ON FUNCTION public._meets_target_tier_for_profile(text, uuid) FROM PUBLIC, anon, authenticated;

-- Gader a vote earns for this member at this business.
CREATE OR REPLACE FUNCTION public._vote_gader_for(p_tier text, p_past_votes_here integer)
RETURNS numeric
LANGUAGE plpgsql
STABLE
SET search_path = public
AS $function$
DECLARE
    v_rate numeric := public._tier_json_number(public._tier_config('vote_gader_by_tier'),
                        ARRAY[public._tier_name(public._tier_rank(p_tier))], 10);
    rv jsonb := public._tier_config('repeat_vote_gader');
BEGIN
    v_rate := GREATEST(v_rate, 0);
    IF COALESCE(p_past_votes_here, 0) = 0 THEN
        RETURN v_rate;
    ELSIF p_past_votes_here = 1 THEN
        RETURN LEAST(v_rate, GREATEST(public._tier_json_number(rv, '{second}', 3), 0));
    END IF;
    RETURN LEAST(v_rate, GREATEST(public._tier_json_number(rv, '{later}', 0), 0));
END;
$function$;

-- First look: can a member with this tier get a pool coupon created at this time?
CREATE OR REPLACE FUNCTION public._pool_coupon_open_to(p_created_at timestamptz, p_tier text, p_now timestamptz DEFAULT now())
RETURNS boolean
LANGUAGE plpgsql
STABLE
SET search_path = public
AS $function$
DECLARE
    cfg     jsonb := public._tier_config('pool_early_access');
    v_hours numeric := GREATEST(public._tier_json_number(cfg, '{hours}', 0), 0);
    v_min   integer := public._tier_rank(COALESCE(cfg ->> 'min_tier', 'Gold'));
BEGIN
    IF p_created_at IS NULL OR v_hours = 0 OR public._tier_rank(p_tier) >= v_min THEN
        RETURN true;
    END IF;
    RETURN p_created_at <= COALESCE(p_now, now()) - make_interval(secs => (v_hours * 3600)::double precision);
END;
$function$;

-- 5. Votes and walk-in offers read the tier ---------------------------------
-- submit_vote: same as 20261217000100 except the G3 lines (tier, award, pool targeting,
-- weekly coupons by tier, first look).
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
    v_profile_tier TEXT := 'Guest';
    v_member_tier TEXT;
    v_gader_award NUMERIC := 0;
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

    -- G. AWARD GADER (G3: by tier, less for repeat votes here) & NEUTRAL CROSS-DISCOVERY COUPON POOL
    v_new_gader := NULL;
    IF p_profile_id IS NOT NULL THEN
        v_gader_award := public._vote_gader_for(v_profile_tier, v_past_vote_count);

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

        IF v_new_gader >= 200 AND v_profile_phone_verified = TRUE AND NOT COALESCE(p_is_flagged, FALSE) THEN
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
        'coupon_awarded', v_coupon_awarded
    );
END;
$function$;


-- apply_walk_in_offer: same as 20261217000100 except the tier check.
CREATE OR REPLACE FUNCTION public.apply_walk_in_offer(
    p_program_id uuid,
    p_customer_id uuid,
    p_basket_confirmed boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_caller uuid := auth.uid();
    v_is_service boolean := COALESCE(auth.role(), '') = 'service_role';
    v_prog RECORD;
    v_cust RECORD;
    v_visit_id uuid;
    v_today date := (now() AT TIME ZONE 'Africa/Tripoli')::date;
    v_issue jsonb;
    v_entitlement uuid;
BEGIN
    IF v_caller IS NULL AND NOT v_is_service THEN
        RETURN jsonb_build_object('success', false, 'error', 'Authentication required');
    END IF;

    SELECT mc.*, b.name AS business_name
    INTO v_prog
    FROM public.merchant_coupons mc
    JOIN public.businesses b ON b.id = mc.business_id
    WHERE mc.id = p_program_id;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Program not found');
    END IF;

    IF NOT v_is_service AND NOT public.is_business_team_member(v_caller, v_prog.business_id) THEN
        RETURN jsonb_build_object('success', false, 'error', 'Only staff of this business can apply its offers.');
    END IF;

    IF v_prog.distribution_rule <> 'VIP_SCAN' THEN
        RETURN jsonb_build_object('success', false, 'error', 'Only walk-in programs are applied at the counter.');
    END IF;

    IF v_prog.mechanic NOT IN ('promotion', 'buy_x_get_y', 'tier_perk') THEN
        RETURN jsonb_build_object('success', false, 'error', CASE v_prog.mechanic
            WHEN 'stamp_card' THEN 'Stamp cards fill up by themselves when you scan the customer''s Gader Pass.'
            ELSE 'Walk-in coupons are given to the customer''s wallet, not applied at the counter.' END);
    END IF;

    IF v_prog.status <> 'active' THEN
        RETURN jsonb_build_object('success', false, 'error', 'This program is not active.');
    END IF;

    SELECT id, full_name, phone_verified, status, COALESCE(gader_points, 0) AS gader_points
    INTO v_cust
    FROM public.profiles
    WHERE id = p_customer_id;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Customer not found');
    END IF;

    IF v_cust.id = v_caller OR public.is_business_team_member(v_cust.id, v_prog.business_id) THEN
        RETURN jsonb_build_object('success', false, 'error', 'Staff cannot apply offers to themselves.');
    END IF;

    IF NOT COALESCE(v_cust.phone_verified, false) THEN
        RETURN jsonb_build_object('success', false, 'error', 'The customer needs a verified phone to receive offers.');
    END IF;

    IF v_cust.status = 'Banned' THEN
        RETURN jsonb_build_object('success', false, 'error', 'This account cannot receive offers.');
    END IF;

    SELECT bi.id INTO v_visit_id
    FROM public.business_interactions bi
    WHERE bi.profile_id = p_customer_id
      AND bi.business_id = v_prog.business_id
      AND bi.pass_token_id IS NOT NULL
      AND bi.created_at > now() - INTERVAL '10 minutes'
    ORDER BY bi.created_at DESC
    LIMIT 1;

    IF v_visit_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Scan the customer''s live Gader Pass first. Counter offers can only be applied within 10 minutes of a scan.');
    END IF;

    IF NOT public._meets_target_tier_for_profile(v_prog.target_tier, v_cust.id) THEN  -- G3: tier, not raw Gader
        RETURN jsonb_build_object('success', false, 'error_code', 'tier_not_met',
            'error', CASE v_prog.target_tier
                WHEN 'SILVER_ONLY' THEN 'This offer is for Silver members and above.'
                WHEN 'GOLD_ONLY' THEN 'This offer is for Gold members and above.'
                WHEN 'VIP_ONLY' THEN 'This offer is for VIP members.'
                ELSE 'This offer is for Bronze members.' END);
    END IF;

    IF v_prog.mechanic = 'buy_x_get_y' AND NOT COALESCE(p_basket_confirmed, false) THEN
        RETURN jsonb_build_object('success', false, 'error_code', 'basket_confirmation_required',
            'error', format('Confirm the basket first: the customer buys %s × %s.',
                v_prog.rules ->> 'buy_quantity', v_prog.rules ->> 'buy_item'),
            'rules', v_prog.rules);
    END IF;

    IF EXISTS (
        SELECT 1 FROM public.user_coupons
        WHERE campaign_id = p_program_id AND anchor_visit_id = v_visit_id AND source = 'COUNTER'
    ) THEN
        RETURN jsonb_build_object('success', false, 'error', 'This offer was already applied on this visit.');
    END IF;

    IF v_prog.mechanic = 'tier_perk' AND EXISTS (
        SELECT 1 FROM public.user_coupons
        WHERE campaign_id = p_program_id AND user_id = p_customer_id AND source = 'COUNTER'
          AND status = 'REDEEMED'
          AND (redeemed_at AT TIME ZONE 'Africa/Tripoli')::date = v_today
    ) THEN
        RETURN jsonb_build_object('success', false, 'error', 'This perk was already used today.');
    END IF;

    v_issue := public._issue_coupon_from_campaign(
        p_program_id, p_customer_id, 'COUNTER', 'counter_offer', v_prog.business_id, NULL, 1.0
    );
    IF NOT COALESCE((v_issue ->> 'success')::boolean, false) THEN
        RETURN v_issue;
    END IF;
    v_entitlement := (v_issue ->> 'coupon_id')::uuid;

    UPDATE public.user_coupons
    SET anchor_visit_id = v_visit_id,
        status = 'REDEEMED',
        redeemed_at = now(),
        merchant_verified_at = now(),
        redemption_metadata = jsonb_build_object(
            'scanned_by', v_caller,
            'business_id', v_prog.business_id,
            'hot_coupon', false,
            'points_awarded', 0,
            'source', 'COUNTER',
            'mechanic', v_prog.mechanic,
            'applied_at_counter', true,
            'basket_confirmed', COALESCE(p_basket_confirmed, false)
        )
    WHERE id = v_entitlement;

    RETURN jsonb_build_object(
        'success', true,
        'entitlement_id', v_entitlement,
        'serial', v_issue ->> 'serial',
        'mechanic', v_prog.mechanic,
        'title', v_prog.title,
        'offer_type', v_prog.offer_type,
        'discount_value', v_prog.discount_value,
        'item_name', v_prog.item_name,
        'rules', v_prog.rules,
        'business_name', v_prog.business_name,
        'user_name', COALESCE(v_cust.full_name, 'Tagdeer Member')
    );
END;
$function$;

REVOKE ALL ON FUNCTION public.apply_walk_in_offer(uuid, uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.apply_walk_in_offer(uuid, uuid, boolean) TO authenticated, service_role;


-- gader_ledger_capture: same as 20261219000100 except the caps by tier.
CREATE OR REPLACE FUNCTION public.gader_ledger_capture()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
    v_old       numeric := COALESCE(OLD.gader_points, 0);
    v_new       numeric := COALESCE(NEW.gader_points, 0);
    v_requested numeric;
    v_amount    numeric;
    v_ctx       text;
    v_function  text;
    v_reason    text;
    v_capped    text;
    v_day_cap   numeric;
    v_week_cap  numeric;
    v_day_sum   numeric;
    v_week_sum  numeric;
    v_room      numeric;
    v_actor     uuid;
    v_tier      text;
    v_db_role   text := COALESCE(NULLIF(current_setting('role', true), 'none'), session_user);
BEGIN
    v_requested := v_new - v_old;
    IF v_requested = 0 THEN
        RETURN NEW;
    END IF;

    -- Which database function made this change (innermost first, skipping this one).
    GET DIAGNOSTICS v_ctx = PG_CONTEXT;
    SELECT m[1] INTO v_function
    FROM regexp_matches(v_ctx, 'function "?(?:public\.)?([A-Za-z_][A-Za-z0-9_]*)[("]', 'g') AS m
    WHERE m[1] NOT IN ('gader_ledger_capture')
    LIMIT 1;

    v_reason := NULLIF(current_setting('tagdeer.gader_reason', true), '');
    IF v_reason IS NULL OR v_reason NOT IN (
        'vote', 'helpful_vote', 'coupon_redemption', 'walk_in_scan', 'business_creation',
        'push_opt_in', 'push_opt_out', 'fraud_clawback', 'fraud_reversal', 'admin_adjustment',
        'account_purge', 'service_adjustment', 'direct_update', 'other'
    ) THEN
        v_reason := public._gader_reason_for(v_function, v_requested);
    END IF;

    v_amount := v_requested;

    -- Caps and stop switch apply to earning only. They never raise.
    IF v_requested > 0 AND public._gader_is_earning(v_reason) THEN
        BEGIN
            IF public._gader_config_switch('gader_earning_paused') THEN
                v_amount := 0;
                v_capped := 'paused';
            ELSE
                v_day_cap  := public._gader_config_number('gader_daily_earn_cap', 150);
                v_week_cap := public._gader_config_number('gader_weekly_earn_cap', 600);

                -- G3: higher tiers get higher caps (gader_earn_caps_by_tier), by the
                -- tier held before this change. Tiers not listed use the caps above.
                v_tier     := public._tier_name(public._tier_rank(OLD.vip_tier));
                v_day_cap  := public._tier_json_number(public._tier_config('gader_earn_caps_by_tier'), ARRAY[v_tier, 'daily'], v_day_cap);
                v_week_cap := public._tier_json_number(public._tier_config('gader_earn_caps_by_tier'), ARRAY[v_tier, 'weekly'], v_week_cap);

                SELECT COALESCE(SUM(amount) FILTER (WHERE created_at > now() - interval '24 hours'), 0),
                       COALESCE(SUM(amount), 0)
                INTO v_day_sum, v_week_sum
                FROM public.gader_ledger
                WHERE profile_id = NEW.id
                  AND amount > 0
                  AND reason IN ('vote', 'helpful_vote', 'coupon_redemption', 'walk_in_scan', 'business_creation')
                  AND created_at > now() - interval '7 days';

                IF v_day_cap IS NOT NULL AND v_day_cap >= 0 THEN
                    v_room := GREATEST(v_day_cap - v_day_sum, 0);
                    IF v_amount > v_room THEN
                        v_amount := v_room;
                        v_capped := 'daily_cap';
                    END IF;
                END IF;
                IF v_week_cap IS NOT NULL AND v_week_cap >= 0 THEN
                    v_room := GREATEST(v_week_cap - v_week_sum, 0);
                    IF v_amount > v_room THEN
                        v_amount := v_room;
                        v_capped := 'weekly_cap';
                    END IF;
                END IF;
            END IF;
        EXCEPTION WHEN others THEN
            v_amount := v_requested;
            v_capped := NULL;
        END;
        NEW.gader_points := v_old + v_amount;
    END IF;

    BEGIN
        v_actor := auth.uid();
    EXCEPTION WHEN others THEN
        v_actor := NULL;
    END;

    INSERT INTO public.gader_ledger
        (profile_id, amount, requested, balance_after, reason, capped, source_function, actor_id, db_role, note)
    VALUES
        (NEW.id, v_amount, v_requested, v_old + v_amount, v_reason, v_capped, v_function, v_actor,
         v_db_role, NULLIF(left(current_setting('tagdeer.gader_note', true), 500), ''));

    RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.gader_ledger_capture() FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public._member_business_count(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.member_tier_of(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._tier_config(text) FROM PUBLIC, anon, authenticated;

-- 6. Put every member on the right tier now --------------------------------
SELECT public.refresh_member_tiers();

-- 7. Daily refresh (02:15 UTC) for the account-age gate ---------------------
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
        RAISE NOTICE 'pg_cron is not enabled here; refresh_member_tiers not scheduled.';
        RETURN;
    END IF;
    BEGIN PERFORM cron.unschedule('refresh_member_tiers'); EXCEPTION WHEN others THEN NULL; END;
    PERFORM cron.schedule('refresh_member_tiers', '15 2 * * *', 'SELECT public.refresh_member_tiers()');
EXCEPTION WHEN others THEN
    RAISE NOTICE 'Scheduling refresh_member_tiers failed: %', SQLERRM;
END $$;

COMMIT;
