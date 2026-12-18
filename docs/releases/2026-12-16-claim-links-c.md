# Claim step C: claim links for owners

Date: 2026-12-16 · Branch `claude/claim-invites` (stacked on `claude/claim-page`) · Migration `20270110000100_claim_invites.sql`

## Why

Step C of the claim review plan the owner approved ("Build it"). The team needs a way to sign up shops it visits or calls, without waiting for owners to find the claim button themselves.

## What changes

- **Admin page** `/admin/claim-links` (menu: Review & Moderation, "Claim links"): search a business with no owner, choose **In person** or **Remote**, choose how many days the link lasts (1 to 90, 30 by default), and make the link. It shows a QR code, the link, a WhatsApp button and a ready message in Arabic or English. The link is shown only once. Below, every link made with its state (not opened, opened, used, owner found, expired, cancelled), counts of links made, opened, used and still open, and a cancel button for links not used yet.
- **In person:** for use at the shop. The owner scans the QR code, signs in, verifies their phone on WhatsApp and confirms. The business is theirs at once, approved in the name of the admin who made the link.
- **Remote:** for WhatsApp. The owner signs in, verifies their phone and sends a licence photo or a shop-front photo with their code. The claim goes to `/admin/requests` like any other.
- **Public page** `/claim/invite/<token>`: the business name and the steps for that kind of link, or a plain message when the link is used, cancelled, expired or the business already has an owner. Not indexed. Link previews in chat apps do not count as an open.
- **Merchant portal:** the link survives sign-in; the dashboard sends the owner back to the claim, which opens in its own panel in onboarding.
- **Fix:** onboarding no longer stops early before all its hooks run, which could crash the page for admins and after a claim was sent.

## Database

- New table `claim_invites` (service role only; only a hash of each link is kept).
- `business_claims.invite_id`, and proof type `in_person`.
- Functions: `admin_create_claim_invite`, `admin_cancel_claim_invite` (service role only), `claim_invite_info` (anyone with the link), `redeem_claim_invite` (signed-in owner).
- Limits: 100 links a day per admin; a link is used once; a business with an owner can't get a link.
- Test: `supabase/tests/claim_invites.test.sql` (26 checks). Rollback: `supabase/rollback/20270110000100_claim_invites_rollback.sql`.

## Release steps

1. Needs steps A and B first (`20270108000100`, `20270109000100`). Merge A, B and C into Staging and apply the three migrations to the staging DB in order. Check: make an in-person link in `/admin/claim-links`, open it on a phone, sign in with a new account, verify the phone and confirm; the business shows the new owner and the link shows "Used". Make a remote link and check that the claim lands in `/admin/requests`.
2. Release PR Staging to main, apply to the production DB (owner's yes).
