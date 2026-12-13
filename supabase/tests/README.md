# Database tests

Integration tests that run the real migrations against a throwaway Postgres
(the same image Supabase hosts), then exercise the RPCs as signed-in users.

```bash
docker run -d --name tgdb -e POSTGRES_PASSWORD=postgres -p 55432:5432 supabase/postgres:17.6.1.063
supabase/tests/replay.sh            # replays every migration, then runs *.test.sql
```

- `replay.sh` — applies `supabase/migrations/*.sql` in order on a **fresh** database
  and runs every `*.test.sql`. Exits non-zero on any failure. Re-running it on the
  same database is not supported (older migrations are not re-runnable).
- `drift_fixups.sql` — test-harness only. Creates the `storage` stubs that hosted
  Supabase provides. Never apply it to a hosted project.
- `loyalty_p0.test.sql` — Gader Pass, walk-in scans, coupon channels, apology
  rules, plan limits, wallet validity, reminders (55 checks). Runs in one
  transaction and rolls back.
- `bench/loyalty_p0_bench.sql` — load benchmark (500k visits, 300k wallet coupons).
  Run by hand: `psql "$PGURL" -f supabase/tests/bench/loyalty_p0_bench.sql`.

## Known drift between hosted projects and the migration history

The hosted projects contained objects no migration created. The baseline migration now adds them; `replay.sh` only patches
the stray lines below and the storage stubs in `drift_fixups.sql`:

| Object | On hosted projects | From migrations alone |
| --- | --- | --- |
| `profiles.vip_tier` | exists | added by baseline `20260315000301` |
| `profiles.phone_verified` | exists | missing (added by `20261212000100`) |
| `profiles.user_id` (member number) | exists | added by baseline `20260315000301` |
| `profiles.role` | `user_role` enum | `user_role` enum (no drift) |
| unique index on `subscription_tiers.name`, id default | exist (`id` is uuid on staging, text on production) | added by baseline `20260315000301` |
| `20260521234000_coupon_engine_security_fixes.sql` lines 7–8 | — | stray uncommented notes (syntax error) |
