# Vote audit: detect and review (P3a)

Migration `20261215000100_vote_audit_p3a` · rollback `supabase/rollback/20261215000100_vote_audit_p3a_rollback.sql`
· test `supabase/tests/vote_audit.test.sql` (33 checks).

P3 is split in two. **P3a** (this release) detects suspicious Tagdeer and lets
admins decide. **P3b** (later) adds the auto-ban described in D-03.

## What it does

**Nightly audit** (`run_vote_audit`, pg_cron `41 1 * * *`, last 30 days). It records
signals per account:

| Signal | Rule | Risk |
| --- | --- | --- |
| `shared_device` | ≥3 accounts on one device fingerprint (logs + interactions) | 40 |
| `coupon_then_vote` | a Tagdeer within 7 days after a coupon from the same business (D-02) | 40 |
| `shared_ip` | ≥4 accounts on one IP (interactions) | 25 |
| `repeat_votes` | ≥3 Tagdeer on one business | 15 |
| `vote_burst` | ≥5 Tagdeer in one hour | 15 |

- Risk is capped at 100.
- A case opens at risk ≥ 40, one open case per account.
- `meets_auto_ban_rule` is set when ≥3 signal types agree and one of them is a
  shared device or IP (D-03). In P3a it is only shown, never acted on.
- After a decision, only newer signals can reopen an account.

**Admin page `/admin/vote-audit`.**
- Lists cases by status, with their signals.
- Has a "Run audit now" button.
- All platform admins can view. Only **super_admin** and **admin** can decide;
  the database enforces this.
  - **Confirm fraud** (D-04): sets the account's Tagdeer to weight 0 (rows kept),
    voids **all** its coupons (active and redeemed, `void_reason = 'vote_fraud'`)
    and suspends the account.
  - **Dismiss**: closes the case with no change.
  - **Reverse** (confirmed cases only): restores the exact earlier weights, coupon
    statuses (an active coupon past its date comes back as expired), code
    inventory and account status. It sends no second "coupon redeemed" notice.
- Every decision is written to `vote_audit_actions`, which is append-only.

**Suspended accounts can't give a Tagdeer.** This is a new BEFORE INSERT check on `logs`.
`submit_vote` didn't check it before.

## Gader Index fix (changes numbers)

Two triggers on `logs` both rewrote business scores, and the last one won. It
ignored vote weights and the Judge's flags, and gave a 1.2× bonus to users who
had redeemed a coupon. Now one trigger calls `refresh_business_gader_index`:

- percent = weighted recommends ÷ weighted total. Tier and anonymous weights count.
- Flagged and weight-0 Tagdeer don't count, so the Judge's flags and confirmed
  fraud actually move the Gader Index.
- The veil is kept: an unclaimed business shows 30–70.
- The 1.2× redeemed bonus is gone. It rewarded coupon-then-vote, which D-02 says
  must be audited, not boosted.

Staging rehearsal: 7 of 13 businesses with Tagdeer change.
- Some rows were stale: they showed 0 votes while having Tagdeer.
- The others now count weights instead of raw counts.
- The largest move is 0 → 70: an unclaimed business with one recommend, shown at the veil's top.

Production has no Tagdeer yet, so nothing changes there.

## Not in P3a

- Auto-ban (P3b).
- Clawing back Gader already earned (see Q-05 in `docs/PROGRESS.md`).
