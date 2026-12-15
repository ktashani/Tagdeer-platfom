-- Integration tests for 20261223000100_odoo_sync_secret_check.sql
-- Run by supabase/tests/replay.sh against a throwaway local database.

\set ON_ERROR_STOP 1
BEGIN;

CREATE SCHEMA tests_p6b;
CREATE FUNCTION tests_p6b.ok(p_cond boolean, p_msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    IF p_cond IS NOT TRUE THEN
        RAISE EXCEPTION 'ASSERTION FAILED: %', p_msg;
    END IF;
    RAISE NOTICE 'ok - %', p_msg;
END $$;

DELETE FROM vault.secrets WHERE name = 'odoo_sync_secret';
SELECT tests_p6b.ok(NOT public.odoo_sync_secret_ok(repeat('a', 64)), 'no secret stored: nothing matches');

SELECT vault.create_secret(repeat('b', 64), 'odoo_sync_secret');
SELECT tests_p6b.ok(public.odoo_sync_secret_ok(repeat('b', 64)), 'the stored secret matches');
SELECT tests_p6b.ok(NOT public.odoo_sync_secret_ok(repeat('b', 63) || 'c'), 'a different token does not match');
SELECT tests_p6b.ok(NOT public.odoo_sync_secret_ok(repeat('b', 10)), 'a short token is refused');
SELECT tests_p6b.ok(NOT public.odoo_sync_secret_ok(NULL), 'no token is refused');
SELECT tests_p6b.ok(NOT public.odoo_sync_secret_ok(''), 'an empty token is refused');

SELECT tests_p6b.ok(NOT has_function_privilege('anon', 'public.odoo_sync_secret_ok(text)', 'execute'),
  'visitors cannot ask');
SELECT tests_p6b.ok(NOT has_function_privilege('authenticated', 'public.odoo_sync_secret_ok(text)', 'execute'),
  'signed-in users cannot ask');
SELECT tests_p6b.ok(has_function_privilege('service_role', 'public.odoo_sync_secret_ok(text)', 'execute'),
  'the service can ask');

ROLLBACK;
