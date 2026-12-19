-- Rollback for 20270116000100_draw_image_url.sql (optional draw image_url)
-- Drops image_url column and constraint after removing the sanitizer helper.

BEGIN;

ALTER TABLE public.draws DROP CONSTRAINT IF EXISTS draws_image_url_check;
ALTER TABLE public.draws DROP COLUMN IF EXISTS image_url;
DROP FUNCTION IF EXISTS public._draw_sanitize_image_url(text);

COMMIT;
NOTIFY pgrst, 'reload schema';
