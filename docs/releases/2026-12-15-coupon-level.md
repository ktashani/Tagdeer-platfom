# Coupon level as an admin setting (G4), 2026-12-15

Kosay's ask (Dec 15): the coupon level of 200 Gader is too low, and there are no
pool coupons to hand out yet. He chose option 1: raise it to 500 as an admin setting,
tell members when the pool is empty, and fix the wallet text.

## What changes

- **Database** (migration `20261225000100_coupon_unlock_level.sql`)
  - `platform_config.min_gader_for_rewards = 500` (only added if missing).
  - `min_gader_for_rewards()` reads it; 500 when missing or not a number.
  - `submit_vote` reads the setting in place of the fixed 200. Nothing else in the vote changes.
  - `pool_coupon_status()` returns `{min_gader, pool_open}` for the wallet. It names no campaign or business.
- **Admin**: Tier rules panel (`/admin/vote-audit`) has "Gader needed for pool coupons".
- **Members**
  - The wallet and profile show the level from the setting.
  - The wallet shows "There are no coupons in the pool right now…" when a member has reached the level and the pool is empty.
  - The wallet text says 1 to 4 coupons a week by tier (was "up to 2").

## Production facts on Dec 15

- 0 pool campaigns, 0 pool coupons ever issued.
- Top balance 125 Gader, so nobody loses access by the move to 500.

## Apply

1. Staging DB: apply the migration file verbatim, then fix the recorded version to `20261225000100`.
2. Check: `select public.min_gader_for_rewards(), public.pool_coupon_status();` gives `500` and `pool_open` false/true as expected; md5 of `submit_vote` matches the file.
3. Production: same steps, on Kosay's word.

Rollback: `supabase/rollback/20261225000100_coupon_unlock_level_rollback.sql` (puts back the G3 `submit_vote`).

## Tests

- `supabase/tests/coupon_unlock_level.test.sql`: 10 checks (setting, fallback, under/over the level, admin change, pool status).
- All 16 SQL test files pass on a fresh local replay; Vitest 475 tests pass.

## Fix: old 200 row (20261225000200)

Staging and production already had `min_gader_for_rewards = 200` in `platform_config`, added by hand on May 10 and never read by code. The first migration's `ON CONFLICT DO NOTHING` kept it, so on staging the level stayed 200 after PR #77. Migration `20261225000200_coupon_level_old_row.sql` lifts that row to 500 only when it still holds 200 and no admin saved it (`updated_by` is null). Apply it right after `20261225000100` on each database.
