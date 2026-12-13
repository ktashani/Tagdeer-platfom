# Loyalty — handoff: how to continue

For the project owner and the coding agent that continues this work.
Last state: branch `claude/amazing-noether-faowgo` (contains everything on `Staging` and `main`).
Release notes: `docs/releases/2026-12-12-loyalty-p0.md`.

## Where things stand (2026-12-13)

| Step | Status |
| --- | --- |
| P0 migration, frontend, tests, rollback script | Done, merged into `Staging` (PR #20) |
| **Staging** database | All four migrations applied and recorded (`20260315000301`, `20261212000100`, `20261213000100`, `20261213000200`). Post-deploy 22/22 OK; 14-step business smoke test (rolled back) all correct |
| Staging edge functions | `whatsapp-otp-verify` v12 (link mode), `coupon-expiry-cron` v3 |
| **Production** database | Applied 2026-12-13 in one transaction, same four versions recorded. Post-deploy 22/22 OK; same 14-step smoke test (rolled back) all correct; no test data left |
| Production edge functions | `whatsapp-otp-verify` v5 (link mode, same code as staging), `coupon-expiry-cron` v2 (identical hash to staging) |
| Coupon jobs | pg_cron on both projects: `expire_coupons_batch` at :07, `notify_expiring_coupons` at :17 every hour |
| C2 CI, C1 phone fix, C3 baseline + advisor fixes | Done |
| E2E (Playwright) | Auth suite 6/6. Live-staging financial suite runs only when its QA-account secrets are set |
| App code | `Staging` → `main` merge releases the new frontend (Vercel) |

Known differences between the two databases (not loyalty bugs):
- Staging has no `handle_new_user` trigger on `auth.users`; e-mail sign-ups there get no profile row until OAuth/WhatsApp creates one. Production has it.
- Production has `guard_role_change` (only `super_admin` may change roles) and `businesses.region`/`category` are NOT NULL.

P1 (C4) is live. Next: P2 rest (merchant portal tabs), then C5–C7 (vote audit, Odoo 17 connector, fraud voiding).

---

## Part A — What only you can do (owner)

Do these in order. Each takes a few minutes.

### A1. Give the agent database access (staging only)
Pick one:
- **Supabase CLI (preferred):** on the machine the agent runs on, run
  `supabase login`, then in the repo `supabase link --project-ref ipjvgbxkouadovjqwncx`.
- **Connection string:** Supabase dashboard → staging project → *Connect* →
  *Session pooler* URI. Store it as an environment variable `STAGING_DB_URL` on the
  agent's machine or as a secret in its environment.

Never paste passwords or keys into a chat. Do **not** give production access yet.

If the agent runs in a Claude cloud session, the network must allow your Supabase
host (`<project-ref>.supabase.co` / the pooler host) — add it in the environment's
network settings.

### A2. Open the pull request into `Staging`
GitHub → *Pull requests* → *New* → base `Staging`, compare `claude/amazing-noether-faowgo`.
(Or tell the agent "open the PR into Staging" — it needs your explicit go-ahead.)
**Don't merge it until the database step (B2) is done**, because the new app and
the new database must go live together.

### A3. After the agent reports B2 green: merge the PR
Vercel then deploys `Staging`. Do the smoke test in B4 yourself on a phone — it is
quick and needs two accounts (a customer and a merchant).

### A4. Reminders scheduling (one-time)
The post-deploy check tells you whether `pg_cron` is installed.
- **pg_cron installed:** nothing to do (the migration schedules it hourly).
- **Not installed:** either enable it (Dashboard → Database → Extensions → `pg_cron`)
  and run once in the SQL editor:
  `select cron.schedule('notify_expiring_coupons', '17 * * * *', 'select public.notify_expiring_coupons()');`
  or keep using the `coupon-expiry-cron` edge function and make sure it is called
  at least hourly.

### A5. Production (after staging is accepted)
Same steps against the production project: give access (A1), agent runs B1–B3 on
production, merge `Staging` → `main`. Keep the rollback ready (B5).

### A5b. Make the E2E tests run in GitHub (one-time)
E2E has not run since at least 8 Dec 2026: first the runner image (fixed in this
branch), now **empty repository secrets**. GitHub → repo *Settings* → *Secrets and
variables* → *Actions* → add, using the **staging** project's values:
`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`.
Then re-run the failed job on PR #20. Unit and database tests already pass without them.

### A6. Decisions the next phases need from you
1. Phone verification for logged-in users (known issue below): OK to fix it so a
   signed-in user verifies their **own** account via WhatsApp OTP?
2. Baseline migration: OK for the agent to add one migration that records the
   columns staging/production have but no migration creates? (No data changes.)
3. CI: OK to run tests on `Staging` and `claude/**` branches and add the database
   test job?

---

## Part B — Brief for the agent

Paste this section to your agent. It is written to be followed literally.

### Rules (from the repo — read `AGENTS.md` first)
- Never push to `main`. Work on a branch; PRs go into `Staging`.
- Never edit a migration that is already on staging/production. Add a new one
  (`supabase/migrations/YYYYMMDDHHMMSS_short_description.sql`, idempotent).
- Never delete tables or data without the owner's written permission.
- Use the Tagdeer glossary in UI and code: Tagdeer, Gader, Gader Index, Migdar —
  never "points", "trust score", "health score", "review", "5-star".
- Every changed component gets a Vitest + Testing Library test (mounts, core interaction).
- Customer identity is never shared with merchants' systems (Odoo) — anonymous codes only.
- Ask the owner before anything irreversible on a hosted database.

### B0. No CLI or database URL? One paste in the dashboard
`supabase/tests/staging/one_paste_apply.sql` = pre-flight + every release migration + verification. Regenerate it with `python3 supabase/tests/staging/build_one_paste.py` after changing a release migration.
Supabase dashboard → project → *SQL Editor* → paste the whole file → *Run*.
- Pre-flight problem → stops with `PRE-FLIGHT FAILED (nothing was changed): …`.
- Success → a table where every row is `OK` (one `INFO` row about reminders).
- Safe to run twice. Staging first; production only after the staging smoke test.

### B1. Pre-flight (read-only) on staging
```bash
psql "$STAGING_DB_URL" -f supabase/tests/staging/preflight.sql
```
Every row must be `OK` or `INFO`. Stop and report any `FAIL`.

### B2. Apply the migration to staging
First see what the remote thinks is pending:
```bash
supabase migration list        # needs `supabase link` (A1)
```
- **Only `20261212000100` is pending** → `supabase db push`.
- **Other, older files also show as pending** (likely: staging was partly patched by
  hand) → do **not** run `db push`; it would re-run old migrations. Apply the single file:
  ```bash
  psql "$STAGING_DB_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/20261212000100_loyalty_p0_scan_integrity_and_channels.sql
  supabase migration repair --status applied 20261212000100
  ```
  and report the list of other pending files to the owner (don't apply them).

The migration runs in one transaction: if it fails, nothing changed. Re-running it is safe.

### B3. Verify (read-only)
```bash
psql "$STAGING_DB_URL" -f supabase/tests/staging/postdeploy_check.sql
```
All rows `OK`. Then deploy the edge function: `supabase functions deploy coupon-expiry-cron`.
Report to the owner: B1/B3 output, whether pg_cron is installed (A4), and that the
PR can be merged (A3).

### B4. Staging smoke test (with the owner, after merge)
- Customer opens Gader Pass: QR and 6-character code show and refresh.
- Merchant scanner (dashboard) scans it: customer card shows, Gader awarded.
- Scanning the same pass from a second staff account: refused "already used".
- Phone camera opens the QR link while signed in as the owner: preview + **Grant Recognition**.
- Grant Recognition lists only walk-in campaigns; the grant succeeds; the coupon
  appears in the customer's wallet with the campaign's validity.
- Inbox → apology lists only apology campaigns; a second apology on the same complaint is refused.
- Redeem the walk-in coupon: 0 Gader. Redeem a pool coupon: +10 / +15 Gader.
- Campaign with issued coupons shows **Archive** (not Del).

Optional load check (only on a throwaway database, never staging/production):
`supabase/tests/bench/loyalty_p0_bench.sql`.

### B5. Rollback (only if the owner asks)
```bash
psql "$STAGING_DB_URL" -v ON_ERROR_STOP=1 -f supabase/rollback/20261212000100_loyalty_p0_rollback.sql
```
Then redeploy the previous frontend (revert the merge on `Staging`). Data is kept.

### B6. Local test loop (any change to the database)
```bash
docker run -d --name tgdb -e POSTGRES_PASSWORD=postgres -p 55432:5432 supabase/postgres:17.6.1.063
supabase/tests/replay.sh          # replays every migration, runs supabase/tests/*.test.sql
npx vitest run && npm run build   # build needs NEXT_PUBLIC_SUPABASE_URL/ANON_KEY and SUPABASE_SERVICE_ROLE_KEY (dummies are fine)
```
`replay.sh` needs a **fresh** container each run. See `supabase/tests/README.md`.

---

## Part C — Next work, in order

Each item: new branch from `Staging`, new migration, SQL tests in
`supabase/tests/<name>.test.sql`, component tests, PR into `Staging`.

### C1. Fix phone verification for signed-in users (needs A6.1) — small, high value
Today `PhoneVerifyPrompt` sends `{ phone, otp }` but `whatsapp-otp-verify` reads
`code`, so it always fails; and the function looks users up by phone, so it would
create a second account. Coupons now require a verified phone, so this blocks
email/Google users from walk-in and apology coupons.
- Edge function: when the request has a valid user JWT, verify the OTP and set
  `phone` + `phone_verified = true` on **that** user (service role), refusing if
  the phone belongs to another profile. Keep the existing login flow unchanged.
- Client: send `code`, stop writing `phone_verified` itself (the database now blocks it).
- Done when: a Google-login user verifies by WhatsApp and can receive a walk-in coupon.

### C2. CI (needs A6.3)
- Run `test.yml` on pushes to `Staging` and `claude/**`.
- Add a job with service container `supabase/postgres:17.6.1.063` that runs
  `supabase/tests/replay.sh`.

### C3. Baseline migration for schema drift — DONE (`20260315000301`)
Add `IF NOT EXISTS` definitions for what hosted projects have but no migration
creates: `profiles.user_id` (copy type/default from production), the
`subscription_tiers.name` unique index and id default. Leave `profiles.role` as is
on hosted projects. Then remove the matching workarounds from `replay.sh`.

### C4. P1 — data model split — DONE, live on staging + production (`20261214000100`, see `docs/releases/2026-12-14-loyalty-p1.md`)
Programs (campaign rules) / codes (issued instruments) / wallet items, so stamp
cards and imported/Odoo codes fit one model. Keep `merchant_coupons` /
`user_coupons` working through views or a compatibility layer during migration.

### C5. P2 — new mechanics
Stamp cards (e.g. 10 visits → 1 free, stamps from verified scans only),
buy-X-get-Y promotions. Plan gating: stamp cards and imported codes from Pro.

### C6. P3 — automated vote audit
Agreed rules: the system flags vote patterns (timing around coupon grants,
repeat votes on one business, shared device/IP); **auto-ban only when ≥3
independent signals agree, including a shared device or IP**; admin and
super_admin review and can reverse; confirmed fraud rolls back the account's
votes and voids **all** its coupons (including redeemed ones).
Build on: `business_interactions` (visits with device/IP hash),
`user_coupons.anchor_visit_id`, `void_reason` / `voided_at` columns (already added).

### C7. Imported codes hardening, then Odoo 17+ connector
Per-merchant connector, anonymous codes only — Odoo never receives customer identity.
Pre-generated pool sync and on-demand generation both validate and strike the
code in both systems.

---

## Troubleshooting

| Symptom | Cause / fix |
| --- | --- |
| Scanner: "Scan the customer's live Gader Pass first" on grant | Grant is only allowed within 10 min of a live scan at the same business. Scan again. |
| Scanner: "This is an old Gader Pass" | Customer has the old app/QR. Ask them to reopen Gader Pass (new app). |
| Scan recorded but "no Gader" | Anti-farm limits (7 days same business, 5/day, 60 min, 3 accounts per device). Expected. |
| Grant button disabled | Customer phone not verified (see C1). |
| No campaigns in Grant Recognition / Inbox | Merchant needs an active campaign on that channel (walk-in / apology). |
| "Archive it instead of deleting it" | Campaign has issued coupons; use Archive. |
| `db push` wants to apply old migrations | Remote history is incomplete; use the single-file path in B2. |
| `replay.sh` fails on second run | Use a fresh container each time. |
