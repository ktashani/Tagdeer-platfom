# Free-plan offers ("Pro for N months")

Date: 2026-12-16 · Branch `claude/plan-offers` · Migration `20270113000100_plan_offers.sql`

## Why

The owner wants to give shops a paid plan for free to get them to join (D-24). The old "trial campaigns" did this badly: a new owner lost the free plan on the way through sign-up, the plan's limits were not applied, and two people could take the last place at the same time. Free-plan offers replace them.

## What changes

- **Offers:** an admin makes an offer: name, plan (Pro or Business), months (1 to 12), number of places and how many days the link stays open. Each offer has a public link `https://tagdeer.app/offer/<token>`, a WhatsApp message (Arabic and English) and its own funnel.
- **Two ways to send it:** the public link, or attached to a claim link (Admin > Claim links > "Free plan with this link"). Only super admins and admins can attach or make offers.
- **Saved at sign-up, started on approval:** the offer is kept through sign-in (link and browser), saved on the account, and the free plan starts only when the shop's page is confirmed. A shop that already owns a page starts at once.
- **Full limits:** the free plan is a normal Pro or Business subscription (`is_trial`), so every limit of the plan applies. Billing shows "Free Pro until <date>. After that your shop moves to the Free plan. Nothing is charged and nothing is deleted."
- **Reminders:** 7 days and 1 day before the end, once each.
- **At the end:** the shop moves to Free. Campaigns pause (existing trigger), ribbons above the Free limit pause, nothing is charged and nothing is deleted. Billing says the free plan ended. If the shop paid for a plan in the meantime, the paid plan stays and nothing happens.
- **Abuse rules:** one free plan per business, per account and per phone number, ever; not for a shop on a paid plan or another free plan; places are counted under a lock when a plan starts, so the count is exact. Turned-away joins are recorded with their reason.
- **Admin funnel:** opened / joined / started / paid, with running, waiting and turned-away counts; pause (stops new joins) and cancel (also drops waiting joins; running plans continue).
- **Removed:** the Trial campaigns tab in Financials (now a link to Free-plan offers), the `?trial_campaign=` sign-up flow and `/api/merchant/trial/claim`. The `trial_campaigns` table stays, unused.

## Database

- Tables `plan_offers`, `offer_redemptions`; `claim_invites.offer_id`.
- Functions: `plan_offer_info` (public), `reserve_plan_offer` (signed in), `plan_offers_daily` (hourly cron `plan_offers_daily`), `admin_create_plan_offer`, `admin_set_plan_offer_status`, `admin_plan_offers`, `admin_set_claim_invite_offer`; `claim_invite_info` now returns the attached offer.
- Triggers: `trg_plan_offers_on_claim` (business_claims), `trg_plan_offers_on_paid` (subscriptions).
- Test: `supabase/tests/plan_offers.test.sql` (47 checks). Rollback: `supabase/rollback/20270113000100_plan_offers_rollback.sql` (keeps the tables).

## Release steps

1. Merge into Staging after PL-1 and PL-2, apply the migration to the staging DB, set its version row. Check: make an offer in Admin > Free-plan offers, open its link signed out, sign up, claim a page, approve it; Billing shows the end date and the funnel shows opened, joined and started.
2. Release PR Staging to main, apply to the production DB (owner's yes).

Found on the way, not changed here: no paid-plan expiry job is scheduled on staging or production (`subscription-lifecycle-daily` is missing), so paid plans never move to Expired when their date passes.
