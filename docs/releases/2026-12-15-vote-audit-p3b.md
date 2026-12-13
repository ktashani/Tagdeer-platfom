# Vote audit: auto-confirm and Gader clawback (P3b)

Migration `20261215000200_vote_audit_p3b` · rollback `supabase/rollback/20261215000200_vote_audit_p3b_rollback.sql`
· test `supabase/tests/vote_audit_p3b.test.sql` (25 checks).

Builds on P3a (`docs/releases/2026-12-15-vote-audit-p3a.md`). Owner decisions: D-03, D-04, D-17.

## What it does

**Auto-confirm (D-03).** The nightly `run_vote_audit` (and "Run audit now") now
confirms an open case on its own when `meets_auto_ban_rule` holds: 3 or more signal
types agree and one of them is a shared device or network.
- The effect is the same as an admin's **Confirm fraud**: Tagdeer at weight 0,
  all coupons voided, account suspended, and Gader taken back (below).
- The case is marked `decided_automatically`, with no deciding admin and a fixed note.
  The admin page shows an **Automatic** badge.
- Platform staff accounts (super_admin, admin, assistant_admin, support_agent) are
  never auto-confirmed; their cases wait for a person.
- Admins review automatic decisions in `/admin/vote-audit` → Confirmed and can
  **Reverse** them like any other.
- **Switch:** `platform_config` key `vote_audit_auto_confirm` (default `true`).
  Admins and super admins can turn it on and off on the admin page. When it's off,
  cases still open and are flagged, but only people decide.

**Gader clawback (D-17).** Confirming fraud (by hand or automatically) also takes back
the Gader the account earned from:
- its Tagdeer (10 each, signed in);
- up and down votes on its Tagdeer (0.25 each);
- pool coupon redemptions (`redemption_events.gader_awarded`).

Gader from other sources (walk-in scans, creating a listing, admin grants) is kept.
The balance never goes below zero: the amount actually taken is recorded in the
case's action log (`gader_taken`), and **Reverse** gives back exactly that amount.

## Checks

- `supabase/tests/vote_audit_p3b.test.sql`: earned-Gader sum, auto-confirm, staff
  skipped, non-rule cases left open, floor at zero, reverse restores Gader and
  weights, no re-confirm after reverse, the switch (off / `"on"`), lock-down.
- `vote_audit.test.sql` turns the switch off so the manual flow is tested alone.
- Post-deploy: two new P3b checks (33 in total).

## Rollback

Reverse confirmed cases first, then run the rollback. It restores the P3a functions
and removes the helpers, the column and the switch.
