-- L0: pay the profile milestones the profile page already promises.
--
-- Until now the Milestones list on the profile page showed +25 for a verified
-- phone, +10 for a complete profile and +5/+10/+15 for rating 5/15/30
-- different places, but nothing in the database paid them (only the push
-- opt-in +25 was real). This file makes them real and one-time:
--
--   1. member_milestones: one row per member and milestone, so each pays once.
--   2. platform_config.profile_milestone_bonuses: the amounts (admin setting).
--   3. gader_ledger reason 'milestone' (recorded through the usual trigger,
--      reason picked by _gader_reason_for from the function name).
--   4. claim_profile_milestones(): the signed-in member's own milestones; pays
--      the ones met and not yet paid, and returns the list for the UI.
--
-- Like the push opt-in bonus, milestone Gader is one-time and does not count
-- toward the daily/weekly earning caps; the stop switch (gader_earning_paused)
-- holds every payment back (nothing is marked paid, so it pays later).
-- Streak milestones are dropped from the UI: no streak is tracked.
--
-- Idempotent. No vote or score function is touched.

BEGIN;

-- Hosted projects have these columns (added by hand); local replay may not.
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS city text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS gender text;

-- 1. One row per paid milestone ------------------------------------------------
CREATE TABLE IF NOT EXISTS public.member_milestones (
    profile_id    uuid        NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    milestone_key text        NOT NULL,
    amount        integer     NOT NULL CHECK (amount >= 0),
    paid_at       timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (profile_id, milestone_key)
);

ALTER TABLE public.member_milestones ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.member_milestones FROM anon, authenticated;
GRANT SELECT ON public.member_milestones TO authenticated;

DROP POLICY IF EXISTS "Members read own milestones" ON public.member_milestones;
CREATE POLICY "Members read own milestones" ON public.member_milestones
    FOR SELECT TO authenticated
    USING (profile_id = auth.uid());

-- 2. Amounts (admin setting) ---------------------------------------------------
INSERT INTO public.platform_config (key, value)
VALUES ('profile_milestone_bonuses',
        '{"phone_verified": 25, "profile_complete": 10, "places_5": 5, "places_15": 10, "places_30": 15}'::jsonb)
ON CONFLICT (key) DO NOTHING;

-- 3. Ledger reason ---------------------------------------------------------------
ALTER TABLE public.gader_ledger DROP CONSTRAINT IF EXISTS gader_ledger_reason_check;
ALTER TABLE public.gader_ledger ADD CONSTRAINT gader_ledger_reason_check CHECK (reason IN (
    'opening_balance', 'vote', 'helpful_vote', 'coupon_redemption', 'walk_in_scan', 'business_creation',
    'push_opt_in', 'push_opt_out', 'fraud_clawback', 'fraud_reversal', 'admin_adjustment',
    'account_purge', 'service_adjustment', 'direct_update', 'other', 'milestone'
));

-- Same as 20261219000100 plus claim_profile_milestones -> 'milestone'.
CREATE OR REPLACE FUNCTION public._gader_reason_for(p_function text, p_delta numeric)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $function$
    SELECT CASE p_function
        WHEN 'submit_vote'                 THEN 'vote'
        WHEN 'handle_log_vote_interaction' THEN 'helpful_vote'
        WHEN 'redeem_coupon'               THEN 'coupon_redemption'
        WHEN '_record_walk_in_scan'        THEN 'walk_in_scan'
        WHEN 'reward_business_creation'    THEN 'business_creation'
        WHEN '_reconcile_push_gader'       THEN CASE WHEN p_delta >= 0 THEN 'push_opt_in' ELSE 'push_opt_out' END
        WHEN '_confirm_vote_fraud'         THEN 'fraud_clawback'
        WHEN 'admin_reverse_vote_fraud'    THEN 'fraud_reversal'
        WHEN 'admin_manage_user_gader'     THEN 'admin_adjustment'
        WHEN 'admin_purge_user'            THEN 'account_purge'
        WHEN 'increment_gader_points'      THEN 'service_adjustment'
        WHEN 'claim_profile_milestones'    THEN 'milestone'
        ELSE CASE WHEN p_function IS NULL THEN 'direct_update' ELSE 'other' END
    END;
$function$;

-- 4. Claim ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.claim_profile_milestones()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
    v_uid      uuid := auth.uid();
    v_prof     record;
    v_bonuses  jsonb;
    v_places   integer;
    v_paused   boolean;
    v_key      text;
    v_amount   integer;
    v_met      boolean;
    v_paid_at  timestamptz;
    v_list     jsonb := '[]'::jsonb;
    v_new_paid jsonb := '[]'::jsonb;
    v_keys     text[] := ARRAY['phone_verified', 'profile_complete', 'places_5', 'places_15', 'places_30'];
BEGIN
    IF v_uid IS NULL THEN
        RETURN jsonb_build_object('error', 'not_signed_in');
    END IF;

    SELECT id, COALESCE(phone_verified, false) AS phone_verified, full_name, city, gender,
           COALESCE(status, 'Active') AS status
      INTO v_prof
      FROM public.profiles
     WHERE id = v_uid
       FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('error', 'not_found');
    END IF;

    SELECT value INTO v_bonuses FROM public.platform_config WHERE key = 'profile_milestone_bonuses';
    IF v_bonuses IS NULL OR jsonb_typeof(v_bonuses) <> 'object' THEN
        v_bonuses := '{"phone_verified": 25, "profile_complete": 10, "places_5": 5, "places_15": 10, "places_30": 15}'::jsonb;
    END IF;

    v_places := public._member_business_count(v_uid);
    v_paused := public._gader_config_switch('gader_earning_paused') OR v_prof.status <> 'Active';

    FOREACH v_key IN ARRAY v_keys LOOP
        v_amount := CASE WHEN (v_bonuses ->> v_key) ~ '^[0-9]+$'
                         THEN LEAST((v_bonuses ->> v_key)::integer, 500) ELSE 0 END;
        v_met := CASE v_key
            WHEN 'phone_verified'   THEN v_prof.phone_verified
            WHEN 'profile_complete' THEN COALESCE(btrim(v_prof.full_name), '') <> ''
                                         AND COALESCE(btrim(v_prof.city), '') <> ''
                                         AND COALESCE(btrim(v_prof.gender), '') <> ''
            WHEN 'places_5'         THEN v_places >= 5
            WHEN 'places_15'        THEN v_places >= 15
            WHEN 'places_30'        THEN v_places >= 30
        END;

        SELECT paid_at INTO v_paid_at
          FROM public.member_milestones
         WHERE profile_id = v_uid AND milestone_key = v_key;

        IF v_paid_at IS NULL AND v_met AND NOT v_paused AND v_amount > 0 THEN
            INSERT INTO public.member_milestones (profile_id, milestone_key, amount)
            VALUES (v_uid, v_key, v_amount)
            ON CONFLICT (profile_id, milestone_key) DO NOTHING;
            IF FOUND THEN
                PERFORM set_config('tagdeer.gader_note', 'milestone:' || v_key, true);
                UPDATE public.profiles
                   SET gader_points = COALESCE(gader_points, 0) + v_amount
                 WHERE id = v_uid;
                PERFORM set_config('tagdeer.gader_note', '', true);
                v_paid_at := now();
                v_new_paid := v_new_paid || jsonb_build_object('key', v_key, 'amount', v_amount);
            END IF;
        END IF;

        v_list := v_list || jsonb_build_object(
            'key', v_key,
            'bonus', v_amount,
            'met', v_met,
            'paid', v_paid_at IS NOT NULL
        );
    END LOOP;

    RETURN jsonb_build_object(
        'milestones', v_list,
        'newly_paid', v_new_paid,
        'places', v_places,
        'paused', v_paused
    );
END;
$function$;

REVOKE ALL ON FUNCTION public.claim_profile_milestones() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_profile_milestones() TO authenticated, service_role;

COMMIT;
