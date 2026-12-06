-- ============================================================
-- Fix auth.users profile triggers for Phone / WhatsApp OTP & OAuth
--
-- 1. handle_new_user(): use NULL instead of '' when NEW.email is empty
--    so multiple phone-only signups never collide on profiles_email_key.
-- 2. handle_new_oauth_user(): use valid enum value 'user'::user_role
--    instead of invalid 'consumer'.
-- ============================================================

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_email TEXT;
    v_phone TEXT;
BEGIN
    v_email := NULLIF(TRIM(COALESCE(NEW.email, '')), '');
    v_phone := NULLIF(NULLIF(NULLIF(TRIM(COALESCE(NEW.phone, '')), ''), 'NULL'), 'null');
    IF v_phone IS NOT NULL AND LENGTH(v_phone) < 8 THEN
        v_phone := NULL;
    END IF;

    INSERT INTO public.profiles (id, email, phone, full_name, gader_points, vip_tier, role, status)
    VALUES (
        NEW.id,
        v_email,
        v_phone,
        COALESCE(
            NEW.raw_user_meta_data->>'full_name',
            NEW.raw_user_meta_data->>'name',
            CASE WHEN v_email IS NOT NULL AND v_email NOT LIKE '%@phone.tagdeer.app' THEN split_part(v_email, '@', 1) ELSE NULL END
        ),
        0,
        'Guest',
        'user'::user_role,
        'Active'
    )
    ON CONFLICT (id) DO NOTHING;
    RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.handle_new_oauth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_phone TEXT;
    v_email TEXT;
BEGIN
  IF NEW.raw_app_meta_data->>'provider' IN ('facebook', 'google') THEN
    IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = NEW.id) THEN
      v_phone := NULLIF(NULLIF(NULLIF(TRIM(COALESCE(NEW.phone, '')), ''), 'NULL'), 'null');
      IF v_phone IS NOT NULL AND LENGTH(v_phone) < 8 THEN
          v_phone := NULL;
      END IF;
      v_email := NULLIF(TRIM(COALESCE(NEW.email, '')), '');

      INSERT INTO public.profiles (
        id, phone, email, full_name, gader_points, role, phone_verified, status, vip_tier
      )
      VALUES (
        NEW.id,
        v_phone,
        v_email,
        COALESCE(
          NEW.raw_user_meta_data->>'full_name',
          NEW.raw_user_meta_data->>'name',
          CASE WHEN v_email IS NOT NULL THEN split_part(v_email, '@', 1) ELSE NULL END
        ),
        20,
        'user'::user_role,
        false,
        'Active',
        'Guest'
      );
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;
