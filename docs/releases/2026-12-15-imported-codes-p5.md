# P5: Imported codes done right (2026-12-15)

Branch `claude/p5-imported-codes`, PR into `Staging`. Database migration `20261221000100_p5_imported_codes.sql`, rollback in `supabase/rollback/20261221000100_p5_imported_codes_rollback.sql`. No new environment variable. The push route for the new alert needs the `push-dispatch` Edge Function redeployed at release.

## What changes for merchants

- **Stops when codes run out.** A campaign of imported codes never makes up a Tagdeer code (`TAG-...`) any more. When the last code is given out the campaign shows as out of codes, and the customer gets "codes ran out" instead of a code the till would refuse.
- **Low-stock alert.** One notification when a campaign gets down to 10% of its codes (at least 5 left), and one when it runs out. Both open the Coupons page. The mark is an admin setting (`imported_codes_low_stock`).
- **Safer upload.** Before importing, the merchant sees how many codes are ready and which were left out, and why: repeated in the file, longer than 128 characters, already in one of their campaigns, or already used in Tagdeer. CSV files with a header row, quotes, `;` or tabs now work. Only usable codes are stocked, and the campaign quantity is the number of codes stocked.
- **Add codes to a running campaign** from its card. A campaign that was out of codes runs again.
- **Codes used at the till.** A new "Codes used at your till" button takes a file of codes the shop system shows as used. A code a customer holds is marked used for that customer; a code not given out yet is taken out of stock; the report shows each outcome.
- **Stock on each card:** codes left, with customers and used, with a "Running low" or "Out of codes" badge.
- **Expired coupons can return their code** (off by default, a checkbox at import). Only for shops whose till refuses a code once its Tagdeer coupon has expired.
- Importing codes needs the Pro plan or higher, as the page already said; the database now enforces it.

## How it works

- `stock_imported_codes()` (trigger on `merchant_coupons`) checks every code, keeps quantity in step with stock, and sends the alerts.
- `_issue_coupon_from_campaign` returns `codes_exhausted` for an imported campaign with no code left.
- `record_entitlement_status_change` returns the code on ACTIVE to EXPIRED when the campaign has `return_expired_codes` on; the expired coupon's serial gets a `-RET-` suffix so the code can be given out again.
- New RPCs for the merchant's team: `check_import_codes`, `add_program_codes`, `mark_codes_used_at_till`, `program_code_stock`. At most 20,000 codes a call.
- New notification type `codes_low_stock` (push: merchant app, `/coupons`).

## What people will notice on release

- Production has no imported codes today, so nothing changes for existing campaigns.

## Tests

- `supabase/tests/p5_imported_codes.test.sql`: 33 checks. `loyalty_p1.test.sql` now expects the campaign to stop instead of making a `TAG-` code.
- Full replay: 137 migrations, 0 failed; all 12 SQL test files pass. Rollback tested: applies cleanly and the migration re-applies.
- Vitest: 85 files, 438 tests pass (new: `importedCodes.test.js`, `ImportedCodes.test.jsx`). ESLint: no new findings on changed files.

## Rollback

Run the rollback file, then revert the merge commit. The P1 fallback to `TAG-` codes comes back.
