# G3: Tier rules, a longer path to Silver and tier advantages (2026-12-15)

Branch `claude/g3-tier-quality`, PR into `Staging`. Database migration `20261220000100_g3_tier_rules.sql`, rollback in `supabase/rollback/20261220000100_g3_tier_rules_rollback.sql`. No new environment variable. Owner decision D-19.

## What changes for people

- **A tier needs more than Gader.** Silver needs 1,000 Gader, a verified phone, a 14-day-old account and 5 different places rated. Gold: 5,000 Gader, 60 days, 25 places. VIP: **30,000** Gader (was 20,000), 180 days, 75 places. All of it is in admin.
- **Votes earn by tier and by place.** First vote at a place in 30 days: Bronze 10, Silver 7, Gold 5, VIP 3 Gader. Second vote at the same place: 3. Later votes there: 0 (the vote still counts, at a lower weight as before).
- **Higher tiers get more:**
  - Earning caps: Bronze uses the base caps (80 a day, 300 a week); Silver 100/400, Gold 120/500, VIP 150/600.
  - Pool coupons a week: Bronze 1, Silver 2, Gold 3, VIP 4 (replaces "a second coupon at 500 Gader").
  - First look: Gold and VIP can get a new pool coupon at once; others after 24 hours.
- **Profile** shows the real tier and, under the progress bar, what is still missing ("Rate 3 more different places", "Your account turns 14 days old"), in Arabic and English.
- **Help texts** in My coupons and Platform help now say "up to +10 Gader" and "1 to 4 coupons a week by tier".

## How it works

- `profiles.vip_tier` is now the member's real tier. A trigger (`zzz_member_tier`, runs after the G1 ledger trigger) sets it whenever Gader or phone changes, and `refresh_member_tiers()` runs every night at 02:15 UTC (pg_cron) so account age and places rated count too. The migration runs it once.
- `submit_vote`, `apply_walk_in_offer` and the vote weight use the stored tier, not raw Gader.
- `member_tier_status()` (RPC) tells a member, or staff, what is left for the next tier.
- New `platform_config` keys: `tier_gates`, `vote_gader_by_tier`, `repeat_vote_gader`, `gader_earn_caps_by_tier`, `pool_coupons_per_week_by_tier`, `pool_early_access`; `vip_thresholds.vip` set to 30000 only if it was still 20000.
- Admin: new "Tier rules" panel on `/admin/vote-audit`, under the Gader earning controls.
- The client no longer tries to add "+10 Gader" itself after a vote (the database blocked it anyway).

## What people will notice on release

- Today nobody is Silver or above, so no one drops a tier. Accounts stored as "Bronze" with less than 20 Gader will show as Guest, which is what the thresholds always said.

## Tests

- `supabase/tests/g3_tier_rules.test.sql`: 34 checks (gates, trigger, nightly refresh, vote Gader by tier and repeat, weights, settings, member_tier_status access, walk-in, tier caps, weekly coupons, first look).
- Full replay: 136 migrations, 0 failed; all 11 SQL test files pass. Rollback tested: applies cleanly, G1/P4/vote-audit tests pass after it, and the migration re-applies.
- Vitest: 82 files, 413 tests pass (new: `TierRulesControls.test.jsx`, `TierGateHint.test.jsx`, `gamification.test.js`). ESLint: no new findings on changed files.

## Rollback

Run the rollback file, then revert the merge commit. Balances and the Gader ledger are not touched.
