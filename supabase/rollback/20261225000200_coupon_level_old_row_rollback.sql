-- Rollback for 20261225000200_coupon_level_old_row.sql: puts the old 200 back,
-- only where the row still holds the 500 this fix wrote and no admin saved it.
UPDATE public.platform_config
SET value = '200'::jsonb,
    updated_at = now()
WHERE key = 'min_gader_for_rewards'
  AND updated_by IS NULL
  AND TRIM(BOTH '"' FROM value::text) = '500';
