-- Fix for 20261225000100_coupon_unlock_level.sql.
--
-- Staging and production already had a platform_config row
-- min_gader_for_rewards = 200, added by hand on May 10 and never used by any
-- code. 20261225000100 inserts 500 with ON CONFLICT DO NOTHING, so on those
-- databases the old 200 stayed and the coupon level did not move.
--
-- This lifts that old row to 500. It only touches the row when it still holds
-- 200 and no admin has saved it (updated_by is null), so a level an admin sets
-- in "Tier rules" is never overwritten. One statement, no member data.
-- Rollback: supabase/rollback/20261225000200_coupon_level_old_row_rollback.sql

UPDATE public.platform_config
SET value = '500'::jsonb,
    updated_at = now()
WHERE key = 'min_gader_for_rewards'
  AND updated_by IS NULL
  AND TRIM(BOTH '"' FROM value::text) = '200';
