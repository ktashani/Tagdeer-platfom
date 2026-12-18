# PL-4: Paid-plan & add-on expiry lifecycle

Date: 2026-12-18 · Branch `feat/paid-plan-lifecycle` · Migration `20270114000100_paid_plan_lifecycle.sql`

## Why

During PL-3 we found that while free-plan offers expire automatically (`plan_offers_daily`), **paid subscriptions had no working scheduled expiry job**: legacy March 2026 migrations failed silently on `cron.unschedule`, wrote to outdated `notifications` columns, and left lifecycle functions callable by `authenticated`.

## What changes

- **Canonical hourly job (`public.run_paid_plan_lifecycle()`):** `SECURITY DEFINER`, `service_role` only, scheduled hourly at `:23` via `pg_cron` (`paid_plan_lifecycle`).
- **Paid subscriptions (`is_trial = false`, `tier <> 'Free'`, `expires_at IS NOT NULL`):**
  - **7 days left:** `Active` → `Expiring Soon` + deduplicated 7-day reminder.
  - **1 day left:** ensures `Expiring Soon` + deduplicated 1-day reminder (shows `Business` label for `Enterprise`).
  - **Past `expires_at` (within `grace_period_days`, default 3):** → `Grace Period` + `payment_audit_log` entry + grace-period reminder.
  - **Past grace window:** → `Expired` (`auto_renew = false`); existing trigger pauses active campaigns; excess active merchant ribbons above `owner_quota(profile_id, 'max_ribbons')` pause (newest kept); audit log + `subscription_expired` notification written. Nothing is deleted.
  - Leaves free-plan offers (`is_trial = true`) to `plan_offers_daily()`.
- **Add-ons (`merchant_addons`):** marks active add-ons past `expires_at` as `expired` and pauses excess merchant ribbons if a ribbon add-on expired.
- **Security hardening:** revokes `authenticated` / `anon` execute privileges on legacy `subscription_lifecycle_check()`, `check_expiring_subscriptions()`, and `check_and_expire_subscriptions()`, and unschedules legacy cron jobs if present.
- **Performance:** adds partial indexes on `subscriptions(expires_at)` and `merchant_addons(expires_at)` for active rows only.

## Verification

- SQL tests in `supabase/tests/paid_plan_lifecycle.test.sql` (16 assertions covering T-7d, T-1d, Grace Period, Expired + ribbon pause + audit log, trial isolation, expired ribbon add-on, and idempotency).
- Rollback in `supabase/rollback/20270114000100_paid_plan_lifecycle_rollback.sql`.
