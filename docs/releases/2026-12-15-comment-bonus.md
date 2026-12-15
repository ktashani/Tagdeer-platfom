# Comment bonus (20261226000100)

A vote with a real comment earns a little more Gader and weighs more in the
business score.

## Rules
- Who: a signed-in member with a verified phone, on a vote that is not flagged.
- Real comment: at least 30 characters once punctuation and Arabic marks are
  dropped, at least 3 different words, no word from the content filter list,
  and not the same text as any earlier comment by this member, or by anyone at
  this business.
- Gader: +5 on the member's first vote at that business in 30 days. The daily
  and weekly caps still apply.
- Score: the vote's weight is multiplied by 1.25 (any vote, recommend or
  complaint).
- Admin settings: platform_config `comment_bonus`
  (`{"gader": 5, "weight": 1.25, "min_chars": 30}`), edited in Tier rules on
  /admin/vote-audit. Limits: Gader 0 to 100, weight 1 to 3.
- New column `logs.comment_bonus` marks the votes that got it.
- The vote forms show a one-line hint to signed-in members.

## Apply
1. Staging: apply `supabase/migrations/20261226000100_comment_bonus.sql`, then
   fix the recorded version to `20261226000100`.
2. Production: the same, at release.

Rollback: `supabase/rollback/20261226000100_comment_bonus_rollback.sql`
(puts back the 20261225000100 submit_vote, md5 abf1c922…).

## Known gaps (not changed here)
- Members can still insert or update their own rows in `logs` directly
  (policies auth_insert_logs and auth_update_own_logs), including `weight` and
  `reason_text`. The bonus is given only by submit_vote, but a member could
  edit a comment after the vote.
- The content filter matches inside words, so the flag word "سب" also matches
  common words such as "مناسب" and "حسب". Those comments are flagged, left out
  of the score, and get no comment bonus.
