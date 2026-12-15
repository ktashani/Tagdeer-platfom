-- Rollback for 20261223000100_odoo_sync_secret_check.sql
-- The odoo-sync function then needs ODOO_SYNC_SECRET set again (older version).
DROP FUNCTION IF EXISTS public.odoo_sync_secret_ok(text);
