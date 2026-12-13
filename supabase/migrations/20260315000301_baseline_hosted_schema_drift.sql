-- ============================================================================
-- Migration: 20260315000301_baseline_hosted_schema_drift.sql
-- Baseline for objects that exist on the hosted projects (staging, production)
-- but that no migration created: they were added from the dashboard.
--
-- Dated right after 20260315000300 (which creates subscription_tiers) so a
-- fresh database replays the history in order. On the hosted projects every
-- statement is a no-op or only adds what is missing — nothing is changed or
-- dropped, and existing column types are left alone (staging's
-- subscription_tiers.id is uuid, production's is text; both keep theirs).
--
-- Checked against both hosted projects on 2026-12-13:
--   profiles.user_id   text; staging NOT NULL + unique, production nullable,
--                      all 10 values present and distinct.
--   profiles.vip_tier  text, default 'Bronze' (production) / 'Bronze Tier' (staging).
--   subscription_tiers unique index subscription_tiers_name_key on both.
-- ============================================================================

BEGIN;

-- Member number shown on the Gader Card ("VIP-XXXXX"), set by whatsapp-otp-verify.
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS user_id text;

-- Unique member numbers. Skipped (with a notice) if duplicates exist, so this
-- never fails a deploy; NULLs are allowed by a unique index.
DO $$
BEGIN
    IF to_regclass('public.profiles_user_id_key') IS NULL THEN
        IF EXISTS (
            SELECT 1 FROM public.profiles
            WHERE user_id IS NOT NULL
            GROUP BY user_id HAVING count(*) > 1
        ) THEN
            RAISE NOTICE 'profiles.user_id has duplicates; unique index not created';
        ELSE
            CREATE UNIQUE INDEX profiles_user_id_key ON public.profiles (user_id);
        END IF;
    END IF;
END $$;

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS vip_tier text DEFAULT 'Bronze';

-- Later migrations upsert tiers with ON CONFLICT (name).
CREATE UNIQUE INDEX IF NOT EXISTS subscription_tiers_name_key
    ON public.subscription_tiers (name);

-- Later migrations insert tiers without an id. Only add a default when the
-- column has none, matching the column's own type.
DO $$
DECLARE
    v_type text;
    v_default text;
BEGIN
    SELECT data_type, column_default INTO v_type, v_default
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'subscription_tiers' AND column_name = 'id';

    IF v_default IS NULL THEN
        IF v_type = 'uuid' THEN
            ALTER TABLE public.subscription_tiers ALTER COLUMN id SET DEFAULT gen_random_uuid();
        ELSE
            ALTER TABLE public.subscription_tiers ALTER COLUMN id SET DEFAULT lower(gen_random_uuid()::text);
        END IF;
    END IF;
END $$;

COMMIT;
