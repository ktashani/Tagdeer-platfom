# V1: business gift vouchers

Date: 2026-12-16 · Branch `claude/business-gift-vouchers` · Migration `20270107000100_gift_vouchers.sql`

## Why

The owner asked for a voucher "that has a value of x ... One use", given by a business or by Tagdeer, and then "Build V1" of the gift vouchers plan. V1 covers vouchers a business gives. V2 (gifting a voucher once to another member) and V3 (Tagdeer-paid vouchers settled against the shop's subscription bill) come later.

## What changes

- **Merchant, Coupons → Create:** with **Fixed Amount** and the plain coupon type, a **Gift voucher** box. Ticked, the value becomes the voucher's worth and coupons last 60 days by default (3–90 allowed). Works on every plan, like any coupon. The campaign card shows "50 LYD gift voucher" and the terms.
- **Scanner:** after a Gader Pass scan, a gift voucher in "Their coupons here" asks for the bill before it is used. Staff see "35 LYD off. Customer pays 0 LYD. 15 LYD of the voucher is lost." and press **Use voucher**. A gift voucher typed as a code is refused with a note to use the coupon list.
- **Member wallet:** shows "50 LYD gift voucher" / "قسيمة هدية بقيمة 50 د.ل" with "One visit only. No change or cash back." After use it shows how much was used.

## Rules

- Free to the member, never sold, never cashed out (D-10, D-18). One visit; anything not used is lost.
- Given only through the existing channels: walk-in grant after a pass scan, the community pool, or a dispute apology (D-01). Not to followers or a hand-picked list (open question Q-V1).
- Gader: unchanged. Only pool redemptions pay Gader (D-06).

## Database

- New check `merchant_coupons_gift_voucher_check`: `rules.gift_voucher`, when present, is yes/no; when yes the program is a `coupon`, `fixed`, worth more than 0 and at most 1000 LYD, and not an imported-code program.
- `redeem_coupon(text, uuid, boolean, numeric)` and `redeem_wallet_coupon(uuid, uuid, uuid, boolean, numeric)` replace the old signatures (dropped, then granted to `authenticated` and `service_role` only). The new `p_bill_amount` defaults to NULL, so every existing call works unchanged.
- The redemption record keeps `gift_voucher`, `voucher_value`, `bill_amount`, `value_used` and `value_unused`.
- Idempotent. Test: `supabase/tests/gift_vouchers.test.sql`; `scan_only_coupons.test.sql` now checks the new signature.

## Release steps

1. Merge into Staging, apply the migration to the staging DB. Check: create a walk-in gift voucher; scan a member's pass, give it, then use it from the list with a bill below and above its value.
2. Release PR Staging → main, apply the migration to the production DB.
