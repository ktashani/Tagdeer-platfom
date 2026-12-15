# P7a: nightly loyalty numbers and the admin "Loyalty health" page

## What it does

- Every night at 00:05 Libya time (22:05 UTC) a pg_cron job, `loyalty_daily_metrics`,
  counts the day that just ended into `loyalty_daily_metrics` (day, metric, dim, value).
- Admins open **Loyalty health** (`/admin/loyalty-health`, under Revenue & Growth) to see:
  - funnel by channel (pool, walk-in, apology, counter, direct; plus imported and Odoo codes):
    coupons given, used, use rate, expired, open now
  - pacing: Gader earned per day, Gader held back by caps, days with a cap hit,
    unspent Gader, open coupons
  - members per tier, pool coupons per tier against the weekly allowance
  - code stock per imported/Odoo campaign with days left at last week's pace
  - systems: open vote-audit cases, Odoo sync runs and failures, push subscriptions with failed sends,
    Gader taken back
- super_admin and admin can press **Update today** to recount today so far.

Only counts are stored. No profile ids, names, phones or codes.

## Database

Migration `supabase/migrations/20261224000100_p7a_loyalty_metrics.sql`:

- table `loyalty_daily_metrics` (RLS on, no access for anon/authenticated)
- `compute_loyalty_metrics(day, snapshot)` (service role only)
- `admin_loyalty_health(days)` (any platform admin) and `admin_refresh_loyalty_metrics()` (super_admin, admin)
- backfills the last 30 days of flows and yesterday's snapshot
- schedules the nightly job

Reads existing tables only. Re-runnable. Rollback:
`supabase/rollback/20261224000100_p7a_loyalty_metrics_rollback.sql`.

## Apply (needs the owner's yes)

1. Apply the migration file verbatim on staging, then fix the recorded version to `20261224000100`.
2. Check: `select count(*) from cron.job where jobname = 'loyalty_daily_metrics';` returns 1, and
   `select count(distinct day) from public.loyalty_daily_metrics;` returns 30.
3. Same on production when releasing.

## Tests

- `supabase/tests/p7a_loyalty_metrics.test.sql`: 31 checks (counts per channel and Libya day,
  re-runs replace, past days get no "now" snapshot, no member ids stored, who can read and refresh, schedule).
- `src/lib/loyaltyHealth.test.js`, `src/app/(portals)/admin/loyalty-health/loyalty-health.test.jsx`.

## Next

- P7b: alerts to admins from the nightly numbers (thresholds as admin settings).
- P7c: monthly review with suggested setting changes.
