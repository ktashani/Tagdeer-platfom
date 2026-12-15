-- P6 follow-up: the odoo-sync service checks the schedule's password against
-- Vault, so nobody has to type it into the function's settings.
--
-- odoo_sync_kick() already sends Vault's `odoo_sync_secret` as a Bearer token.
-- The function now asks the database whether a token matches it. Only the
-- service role can ask, and the answer is a yes or no; the secret never
-- leaves the database.

BEGIN;

CREATE OR REPLACE FUNCTION public.odoo_sync_secret_ok(p_token text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_secret text;
BEGIN
    IF p_token IS NULL OR length(p_token) < 32 OR length(p_token) > 512 THEN
        RETURN false;
    END IF;
    SELECT ds.decrypted_secret INTO v_secret
    FROM vault.decrypted_secrets ds
    WHERE ds.name = 'odoo_sync_secret'
    LIMIT 1;
    IF NULLIF(btrim(COALESCE(v_secret, '')), '') IS NULL THEN
        RETURN false;
    END IF;
    -- Compare hashes so the time taken says nothing about the secret.
    RETURN extensions.digest(p_token, 'sha256') = extensions.digest(btrim(v_secret), 'sha256');
END;
$function$;
REVOKE ALL ON FUNCTION public.odoo_sync_secret_ok(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.odoo_sync_secret_ok(text) TO service_role;

COMMIT;
