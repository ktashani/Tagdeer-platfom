# Score integrity (Dec 15, 2026)

Migration: `supabase/migrations/20261227000100_score_integrity.sql`
Rollback: `supabase/rollback/20261227000100_score_integrity_rollback.sql`

## Why
The 30–70 cap on unclaimed businesses only held when votes changed the score:
- anyone signed in could add a business with any score, already "claimed";
- merchant sign-up marked a new business as claimed before an admin approved the claim;
- a claimed owner could write their own score;
- the true score was public (businesses.shadow_score, and printed on the card's claim box);
- once claimed, one recommend showed 100.

## What changes
1. **Only votes and claim approval move a score or an owner.** A trigger
   (`trg_a_protect_business_scores`) stops signed-in members and visitors from
   setting display_score, shadow_score, recommends, complains, total_votes or
   claimed_by. New businesses start at 0 and unclaimed. Votes, admin claim
   approval and server code are not affected. Platform admins keep direct control.
2. **The true score is private.** It is kept in `business_true_scores`
   (raw and smoothed), readable by platform admins and the approved owner.
   `businesses.shadow_score` now holds the same public value as display_score.
   The card's claim box says the business may score higher than 70%, without a number.
3. **A few votes can't make 100.** Every score counts as if it had 5 extra
   neutral votes (admin setting `platform_config.score_smoothing_votes`, 0–50).
   One recommend shows 58. Unclaimed businesses still stay between 30 and 70.
   Lists already sort by number of votes first, then score.
4. Merchant sign-up no longer sets claimed_by; the claim waits for admin approval.

## Apply
1. Apply the migration (staging, then production after the release PR).
2. If apply_migration records a generated version, set it to `20261227000100`.
3. Check: `score_smoothing_votes` = 5; `business_true_scores` has one row per
   business with votes; unclaimed display_score between 30 and 70.

## Rollback
Run the rollback file. It restores the P3a calculation (logic identical to the
live function; the live copy has its comments stripped), the old claim trigger,
and drops the protection, the table and the setting, then recalculates.
