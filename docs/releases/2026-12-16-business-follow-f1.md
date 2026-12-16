# F1: follow a business, hear about its new offers

Date: 2026-12-16 · Branch `claude/business-follow` · Owner asked on 2026-12-16 ("So are we adding business follow? For followers to receive promotions when published?", then "Construct the whole thing").

## What members notice

- A **Follow / متابعة** button at the start of the button row on every business page (`/b/<slug>`). Visitors are asked to sign in first.
- Once following, a bell next to the button turns offer alerts on or off. The bell is on by default.
- The follower count shows next to the button once a business has 10 or more followers.
- **Places you follow** at the top of Rewards → Near me: each place links to its page, says how many counter offers are on now, and has the bell and Unfollow.
- When a followed business publishes a walk-in promotion, Buy X get Y or stamp card, members with the bell on get one notification ("🎉 عرض جديد من <business>") that opens the business page. It can be muted in push settings as "New offers from places you follow".

Following earns no Gader.

## What merchants notice

A line on the merchant dashboard: "<n> followers. They get an alert when you publish a walk-in offer or stamp card." The merchant sees the count only, never who follows.

## Rules

- Only walk-in programs (`VIP_SCAN`) of type promotion, Buy X get Y or stamp card notify followers. Pool coupons stay Tagdeer-picked (D-01) and never go to followers. Tier perks don't notify.
- Each program notifies once, when it first becomes active (`merchant_coupons.followers_notified_at`). Pausing and restarting it doesn't notify again.
- Follower pushes count toward the L1f loyalty limit: one loyalty push a day per member, none between 22:00 and 09:00 Libya time (held ones go out after 09:00).
- Staff can't follow their own business, and staff never get the follower push for it.
- The plan limits on walk-in programs (Free 1, Pro 3) also cap how often a business can notify.

## Database (migration `20270104000100_business_follow.sql`)

- Table `business_follows (profile_id, business_id, notify, created_at)`; members read only their own rows; no direct writes.
- RPCs: `follow_business`, `unfollow_business`, `set_follow_notify` (members), `business_follow_state` (anyone; visitors get the count only), `get_my_follows` (members).
- Notification type `loyalty_offer` added to `notifications_type_check` (same pattern as P5's `codes_low_stock`).
- Trigger `trg_notify_followers_of_program` on `merchant_coupons` (after insert, or update of status). It never blocks a merchant saving a program.

## Push routing

`loyalty_offer` goes to the public app and opens `metadata.url` (the business page) when it is a safe relative path, or `/wallet?tab=near`. Changed in both `src/lib/pushRouting.js` and `supabase/functions/push-dispatch/routing.ts`.

## Tests

- `supabase/tests/business_follow.test.sql`: who can call what, follow / bell / unfollow, staff refused, one push per follower with the bell on, pool and paused programs send nothing, a program going live later notifies, pause and restart doesn't notify again, follower pushes count toward the daily limit. Full replay on a fresh database: every migration applies, every SQL test file passes.
- Vitest: `FollowButton.test.jsx`, `FollowingList.test.jsx`, `FollowerCountNote.test.jsx`, a `loyalty_offer` case in `pushRouting.test.js`.

## To ship

1. Apply the migration to the staging DB, then production, on the owner's word.
2. Deploy the `push-dispatch` edge function (routing change) on both projects, so the push opens the business page. Without it the push still arrives and opens `/notifications`.
3. No env change.
