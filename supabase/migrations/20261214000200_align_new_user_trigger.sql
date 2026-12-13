-- Every sign-up gets a profile row, on every database.
--
-- Production has the trigger on_auth_user_created -> public.handle_new_user()
-- (created by hand on the hosted project, never in a migration). Staging lacked it,
-- so e-mail sign-ups there got no profile. The function itself already exists on
-- both (same definition); this adds the missing trigger and repairs accounts that
-- were created without a profile. Owner decision D-15.
--
-- Idempotent. On production it changes nothing.

BEGIN;

DO $$
BEGIN
    IF to_regprocedure('public.handle_new_user()') IS NULL THEN
        RAISE EXCEPTION 'public.handle_new_user() is missing: apply the earlier migrations first';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_trigger
        WHERE tgrelid = 'auth.users'::regclass
          AND tgname = 'on_auth_user_created'
          AND NOT tgisinternal
    ) THEN
        CREATE TRIGGER on_auth_user_created
            AFTER INSERT ON auth.users
            FOR EACH ROW
            EXECUTE FUNCTION public.handle_new_user();
    END IF;
END $$;

-- Accounts created while the trigger was missing. Same values handle_new_user
-- would have written; terms-of-service consent is left empty so the app asks for it.
INSERT INTO public.profiles (id, email, phone, full_name, gader_points, vip_tier, role, status)
SELECT
    u.id,
    NULLIF(TRIM(COALESCE(u.email, '')), ''),
    -- Read through jsonb: auth.users.phone is absent on some local images.
    CASE
        WHEN LENGTH(NULLIF(NULLIF(NULLIF(TRIM(COALESCE(to_jsonb(u) ->> 'phone', '')), ''), 'NULL'), 'null')) >= 8
        THEN TRIM(to_jsonb(u) ->> 'phone')
    END,
    COALESCE(
        u.raw_user_meta_data ->> 'full_name',
        u.raw_user_meta_data ->> 'name',
        CASE
            WHEN NULLIF(TRIM(COALESCE(u.email, '')), '') IS NOT NULL
                 AND u.email NOT LIKE '%@phone.tagdeer.app'
            THEN split_part(TRIM(u.email), '@', 1)
        END
    ),
    0,
    'Guest',
    'user'::user_role,
    'Active'
FROM auth.users u
WHERE NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = u.id)
ON CONFLICT (id) DO NOTHING;

COMMIT;
