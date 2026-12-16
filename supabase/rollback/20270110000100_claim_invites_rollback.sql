-- Rollback for 20270110000100_claim_invites.sql
-- Drops the invite functions and table. Claims made with a link stay, with
-- their source; in-person claims are relabelled as licence proof so the
-- step B proof_type check can come back.

BEGIN;

DROP FUNCTION IF EXISTS public.redeem_claim_invite(text, text, bigint, text, text);
DROP FUNCTION IF EXISTS public.claim_invite_info(text, boolean);
DROP FUNCTION IF EXISTS public.admin_cancel_claim_invite(uuid, uuid);
DROP FUNCTION IF EXISTS public.admin_create_claim_invite(uuid, text, uuid, integer);
DROP FUNCTION IF EXISTS public._claim_invite_status(public.claim_invites, uuid);
DROP FUNCTION IF EXISTS public._claim_invite_hash(text);

ALTER TABLE public.business_claims DROP COLUMN IF EXISTS invite_id;
DROP TABLE IF EXISTS public.claim_invites;

UPDATE public.business_claims SET proof_type = 'licence' WHERE proof_type = 'in_person';
ALTER TABLE public.business_claims DROP CONSTRAINT IF EXISTS business_claims_proof_type_check;
ALTER TABLE public.business_claims ADD CONSTRAINT business_claims_proof_type_check
    CHECK (proof_type IN ('licence', 'shop_front'));

COMMIT;
