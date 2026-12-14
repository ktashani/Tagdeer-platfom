# Gader ledger, earning caps and stop switch (G1)

Migration `20261219000100_g1_gader_ledger` · rollback `supabase/rollback/20261219000100_g1_gader_ledger_rollback.sql`
· test `supabase/tests/g1_gader_ledger.test.sql` (23 checks) · post-deploy checks "G1: …".

Owner decisions: D-18 (Gader stays non-cash and non-transferable). From the
business logic proposal assessment, "build now" item G1.

## What it does

**Ledger.** `public.gader_ledger` keeps one row for every change to
`profiles.gader_points`: amount credited, amount asked for, balance after, reason,
the database function that made it, the acting user, the database role and an
optional note. Rows can't be changed or deleted (they go only when the account
itself is deleted). `asset` is fixed to `GADER`.

- No existing writer was rewritten. One trigger on `profiles` (`zz_gader_ledger`,
  last in name order) records every change and reads the reason from the
  function that made it: `submit_vote` → `vote`, `handle_log_vote_interaction` →
  `helpful_vote`, `redeem_coupon` → `coupon_redemption`, `_record_walk_in_scan` →
  `walk_in_scan`, `_reconcile_push_gader` → `push_opt_in` / `push_opt_out`,
  `_confirm_vote_fraud` → `fraud_clawback`, `admin_reverse_vote_fraud` →
  `fraud_reversal`, `admin_manage_user_gader` → `admin_adjustment`,
  `increment_gader_points` → `service_adjustment`, a plain `UPDATE` →
  `direct_update`. A new writer can set `tagdeer.gader_reason` for its transaction.
- **Opening balances:** each profile that already has Gader gets one
  `opening_balance` row, so the ledger sums to every balance.
- `gader_ledger_mismatches()` (staff and service only) lists balances that differ
  from their ledger sum. It should always be empty.
- Users can read their own rows; staff can read all. Nobody can insert directly.

**Earning caps.** Gader from Tagdeer, helpful votes, pool redemptions, walk-in
scans and new listings is limited per rolling 24 hours and 7 days:
`platform_config.gader_daily_earn_cap` (default 150) and `gader_weekly_earn_cap`
(default 600). Earning past a cap is credited only up to it; the row records what
was asked and that it was capped. Caps never raise errors, so a Tagdeer or a
redemption never fails because of them.

**Stop switch.** `platform_config.gader_earning_paused` (default `false`). When on,
those sources credit nothing (rows marked `paused`).

Admin adjustments, fraud clawbacks and reversals, and the push opt-in bonus are
never capped or paused, so their own records (e.g. `push_gader_awarded_amount`,
`gader_taken`) stay exact.

**Admin adjustments** (`admin_manage_user_gader`) now require a reason; it is stored
on the ledger row with the admin's id.

**Admin page.** `/admin/vote-audit` shows a "Gader earning" panel: Running/Stopped
with a stop/resume button (confirm before stopping) and the two caps. Admin and
super admin can change them; other staff see them read-only.

## Known limits

- Where a cap cut a scan's Gader, `business_interactions.gader_awarded` still
  shows the full amount; the ledger has the credited amount.
- A fraud clawback takes back what P3b counts as earned, which can be more than a
  capped vote actually credited (floored at the balance, as before).
- Scan Gader still counts toward vote weight on the same business (risk register
  item); caps limit it for now.

## Applying (needs the owner's yes)

Idempotent. Rehearse in a rolled-back transaction, then apply on Staging, run
`postdeploy_check.sql`, then Production. Add the file to `RELEASE` in
`supabase/tests/staging/build_one_paste.py` if the one-paste route is used.
