# Claim step A: safe business claiming

Date: 2026-12-16 · Branch `claude/safe-claims` · Migration `20270108000100_safe_claims.sql`

## Why

The claim review (doc "Tagdeer business claim review") found that anyone signed in could write `business_claims` rows directly, even one already marked `approved`, and that approving a claim did not work end to end: the claim functions wrote a column that does not exist, and the owner was never made a merchant because `guard_role_change` refuses every role change not made by a super_admin. Merchant sign-up (`/api/merchant/init-role`) hit the same wall. The owner said "Build it" for steps A, B and C.

## What changes

- **Claimants** can only read their own claims. Submitting and resubmitting go through `submit_business_claim(business, document, size, type)`. It needs one of our uploads (`merchant_documents/...`), a photo or PDF up to 10 MB, a business without an owner, and room in the plan's locations.
- **Several people may claim the same unowned business.** The admin sees them side by side ("2 claimants"). Approving one closes the others with a note and a notification.
- **Admin queue** (`/admin/requests`): Approve, Ask for document, Reject. Asking for a document or rejecting needs a note, which the owner reads in the app. New Rejected / Expired column. Each claim shows the last note, who decided and when.
- **Approval** (`admin_decide_claim`, service role only, called by `/api/admin/claims/update` with the admin's id): owner set, business published, `user` becomes `merchant`, notification sent, all in one transaction.
- **Missing documents:** the owner sees the admin's note on the merchant dashboard and uploads again; the claim goes back to review. With no new document in 14 days the claim becomes `expired` (daily job `expire_stale_claims`, 01:20 UTC).
- **Role guard:** the server (service role) or the claim approval may turn a `user` into a `merchant`. Every other role change still needs a super_admin.
- Removed: `admin_approve_claim`, `admin_reject_claim`, `admin_resolve_claim`, `submit_business_claim(uuid, jsonb)` (all broken) and the unused `ClaimQueue.jsx`. Onboarding no longer changes `is_shielded` on someone else's business before approval.

## Database

- `business_claims`: new columns `updated_at`, `reviewed_by`, `reviewed_at`, `decision_note`, `expires_at`, `source` (`self` now; `invite_in_person` / `invite_remote` for step C). Status may also be `expired`.
- Grants: `anon` none; `authenticated` SELECT only. Policies: own claims and platform admins, read only.
- Triggers: `trg_no_double_claim` now blocks only an owned business; `trg_enforce_claim_quota` also counts `missing_docs` and reopened claims.
- Test: `supabase/tests/safe_claims.test.sql` (34 checks). Rollback: `supabase/rollback/20270108000100_safe_claims_rollback.sql` (keeps the new columns).

## Release steps

1. Merge into Staging, apply the migration to the staging DB (needs the owner's yes). Check: claim a business from the merchant onboarding; a second account claims the same one; in `/admin/requests` ask the first for a document with a note, upload again, approve; the second claim closes; the first account opens the merchant portal.
2. Release PR Staging to main, apply the migration to the production DB (owner's yes).

Production had 0 claims and 0 merchants on 2026-12-16, so nothing to migrate.
