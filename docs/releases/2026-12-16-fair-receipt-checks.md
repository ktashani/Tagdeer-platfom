# Fair receipt checks (PL-2) — 2026-12-16

Owner decision D-24: paid plans sell growth tools, never complaint protection. Receipt checks are free for every shop and apply the same way to praise and complaints.

## What changes for people

- **Reviewers:** at a shop with checks on, every review (praise or complaint) needs sign-in with a verified phone (level 1), and level 2 also needs a receipt photo. The photo upload is in the vote window, the shop page's review block and the card's quick vote. Before this, no form could attach a receipt, so level 2 blocked every complaint and let every praise through.
- **Privacy:** receipt photos go to private storage and only Tagdeer admins can open them. The public review list shows only that a receipt was attached.
- **Shops:** Settings has a free "Receipt checks" choice: Open, Verified phone, or Verified phone and receipt photo. Onboarding offers the same choice for free. Nothing about shields is sold anywhere.
- **Admins:** shield prices are gone from Settings > Pricing. The dashboard's monthly revenue now counts active paid plans at their list price.

## Database (migration `20270112000100_fair_receipt_checks`)

- New table `review_receipts` (one row per review with a photo; admins read it).
- `submit_vote` applies the shop's level to every interaction type, checks the receipt key's shape (`invalid_receipt`), stores the key privately and writes `attached` to `logs.receipt_url`.
- New `set_receipt_check(business, level)` for the owner, an admin or the service role.
- Existing `logs.receipt_url` values are replaced by `attached`.
- Test: `supabase/tests/fair_receipt_checks.test.sql`. Rollback: `supabase/rollback/20270112000100_fair_receipt_checks_rollback.sql` (keeps the table and its rows).

## Not in this change

- The Terms page (section 5) still describes the shields as applying to complaints. It is legal text, so it waits for the owner's word.
