# L1g: one scan, one list at the counter

Date: 2026-12-15 · Branch `claude/loyalty-counter-list` (stacked on L1b, PR #94) · Toolkit phase 1, "one-scan counter list"

## What staff notice

After scanning a member's Gader Pass, the scanner shows one list, "For this visit", under the stamp-card progress:

- every active walk-in program of the business, with the ones this member can get now first;
- a button on each: **Apply** for promotions, Buy X get Y and tier perks, **Give coupon** for walk-in coupons;
- offers that don't apply stay listed, greyed, with the reason (wrong tier, outside its hours, welcome offer on a return visit, perk used today, used up, coupon not used yet);
- after each tap the list stays open and the row shows **Done**, so staff can apply several offers in one go, then press **Done**.

Before, staff had to press "Give walk-in offer", pick one program, and the window closed after each one.

Stamp cards still fill by themselves on the scan. Buy X get Y still asks staff to confirm the basket first.

## Database (migration `20270103000100_loyalty_counter_list.sql`)

- New read-only `counter_offers_for_visit(p_business_id, p_customer_id)` for staff of the business. It needs a Gader Pass scan of that customer in the last 10 minutes, and mirrors the checks of `apply_walk_in_offer` and `grant_direct_coupon`, which still do the real work and check everything again.
- Uses `_offer_hours_open` and `_is_returning_customer` from L1b, so merge after #94.

## Tests

- `supabase/tests/loyalty_counter_list.test.sql` (19 checks): no list before a scan, which programs are listed, ready/done/blocked states and reasons, ready ones first, the next visit, outsiders, unverified customers, staff, anon. Full replay on a fresh database: 147 migrations, 0 failed, every SQL test file passes.
- `ScannerModal.test.jsx`: the list after a scan, giving a coupon without closing, server reasons, the basket check, quiet-hours and welcome offers.

## Not in this change

From the toolkit's counter section, still to build: one combined notification to the member after the visit, and a separate ask to rate the visit two hours later.

## To ship

Merge #94 first, then this. Apply the migration to the staging DB, then production, on the owner's word. No env change.
