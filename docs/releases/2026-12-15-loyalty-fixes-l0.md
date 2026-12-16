# Loyalty fixes, phase 0 (L0), 2026-12-15

Kosay asked for a check of the loyalty program against best practice, then said
"Start building" phases 0 and 1 of the loyalty toolkit. Phase 0 fixes the places
where the app promised something the system did not do.

Review: "Tagdeer loyalty: best-practice check" (fixes 1 to 4). Toolkit: "Tagdeer
loyalty toolkit: rewards for members and merchants" (phase 0).

## What changes

- **Stamp cards for every member.** The wallet showed stamp cards only to members
  past the coupon level, though stamp cards never needed it. Members below the level
  now see their cards too (`WalletTab.jsx`).
- **Milestones that pay.** The profile listed +25 phone, +10 profile, +5/+10/+15 for
  5/15/30 places and two streak bonuses, but only the push opt-in +25 was ever paid.
  - New migration `20261229000100_loyalty_milestones.sql`:
    - `member_milestones` (one row per member and milestone, members read their own).
    - `platform_config.profile_milestone_bonuses` (amounts, only added if missing).
    - Ledger reason `milestone` (check constraint extended; `_gader_reason_for` maps
      `claim_profile_milestones`).
    - `claim_profile_milestones()` pays what is met and not yet paid, once, and returns
      the list for the profile page.
  - One-time, like the push opt-in: outside the daily/weekly earning caps. The stop
    switch `gader_earning_paused` pays nothing and marks nothing (it pays after).
    Members who are not Active get nothing.
  - Members who already met a milestone get it the first time they open their profile
    after release (at most 65 Gader each).
  - Streak milestones removed from the list: no streak is tracked.
- **Real used-coupon count for merchants.** The dashboard tile "Coupons Redeemed"
  added up coupons handed out (`claimed_count`). It now counts `redemption_events` for
  the business, and each campaign line says "Given X of Y · Used Z". Labels in Arabic.
- **Merchant dashboard crash.** `lang` was not defined on the dashboard, so the
  "no campaigns yet" banner threw. It now comes from `useTagdeer()`.
- **Live numbers in place of old ones.**
  - Wallet: "up to 2 rewards/week" now reads the member's tier number from
    `pool_coupons_per_week_by_tier` (1/1/2/3/4 by default).
  - Merchant playbook: "200+ Gader" now reads `min_gader_for_rewards` (500).
  - Milestones header: no fixed 200 fallback.
  - Profile: "Member since 2026" now shows the year the account was made.

No vote or score function is touched.

## Apply (on Kosay's word only)

1. Staging DB: apply the migration file verbatim, then fix the recorded version to
   `20261229000100`.
2. Check: `select public.claim_profile_milestones();` as a signed-in test member;
   `select reason, count(*) from gader_ledger where reason = 'milestone' group by 1;`
3. Production: same steps, on Kosay's word.

## Tests

- `supabase/tests/loyalty_milestones.test.sql` (all 20 SQL test files pass on a
  local replay of all migrations).
- Vitest: `MilestoneChecklist.test.jsx` (new), `WalletTab.test.jsx`,
  `LoyaltyCouponsPlaybook.test.jsx`, `couponEngine.test.js`.
