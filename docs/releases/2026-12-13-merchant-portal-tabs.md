# Merchant portal: Grow / Counter & disputes tabs (P2)

**What changes for merchants.** The loyalty page now has two tabs, matching the
two coupon families (decision D-01):

| Tab | Campaigns | Who picks the customer | Pays Gader when used |
| --- | --- | --- | --- |
| **Grow: new customers** | Community pool | Tagdeer | Yes (D-06) |
| **Counter & disputes** | Walk-in grant, apology offer | The merchant (live Gader Pass scan, or resolving a complaint) | No |

- Each tab lists only its own campaigns and shows how many are active.
- Creating, importing or editing a campaign offers only the channels of the
  current tab, so a pool campaign can't be turned into a walk-in one by mistake.
- Every campaign card shows how many of its coupons were used in store
  (from `redemption_events`, P1). Grow also shows the Gader members earned.
- Counter & disputes links to the dashboard scanner and the resolution inbox.
- Switching tabs keeps the page in place; late answers from an earlier tab are ignored.

**Not changed.** No database change. Plan limits, validity, archive-not-delete
and the plan checks before saving work exactly as before.

**Moved.** Stamp cards (and their wallet view) go to P4, with the stamp mechanic.

**Tests.** `src/lib/campaignChannels.test.js`,
`src/components/merchant/CampaignChannelTabs.test.jsx`,
`src/app/(portals)/merchant/coupons/page.test.jsx` (tabs, create within family,
edit within family, redemption counts).
