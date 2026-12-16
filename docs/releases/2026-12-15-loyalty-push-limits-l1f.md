# L1f: loyalty push limits (one a day, none at night)

Date: 2026-12-15 · Branch `claude/loyalty-notify-limits` · Toolkit phase 1, "notification rules"

## What members notice

- At most one loyalty push a day on their phone (Libya time). Extra ones stay in the in-app list but don't buzz.
- No loyalty push between 22:00 and 09:00. A push that lands at night waits and goes out after 09:00, unless the member already read it in the app.
- A receipt for something they just did at the counter (stamp, VIP scan, direct coupon) is never limited or held.

## What counts as a loyalty push

| Type | Limited |
|---|---|
| `coupon_granted` | only for `source` `POOL` or `grant_recognition` |
| `coupon_expiring`, `stamp_card_complete`, `tier_up`, `mission_done`, `loyalty_offer` | yes, unless `source` is `VIP_SCAN` or `DIRECT` |
| anything with `metadata.at_counter = 'true'` | never |
| every other type (votes, Gader, broadcasts, merchant notes) | never; W1 behaviour unchanged |

## Database (migration `20270102000100_loyalty_push_limits.sql`)

- `notifications`: new columns `push_hold_until`, `push_skipped` (`daily_limit` or `read`), `loyalty_push_at`, with two indexes.
- `platform_config` key `loyalty_push_rules` = `{"daily_limit":1,"quiet_from":22,"quiet_to":9}`. Admins can change it; bad values fall back to the defaults, and a limit of 0 turns these pushes off.
- BEFORE INSERT trigger `notifications_loyalty_push_gate` holds, skips or counts each loyalty row. Rows from one multi-row insert are counted one by one, so the hourly expiry reminder can't send several at once.
- `_push_on_notification()` (from W1) is redefined to skip rows that are held or already marked; the HTTP call moved into `_dispatch_push(uuid)` unchanged.
- `release_held_loyalty_pushes()` (service role only) sends held pushes once quiet hours end, oldest first, still one a day. pg_cron job `release_held_loyalty_pushes` runs every 10 minutes.
- The `push-dispatch` edge function is unchanged, so no function deploy is needed.

## Tests

`supabase/tests/loyalty_push_limits.test.sql` (22 checks): defaults and fallbacks, quiet-hour examples, the type matrix, one a day, counter exemptions, a 3-row insert, limit 0, night holds, the morning release (oldest first, next skipped, read one skipped) and lockdown. Full replay on a fresh database: 146 migrations, 0 failed, every SQL test file passes.

## Not changed

The in-app text of `coupon_granted` (from `trg_coupon_granted_notify`) still says "محفظة الكوبونات". It lives in the database, where the glossary guard doesn't look; worth a separate small fix to "كوبوناتي".

## To ship

Merge into Staging, apply the migration to the staging DB, then production on the owner's word. No env change.
