# L1c: collect a stamp card before visiting, starter stamps, business logo

Date: 2026-12-15 · Branch `claude/loyalty-collect-stamp-cards` (stacked on L1a, PR #91) · Migration `20261231000100_loyalty_collect_stamp_cards.sql`

## What changes

- **Business page** (`/b/<slug>`): when the business runs a stamp card, a card shows the reward, the number of stamps and any free starter stamps, with **Add to My coupons** (أضفها إلى كوبوناتي). Visitors are asked to sign in. Members who saved it see "In My coupons"; members with a card in use see "You have 3 of 6".
- **Saving reserves nothing.** The first Gader Pass scan at the business starts the real card exactly as before (one reward reserved then). So nobody can use up a merchant's rewards from home. A member can keep up to 30 saved cards and remove one from My coupons.
- **Starter stamps:** merchants can give every new card 0, 1 or 2 free stamps (new default in the form: 1). At least 2 stamps must still come from visits. The stamp ledger still holds real visits only.
- **Wallet:** stamp cards show the business logo (`storefronts.logo_url`, set in the storefront builder), or its first letter when there is none. Saved cards say "Saved. Your first visit starts this card." Cards with starter stamps say so.

## Database

- New table `saved_stamp_programs` (members read their own; writes only through functions).
- New `collect_stamp_card`, `remove_saved_stamp_card` (members), `get_business_stamp_programs` (anyone, for the public page), helpers `_starter_stamps`, `_stamp_program_open`.
- New trigger `trg_validate_stamp_starter` on `merchant_coupons` (kept apart from `_validate_program_mechanic`, which L1b also replaces).
- `_stamp_walk_in_visit` (starter stamps, saved card becomes the real card) and `get_my_stamp_cards` (logo, starter stamps, saved cards; `id` is now text so saved cards can use `saved-<program>`) replaced.
- Test: `supabase/tests/loyalty_collect_stamp_cards.test.sql`.

## Release steps

1. Merge L1a (#91) first, then this PR, into Staging; apply the migration to the staging DB.
2. Release PR Staging → main, apply the migration to the production DB.
