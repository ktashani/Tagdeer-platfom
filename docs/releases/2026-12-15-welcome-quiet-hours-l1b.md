# L1b: welcome offers and quiet-hours offers (walk-in)

Date: 2026-12-15 · Branch `claude/loyalty-welcome-quiet-hours` · Migration `20261230000100_loyalty_welcome_quiet_hours.sql`

## What changes

Merchants can add two optional rules to a **walk-in promotion** or **walk-in Buy X get Y**:

- **Welcome offer (first visit only):** staff can apply it only on a customer's first visit to that business. A customer counts as returning when they had an earlier scanned walk-in visit there, or used one of its coupons before.
- **Quiet hours:** the offer runs only between two whole hours, Libya time (for example 14:00 to 17:00, or 22:00 to 02:00 past midnight; the end hour is not included).

Where it shows:

- Merchant coupon form (step 4, Program type): two checkboxes and hour pickers, shown only for walk-in promotions and Buy X get Y. Arabic and English.
- Scanner: an offer outside its hours is listed but greyed out with "Not now: runs 14:00–17:00 Libya time". Rule lines read "Once per person · First visit only · 14:00–17:00 Libya time".
- Server: `apply_walk_in_offer` refuses with `outside_hours` or `not_first_visit`. `_validate_program_mechanic` refuses the rules on other channels or mechanics and checks the hours.

Programs without these rules behave exactly as before. Rules still can't change once a program is live.

## Database

- New `_offer_hours_open(rules, at)` and `_is_returning_customer(customer, business, current_visit)` (service role only).
- `_validate_program_mechanic` and `apply_walk_in_offer` replaced (same as P4 / G3 plus the new checks).
- Idempotent (CREATE OR REPLACE only). No table or data change.
- Test: `supabase/tests/loyalty_welcome_quiet_hours.test.sql`.

## Release steps

1. Merge into Staging, apply the migration to the staging DB, check a walk-in promotion with hours.
2. Release PR Staging → main, apply the migration to the production DB.
