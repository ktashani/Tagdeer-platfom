-- Read-only pre-flight for 20261212000100_loyalty_p0_scan_integrity_and_channels.sql
-- Run against staging/production BEFORE applying the migration:
--   psql "$DATABASE_URL" -f supabase/tests/staging/preflight.sql
-- Every row should be OK or INFO. Any FAIL must be resolved first.

WITH checks(check_name, ok, severity, detail) AS (
    VALUES
    ('function hash_ip(text)',                    to_regprocedure('public.hash_ip(text)') IS NOT NULL, 'FAIL', 'used for the customer IP hash'),
    ('function is_business_team_member(uuid,uuid)', to_regprocedure('public.is_business_team_member(uuid,uuid)') IS NOT NULL, 'FAIL', 'staff check'),
    ('function generate_coupon_serial',           EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'generate_coupon_serial'), 'FAIL', 'coupon serials'),
    ('function is_platform_admin()',              to_regprocedure('public.is_platform_admin()') IS NOT NULL, 'FAIL', 'profile guard'),
    ('extensions.gen_random_bytes',               to_regprocedure('extensions.gen_random_bytes(integer)') IS NOT NULL, 'FAIL', 'pgcrypto in extensions schema'),
    ('table ip_salt_rotation',                    to_regclass('public.ip_salt_rotation') IS NOT NULL, 'FAIL', 'hash_ip salt'),
    ('table business_team_members',               to_regclass('public.business_team_members') IS NOT NULL, 'FAIL', ''),
    ('table resolution_threads',                  to_regclass('public.resolution_threads') IS NOT NULL, 'FAIL', ''),
    ('table coupon_audit_log',                    to_regclass('public.coupon_audit_log') IS NOT NULL, 'FAIL', ''),
    ('notifications_type_check uses ARRAY[...]',
        COALESCE((SELECT pg_get_constraintdef(oid) LIKE '%ARRAY[%' FROM pg_constraint WHERE conname = 'notifications_type_check'), true),
        'FAIL', 'migration extends it with coupon_expiring'),
    ('merchant_coupons statuses are all known',
        NOT EXISTS (SELECT 1 FROM public.merchant_coupons WHERE status NOT IN ('active','paused','exhausted','expired','archived')),
        'FAIL', 'status check is recreated'),
    ('profiles.phone_verified exists',            EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='profiles' AND column_name='phone_verified'), 'INFO', 'added if missing'),
    ('profiles.vip_tier exists',                  EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='profiles' AND column_name='vip_tier'), 'INFO', 'added if missing'),
    ('pg_cron installed',                         EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron'), 'INFO', 'if not, reminders run from the coupon-expiry-cron edge function'),
    ('migration not applied yet',                 to_regclass('public.gader_pass_tokens') IS NULL, 'INFO', 'false = already applied (re-applying is safe)')
)
SELECT check_name,
       CASE WHEN ok THEN 'OK' ELSE severity END AS status,
       detail
FROM checks
ORDER BY (CASE WHEN ok THEN 2 WHEN severity = 'FAIL' THEN 0 ELSE 1 END), check_name;

-- Informational: what the release will touch
SELECT 'campaigns (will get validity_days = 30)' AS item, count(*) FROM public.merchant_coupons
UNION ALL SELECT 'active wallet coupons', count(*) FROM public.user_coupons WHERE status = 'ACTIVE'
UNION ALL SELECT 'existing visits (marked as earned)', count(*) FROM public.business_interactions;
