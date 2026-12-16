# Claim step B: a claim page for each business

Date: 2026-12-16 · Branch `claude/claim-page` (stacked on `claude/safe-claims`) · Migration `20270109000100_claim_proof.sql`

## Why

Step B of the claim review plan the owner approved ("Build it"). Owners reached the claim only through a general "Merchant Login" link and then had to find their shop again. Proof was a licence only, which small shops often don't have to hand, and nothing tied the claimant to a real phone.

## What changes

- **Claim page** `/claim/<slug>` on the main site: the business name, four short steps and a "Start my claim" button. A business that already has an owner says so instead. Not indexed by search engines. The claim notice on `/b/<slug>` and the "Claim Now" button on business cards now go there.
- **Start my claim** opens the merchant sign-in (on the live site at merchant.tagdeer.app) with the business remembered. After signing in, the dashboard forwards to onboarding, which opens with that business chosen.
- **Phone check:** a claim needs a phone verified on WhatsApp. Onboarding shows a "Verify phone" note and opens the WhatsApp code prompt before anything is uploaded.
- **Two ways to prove ownership:** a licence or register photo, or a photo of the shop front with the claimant's own six-character code written on a paper. The code is shown in onboarding and again on the dashboard if the admin asks for another photo.
- **Admin queue:** shows which proof was sent, the code to look for in a shop-front photo, and whether the claimant's phone is verified.
- **Search in onboarding** uses the same any-language matcher as the rest of the site on the loaded businesses, then falls back to the name search.
- **Merchant sign-in on the main site** (`/merchant/login`) now lands on `/merchant/dashboard` instead of a missing `/dashboard`.

## Database

- `business_claims`: `proof_type` (`licence` default, or `shop_front`) and `claim_code`.
- `claim_code_for(business)`: the signed-in user's code for that business. `_claim_code` is internal only.
- `submit_business_claim(business, document, size, type, proof_type)` replaces the 4-argument version from step A, with the phone check.
- Test: `supabase/tests/claim_proof.test.sql` (15 checks); `safe_claims.test.sql` fixtures now have verified phones. Rollback: `supabase/rollback/20270109000100_claim_proof_rollback.sql` (keeps the columns).

## Release steps

1. Needs step A (`20270108000100`) first. Merge into Staging, apply both migrations to the staging DB (owner's yes). Check: open a business page, press the claim link, sign in with a new account, verify the phone, send a shop-front photo with the code; in `/admin/requests` the code and "verified on WhatsApp" show.
2. Release PR Staging to main, apply to the production DB (owner's yes).

Production had 3 of 11 profiles with a verified phone on 2026-12-16; anyone who claims will be asked to verify first.
