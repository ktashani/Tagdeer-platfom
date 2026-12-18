# Plans: one list, add-ons and yearly prices

Date: 2026-12-16 · Branch `claude/plans-one-list` · Migration `20270111000100_plans_one_list.sql`

## Why

The owner approved the plan split (D-24): paid plans sell growth tools, never complaint protection. Before this change there were two plan lists that disagreed (the admin list and `subscription_tiers`, which had no Pro row), so Pro shops got empty limits. Confirming an add-on replaced the shop's plan with the add-on's name. Ribbons and team members had no limit in the database.

## What changes

- **One plan list:** Free, Pro 99 LYD a month, Business 299 LYD a month (stored as `Enterprise`, shown as Business / أعمال). Yearly is 10 months' price (990 and 2990 LYD).
- **Limits per plan** (branches / campaigns / ribbons / storefronts / team / Gader per scan): Free 1 / 1 / 0 / 0 / 0 / 5, Pro 3 / 3 / 1 / 1 / 5 / 15, Business unlimited / unlimited / 3 / unlimited / unlimited / 30. No plan includes paid shields.
- **Add-ons:** extra branch, extra campaign, extra ribbon (and storefront) are added on top of the plan. Confirming one never changes the plan.
- **Database limits** for branches, claims, campaigns, coupons, ribbons and team members all read the same plan + add-ons figure.
- **Yearly requests:** the upgrade form has Monthly / Yearly; a confirmed yearly payment runs 365 days, and a renewal of the same plan extends from the current end date.
- **Screens:** pricing page, merchant settings, billing and the help table show the shop names (Business, not Enterprise), the yearly price and the add-ons; the shield sales block and the shields quota card are gone; the end date shows on Billing. The admin plan editor gets a yearly price, a team limit and a "shown as" label; the internal names of the three core plans can't be changed or deleted. The "freebie" switch is removed (free plans come from offers, next step).
- Data fix: a staging subscription whose plan had been overwritten by "Ribbon Addon" is set back to Free.

## Database

- `plan_allocations(name)`, `owner_quota(owner, key)`; triggers `apply_plan_quotas` (subscriptions), `sync_plan_list` (platform_config), `enforce_ribbon_quota`, `enforce_team_quota`.
- Rewritten: `admin_confirm_payment`, `enforce_location_quota`, `enforce_claim_quota`, `enforce_subscription_campaign_limits`, `enforce_merchant_coupon_tier_rules` (only the limit lookup changed in the last two).
- Test: `supabase/tests/plans_one_list.test.sql` (27 checks). Rollback: `supabase/rollback/20270111000100_plans_one_list_rollback.sql` (keeps the plan list).

## Release steps

1. Merge into Staging, apply the migration to the staging DB, set its version row. Check: Billing shows Pro / Business with yearly prices; ask for an extra ribbon and confirm it in admin; the plan stays the same and the ribbon limit goes up by one.
2. Release PR Staging to main, apply to the production DB (owner's yes). Production's plan list is replaced by the new one on apply.

Not in this step: receipt checks for everyone (PL-2) and free-plan offers (PL-3). Add-on prices are not set yet; requests go to the team as "contact us".
