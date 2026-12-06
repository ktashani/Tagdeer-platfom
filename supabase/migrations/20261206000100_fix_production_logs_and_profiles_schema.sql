-- ============================================================
-- Migration: Fix Production logs & profiles schema alignment
-- Date: 2026-12-06
--
-- Fixes:
--   1. Add missing `interaction_type` and `reason_text` columns to `public.logs`
--      (Resolves PostgREST HTTP 400 / 42703 on all portals)
--   2. Drop NOT NULL on legacy `public.logs.action` (so submit_vote inserts succeed)
--   3. Drop NOT NULL on `public.profiles.email` (so phone-only WhatsApp OTP signups succeed)
--   4. Add index on logs(interaction_type) and reload PostgREST schema cache
-- ============================================================

-- 1. Add missing columns to public.logs (idempotent, non-destructive)
ALTER TABLE public.logs
    ADD COLUMN IF NOT EXISTS interaction_type TEXT
        CHECK (interaction_type IN ('recommend', 'complain')),
    ADD COLUMN IF NOT EXISTS reason_text TEXT;

-- 2. Relax NOT NULL on legacy public.logs.action if column exists
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'logs'
          AND column_name = 'action'
          AND is_nullable = 'NO'
    ) THEN
        ALTER TABLE public.logs ALTER COLUMN action DROP NOT NULL;
    END IF;
END $$;

-- 3. Relax NOT NULL on public.profiles.email so phone-only WhatsApp OTP profiles succeed
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'profiles'
          AND column_name = 'email'
          AND is_nullable = 'NO'
    ) THEN
        ALTER TABLE public.profiles ALTER COLUMN email DROP NOT NULL;
    END IF;
END $$;

-- 4. Helpful index for filtering logs by interaction_type
CREATE INDEX IF NOT EXISTS idx_logs_interaction_type ON public.logs(interaction_type);

-- 5. Reload PostgREST schema cache
NOTIFY pgrst, 'reload schema';
