-- ============================================================================
-- Migration: Fix Arabic Name Typo for Bala Seafood Restaurant in Benghazi
--
-- Corrects "مطعم بالاس للمأكولات البحرية" -> "مطعم بالة للمأكولات البحرية"
-- (Bala Seafood Restaurant, Al-Hadayeq, Benghazi).
-- Idempotent: safe to re-run on Production and Staging.
-- ============================================================================

BEGIN;

UPDATE public.businesses b
SET name = 'مطعم بالة للمأكولات البحرية',
    description = REPLACE(COALESCE(b.description, ''), 'مطعم بالاس للمأكولات البحرية', 'مطعم بالة للمأكولات البحرية'),
    updated_at = NOW()
FROM public.storefronts s
WHERE s.business_id = b.id
  AND s.slug = 'bala-seafood-benghazi';

UPDATE public.storefronts
SET description = REPLACE(COALESCE(description, ''), 'مطعم بالاس للمأكولات البحرية', 'مطعم بالة للمأكولات البحرية'),
    updated_at = NOW()
WHERE slug = 'bala-seafood-benghazi';

COMMIT;
