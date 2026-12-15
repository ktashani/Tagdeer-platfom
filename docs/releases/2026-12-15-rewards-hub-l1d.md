# L1d: Rewards hub (Near me, My coupons, My level)

Date: 2026-12-15 · Branch `claude/loyalty-rewards-hub` · Migration `20270101000100_loyalty_rewards_hub.sql`

## What changes

- **/wallet becomes a hub with three tabs:** Near me, My coupons and My level. My coupons is the existing wallet, unchanged, and stays the tab it opens on. `?tab=near` or `?tab=level` opens the other tabs, so a notification can link to them.
- **Near me:** counter offers a member can use on their next visit, in their city (Tripoli or Benghazi from the profile, or all cities): walk-in promotions, welcome offers, quiet-hours offers, Buy X get Y, stamp cards and level perks. Each shows the business, what you get, its rule (first visit only, hours, stamps, level, end date) and whether you can use it now: ready, starts at a later hour, already visited (welcome offers are for first visits) or opens at a higher level. Ready offers come first. An offer links to the business page when that page is published. Nothing is claimed by listing an offer.
- **My level:** two Migdar bars, the coupon level on top and the next level below (with what is still missing: phone, account age, places rated), then the level table with the member's row marked: Gader needed, pool coupons a week, first look, weekly Gader limit. All numbers come from the admin's Tier rules.
- **Not in this PR:** the Missions tab (phase 2, missions don't exist yet) and renaming the menu item "My coupons" / كوبوناتي, which the glossary guard keeps.

## Database

- New `get_offers_near_me(p_region text default null)`, signed-in members only, read only. Returns live, unexpired, in-stock walk-in programs (promotion, Buy X get Y, stamp card, tier perk), up to 60, with only the fields a member needs (no stock counts), plus `visited_before` and `tier_ok` for the member. Staff don't see their own business's offers.
- Works with or without L1b and L1c merged: it reads `rules.first_visit_only`, `rules.hours` and `rules.starter_stamps` when present.
- Test: `supabase/tests/loyalty_rewards_hub.test.sql` (17 checks).

## Release steps

1. Merge into Staging; apply the migration to the staging DB.
2. Release PR Staging → main, apply the migration to the production DB.
