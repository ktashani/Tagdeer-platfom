-- ============================================================================
-- ROLLBACK for 20261212000100_loyalty_p0_scan_integrity_and_channels.sql
-- NOT a migration: run by hand only if the release must be reverted.
--
-- Restores the previous definitions of every function the migration replaced
-- (generated from a replay of the migration history up to 20261210000200).
-- Additive objects are kept on purpose (no data is dropped): gader_pass_tokens,
-- the new business_interactions / user_coupons / merchant_coupons columns and
-- indexes. The old client flow keeps working against them.
--
-- Deploy the previous frontend together with this rollback: the new frontend
-- calls issue_gader_pass_token / scan_gader_pass, which remain installed but
-- will no longer be required by grant_direct_coupon after rollback.
-- ============================================================================

BEGIN;

-- Archived campaigns become paused so the old status check can be restored.
UPDATE public.merchant_coupons SET status = 'paused' WHERE status = 'archived';
ALTER TABLE public.merchant_coupons DROP CONSTRAINT IF EXISTS merchant_coupons_status_check;
ALTER TABLE public.merchant_coupons
    ADD CONSTRAINT merchant_coupons_status_check CHECK (status IN ('active', 'paused', 'exhausted', 'expired'));

DROP TRIGGER IF EXISTS trg_protect_issued_campaign_delete ON public.merchant_coupons;
DROP TRIGGER IF EXISTS trg_stamp_campaign_archived_at ON public.merchant_coupons;

-- The previous engine always issued 30-day coupons; new campaigns default to that again.
ALTER TABLE public.merchant_coupons ALTER COLUMN validity_days SET DEFAULT 30;

-- Reminder schedule (only exists where pg_cron is installed).
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
        PERFORM cron.unschedule('notify_expiring_coupons');
    END IF;
EXCEPTION WHEN others THEN NULL;
END $$;

-- The previous release let users insert their own visits (needed by the old
-- client scan flow only through award_scan_points, which is SECURITY DEFINER).
-- It is NOT restored here because it let users self-award; uncomment only if required:
-- CREATE POLICY "Users can log interactions" ON public.business_interactions
--     FOR INSERT TO authenticated WITH CHECK (auth.uid() = profile_id);

-- ── Previous function definitions ──────────────────────────────────────────
CREATE OR REPLACE FUNCTION public._issue_coupon_from_campaign(p_campaign_id uuid, p_target_user_id uuid, p_source text, p_trigger_type text, p_audit_business_id uuid DEFAULT NULL::uuid, p_difficulty integer DEFAULT NULL::integer, p_weight numeric DEFAULT 1.0)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_mc RECORD;
    v_now TIMESTAMPTZ := NOW();
    v_serial TEXT;
    v_valid_until TIMESTAMPTZ;
    v_new_remaining INT;
    v_imported JSONB;
BEGIN
    SELECT mc.*, b.name AS business_name
    INTO v_mc
    FROM public.merchant_coupons mc
    JOIN public.businesses b ON b.id = mc.business_id
    WHERE mc.id = p_campaign_id
    FOR UPDATE OF mc;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Campaign not found');
    END IF;

    IF v_mc.status <> 'active' THEN
        RETURN jsonb_build_object('success', false, 'error', 'Campaign is not active');
    END IF;

    IF v_mc.expiry_date IS NOT NULL AND v_mc.expiry_date <= v_now THEN
        UPDATE public.merchant_coupons SET status = 'expired', updated_at = v_now WHERE id = p_campaign_id;
        RETURN jsonb_build_object('success', false, 'error', 'Campaign has expired');
    END IF;

    IF COALESCE(v_mc.remaining_quantity, 0) <= 0 THEN
        UPDATE public.merchant_coupons SET status = 'exhausted', updated_at = v_now WHERE id = p_campaign_id;
        RETURN jsonb_build_object('success', false, 'error', 'No coupons remaining in this campaign');
    END IF;

    -- Pop next external POS code if campaign was imported with codes
    v_imported := COALESCE(v_mc.imported_codes, '[]'::jsonb);
    IF v_mc.source = 'merchant_import' AND jsonb_typeof(v_imported) = 'array' AND jsonb_array_length(v_imported) > 0 THEN
        v_serial := NULLIF(TRIM(v_imported ->> 0), '');
        v_imported := v_imported - 0;
    END IF;

    IF v_serial IS NULL THEN
        v_serial := public.generate_coupon_serial(v_mc.business_name);
    END IF;

    v_valid_until := v_now + INTERVAL '30 days';
    IF v_mc.expiry_date IS NOT NULL AND v_mc.expiry_date < v_valid_until THEN
        v_valid_until := v_mc.expiry_date;
    END IF;

    INSERT INTO public.user_coupons (campaign_id, user_id, serial_code, source, status, valid_until)
    VALUES (p_campaign_id, p_target_user_id, v_serial, p_source, 'ACTIVE', v_valid_until);

    v_new_remaining := GREATEST(0, v_mc.remaining_quantity - 1);

    UPDATE public.merchant_coupons
    SET remaining_quantity = v_new_remaining,
        claimed_count = COALESCE(claimed_count, 0) + 1,
        imported_codes = v_imported,
        status = CASE WHEN v_new_remaining <= 0 THEN 'exhausted' ELSE status END,
        updated_at = v_now
    WHERE id = p_campaign_id;

    INSERT INTO public.coupon_audit_log (
        coupon_id,
        profile_id,
        business_id,
        serial_code,
        trigger_type,
        difficulty_level,
        weight_at_creation
    )
    VALUES (
        p_campaign_id,
        p_target_user_id,
        COALESCE(p_audit_business_id, v_mc.business_id),
        v_serial,
        p_trigger_type,
        p_difficulty,
        p_weight
    );

    RETURN jsonb_build_object(
        'success', true,
        'serial', v_serial,
        'valid_until', v_valid_until,
        'business_id', v_mc.business_id,
        'business_name', v_mc.business_name,
        'title', v_mc.title,
        'item_name', v_mc.item_name,
        'offer_type', v_mc.offer_type,
        'discount_value', v_mc.discount_value
    );
END;
$function$
;

CREATE OR REPLACE FUNCTION public.award_scan_points(p_user_id uuid, p_business_id uuid, p_device_fingerprint text DEFAULT NULL::text, p_ip_address text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_interactions_today INTEGER;
    v_same_business_today INTEGER;
    v_last_scan_time TIMESTAMPTZ;
    v_sybil_profiles_today INTEGER := 0;
    v_sub_tier TEXT;
    v_merchant_id UUID;
    v_pts_to_award INTEGER;
    v_must_give_coupon BOOLEAN := false;
BEGIN
    SELECT claimed_by INTO v_merchant_id FROM public.businesses WHERE id = p_business_id;

    -- Self-scan verification block
    IF v_merchant_id = p_user_id THEN
        RETURN jsonb_build_object('success', false, 'error', 'Merchants cannot scan their own business.');
    END IF;

    -- Rule A: 7-day Same-Business Cooldown
    SELECT COUNT(*) INTO v_same_business_today
    FROM public.business_interactions
    WHERE profile_id = p_user_id
      AND business_id = p_business_id
      AND created_at > (NOW() - INTERVAL '7 days');

    IF v_same_business_today > 0 THEN
        RETURN jsonb_build_object('success', false, 'error', 'You have already scanned this business within the last 7 days.');
    END IF;

    -- Rule B: Global Daily Scans Limit (5 unique scans / 24 hours)
    SELECT COUNT(*) INTO v_interactions_today
    FROM public.business_interactions
    WHERE profile_id = p_user_id
      AND created_at > (NOW() - INTERVAL '24 hours');

    IF v_interactions_today >= 5 THEN
        RETURN jsonb_build_object('success', false, 'error', 'You have reached your daily maximum of 5 scans across different businesses.');
    END IF;

    -- Rule C: 60-Minute Inter-Scan Cooldown
    SELECT MAX(created_at) INTO v_last_scan_time
    FROM public.business_interactions
    WHERE profile_id = p_user_id;

    IF v_last_scan_time IS NOT NULL AND (NOW() - v_last_scan_time) < INTERVAL '60 minutes' THEN
        RETURN jsonb_build_object('success', false, 'error', 'Farming protection: Please wait at least 60 minutes between scanning different businesses.');
    END IF;

    -- Rule D: Real IP & Device Fingerprint Profile Cap (Max 3 unique profiles / 24h)
    IF p_device_fingerprint IS NOT NULL OR p_ip_address IS NOT NULL THEN
        SELECT COUNT(DISTINCT profile_id) INTO v_sybil_profiles_today
        FROM public.business_interactions
        WHERE created_at > (NOW() - INTERVAL '24 hours')
          AND profile_id != p_user_id
          AND (
              (p_device_fingerprint IS NOT NULL AND device_fingerprint = p_device_fingerprint) OR
              (p_ip_address IS NOT NULL AND ip_address = p_ip_address)
          );

        IF v_sybil_profiles_today >= 3 THEN
            RETURN jsonb_build_object('success', false, 'error', 'Device/IP daily profile limit reached (max 3 accounts per 24 hours).');
        END IF;
    END IF;

    -- Points & Rewards Allocation
    SELECT tier INTO v_sub_tier
    FROM public.subscriptions
    WHERE profile_id = v_merchant_id
      AND status IN ('Active', 'Expiring Soon', 'Grace Period');
    v_sub_tier := COALESCE(v_sub_tier, 'Free');

    IF v_sub_tier = 'Enterprise' THEN
        v_pts_to_award := 30;
        v_must_give_coupon := true;
    ELSIF v_sub_tier = 'Pro' THEN
        v_pts_to_award := 15;
    ELSE
        v_pts_to_award := 5;
    END IF;

    INSERT INTO public.business_interactions (business_id, profile_id, interaction_type, device_fingerprint, ip_address)
    VALUES (p_business_id, p_user_id, 'scan', p_device_fingerprint, p_ip_address);

    UPDATE public.profiles
    SET gader_points = COALESCE(gader_points, 0) + v_pts_to_award
    WHERE id = p_user_id;

    RETURN jsonb_build_object(
        'success', true,
        'points_awarded', v_pts_to_award,
        'business_tier', v_sub_tier,
        'must_receive_coupon', v_must_give_coupon
    );
END;
$function$
;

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
$function$
;

CREATE OR REPLACE FUNCTION public.enforce_subscription_campaign_limits(p_business_id uuid, p_quantity integer DEFAULT NULL::integer, p_target_tier text DEFAULT NULL::text, p_distribution_rule text DEFAULT NULL::text)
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
$function$
;

CREATE OR REPLACE FUNCTION public.grant_direct_coupon(p_campaign_id uuid, p_target_user_id uuid, p_merchant_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_campaign RECORD;
    v_target_profile RECORD;
    v_issue_res JSONB;
BEGIN
    IF COALESCE(auth.role(), '') <> 'service_role'
       AND (auth.uid() IS NULL OR auth.uid() <> p_merchant_id) THEN
        RETURN jsonb_build_object('success', false, 'error', 'Unauthorized caller');
    END IF;

    SELECT mc.*, b.name AS business_name, b.claimed_by
    INTO v_campaign
    FROM public.merchant_coupons mc
    JOIN public.businesses b ON b.id = mc.business_id
    WHERE mc.id = p_campaign_id;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Campaign not found');
    END IF;

    IF v_campaign.claimed_by IS NULL
       OR (v_campaign.claimed_by <> p_merchant_id AND NOT public.is_business_team_member(p_merchant_id, v_campaign.business_id)) THEN
        RETURN jsonb_build_object('success', false, 'error', 'Not authorized — you do not own this business');
    END IF;

    SELECT id, phone_verified, full_name, gader_points, vip_tier
    INTO v_target_profile
    FROM public.profiles
    WHERE id = p_target_user_id;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Target user not found');
    END IF;

    IF NOT COALESCE(v_target_profile.phone_verified, FALSE) THEN
        RETURN jsonb_build_object('success', false, 'error', 'User must have a verified phone to receive coupons');
    END IF;

    IF EXISTS (
        SELECT 1 FROM public.user_coupons
        WHERE campaign_id = p_campaign_id
          AND user_id = p_target_user_id
          AND status = 'ACTIVE'
    ) THEN
        RETURN jsonb_build_object('success', false, 'error', 'User already has an active coupon from this campaign');
    END IF;

    v_issue_res := public._issue_coupon_from_campaign(
        p_campaign_id,
        p_target_user_id,
        'DIRECT',
        'merchant_direct',
        v_campaign.business_id,
        NULL,
        1.0
    );

    IF NOT COALESCE((v_issue_res->>'success')::BOOLEAN, FALSE) THEN
        RETURN v_issue_res;
    END IF;

    RETURN jsonb_build_object(
        'success', true,
        'serial', v_issue_res->>'serial',
        'campaign_name', CASE
            WHEN v_campaign.offer_type = 'free_item' THEN COALESCE(NULLIF(v_campaign.item_name, ''), NULLIF(v_campaign.title, ''), 'Free Item')
            ELSE v_campaign.discount_value || CASE WHEN v_campaign.offer_type = 'percentage' THEN '%' ELSE ' LYD' END || ' Off'
        END,
        'business_name', v_campaign.business_name,
        'valid_until', v_issue_res->>'valid_until',
        'user_name', COALESCE(v_target_profile.full_name, 'Tagdeer User')
    );
END;
$function$
;

CREATE OR REPLACE FUNCTION public.grant_resolution_coupon(p_thread_id uuid, p_campaign_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_caller UUID := auth.uid();
    v_thread RECORD;
    v_consumer_id UUID;
    v_campaign RECORD;
    v_issue_res JSONB;
    v_offer_label TEXT;
    v_msg_text TEXT;
    v_msg_row RECORD;
BEGIN
    IF COALESCE(auth.role(), '') <> 'service_role' AND v_caller IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Not authenticated');
    END IF;

    SELECT rt.*, b.claimed_by, b.name AS business_name
    INTO v_thread
    FROM public.resolution_threads rt
    JOIN public.businesses b ON b.id = rt.business_id
    WHERE rt.id = p_thread_id;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Resolution thread not found');
    END IF;

    IF COALESCE(auth.role(), '') <> 'service_role'
       AND v_thread.claimed_by IS DISTINCT FROM v_caller
       AND v_thread.merchant_id IS DISTINCT FROM v_caller
       AND NOT public.is_business_team_member(v_caller, v_thread.business_id) THEN
        RETURN jsonb_build_object('success', false, 'error', 'Not authorized for this business thread');
    END IF;

    v_consumer_id := v_thread.consumer_id;
    IF v_consumer_id IS NULL AND v_thread.log_id IS NOT NULL THEN
        SELECT l.profile_id INTO v_consumer_id
        FROM public.logs l
        WHERE l.id = v_thread.log_id;

        IF v_consumer_id IS NOT NULL THEN
            UPDATE public.resolution_threads
            SET consumer_id = v_consumer_id
            WHERE id = p_thread_id;
        END IF;
    END IF;

    IF v_consumer_id IS NULL THEN
        RETURN jsonb_build_object(
            'success', false,
            'error', 'هذه الشكوى مقدمة من زائر غير مسجل ولا يمكن إرسال كوبون لمحفظته — Anonymous complaint has no verified wallet account'
        );
    END IF;

    SELECT * INTO v_campaign
    FROM public.merchant_coupons
    WHERE id = p_campaign_id
      AND business_id = v_thread.business_id;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Campaign does not belong to this business');
    END IF;

    IF EXISTS (
        SELECT 1 FROM public.user_coupons
        WHERE campaign_id = p_campaign_id
          AND user_id = v_consumer_id
          AND status = 'ACTIVE'
    ) THEN
        RETURN jsonb_build_object('success', false, 'error', 'User already holds an active coupon from this campaign');
    END IF;

    v_issue_res := public._issue_coupon_from_campaign(
        p_campaign_id,
        v_consumer_id,
        'RESOLUTION',
        'resolution_apology',
        v_thread.business_id,
        NULL,
        1.0
    );

    IF NOT COALESCE((v_issue_res->>'success')::BOOLEAN, FALSE) THEN
        RETURN v_issue_res;
    END IF;

    v_offer_label := CASE
        WHEN v_campaign.offer_type = 'percentage' THEN COALESCE(v_campaign.discount_value::TEXT, '') || '%'
        WHEN v_campaign.offer_type = 'fixed' THEN COALESCE(v_campaign.discount_value::TEXT, '') || ' LYD'
        WHEN v_campaign.offer_type = 'free_item' THEN COALESCE(NULLIF(v_campaign.item_name, ''), NULLIF(v_campaign.title, ''), 'Free Item')
        ELSE COALESCE(NULLIF(v_campaign.title, ''), 'Offer')
    END;

    v_msg_text := format(
        'Apology Coupon Issued: %s (%s) — Code: %s',
        COALESCE(NULLIF(v_campaign.title, ''), v_offer_label),
        v_offer_label,
        v_issue_res->>'serial'
    );

    INSERT INTO public.resolution_messages (thread_id, sender_id, sender_role, message, coupon_id)
    VALUES (p_thread_id, COALESCE(v_caller, v_thread.claimed_by), 'merchant', v_msg_text, p_campaign_id)
    RETURNING * INTO v_msg_row;

    UPDATE public.resolution_threads
    SET updated_at = NOW()
    WHERE id = p_thread_id;

    RETURN jsonb_build_object(
        'success', true,
        'serial', v_issue_res->>'serial',
        'valid_until', v_issue_res->>'valid_until',
        'message_row', to_jsonb(v_msg_row)
    );
END;
$function$
;

CREATE OR REPLACE FUNCTION public.prevent_admin_role_demotion()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
    admin_roles TEXT[] := ARRAY['super_admin', 'admin', 'assistant_admin', 'support_agent'];
BEGIN
    -- Block demotion: if old role was admin-level and new role is NOT admin-level
    IF OLD.role = ANY(admin_roles) AND NOT (NEW.role = ANY(admin_roles)) THEN
        RAISE EXCEPTION 'Cannot demote admin role via profile update';
    END IF;
    RETURN NEW;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.protect_profile_sensitive_columns()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
    IF current_user = 'authenticated' AND NOT public.is_platform_admin() THEN
        IF NEW.role IS DISTINCT FROM OLD.role THEN
            RAISE EXCEPTION 'Permission denied: cannot modify role' USING ERRCODE = '42501';
        END IF;
        IF NEW.status IS DISTINCT FROM OLD.status THEN
            RAISE EXCEPTION 'Permission denied: cannot modify status' USING ERRCODE = '42501';
        END IF;
        IF NEW.gader_points IS DISTINCT FROM OLD.gader_points THEN
            RAISE EXCEPTION 'Permission denied: cannot modify gader_points' USING ERRCODE = '42501';
        END IF;
        IF NEW.vip_tier IS DISTINCT FROM OLD.vip_tier THEN
            RAISE EXCEPTION 'Permission denied: cannot modify vip_tier' USING ERRCODE = '42501';
        END IF;
        IF NEW.coupon_difficulty_level IS DISTINCT FROM OLD.coupon_difficulty_level THEN
            RAISE EXCEPTION 'Permission denied: cannot modify coupon_difficulty_level' USING ERRCODE = '42501';
        END IF;
    END IF;
    RETURN NEW;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.redeem_coupon(p_serial_code text, p_merchant_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_coupon_record RECORD;
    v_campaign_record RECORD;
    v_caller_id UUID := auth.uid();
    v_is_authorized BOOLEAN := FALSE;
    v_hot_coupon BOOLEAN;
    v_pts_awarded INTEGER := 0;
BEGIN
    SELECT * INTO v_coupon_record
    FROM public.user_coupons
    WHERE UPPER(serial_code) = UPPER(TRIM(p_serial_code))
      AND status = 'ACTIVE';

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Invalid or inactive coupon', 'message', 'Invalid or inactive coupon');
    END IF;

    IF v_coupon_record.valid_until IS NOT NULL AND v_coupon_record.valid_until < NOW() THEN
        UPDATE public.user_coupons SET status = 'EXPIRED' WHERE id = v_coupon_record.id;
        RETURN jsonb_build_object('success', false, 'error', 'Coupon has expired', 'message', 'Coupon has expired');
    END IF;

    SELECT mc.*, b.claimed_by AS business_owner_id, b.name AS business_name
    INTO v_campaign_record
    FROM public.merchant_coupons mc
    JOIN public.businesses b ON b.id = mc.business_id
    WHERE mc.id = v_coupon_record.campaign_id;

    IF v_campaign_record.business_id <> p_merchant_id
       AND v_campaign_record.created_by <> p_merchant_id
       AND v_campaign_record.business_owner_id <> p_merchant_id THEN
        RETURN jsonb_build_object(
            'success', false,
            'error', 'Unauthorized scanner: Merchant does not own this campaign',
            'message', 'Unauthorized scanner: Merchant does not own this campaign'
        );
    END IF;

    IF COALESCE(auth.role(), '') = 'service_role' THEN
        v_is_authorized := TRUE;
    ELSIF v_caller_id IS NOT NULL THEN
        v_is_authorized := (
            v_caller_id = v_campaign_record.created_by
            OR v_caller_id = v_campaign_record.business_owner_id
            OR public.is_business_team_member(v_caller_id, v_campaign_record.business_id)
        );
    END IF;

    IF NOT v_is_authorized THEN
        RETURN jsonb_build_object(
            'success', false,
            'error', 'Unauthorized scanner: Merchant does not own this campaign',
            'message', 'Unauthorized scanner: Merchant does not own this campaign'
        );
    END IF;

    IF v_coupon_record.user_id = COALESCE(v_caller_id, p_merchant_id) THEN
        RETURN jsonb_build_object(
            'success', false,
            'error', 'Fraud Prevention: Merchants cannot redeem their own coupons',
            'message', 'Fraud Prevention: Merchants cannot redeem their own coupons'
        );
    END IF;

    v_hot_coupon := (NOW() - COALESCE(v_coupon_record.generated_at, v_coupon_record.created_at)) <= INTERVAL '48 hours';
    v_pts_awarded := CASE WHEN v_hot_coupon THEN 15 ELSE 10 END;

    UPDATE public.user_coupons
    SET status = 'REDEEMED',
        redeemed_at = NOW(),
        merchant_verified_at = NOW(),
        redemption_metadata = jsonb_build_object(
            'scanned_by', COALESCE(v_caller_id, p_merchant_id),
            'business_id', v_campaign_record.business_id,
            'hot_coupon', v_hot_coupon,
            'points_awarded', v_pts_awarded
        )
    WHERE id = v_coupon_record.id;

    UPDATE public.profiles
    SET gader_points = COALESCE(gader_points, 0) + v_pts_awarded
    WHERE id = v_coupon_record.user_id;

    RETURN jsonb_build_object(
        'success', true,
        'points_awarded', v_pts_awarded,
        'hot_coupon', v_hot_coupon,
        'verified_at', NOW(),
        'business_name', v_campaign_record.business_name,
        'coupon_details', jsonb_build_object(
            'title', v_campaign_record.title,
            'item_name', v_campaign_record.item_name,
            'offer_type', v_campaign_record.offer_type,
            'discount_value', v_campaign_record.discount_value,
            'business_name', v_campaign_record.business_name
        )
    );
END;
$function$
;


-- Function grants as they were
REVOKE ALL ON FUNCTION public._issue_coupon_from_campaign(p_campaign_id uuid, p_target_user_id uuid, p_source text, p_trigger_type text, p_audit_business_id uuid, p_difficulty integer, p_weight numeric) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public._issue_coupon_from_campaign(p_campaign_id uuid, p_target_user_id uuid, p_source text, p_trigger_type text, p_audit_business_id uuid, p_difficulty integer, p_weight numeric) TO service_role;
REVOKE ALL ON FUNCTION public.award_scan_points(p_user_id uuid, p_business_id uuid, p_device_fingerprint text, p_ip_address text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.award_scan_points(p_user_id uuid, p_business_id uuid, p_device_fingerprint text, p_ip_address text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.award_scan_points(p_user_id uuid, p_business_id uuid, p_device_fingerprint text, p_ip_address text) TO service_role;
REVOKE ALL ON FUNCTION public.enforce_subscription_campaign_limits(p_business_id uuid, p_quantity integer, p_target_tier text, p_distribution_rule text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.enforce_subscription_campaign_limits(p_business_id uuid, p_quantity integer, p_target_tier text, p_distribution_rule text) TO PUBLIC;
GRANT EXECUTE ON FUNCTION public.enforce_subscription_campaign_limits(p_business_id uuid, p_quantity integer, p_target_tier text, p_distribution_rule text) TO anon;
GRANT EXECUTE ON FUNCTION public.enforce_subscription_campaign_limits(p_business_id uuid, p_quantity integer, p_target_tier text, p_distribution_rule text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.enforce_subscription_campaign_limits(p_business_id uuid, p_quantity integer, p_target_tier text, p_distribution_rule text) TO service_role;
REVOKE ALL ON FUNCTION public.grant_direct_coupon(p_campaign_id uuid, p_target_user_id uuid, p_merchant_id uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.grant_direct_coupon(p_campaign_id uuid, p_target_user_id uuid, p_merchant_id uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.grant_direct_coupon(p_campaign_id uuid, p_target_user_id uuid, p_merchant_id uuid) TO service_role;
REVOKE ALL ON FUNCTION public.grant_resolution_coupon(p_thread_id uuid, p_campaign_id uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.grant_resolution_coupon(p_thread_id uuid, p_campaign_id uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.grant_resolution_coupon(p_thread_id uuid, p_campaign_id uuid) TO service_role;
REVOKE ALL ON FUNCTION public.redeem_coupon(p_serial_code text, p_merchant_id uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.redeem_coupon(p_serial_code text, p_merchant_id uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.redeem_coupon(p_serial_code text, p_merchant_id uuid) TO service_role;

COMMIT;
