# P6: Odoo connector, mode A (2026-12-15)

Branch `claude/p6-odoo-connector`, PR into `Staging`. Database migration `20261222000100_p6_odoo_connector.sql`, rollback in `supabase/rollback/20261222000100_p6_odoo_connector_rollback.sql`. New Edge Function `odoo-sync`. Enterprise plan only.

## What changes for merchants

- **Connect Odoo (17 or later).** An "Odoo" button on the Coupons page (Enterprise only) takes the Odoo address, database, login and an API key. Tagdeer tests the login and lists the active coupon programs (`loyalty.program`, type "Coupons"). The merchant picks one.
- **Codes from Odoo.** In "Import Codes" the merchant picks "Codes from Odoo" instead of a file. The campaign takes every unused, unexpired coupon of that program that has no customer set in Odoo, and new ones every 15 minutes.
- **Both sides stay in step every 15 minutes:**
  - A coupon used at the Odoo till (its points reach 0) is marked used in Tagdeer; the customer's coupon shows as redeemed. The owner gets no extra notification for it.
  - A coupon used through Tagdeer (scan, till upload or manual) is marked used in Odoo (points set to 0).
  - A coupon that expired, was used up or got a customer in Odoo before Tagdeer gave it out is taken out of Tagdeer's stock.
- **Sync now** and the last runs show in the Odoo dialog. A campaign that ran out of codes runs again when the sync brings new ones.
- **Disconnect** deletes the saved key. A linked campaign keeps the codes it has and becomes an ordinary imported-codes campaign.

## What Tagdeer reads and writes in Odoo

- Reads `loyalty.program` (id, name) and `loyalty.card` (id, code, points, expiration date), and asks which coupons have no customer set. It never reads a customer's name, phone or email, and never sends one.
- Writes only `points = 0` on coupons used through Tagdeer.
- The Odoo user behind the API key needs rights on loyalty programs only. A user that can do nothing else is best.

## How it works

- `merchant_integrations` holds one connection per business. The API key is stored in Supabase Vault; the table and the service functions are closed to the browser. `odoo_connection_status` shows the owner everything but the key.
- Owner RPCs: `save_odoo_connection`, `set_odoo_program`, `odoo_connection_status`, `disconnect_odoo`. A trigger on `merchant_coupons` allows one open Odoo campaign per connection.
- Service RPCs (Edge Function only): `odoo_sync_target`, `odoo_due_integrations`, `odoo_apply_cards`, `odoo_finish_run`, `odoo_record_check`. Each run is kept in `odoo_sync_runs` (last 50 per connection).
- `odoo_apply_cards` reuses P5's code checks and stock rules (`_import_code_problem`, `_try_resume_import_program`). Redemptions from Odoo are recorded with source `odoo_pos`.
- pg_cron job `odoo_sync` every 15 minutes calls `odoo_sync_kick()`, which calls the Edge Function only when a connection is due. The schedule stops for a business that leaves the Enterprise plan; nothing is deleted.
- `odoo-sync` refuses any address that is not public https, never follows redirects, times out after 20 seconds, and caps a program at 20,000 coupons.

## Release steps (in this order)

1. Apply the migration (staging first). Fix the recorded version to `20261222000100` if `apply_migration` records another. Then apply `20261223000100_odoo_sync_secret_check.sql` and fix its version the same way.
2. Add a long random secret to Vault as `odoo_sync_secret`, generated inside the database so nobody sees it: `select vault.create_secret(encode(extensions.gen_random_bytes(32),'hex'), 'odoo_sync_secret');`. The function checks the schedule's token with `odoo_sync_secret_ok` (migration 20261223000100), so it needs no `ODOO_SYNC_SECRET` of its own. Done on staging and production on Dec 15.
3. Deploy `odoo-sync` with `verify_jwt = false` (it checks the secret or the owner's sign-in itself).
4. Merge the app. Until steps 2 and 3 are done the schedule does nothing, and "Test" in the dialog returns an error.

## What people will notice on release

- Nothing for anyone without the Enterprise plan. No business has an Odoo connection yet.

## Not in this step

- Mode B (Tagdeer asks Odoo to create a coupon when a customer claims one).
- A test against a real Odoo 17 database. The sync was tested against a fake Odoo that answers like the JSON-RPC API.

## Tests

- `supabase/tests/p6_odoo_connector.test.sql`: 49 checks. Full replay: all 13 SQL test files pass. Rollback tested: applies cleanly, P5 tests pass after it, and the migration re-applies.
- `supabase/functions/odoo-sync/odoo.test.ts`: 15 tests (address rules, login, programs, coupon reading without customer fields, batched writes, redirects, sync flow and its failures).
- `src/components/merchant/OdooConnectionDialog.test.jsx`: 6 tests.
- Vitest: 87 files, 459 tests pass. ESLint: no new findings.

## Rollback

Run the rollback file (removes the schedule, saved keys and tables, and puts back the P5 versions of the three functions it changed), delete the `odoo-sync` function, then revert the merge commit.
