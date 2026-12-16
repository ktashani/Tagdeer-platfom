# C: scan-only coupons (the written code stays hidden)

Date: 2026-12-16 · Branch `claude/scan-only-coupons` · Migration `20270106000100_scan_only_coupons.sql`

## Why

The owner asked whether coupon codes show directly or only by scan, and warned that a code shown on screen can be passed to a friend or farmed with a second account. A Tagdeer coupon is personal and non-transferable (D-18 spirit), so it should only work for its owner, in person.

## What changes

- **Member wallet ("My coupons"):** opening a Tagdeer coupon no longer shows its QR or its written code. It shows "Show your Gader Pass at the till" with a button that opens the Gader Pass. Imported and Odoo codes (`code_inventory_id` set) still show their code, because the shop's own till takes them.
- **Scanner:** after a Gader Pass scan, a new "Their coupons here" list shows that customer's active coupons for this business (no codes). Staff press **Use**. Buy X get Y still asks staff to confirm the basket first.
- **Server rule:** `redeem_coupon` refuses a Tagdeer code with `needs_pass_scan` unless the coupon owner's Gader Pass was scanned at the same business in the last 10 minutes. A copied or forwarded code is useless on its own; a friend's pass does not unlock it.
- Pool coupons still pay Gader on use (D-06). Imported and Odoo codes are not affected.

## Admin switch

`platform_config.coupon_redeem_needs_pass` (default `true`). Set it to `false` to go back to codes working without a pass scan (the wallet then shows the QR and code again).

## Database

- New: `coupon_scan_only_enabled()`, `_pass_scanned_recently(profile, business)` (service role only), staff RPCs `wallet_coupons_for_visit(business, customer)` and `redeem_wallet_coupon(business, customer, coupon, basket_confirmed)`.
- Replaced: `redeem_coupon(text, uuid, boolean)` = P4 version plus the pass-scan check.
- Inserts the setting row only if missing. Idempotent.
- Test: `supabase/tests/scan_only_coupons.test.sql`. `loyalty_p0`, `loyalty_p1` and `loyalty_p4` tests turn the switch off at their start, since they test the rest of redemption.

## Release steps

1. Merge into Staging, apply the migration to the staging DB. Check: a wallet coupon shows "Show your Gader Pass"; typing its code at the scanner without a pass scan is refused; after a pass scan it appears in "Their coupons here" and Use works.
2. Release PR Staging → main, apply the migration to the production DB.

Coupons already issued follow the new rule straight away. Members who saved a screenshot of an old QR can still use it, but only after their own pass is scanned.
