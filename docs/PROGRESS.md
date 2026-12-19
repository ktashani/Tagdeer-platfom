# Tagdeer — shared progress board

The one place every agent and person working on Tagdeer reads first and updates last.
If something here disagrees with the code or the databases, the code and databases win:
fix this file in the same PR.

**How to use it** (full protocol in `AGENTS.md` → *Multi-agent collaboration*):
1. Read §1–§4 before you start.
2. Claim your item in §3 (one line) and push that change before you write code.
3. When you finish: move the item in §2, clear your claim, add a line to §7.
4. Owner decisions go to §4 only when the owner made them. Questions go to §5.

---

## 1. Live state

| | Staging (`ipjvgbxkouadovjqwncx`) | Production (`fhxbildxtfmbcwggvxtk`) |
| --- | --- | --- |
| App (branch → host) | `Staging` → Vercel preview/staging | `main` → Vercel production |
| App commit | `d3fd422` (PR #125–#129: Verified Draws, Redesign + Image, Plan Alignment, CSP) | release PR #130 `Staging` → `main` (`eeec820`, PR #125–#129), 2026-12-19 |
| Last DB migration recorded | `20270116000100_draw_image_url` | `20270116000100_draw_image_url` |
| Post-deploy check | Verified Draws + `image_url` + `'Active'` status fix verified (`process_ended_draws` cron, 3 RLS tables, `service_role` only, 0 advisor ERRORs, 2026-12-19) | Verified Draws + `image_url` + `'Active'` status fix applied & verified (`process_ended_draws` cron, 3 RLS tables, `service_role` only, 0 advisor ERRORs, 2026-12-19) |
| Edge functions | `whatsapp-otp-verify` v12, `whatsapp-otp-send` v11, `coupon-expiry-cron` v3, `push-dispatch` v2 | `whatsapp-otp-verify` v5, `whatsapp-otp-send` v3, `coupon-expiry-cron` v2, `push-dispatch` v2 |
| Scheduled jobs (pg_cron) | `expire_coupons_batch`, `notify_expiring_coupons`, `expire_stamp_cards`, `plan_offers_daily`, `paid_plan_lifecycle`, `process_ended_draws`, `release_held_loyalty_pushes`, `run_vote_audit`, `expire_stale_claims`, `loyalty_daily_metrics`, `odoo_sync`, `refresh_member_tiers` | same |

Update this table whenever you deploy anything. Never deploy to production without the owner's go-ahead in the conversation.

## 2. Roadmap and status

Design reference: *Tagdeer loyalty target design* (owner's artifact) and `docs/handoff/loyalty-next-steps.md` Part C.

| ID | Item | Status | Branch / PR | Notes |
| --- | --- | --- | --- | --- |
| P0 | Trust the scan: signed Gader Pass, staff-only scan, channel checks, grant window, apology rules, no Gader on direct, validity 3–90, reminders, archive not delete | **Done, live on both** | PR #20, #21, #22 | `docs/releases/2026-12-12-loyalty-p0.md` |
| C1 | Phone verification for signed-in users (link mode) | **Done, live** | PR #20 | |
| C2 | CI: Vitest, SQL replay + tests, Playwright E2E | **Done** | PR #20, #21 | E2E financial suite needs `TEST_MERCHANT_*` / `TEST_ADMIN_*` secrets |
| C3 | Baseline migration for hosted drift + advisor fixes | **Done, live** | PR #21 | |
| P1 | Split the model: programs / code inventory / entitlements / redemption events, old tables keep working | **Done, live on both** (DB applied 2026-12-13) | PR #23 | `docs/releases/2026-12-14-loyalty-p1.md`; also closes the public read of imported codes and the downgrade vote failure |
| P2 rest | Merchant portal "Grow" (pool) vs "Counter & disputes" (direct) tabs | **Done, live** | PR #27, #28 | `docs/releases/2026-12-13-merchant-portal-tabs.md`. No DB change. Stamp cards moved to P4 (they need the stamp mechanic first). |
| P3 | Vote audit: signals, nightly risk score, auto-confirm (≥3 signals incl. shared device/IP), admin review + reverse, ban + rollback | **P3a done, live on both** (DB applied 2026-12-13); **P3b done, live on both** (DB applied 2026-12-13) | PR #29, #35 | `docs/releases/2026-12-15-vote-audit-p3a.md`, `docs/releases/2026-12-15-vote-audit-p3b.md`. Also fixes the Gader Index trigger (weights + flags count). Switch: `platform_config.vote_audit_auto_confirm` | Can run alongside P2 |
| S1 | SEO: per-page canonicals, noindex utility pages and portals, server-rendered home directory links, no empty hubs in the index | **Done, live** | PR #31, #33 | `docs/releases/2026-12-13-seo-indexing.md`; Search Console steps for the owner are in the note |
| S2 | Free search pages for what Libyans search: Ramadan 2027 guide, wedding halls guide + `wedding-halls` directory category, shipping from Turkey/China to Libya guide | **Done** (live via release #70, 2026-12-15) | | Owner asked 2026-12-15 ("Build the top 3"). Release note `docs/releases/2026-12-15-seo-search-pages.md`. No DB or env change. Wedding hall hubs stay noindex until a hall is listed with a matching category |
| S3 | Any-language search on Discover: category and city words in Arabic (including Libyan dialect only, no Tunisian, Egyptian or Algerian words: كوشة, حانوت, كروت شحن, سيولة...), English, Turkish, French, Italian, German and Spanish; names matched across Arabic and Latin letters (`src/lib/multilingualSearch.js`) | **Done, live** (release #83, 2026-12-15) | PR #82 | Owner chose "Any-language search" 2026-12-15. Runs in the browser, no outside service, no DB or env change |
| S4 | Richer `/discover` hub pages: intro written from the hub's own listings (counts, rated count, top areas or categories), "highest rated" list (rated, unshielded only), choosing tips per category in Arabic and English, common questions answered from the hub's data (`src/lib/hubContent.js`) | **Merged into Staging** (not live yet) | PR #92 | Owner chose "Build hub pages" 2026-12-15 from the SEO plan. No DB or env change. No FAQ structured data, because Google stopped showing FAQ results in May 2026 |
| S5 | Merchant QR kit and share links: kit labels follow the dashboard language (Arabic or English), poster line inviting a detailed comment, short typeable address under the QR, PNG download, WhatsApp, Facebook and phone share buttons, Google Analytics tags on every kit link (`utm_source` qr, whatsapp, facebook or merchant; `utm_campaign=merchant_kit`). | **Merged into Staging** (not live yet) | PR #100 | Owner chose "Build QR cards" 2026-12-16 (SEO plan move 1). The printable kit itself already existed (sprint 2d). No DB or env change |
| S6 | Three answer guides on the blog for high-intent searches: internet packages (Libyana, Almadar Aljadid, LTT, home internet and fibre), e-wallets (Central Bank licensed list, daily transfer limits, safety), and bank account and Visa card (documents, local vs international cards, the Central Bank personal foreign currency booking). Arabic and English, 3 questions each, new blog categories Internet & Mobile and Banks & Payments | **Done, live on both** (PR #104, #105) | PR #104, #105 | Owner chose "Build the 3 guides" 2026-12-16 (SEO plan move 6). No prices quoted; caps and rates point readers to the Central Bank and their bank. No DB or env change |
| S7 | Three high-intent utility guides on the blog: dental clinics & medical labs (`health`), solar power & inverters (`home-energy`), and Umrah, visa & travel agencies (`travel`). Bilingual Arabic + English, 4 sections + 3 FAQs each, no invented prices | **Done, live on both** (PR #119, #123, 2026-12-19) | PR #119, #123 | Owner chose "build the next batch of high-intent Arabic/English blogs" 2026-12-18. No DB or env change |
| S8 | Search Console loop round 1: upgraded `/b/[slug]` & `/discover/[region]/[category]` `<title>`/`<meta description>` for higher CTR (phone, location, 2027 guide, customer Tagdeer) + Libyan Airlines guide (`libyan-airlines-guide-berniq-afriqiyah-buraq-medsky`) targeting top Search Console queries (`berniq airways`, `afriqiyah airways`, `شركات الطيران في ليبيا`) | **Done, live on both** (PR #122, #123, 2026-12-19) | PR #122, #123 | Driven by live GSC data (0.8% CTR on pos 4–7). No DB or env change |
| A1 | Site analytics: GA4 site-wide (public site only), key events `tagdeer_given`, `coupon_received`, `login`, `share` | **Done, live** (2026-12-14) | PR #38, #39 | `docs/releases/2026-12-13-ga4-analytics.md`. Property `G-Y9TXLXJ237` (Libya time, USD: GA4 has no LYD), linked to Search Console. Still open: star the key events once they first reach GA4 |
| W1 | Installable web app (PWA) + Web Push notifications to the device (service worker, `push_subscriptions`, send from the existing `notifications` table) | **Done, live on both** (2026-12-14) | PR #42, #41 | `docs/releases/2026-12-14-pwa-web-push.md`. DB migration (`20261216000100`), `pg_net`, Vault secrets, VAPID keys, and `push-dispatch` live on Staging and Production |
| W1b | Push UX fixes (RTL `<Switch />`, nav & profile links to `/notifications`), one-time Push Opt-In Gader milestone (+25 Gader, multi-phone safe, auto clawback), and Admin Targeted Broadcast panel (`/admin/notifications`) | **Done, live on both** (2026-12-15) | PR #49 | `docs/releases/2026-12-15-push-gader-and-admin-broadcasts.md`. DB migration `20261218000100` + `push-dispatch` v2 live on Staging and Production |
| W2 | Merchant & Admin Mobile PWA experience: Admin `/admin.webmanifest` + icons + install CTA, `AdminBottomNav` & `MerchantBottomNav`, mobile store switcher, live Merchant bell notifications, and responsive Admin review/directory/financials/settings views | **Done, live on both** (2026-12-15) | PR #58, #59 | `docs/releases/2026-12-15-merchant-admin-mobile-pwa.md`. Frontend & static PWA assets only (no DB migration) |
| P4 | New mechanics: promotions, buy X get Y, stamp cards, tier perks | **Done, live** | PR #44 | `docs/releases/2026-12-14-loyalty-p4.md`. DB applied to staging and production 2026-12-14 |
| G1 | Gader ledger (append-only, asset GADER), earning caps per 24 h / 7 days, stop switch, audited admin adjustments, opening balances | **Done, live on both** (2026-12-15) | PR #54, #59 | `docs/releases/2026-12-15-gader-ledger.md`. Migration `20261219000100` applied to Staging and Production (39/39 checks OK, 0 mismatches) |
| G2 | Terms section 12 "Gader and Coupons" (AR/EN, v1.3), Wallet renamed My coupons / كوبوناتي, last "نقاط" strings fixed, glossary guard test | **Done, live on both** (2026-12-15) | PR #55, #59 | `docs/releases/2026-12-15-terms-and-naming.md`. No database change |
| G3 | Tier rules: gates (phone, account age, places rated), VIP at 30,000, vote Gader by tier and repeat, tier caps, pool coupons a week by tier, 24 h first look for Gold/VIP, profile shows what is missing, admin Tier rules panel | **Built, PR into Staging** (2026-12-15) | — | `docs/releases/2026-12-15-tier-rules.md`. Migration `20261220000100` tested locally only |
| P5 | Imported codes done right: per-code inventory, strike-back import, stop when codes run out | **Done, live** | | `docs/releases/2026-12-15-imported-codes-p5.md`. Released Dec 15 (release PR #72) |
| P6 | Odoo 17+ connector (Mode A pre-generated, then Mode B on-demand), Enterprise | **Mode A live (Dec 15, release #75)** | | `docs/releases/2026-12-15-odoo-connector-p6.md`. Not yet tried on a real Odoo. Mode B later |
| P7 | Measure and tune: funnels by channel, pacing, alerts | **P7a on Staging (DB applied to staging, Dec 15)** (nightly numbers + admin Loyalty health page) | | `docs/releases/2026-12-15-loyalty-health-p7a.md`. Production DB not applied yet. P7b alerts and P7c monthly review planned |
| G4 | Coupon level: Gader needed for pool coupons is an admin setting (Tier rules), 500 by default (was 200 in code); wallet says when the pool is empty; wallet text 1 to 4 a week by tier | **Built, PR into Staging** (2026-12-15) | | `docs/releases/2026-12-15-coupon-level.md`. Migration `20261225000100` tested locally only |
| U1 | UX quick wins (Phase A of the UI/UX redesign proposal): mobile bottom tab bar, first-rating prompts instead of zero counts, RTL fixes, accessibility basics | **Done, live** (2026-12-14) | PR #43, #45, #41 | Owner chose "quick wins first" (2026-12-14). Release note `docs/releases/2026-12-14-ux-quick-wins.md`. Promoted to production in PR #41 |
| U2 | Home page layout and slow-network loading: real businesses under the search, category shortcuts, one merchant section, small WebP blog photos, no blog/guide text in the home JS | **Done, live on both** (2026-12-15) | PR #57, #59 | Owner asked 2026-12-14. Release note `docs/releases/2026-12-15-home-page-and-slow-networks.md`. No DB or env change |
| L1g | One-scan counter list: after a Gader Pass scan the scanner lists every walk-in offer for this visit (ready first, done, or greyed with the reason) and staff apply several without the window closing | **In review** | `claude/loyalty-counter-list` | Toolkit phase 1. Stacked on L1b (#94). Migration `20270103000100` (read-only staff RPC `counter_offers_for_visit`). Release note `docs/releases/2026-12-15-counter-list-l1g.md`. Combined visit notification and 2-hour rating ask not built |

| C | Scan-only coupons: wallet hides a Tagdeer coupon's QR and written code and shows the Gader Pass instead; scanner lists the customer's coupons after a pass scan (Use button); `redeem_coupon` refuses a Tagdeer code unless the owner's pass was scanned at that business in the last 10 minutes. Imported/Odoo codes unchanged | **In review, PR into Staging** (2026-12-16) | `claude/scan-only-coupons` | Owner said "Construct the whole thing" 2026-12-16. Migration `20270106000100`, admin switch `platform_config.coupon_redeem_needs_pass`. Release note `docs/releases/2026-12-16-scan-only-coupons-c.md`. Not applied anywhere |

| F2 | Public promotion codes: one written code per walk-in promotion that anyone can use until the total or end date runs out; swipe cards on the business page (code for signed-in members, "Sign up to see the code" for visitors), "Promotion running" mark on Discover, Promotion tab in the scanner, code and use count in the studio. No Gader on code uses; no code on welcome or member-level offers | **In review** (PR into Staging, 2026-12-16) | `claude/public-promotions` | `docs/releases/2026-12-16-public-promotions-f2.md`. Migration `20270105000100` tested locally only |

| L1f | Loyalty push limits: one loyalty push a day, none 22:00 to 09:00 Libya time (held ones go out after 09:00), counter receipts never limited | **In review** | `claude/loyalty-notify-limits` | Toolkit phase 1. Migration `20270102000100` (gate trigger, `release_held_loyalty_pushes` cron every 10 min, redefines W1 `_push_on_notification`), admin setting `platform_config.loyalty_push_rules`. Release note `docs/releases/2026-12-15-loyalty-push-limits-l1f.md`. No edge-function change |

| L1e | Merchant studio templates by category (cafe, restaurant, salon, gym, shop, car wash, wedding hall, general) that fill the create form, grouped by goal, Pro programs shown locked on Free; cost line before launch | **In review, PR into Staging** (2026-12-15) | — | `docs/releases/2026-12-15-category-templates-l1e.md`. No database change. Merge after L1b (#94) and L1c (#95): their rules (first visit, hours, starter stamps) are only saved once those are in |

| L1d | Rewards hub on /wallet: Near me (counter offers in your city, with their rules and whether you can use them now), My coupons (unchanged), My level (coupon and next-level Migdar bars, level table from Tier rules) | **In review, PR into Staging** (2026-12-15) | — | `docs/releases/2026-12-15-rewards-hub-l1d.md`. Migration `20270101000100` (read-only `get_offers_near_me`) tested locally only. Missions tab waits for phase 2 |

| L1b | Loyalty phase 1: welcome offer (first visit only) and quiet-hours offer (Libya-time window) for walk-in promotions and Buy X get Y | **In review** (PR into Staging, 2026-12-15) | | `docs/releases/2026-12-15-welcome-quiet-hours-l1b.md`. Migration `20261230000100` tested locally only |

| L1a | Swipeable stamp card wallet: one card in view, business initial, stamp dots, Migdar bar, days left, dots to jump | **In review** (PR into Staging) | `claude/loyalty-stamp-wallet` | Owner asked for a swipe wallet and said "Start building" 2026-12-15. `docs/releases/2026-12-15-stamp-card-wallet-l1a.md`. No DB |
| L1c | Loyalty phase 1: members save a business's stamp card from its page before visiting; starter stamps (0-2); business logo on wallet cards | **In review** (PR into Staging, stacked on L1a, 2026-12-15) | | `docs/releases/2026-12-15-collect-stamp-cards-l1c.md`. Migration `20261231000100` tested locally only |

| L0 | Loyalty fixes (phase 0 of the loyalty toolkit): stamp cards for every member, profile milestones actually paid (`claim_profile_milestones`, ledger reason `milestone`), streaks removed, merchant dashboard counts real used coupons, live numbers for weekly pool coupons / coupon level / member-since | **In review** (PR into Staging) | `claude/loyalty-phase0` | Owner said "Start building" 2026-12-15. `docs/releases/2026-12-15-loyalty-fixes-l0.md`. Migration `20261229000100` tested locally only; no DB applied |

| F1 | Business Follow: Follow button and bell on the business page, Places you follow in Near me, follower count for the merchant (count only), one push to followers when a walk-in promotion, Buy X get Y or stamp card goes live (counts toward the L1f daily limit) | **In review** (PR into Staging, 2026-12-16) | `claude/business-follow` | `docs/releases/2026-12-16-business-follow-f1.md`. Migration `20270104000100` tested locally only. `push-dispatch` needs a deploy for the routing change |
| V1 | Business gift vouchers: a free voucher worth a fixed LYD amount, used once at the business that gave it; staff enter the bill at the till, the rest is lost (no change, no cash); given through walk-in scan, the pool or apology | **In review** (PR into Staging, 2026-12-16) | `claude/business-gift-vouchers` | Owner said "Build V1" of the gift vouchers plan. `docs/releases/2026-12-16-gift-vouchers-v1.md`. Migration `20270107000100` tested locally only. V2 (gift once to another member) and V3 (Tagdeer-paid vouchers settled against the shop's bill) not started |

| CL-A | Claim step A, safe claiming: claims written only through `submit_business_claim` / `admin_decide_claim`; several open claims per unowned business; admin Approve / Ask for document / Reject with a note; approval makes the owner a merchant and notifies; missing documents expire after 14 days; role guard lets the server make a merchant | **Done, live on both** (PR #110, #116, 2026-12-18) | PR #108, #110, #116 | `docs/releases/2026-12-16-safe-claims-a.md`. Migration `20270108000100` live on Staging and Production |
| CL-B | Claim step B, claim page per business: public page `/claim/<slug>` linked from each unclaimed business page and card; the claim needs a phone verified on WhatsApp; proof is a licence or register photo, or a shop-front photo with the claimant's own code (`claim_code_for`); admin queue shows the proof, the code and whether the phone is verified; onboarding opens with the business chosen and searches in any language; merchant login on the main site lands on `/merchant/dashboard` | **Done, live on both** (PR #110, #116, 2026-12-18) | PR #109, #110, #116 | `docs/releases/2026-12-16-claim-page-b.md`. Migration `20270109000100` live on Staging and Production |
| CL-C | Claim step C, claim links: admin page `/admin/claim-links` makes a one-use link for one unowned business (in person or remote, 1 to 90 days, 100 a day per admin) with a QR code, a WhatsApp message in Arabic or English, and a list showing made / opened / used / still open with cancel; the owner opens `/claim/invite/<token>`, signs in, verifies their phone; in person approves at once through `admin_decide_claim` in the admin's name, remote sends a licence or shop-front photo to the Requests queue | **Done, live on both** (PR #110, #116, 2026-12-18) | PR #110, #116 | `docs/releases/2026-12-16-claim-links-c.md`. Migration `20270110000100` live on Staging and Production. Later: admin Revoke and "This isn't the owner" report |
| PL-1 | Plans one list: Free / Pro 99 LYD / Business 299 LYD (internal name `Enterprise`, shown as Business), yearly = 10 months, limits applied by the database from the one list (`platform_config.tier_pricing`), add-ons (extra branch, campaign, ribbon) add to the plan instead of replacing it, ribbons 0 / 1 / 3, team limit, no paid shields | **Done, live on both** (PR #112, #116, 2026-12-18) | PR #112, #116 | D-24. `docs/releases/2026-12-16-plans-one-list.md`. Migration `20270111000100` live on Staging and Production |
| PL-2 | Fair receipt checks: free for every shop, the same rule for praise and complaints (level 1 verified phone, level 2 + receipt photo). Receipt photo upload added to every review form (it was missing, so level 2 blocked all complaints). Photos go to private storage (`review_receipts`), seen by admins only; `logs.receipt_url` now holds only `attached`. Shops set the level in Settings (`set_receipt_check`), no paid shields anywhere | **Done, live on both** (PR #113, #116, 2026-12-18) | PR #113, #116 | D-24. `docs/releases/2026-12-16-fair-receipt-checks.md`. Migration `20270112000100` live on Staging and Production. Terms section 5 still describes shields as complaint-only (needs the owner's word to change the terms) |
| PL-3 | Free-plan offers "Pro for N months": public link or attached to a claim link, saved at sign-up, started when the page is confirmed, full plan limits, end date on Billing, reminders 7 and 1 days before, then Free with extras paused (nothing charged or deleted). One per business, account and phone, not over a paid plan, exact place count. Admin funnel (opened / joined / started / paid) with pause and cancel. Replaces trial campaigns | **Done, live on both** (PR #114, #116, 2026-12-18) | PR #114, #116 | D-24. `docs/releases/2026-12-16-plan-offers.md`. Migration `20270113000100` live on Staging and Production |
| PL-4 | Paid-plan & add-on expiry lifecycle: hourly `run_paid_plan_lifecycle()` (service role only) handling T-7d / T-1d reminders, `Grace Period`, `Expired` (auto-pauses campaigns + excess ribbons, writes `payment_audit_log`), and expired `merchant_addons`; locks down legacy lifecycle functions | **Done, live on both** (PR #118, #123, 2026-12-19) | PR #118, #123 | Closes the PL-3 finding. `docs/releases/2026-12-18-paid-plan-lifecycle.md`. Migration `20270114000100` live on Staging and Production |
| D1+D2 | Verified Draws (`Çekiliş` / السحب الموثّق): unified provably fair giveaway engine — Tagdeer Platform Draws (`free_opt_in`, `community_votes`) & Merchant Draws (`follow_opt_in`, `walk_in_scan`, never voting on own shop per D-02); free (zero Gader spent), configurable equal or tier-weighted chances, `process_ended_draws()` cron (10 min) with A-Res + SHA-256 audit hash, Web Push winner alerts, live counter/stream display, claim verification & redraws, poster-card redesign + optional prize banner image (`image_url`) | **Done, live on both** (PR #125, #128, #129, #130, 2026-12-19) | PR #125, #128, #129, #130 | D-25. `docs/releases/2026-12-19-verified-draws.md`. Migrations `20270115000100` & `20270116000100` live on Staging and Production. Optional: redeploy `push-dispatch` for new route types |

Status words: **Planned**, **Next**, **In progress**, **In review** (PR open), **Done** (merged), **Live** (applied on hosted DB/app), **Blocked** (say on what).

## 3. Active work (claims)

One row per agent/person currently working. Remove your row when you finish or stop.

| Who (agent / session) | Item | Branch | Started | Expected touch points |
| --- | --- | --- | --- | --- |

Before claiming: check nobody else holds an item touching the same tables or files. If someone does, coordinate in §5 or pick another item.

## 4. Decisions log (owner decisions only)

| # | Date | Decision |
| --- | --- | --- |
| D-01 | 2026-12-12 | Two coupon families. **Pool** = acquisition (Tagdeer picks recipients). **Merchant-direct** only for **walk-in scan** and **dispute apology**. No "my customers" audience. |
| D-02 | 2026-12-12 | A vote never earns a coupon from the business it was about. Coupon-then-vote is not blocked; it is audited (P3). |
| D-03 | 2026-12-12 | Vote audit is automated; super_admin and admin review and can reverse. Auto-ban only when ≥3 independent signals agree, one of them a shared device or IP. |
| D-04 | 2026-12-12 | Confirmed fraud voids **all** the account's coupons, active and redeemed; votes go to weight 0 (rows kept). |
| D-05 | 2026-12-12 | Validity belongs to each coupon / stamp card, set per program: 3–90 days, default 14. The wallet is only a container. |
| D-06 | 2026-12-12 | Only **pool** redemptions pay Gader. Walk-in and apology redemptions pay none. |
| D-07 | 2026-12-12 | Apology: exactly one per complaint, verified complainer only. |
| D-08 | 2026-12-12 | Plans: Free 1 pool (≤25 coupons, all tiers) + 1 walk-in; Pro 3 + 3, tier targeting, stamp cards, imported codes; Enterprise unlimited + Odoo. Apology never counted. |
| D-09 | 2026-12-12 | Odoo minimum version 17 (`loyalty` module). Odoo only ever sees anonymous codes. |
| D-10 | 2026-12-12 | Gift cards, eWallet and merchant-owned points are out of scope; Gader is the only platform currency. |
| D-11 | 2026-12-12 | OK to fix phone verification for signed-in users, add the baseline migration, and run CI on `Staging` and `claude/**`. |
| D-12 | 2026-12-13 | Full rollout of P0 to staging and production authorised; proceed with next phases. |
| D-13 | 2026-12-13 | P1 (`20261214000100`) approved for staging and production (answer to Q-04). |
| D-14 | 2026-12-13 | Disconnect the Netlify project `tagdeer`; Vercel is the only host (answer to Q-01). Owner does it in Netlify/GitHub settings; until then its failing checks on PRs are ignored. |
| D-15 | 2026-12-13 | Staging matches production for sign-up: every new account gets a profile (answer to Q-02; `20261214000200`). |
| D-16 | 2026-12-13 | Branch rule: one branch per item from `Staging`, PRs into `Staging`, owner-approved release `Staging` → `main`. The `refactor-nextjs-phase2` rule is retired (answer to Q-03). |
| D-17 | 2026-12-13 | Confirmed fraud also takes back the Gader the account earned from Tagdeer and pool redemptions; reversing gives it back (answer to Q-05). |
| D-18 | 2026-12-14 | Gader stays non-cash and non-transferable: never bought, sold, exchanged for money or moved between accounts. Build now: Gader ledger with caps (G1) and terms + naming (G2). |
| D-19 | 2026-12-15 | Make tiers harder and worth more: Silver needs a verified phone, 14 days and 5 places; VIP at 30,000 Gader; higher tiers get higher caps, more pool coupons a week and a first look. All tier rules are admin settings. |
| D-20 | 2026-12-16 | Members can follow a business and get told when it publishes a counter offer (owner: "So are we adding business follow? For followers to receive promotions when published?", then "Construct the whole thing"). Opt-in by the member, so it is not the "my customers" audience D-01 rules out; pool coupons still never go to followers. |
| D-21 | 2026-12-16 | Public promotions: a business may share one written code per walk-in promotion; anyone sees the offer, signed-in members see the code (owner: "to see the code signup? Seems logical", then "Construct the whole thing"). Code uses pay no Gader and record no customer. |
| D-22 | 2026-12-16 | Keep viewable codes and scan-required coupons apart: a personal Tagdeer coupon is used only with its owner's Gader Pass scan, its written code is not shown; public promotion codes are the visible kind. Coupon gifting left out for now. |
| D-23 | 2026-12-16 | Business gift vouchers (owner: a voucher "that has a value of x ... One use", then "Build V1"): free to the member, a fixed LYD value, one visit at the giving business, the rest is lost, never sold or cashed out (D-10, D-18). Given only through the existing channels (walk-in scan, pool, apology) under D-01. |
| D-24 | 2026-12-16 | Plans (owner liked the split: "What you said is exactly nice. It's perfect", then "I will stabilize with your first suggestions"): paid plans sell growth tools, never complaint protection. Free / Pro 99 LYD / Business 299 LYD, yearly = 10 months, add-ons instead of shields, ribbons 0 / 1 / 3 and any paid boost labelled Sponsored. Receipt checks free for every shop and the same for praise and complaints. Free-plan offers ("Pro for N months") replace trial campaigns. The other ideas offered were declined ("It looks like cliché"). |
| D-25 | 2026-12-19 | Verified Draws (`Çekiliş` / السحب الموثّق): unified engine with two scopes — Tagdeer Platform Draws (`free_opt_in` or `community_votes` from honest unflagged Tagdeer on any business, driving bulk verified subscribers) and Merchant Draws (`follow_opt_in` or `walk_in_scan` via Gader Pass; NEVER tied to voting on that business, preserving D-02). 100% free non-cash promotional giveaways (zero Gader deducted, zero paid tickets; D-10, D-18). Plan quotas: Free 0, Pro 1, Business 3 active draws. Chances are configurable per draw (`equal` or `tier_weighted` 1–10× for Bronze/Silver/Gold/VIP) plus optional minimum tier. System auto-pulls ended draws every 10 minutes (`process_ended_draws()`), excludes suspended accounts, publishes a SHA-256 fairness proof, and notifies winners + hosts. |

## 5. Open questions for the owner

| # | Raised | Question | Raised by |
| --- | --- | --- | --- |
| Q-V1 | 2026-12-16 | Should a business be able to send gift vouchers to its followers or to members it picks? Today it can't (D-01, D-20), so V1 gives them only at the till, through the pool or as an apology. | Claude (business logic thread) |

## 6. Environment facts and gotchas

- **Supabase projects:** staging `ipjvgbxkouadovjqwncx` ("Local Trust Ledger"), production `fhxbildxtfmbcwggvxtk` ("tagdeer.app_production").
- **Migration history is incomplete on hosted projects.** Don't use `supabase db push`. Apply new migrations as one transaction (see `supabase/tests/staging/build_one_paste.py`) and record the version in `supabase_migrations.schema_migrations`.
- **Never edit an applied migration.** Add a new idempotent one.
- **Hosted drift (not in migrations):**
  - Production has `guard_role_change` (only `super_admin` changes roles), and `businesses.region` / `category` are NOT NULL.
  - Staging has `chk_phone_verified_requires_phone`.
  - `on_auth_user_created` → `handle_new_user()` is on both since `20261214000200` (staging lacked it before).
  - Production `subscription_tiers.id` is text; staging's is uuid.
- **Local DB tests:** `docker run -d --name tgdb -e POSTGRES_PASSWORD=postgres -p 55432:5432 supabase/postgres:17.6.1.063`, then `supabase/tests/replay.sh`. Use a fresh container for each run.
- **Rehearse on a hosted DB** inside `BEGIN; … RAISE EXCEPTION` so it always rolls back.
- **CSP:** `connect-src` allows only `https://*.supabase.co`. Local E2E mocks need a `*.supabase.co` dummy URL.
- **Coupon flow:** issue = `_issue_coupon_from_campaign` only (pool from `submit_vote`, walk-in from `grant_direct_coupon`, apology from `grant_resolution_coupon`); redeem = `redeem_coupon` (`merchant_verify_coupon` delegates). `redemption_events` is filled by a trigger, never by hand.
- **`submit_vote` doesn't catch errors from the coupon step**: anything that raises inside issuing fails the customer's vote. Keep issuing failure-free (return `success:false`, don't raise).
- **Glossary (AGENTS.md):** Tagdeer, Gader, Gader Index, Migdar. Never "points", "trust score", "health score", "review" or "5-star" in UI or variable names.
- **Secrets** never go in chat, commits or this file.

## 7. Session log (newest first)

- **2026-12-19 (Production Release PR #130: Verified Draws + Redesign + Image + Plan Alignment + CSP) · Antigravity (`52b14099`):**
  - On owner's go-ahead: fixed external draw image blocking (`next.config.js` `img-src 'self' data: blob: https:` + `onError` fallback in `DrawImageField.jsx`, PR #129), applied `20270115000100_verified_draws` + `20270116000100_draw_image_url` (including `'Active'` case-insensitive `profiles.status` fix) to Production (`fhxbildxtfmbcwggvxtk`), verified `cron_scheduled = true`, `rls_tables = 3`, `vote_trigger = true`, `service_role_only = true`, `has_image_url = true`, `join_draw_ok = true`, `execute_draw_ok = true`, and **0 security advisor ERRORs**.
  - Merged Release PR #130 (`Staging` → `main`, `eeec820`) bundling PRs #125, #126, #127, #128, and #129. Note: optional redeploy of `push-dispatch` Edge Function activates the new `draw_won`/`draw_open`/`draw_completed` routes (`metadata.url` already routes safely).

- **2026-12-19 (Merchant plan alignment fixes) · Antigravity (`52b14099`):**
  - Found & fixed 4 misalignments during Staging testing on a Free/expired merchant account: (1) removed legacy `FREE_GATED_ROUTES` in `MerchantGuard.jsx` that blocked Free merchants from `/merchant/coupons` (1 starter campaign ≤25 coupons per D-08) and `/merchant/inbox` (complaint replies/apologies per D-07/D-08), (2) updated subscription status checks (`MerchantGuard`, `TopNav`, `onboarding`) to include `Expiring Soon` & `Grace Period` + latest row ordering (`dashboard`), (3) fixed `PlatformHelp.jsx` comparison table row for Receipt Verification to show green check + `مجاناً`/`Free` on all 3 tiers per D-24/PL-2 (was hardcoded X/X/Check), (4) fixed dashboard starter banner flash (`campaignsLoaded` flag + removed `myBusiness` object ref from effect deps) and replaced blocked `flagcdn.com` `<img>` in `TopNav.jsx` with inline `🇱🇾`. Added `MerchantGuard.test.jsx` + `PlatformHelp.test.jsx` assertion.

- **2026-12-19 (D1+D2 Verified Draws / Çekiliş) · Antigravity (`52b14099`):**
  - Implemented the unified Verified Draws ecosystem (D-25) on `feat/verified-draws`: migration `20270115000100_verified_draws.sql` (+ rollback + `supabase/tests/verified_draws.test.sql`), `src/lib/verifiedDraws.js`, consumer Hub (`/draws`, `/draws/[id]`, `DrawCard`, `BusinessDraws`, `HomePlatformDrawBanner`), Admin portal (`/admin/draws` + `/api/admin/draws`), Merchant portal (`/merchant/draws` + `/merchant/draws/[id]/live` QR display + `ScannerModal` walk-in ticket hook), and push routing (`draw_won`, `draw_open`, `draw_completed`). Note: redeploy `push-dispatch` edge function after DB apply so the updated routing table is active.

- **2026-12-19 (Production Release PR #123: PL-4 + S7 + S8 + SEO API Loop) · Antigravity (`52b14099`):**
  - On owner's go-ahead: rehearsed rolled-back then applied `20270114000100_paid_plan_lifecycle.sql` to Production (`fhxbildxtfmbcwggvxtk`), verified `migration_recorded = true`, `cron_scheduled = true` (`paid_plan_lifecycle` hourly at `:23`), and `service_role_only = true`.
  - Merged Release PR #123 (`Staging` → `main`, `eebeb89`) shipping PL-4, S7 (3 high-intent blogs), S8 (CTR snippet upgrade + Libyan Airlines guide, 25 blogs total), and the headless Search Console + GA4 API loop (`scripts/seo-loop-report.mjs`, In-production OAuth Desktop Client in `tagdeer-analytics`).

- **2026-12-19 (S8 CTR snippet upgrade + Libyan Airlines guide) · Antigravity (`52b14099`):**
  - First enhancement pass driven by live headless Search Console + GA4 loop (`scripts/seo-loop-report.mjs`, PR #120 & #121).
  - Upgraded `buildStorefrontMetadata()` in `src/lib/seo.js` and `/discover/[region]/[category]/page.jsx` titles/descriptions to lead with phone, location, 2027 guide, and customer Tagdeer (replacing generic "Evaluations & Info" / "الآراء والمعلومات").
  - Added bilingual **Libyan Airlines guide** (`libyan-airlines-guide-berniq-afriqiyah-buraq-medsky`, 25th blog post) targeting top Search Console queries (`berniq airways`, `afriqiyah airways`, `شركات الطيران في ليبيا`).

- **2026-12-18 (S7 high-intent Arabic/English blogs) · Antigravity (`52b14099`):**
  - Added 3 bilingual high-intent utility guides in `src/lib/libyaBlogOccasions.js` (`dental-clinics-medical-labs-libya-guide`, `solar-power-inverters-libya-guide`, `travel-agencies-umrah-visas-libya-guide`) and 2 new blog categories (`health`, `home-energy`) in `src/lib/libyaBlog.js` (24 blog posts total).
  - Updated `src/lib/libyaBlog.test.jsx` with S7 assertions + glossary/FAQ JSON-LD verification. No DB or env change.

- **2026-12-18 (PL-4 paid-plan & add-on expiry lifecycle) · Antigravity (`52b14099`):**
  - Built `20270114000100_paid_plan_lifecycle.sql` (+ rollback + `supabase/tests/paid_plan_lifecycle.test.sql` + `docs/releases/2026-12-18-paid-plan-lifecycle.md`) on `feat/paid-plan-lifecycle`.
  - Adds partial expiry indexes on `subscriptions` and `merchant_addons`, revokes `authenticated`/`anon` execute on legacy broken lifecycle functions, introduces `public.run_paid_plan_lifecycle()` (`service_role` only, hourly `pg_cron` job `paid_plan_lifecycle` at `:23`) handling T-7d / T-1d reminders, `Grace Period`, `Expired` (campaigns + excess ribbons paused, audit log written), and expired add-ons without touching `is_trial` offers.

- **2026-12-18 (Production Release PR #116: CL-A/B/C + PL-1/2/3 + onboarding fix) · Antigravity (`52b14099`):**
  - On owner's go-ahead: verified Staging vs Production DB delta (`20270108000100`–`20270113000100`), rehearsed rolled-back, and applied all 6 migrations (`safe_claims`, `claim_proof`, `claim_invites`, `plans_one_list`, `fair_receipt_checks`, `plan_offers`) to Production (`fhxbildxtfmbcwggvxtk`) with file version rows recorded in `supabase_migrations.schema_migrations`.
  - Verified Production `subscription_tiers` (`Free 0`, `Pro 99`, `Enterprise/Business 299` active; `Growth` deactivated), RLS enabled on `claim_invites`, `review_receipts`, `plan_offers`, and `offer_redemptions`, `expire_stale_claims` + `plan_offers_daily` cron jobs scheduled, and **0 security advisor ERRORs**.
  - Merged Release PR #116 (`Staging` → `main`, `2e0658a`) and updated `docs/PROGRESS.md` §1–§3 and §7.

- **2026-12-17 (onboarding crash fix) · Claude (business claim thread):** the owner's free-plan offer test on staging crashed on `/merchant/onboarding`. Cause: CL-C moved the blocked screens below the hooks as prebuilt JSX, and the location-limit screen read `quotaData.max` on every render, while `quotaData` is null until the plan check answers, so every first open of onboarding threw (global error page). Fix: the admin and location-limit screens are now functions called only when shown; regression test `onboarding/onboarding.test.jsx`. The dashboard's no-business screen now shows Arabic text for Arabic readers (the English "Welcome to Tagdeer!" showed its "!" at the wrong end in right-to-left). The staging DB got PL-1, PL-2 and PL-3 the same day (version rows set to the file versions).
- **2026-12-16 (PL-3 free-plan offers) · Claude (business claim thread):** offers live in `plan_offers` (public 40-hex token, places, end date, status) and `offer_redemptions` (reserved / started / ended / void with reason). `reserve_plan_offer(token)` saves the offer on the account; `trg_plan_offers_on_claim` reserves from a claim link's offer and starts the plan when the claim is approved (`_start_plan_offer` locks the offer, checks paid plan, other free plan, account, business and phone, then upserts the subscription with `is_trial`). `plan_offers_daily` (hourly) ends plans (status Expired, so campaigns pause by the existing trigger; ribbons above Free pause), and sends the 7- and 1-day reminders. The token rides through sign-in as `?offer=` plus localStorage (`src/lib/planOffers.js`); `PlanOfferClaimer` in MerchantGuard reserves it. Admin page `/admin/plan-offers` (admin and super admin only) uses `/api/admin/plan-offers` with the service role. Old trial campaigns removed from the UI and API. Finding: no paid-plan expiry job is scheduled anywhere.
- **2026-12-16 (PL-2 fair receipt checks) · Claude (business claim thread):** `submit_vote` applies the shop's check to every interaction type (it only checked complaints). It takes an optional receipt object key (`review_receipts/<uuid>.<ext>`, else `invalid_receipt`), stores it in the admin-only `review_receipts` table and writes only `attached` to the public `logs.receipt_url` (existing keys were replaced the same way). `set_receipt_check(business, level)` lets the owner, an admin or the service role set 0/1/2 (`shield_level` + `is_shielded`). Storage: `review_receipts` folder, view links for admins only. Front end: `ReceiptField` + `src/lib/receiptChecks.js` in the vote modal, the shop page review block and the card's inline vote; merchant settings has a free 3-option selector; onboarding's receipt-check step is free; admin shield prices removed; admin dashboard revenue now counts active paid plans. Not done: the Terms page still describes shields as complaint-only (legal text, needs the owner's word).

Append one entry per working session: date, who, what changed, where (PR/commit), anything the next agent must know.

- **2026-12-16 (PL-1 plans one list) · Claude (business claim thread):** the plan list is `platform_config.tier_pricing` alone; a trigger copies it to `subscription_tiers` (rows not in the list, like Growth, go inactive) and refreshes the quotas of live subscriptions. `subscriptions.quotas` is filled from the plan by the `apply_plan_quotas` trigger, so code no longer copies allocations. `owner_quota(owner, key)` = plan value + active `merchant_addons` (-1 unlimited) and is what the branch, claim, campaign, coupon, ribbon and team limits use. `admin_confirm_payment` treats any `requested_tier` ending in "Addon" as an add-on (never changes the plan) and "Year N" as 365·N days. Core plan ids `free`/`pro`/`enterprise` keep their internal names (the admin editor makes them read-only); shops see `label` or `name_ar` through `src/lib/plans.js`. The merchant "freebie" self-activation is gone (free plans come from offers, PL-3). Migration not applied anywhere yet.
- **2026-12-16 (CL-A safe claiming) · Claude (business claim thread):** `business_claims` is read-only for `authenticated`; all writes go through `submit_business_claim(uuid, text, bigint, text)` (claimant) and `admin_decide_claim(uuid, text, text, uuid)` (service role only; the API passes `verifyAdmin()`'s id). `guard_role_change` now allows user to merchant when `auth.role() = 'service_role'` or `tagdeer.role_change = 'claim_approval'`; this also fixes `/api/merchant/init-role`, which failed for every user. No subscription row is created on approval (absence means Free, as before). Notification types used: `claim_approved`, `claim_rejected`, and `system_announcement` with `metadata.kind = 'claim_missing_docs'`. Migration not applied anywhere yet.
- **2026-12-16 (claims on Staging) · Claude (business claim thread):** Owner: "merge the whole claim related fixes together". PRs #108 and #109 went in with #110 (merge commit 500b112). Migrations `20270108000100`, `20270109000100`, `20270110000100` applied to the staging DB in order, version rows set to the file versions; 11 claim functions present, the old `admin_approve_claim` / `admin_reject_claim` / `admin_resolve_claim` gone, `expire_stale_claims` cron scheduled. Production not touched; the release goes through the business-logic thread.
- **2026-12-16 (CL-C claim links) · Claude (business claim thread):** New table `claim_invites` (RLS on, no policies, service role only) keeps only the sha256 of each 40-hex token; the token is shown to the admin once. `admin_create_claim_invite` and `admin_cancel_claim_invite` are service role only and take `verifyAdmin()`'s id. `claim_invite_info(token, count default true)` is open to anon and counts an open unless `count` is false (the public page passes false for link-preview user agents). `redeem_claim_invite` needs a verified phone; `remote` goes through `submit_business_claim` (source `invite_remote`), `in_person` writes the claim with `proof_type = 'in_person'` and calls `admin_decide_claim` as the link's maker. `business_claims.invite_id` links the claim to its link. The link survives sign-in in localStorage key `tagdeer_claim_invite` (one week). Onboarding's early returns were moved below every hook (React hooks-order crash for admins and after submit). Migration not applied anywhere yet.
- **2026-12-16 (CL-B claim page) · Claude (business claim thread):** `submit_business_claim` now takes a fifth argument `p_proof_type` (`licence` default, or `shop_front`, which must be a photo) and refuses with `PHONE_NOT_VERIFIED` unless `profiles.phone_verified` (users cannot set that column themselves). It stores `proof_type` and `claim_code`. `claim_code_for(business)` gives the signed-in user six characters from md5(user, business), so nobody can work out another person's code. The claim intent survives sign-in in localStorage key `tagdeer_claim_business` (one week). `merchantDashboardPath()` fixes the login redirect to a 404 `/dashboard` on the main site. Migration not applied anywhere yet.

- **2026-12-16 (V1 business gift vouchers) · Claude (business logic thread):** a gift voucher is a `coupon` program with `offer_type 'fixed'` and `rules.gift_voucher = true` (new check `merchant_coupons_gift_voucher_check`, max 1000 LYD, not for imported codes), so pool, walk-in grant and apology issuing are unchanged. `redeem_coupon` and `redeem_wallet_coupon` gained `p_bill_amount numeric DEFAULT NULL`; the old signatures are dropped and re-granted. A gift voucher without a bill returns `bill_amount_required`; the bill, used and lost amounts go into `redemption_metadata` and so `redemption_events.metadata`. `merchant_verify_coupon` still calls the 2-argument form. Any later copy of `redeem_coupon` must keep the gift voucher block and the scan check. Migration not applied anywhere yet.

- **2026-12-16 (C scan-only coupons) · Claude (loyalty best-practice thread):** `redeem_coupon` (P4 copy) now checks `_pass_scanned_recently` for Tagdeer codes; service role and imported codes skip it. New `CouponDetailModal` replaces the two duplicated QR blocks in `WalletTab`. Scanner calls `wallet_coupons_for_visit` after a pass scan and `redeem_wallet_coupon` on Use (hidden quietly if the RPC is missing). Any later change to `redeem_coupon` must keep the check. Migration not applied anywhere yet.

- **2026-12-16 (F2 public promotion codes) · Claude (loyalty best-practice thread):** codes live in `promotion_codes`, never on `merchant_coupons` (public RLS while active). `use_promotion_code` shares `remaining_quantity` with Gader Pass uses and sets `exhausted` at 0. Decision number D-21 skips D-20, which the Follow PR (F1, #101) uses. Migration not applied anywhere yet.

- **2026-12-16 (F1 business Follow) · Claude (loyalty best-practice thread):** new `business_follows` table + RPCs, Follow button on `/b/[slug]`, Places you follow in Near me, follower count on the merchant dashboard. A trigger on `merchant_coupons` notifies followers once per walk-in promotion / Buy X get Y / stamp card (`followers_notified_at`). New notification type `loyalty_offer` (the L1f gate already treated it as limited, but the type check didn't allow it until now). Routing change needs a `push-dispatch` deploy. Migration not applied anywhere yet.

- **2026-12-15 (L1g one-scan counter list) · Claude (loyalty best-practice thread):** `ScannerModal` now calls `counter_offers_for_visit` after a pass scan and shows one list; the old "Give walk-in offer" picker and its `merchant_coupons` query are gone. The RPC mirrors `apply_walk_in_offer` (L1b version) and `grant_direct_coupon`; if either changes its checks, change the list too. Migration not applied anywhere yet.

- **2026-12-15 (L1f loyalty push limits) · Claude (loyalty best-practice thread):** new BEFORE INSERT gate on `notifications` limits loyalty pushes to one a day and holds them at night; held ones are released by pg_cron every 10 min. W1's `_push_on_notification` is redefined (HTTP call moved to `_dispatch_push`). Admins tune `platform_config.loyalty_push_rules`. The DB text of `coupon_granted` still says "محفظة الكوبونات" (not changed here). Migration not applied anywhere yet.

- **2026-12-15 (L1e category templates) · Claude (loyalty thread):**
  - Owner said "Start building" phases 0 and 1 of the loyalty toolkit. This is the category templates item from phase 1.
  - `src/lib/programTemplates.js` holds the templates (from the toolkit doc's "Templates by category" table) and `campaignCostLine`. `ProgramTemplatePicker.jsx` sits at the top of the create form and only fills form fields; the usual plan, channel and rule checks still run.
  - Category comes from `businesses.category` via `resolveCategoryByDbName`, with keyword fallbacks (wedding hall, salon, gym, car wash) for names the SEO list doesn't know yet.
  - Templates use L1b and L1c rule keys (`first_visit_only`, `hours_*`, `starter_stamps`). On Staging today `buildRules` drops them, so merge #94 and #95 first.

- **2026-12-15 (L1d Rewards hub) · Claude (loyalty thread):**
  - Owner said "Start building" phases 0 and 1 of the loyalty toolkit. This is the Rewards hub from phase 1.
  - `/wallet` renders `RewardsHub` (tabs Near me / My coupons / My level). `WalletTab` is untouched so phase 0 (PR #90) merges cleanly.
  - New `get_offers_near_me` (read only), `src/lib/rewardsHub.js`, `NearMeOffers.jsx`, `LevelTab.jsx`. Level numbers come from `platform_config` Tier rules keys, with the G3 defaults as fallback.
  - The menu label stays "My coupons" / كوبوناتي (glossary guard); renaming it to "My rewards" / مكافآتي is the owner's call.

- **2026-12-15 (L1c collect stamp cards) · Claude (loyalty task thread):**
  - Members can save a stamp card from `/b/<slug>` (`StampCardOffer`) before visiting. Saving writes `saved_stamp_programs` only; the first Gader Pass scan starts the real card and reserves the reward, as before, then deletes the saved row.
  - `rules.starter_stamps` (0-2, at least 2 left to earn) is checked by its own trigger `trg_validate_stamp_starter`, not in `_validate_program_mechanic`, so it does not clash with L1b's replacement of that function.
  - `get_my_stamp_cards` now returns `business_logo_url` (from `storefronts.logo_url`), `starter_stamps` and saved cards (`status: 'saved'`, `id: 'saved-<program_id>'`); `id` is text now.
  - Branch is stacked on L1a (#91): merge #91 first.

- **2026-12-15 (L1b welcome and quiet-hours offers) · Claude (loyalty task thread):**
  - Owner said "Start building" loyalty phases 0 and 1. This PR: walk-in promotions and Buy X get Y can be first-visit-only (welcome) and/or run only between two hours, Libya time.
  - Rules live in `merchant_coupons.rules`: `first_visit_only` (boolean) and `hours` `{from,to}` (0–23, end not included, may pass midnight). Checked in `apply_walk_in_offer`; validated in `_validate_program_mechanic` and `validateProgram`. Helpers in `src/lib/loyaltyMechanics.js` (`offerOpenNow`, `offerHoursLabel`, `buildTimingRules`).
  - "Returning" = an earlier scanned walk-in there or a redeemed coupon of that business (`_is_returning_customer`, service role only). Pool promotions can't take these rules, since only the counter checks them.

- **2026-12-15 (L1a stamp card wallet) · Claude (loyalty best-practice thread):**
  - Stamp cards in the wallet became a swipe row (`StampCardsSection.jsx`), keeping the old test ids and texts. Logo upload and add-a-card-before-visiting need DB changes and come in a later phase 1 PR.

- **2026-12-15 (L0 loyalty fixes) · Claude (loyalty best-practice thread):**
  - Owner asked for a best-practice check of the loyalty program, then a toolkit, then said "Start building" phases 0 and 1. This is phase 0, one PR into Staging; phase 1 follows in smaller PRs.
  - Profile milestones were promised but never paid (only push +25 was real). New `claim_profile_milestones()` pays phone +25, profile +10, places 5/15/30 +5/+10/+15 once each (amounts in `platform_config.profile_milestone_bonuses`), outside the earning caps like the push bonus, held by the stop switch. Streak items dropped (no streak tracking exists; `longest_streak`, `milestones_completed`, `unique_businesses_count` columns exist on hosted profiles but nothing writes them).
  - Merchant dashboard: `lang` was undefined (the no-campaign banner threw). Used-coupon count now from `redemption_events`.
  - Wallet weekly number reads `pool_coupons_per_week_by_tier` through `usePlatformConfig().poolCouponsPerWeekByTier`.
  - No vote/score files touched. No DB applied anywhere.

- **2026-12-15 (Push state per account on a shared phone) · Claude (Tagdeer channel thread, PWA task):**
  - Owner reported: a second account signed in on the same phone showed notifications as on and "+25 Gader active", though that account never turned them on. Production check: the second account had no push row and no bonus; the phone's row still belonged to the first account, so the first account's alerts kept arriving while the second was signed in (the sign-out cleanup had not finished).
  - Cause: `detectPushState()` only looked at the browser's subscription and permission, which every account on the phone shares, and the profile badge showed "earned" whenever that was on.
  - Fix (client only, no database change): `detectPushState({ supabase })` asks `push_subscriptions` (own rows only, by RLS) whether the endpoint is this account's; not this account's reads as off. The badge uses `push_gader_awarded_amount` only. `ServiceWorkerRegister` calls `releaseForeignDeviceSubscription()` on sign-in, which stops another account's subscription in the browser (never on a failed check); push-dispatch then drops the dead row on its next send and the old account's bonus follows the existing reconcile rule. `unsubscribeCurrentDevice()` now runs the browser unsubscribe and the row delete side by side so a slow sign-out still stops the browser.
  - The bonus logic itself was already per account (`_reconcile_push_gader`, one row per endpoint, moved by `save_push_subscription`). No overlap with PR #90 (L0 loyalty), which leaves the push milestone to the subscription.

- **2026-12-15 (S3 any-language search) · Claude (search pages thread):**
  - Owner asked for the site to be searchable by people writing in Turkish or other languages, and chose "Any-language search".
  - New `src/lib/multilingualSearch.js`: normalizes Arabic letter variants, accents and Turkish letters; reads category words (by `seoTaxonomy` slug) and city spellings (Trablus, Bingazi, Misurata...) in 7 languages; matches names across scripts with a per-word consonant skeleton ("al aalam" finds "حلويات العالم"). Discover uses it and shows "Searching for: <category> · <city>" under the box.
  - Free: runs in the browser, no API. Latin names on business pages already come from `storefronts.seo_metadata.english_name` (title + JSON-LD `alternateName`); on staging 184 of 226 businesses have one.
  - To add a language or a word: extend `CATEGORY_WORDS` / `CITY_WORDS`; tests in `src/lib/multilingualSearch.test.js`.

- **2026-12-15 (S2 free search pages) · Claude (search pages thread):**
  - Owner asked which Libyan searches should get pages for free organic traffic, then said "Build the top 3". Research plan doc: https://claude.ai/artifact/SgPmcV9tYwF4u6SJyQms9i
  - New bilingual blog posts in `src/lib/libyaBlogOccasions.js`, appended to `LIBYA_BLOG_POSTS`: `ramadan-2027-libya-iftar-suhoor-sweets-guide`, `wedding-halls-libya-how-to-choose-tripoli-benghazi-misrata`, `shipping-from-turkey-china-to-libya-guide`. New blog categories `occasions` and `shipping`. Sitemap, hreflang, Article/FAQ JSON-LD come from the existing blog code.
  - New directory category `wedding-halls` in `src/lib/seoTaxonomy.js` (schema `EventVenue`). Its hubs are noindex until a published business has a matching category name (e.g. "Wedding Halls" or "قاعات الأفراح"); the add-business category list comes from the database and was not changed.
  - Covers reuse existing openly licensed photos with their credits. Ramadan dates are written as expected (about 8 Feb 2027; Eid about 9 or 10 Mar 2027); update after the moon sighting.

- **2026-12-15 (Top and bottom bars clear the notch and home bar) · Claude (UI/UX thread):**
  - Owner: in the admin and merchant apps (and some phones) the top edge near the Dynamic Island and the bottom edge can't be tapped, so corner buttons are hard to hit.
  - Cause: the root viewport uses `viewport-fit=cover` (page drawn under the status bar and home indicator), the admin app also uses the `black-translucent` status bar, and Android 15+ draws edge to edge, but no top bar padded itself by `env(safe-area-inset-top)`. Bottom bars already did.
  - Fix: public header, admin top bar, admin slide-out menu and merchant top bar now pad by the top inset (0 on phones that don't need it); public mobile menu height and `scroll-padding-top` account for it. Test: `src/lib/safeAreas.test.js`.

- **2026-12-15 (Readex Pro font + one brand green) · Claude (UI/UX thread):**
  - Owner picked Readex Pro (variable, about 22 KB Arabic for every weight) after a side-by-side comparison. Loaded with `next/font/google` in the root layout (self-hosted at build, `display: swap`, subsets arabic + latin) and set as the first Tailwind `sans` font through `--font-readex`.
  - Main actions now use one brand green: `--primary`/`--ring` set to #059669, and Tailwind `blue-*` classes changed to `emerald-*` across src (plain light-mode text one shade darker so it stays readable; blue-to-indigo button gradients now green-to-teal).
  - Kept blue on purpose: Facebook links, the Google search preview in the storefront builder, the admin-picked "blue" ribbon, and indigo-to-blue VIP/progress gradients (later pass). Test: `src/lib/brandLook.test.js`.

- **2026-12-15 (No sideways scroll on phones) · Claude (UI/UX thread):**
  - Owner's iPhone app showed the home page shrunk and cut at the edge (iOS zooms out when anything is wider than the screen; likely carried over from the unstyled stale page).
  - Root layout now sets `overflow-x: hidden` on `<html>` and `overflow-x: clip` on `<body>` inline (holds even if CSS fails). `clip` on body keeps the sticky header working.
  - GalleryLightbox no longer writes `body.style.overflow = 'auto'` (that would break the sticky header); it locks `html` overflow-y instead. Test: `src/lib/noSidewaysScroll.test.js`.

- **2026-12-15 (stale page guard) · Claude (Tagdeer channel thread, UI/UX task):** installed app on iPhone showed an old, unstyled home page after a release (old stylesheet gone). Added `src/lib/staleCssGuard.js` (inline script in root layout, reload once when the `--tg-css-ok` marker from `globals.css` is missing; skips offline, no loop) + tests. Release note `docs/releases/2026-12-15-stale-page-guard.md`. Branch `claude/pwa-stale-page-guard`.
- **2026-12-15 (Production Release PR #59: W2 + G1 + G2 + U2) · Antigravity (`5694cc32`):**
  - On owner's go-ahead: rehearsed (rolled back: `opening_rows = 3`, `mismatches = 0`) then applied `20261219000100_g1_gader_ledger.sql` to Production (`fhxbildxtfmbcwggvxtk`), verified **39/39 post-deploy checks OK** and **0 advisor ERRORs**.
  - Merged Release PR #59 (`Staging` → `main`, `f6dcaa7`) shipping W2 (Admin & Merchant Mobile PWA), G1 (Gader ledger + caps), G2 (Terms v1.3 + My coupons naming), and U2 (fast home page).

- **2026-12-15 (U2 home page + slow networks) · Claude (Tagdeer channel thread, UI/UX task):** home page reordered so real businesses (server-built from published storefronts) sit right under the search, with category shortcuts; three merchant/Trust Engine banners merged into one; guide cards say "اقرأ الدليل"; blog cut to 3 stories with WebP copies (`scripts/build-cover-thumbs.py`, `public/images/covers/`). `src/lib/homeContent.js` builds the cards on the server so `libyaBlog.js`/`libyaGuides.js` no longer ship in the home JS. Branch `claude/home-ux-slow-network`. Next steps (BusinessDataProvider on every page, sw.js page caching, install banner timing) listed in the release note; sw.js and the install banner belong to the PWA work.
- **2026-12-15 (W2 Merchant & Admin Mobile PWA) · Antigravity (`5694cc32`):**
  - Built Admin PWA installability (`public/admin.webmanifest`, 5 distinct dark-slate/emerald `ADMIN` PNG icons in `public/icons/admin-*.png`, `AdminLayout` metadata + `AdminShell` mounting `ServiceWorkerRegister`, `InstallPrompt`, and `AdminBottomNav`, plus `InstallAppButton` in `AdminTopNav`). Enabled `/sw.js` registration on `admin.*` in `ServiceWorkerRegister.jsx` while keeping push subscription sync restricted to `public`/`merchant`.
  - Built mobile bottom tab bars (`AdminBottomNav.jsx`, `MerchantBottomNav.jsx`) with categorized "All Admin Views" / "Merchant Tools" bottom sheets, live operational counts, mobile Store Switcher and live `useNotifications` Bell in `merchant/TopNav.jsx`, and mobile-friendly layouts across `/admin`, `/admin/requests`, `/admin/businesses`, `/admin/users`, `/admin/financials`, and `/admin/settings`.
  - Added unit tests (`AdminBottomNav.test.jsx`, `MerchantBottomNav.test.jsx`) and extended `tests/e2e/pwa.spec.js` for `/admin.webmanifest`. Release note at `docs/releases/2026-12-15-merchant-admin-mobile-pwa.md`. PR #58 into `Staging`.

- **2026-12-15 (G2 terms and naming) · Claude (business logic assessment thread):**
  - Second "now" item from the business logic proposal assessment (G1 is the Gader ledger on its own branch).
  - Terms page gains section 12 "Gader and Coupons" / "القَدْر والكوبونات": 7 clauses, Arabic prevails, Gader non-cash and non-transferable, coupons are merchants' offers, 24 months inactivity. Version 1.3, effective 15 Dec 2026.
  - Wallet is now "My coupons" / "كوبوناتي" in every UI string, the tab bar and the PWA manifest. Route `/wallet` and component names unchanged; merchant billing and crypto wallet labels untouched.
  - Fixed the remaining "نقاط" / "points" strings for Gader. Added `src/lib/glossaryGuard.test.js` so they don't come back.
  - Vitest 72 files / 371 tests pass.

- **2026-12-15 (G1 Gader ledger) · Claude (business logic assessment thread):**
  - Owner settled D-18 and chose to build the "now" items from the business logic proposal assessment: G1 (this) and G2 (terms + naming, separate branch).
  - Added `20261219000100_g1_gader_ledger.sql` (+ rollback, `g1_gader_ledger.test.sql` 23 checks, post-deploy checks) and the "Gader earning" panel on `/admin/vote-audit` (`GaderEarningControls`, Vitest).
  - One trigger on `profiles` records every Gader change and reads the reason from the calling function, so the ten existing writers are unchanged. Caps and the stop switch never raise.
  - Replayed all migrations + every SQL test locally (all pass). Not applied to Staging or Production: waits for the owner's yes.

- **2026-12-15 (BottomTabBar Wallet badge cleanup) · Antigravity (`5694cc32`):**
  - Removed the floating Gader balance badge from the mobile `BottomTabBar` Wallet icon (`src/components/Navigation/BottomTabBar.jsx`) on owner feedback: multi-digit Gader balances wrapped vertically over the 24px icon and looked like unread counts; Gader balance remains inside `/wallet` and `/profile`. Branch `fix/bottom-tabbar-wallet-badge`.

- **2026-12-14 (W1 follow-up: Install the app button) · Claude (Tagdeer channel thread, PWA task):**
  - Owner chose "Install button first". Branch `claude/w1-install-button`, PR into `Staging` (not merged, not released).
  - The browser's install prompt is now captured once in `src/lib/installPrompt.js` and shared by the W1 banner and the new `InstallAppButton` (public header, desktop and phone; merchant top bar). iPhone/iPad get `IosInstallGuide`, a 3-step Share → Add to Home Screen sheet; the banner's iOS card gained "Show me how". Hidden in standalone mode and after install.
  - Checked: push keys were already set on both environments, and a production push reached a real iPhone at 21:02 UTC. `merchant.tagdeer.app/merchant.webmanifest` serves the manifest (no longer the login page), so no fix was needed.
  - New strings in `translations.js` (`pwa_install_short`, `pwa_ios_guide_how`, `pwa_ios_step_*`, `pwa_ios_guide_note`, `pwa_ios_guide_close`).

- **2026-12-15 (W1b Push UX, Gader Milestone & Admin Broadcasts) · Antigravity (`5694cc32`):**
  - Built W1b on `feat/w1b-push-ux-gader-admin` (PR #49 into `Staging`, riding with PR #47 `PushToggle` PostgREST `.catch()` fix and PR #48 U1 wording fix).
  - Fixed RTL `<Switch />` thumb overflow (`dir="ltr"` + `h-6 w-11` / `size-5` emerald pill), added live unread-badge Notification Bell in desktop/mobile `Navigation` and "View Notifications" button on `/profile`, and polished `/notifications` (cold-launch back fallback, `system_announcement` + `coupon_expiring` icons, RTL unread dot, `clearAppBadge()`).
  - Added migration `20261218000100_w1b_push_gader_and_admin_broadcasts.sql` (+ rollback + `supabase/tests/w1b_push_gader_and_broadcasts.test.sql` + `postdeploy_check.sql` checks): configurable `+25 Gader` (`platform_config.push_optin_gader_bonus`) awarded once per account across multiple phones and automatically clawed back when all subscriptions are removed/expired or `push_preferences.enabled = false`, plus `public.admin_broadcasts` audit table (`service_role` only).
  - Built Admin Broadcast & User Classification panel at `/admin/notifications` with `/api/admin/notifications{,/preview,/send}` (`super_admin` / `admin` only) supporting classification by role, push-only, installed app, city, gender, age, Gader tier/range, phone verification, merchant category/region/plan, or single user test mode. Updated `push-dispatch/routing.ts` and `pushRouting.js` for safe relative `metadata.url` and `metadata.target_app`.
  - On owner's go-ahead: rehearsed (rolled back) then applied `20261218000100` to both Staging (`37/37 OK`, 0 advisor ERRORs) and Production (`37/37 OK`, 1 existing subscribed profile backfilled with +25 Gader, 0 advisor ERRORs), redeployed `push-dispatch` v2 (`--no-verify-jwt`) on both, and promoted `Staging` → `main`. Release note at `docs/releases/2026-12-15-push-gader-and-admin-broadcasts.md`.

- **2026-12-14 (U1 wording fix) · Claude:** home hero chip `hero_tag_earn` now reads "اكسب قَدْرك 🎁" / "Earn Gader 🎁" instead of "points" (glossary rule). Branch `claude/ux-gader-wording`. Other "نقاط" strings remain (profile, merchant QR kit, PlatformHelp, translations `gader_points`, `vote_mock_toast`, `anon_limit_desc`, `faq_a5`, seo.js); not changed here.
- **2026-12-14 (W1 live on Staging & Production) · Antigravity (`5694cc32`):**
  - On owner's go-ahead: merged W1 PR #42 into `Staging`, generated separate Staging & Production VAPID key pairs and `PUSH_DISPATCH_SECRET`s, configured `NEXT_PUBLIC_VAPID_PUBLIC_KEY` in Vercel Preview & Production, rehearsed (rolled back) then applied `20261216000100_w1_web_push.sql` + Vault secrets (`project_url`, `push_dispatch_secret`) + `pg_net` on both Staging (`ipjvgbxkouadovjqwncx`) and Production (`fhxbildxtfmbcwggvxtk`), and deployed `push-dispatch` (`--no-verify-jwt`) to both.
  - Verified Staging (`35/35 OK`, 0 advisor ERRORs, `push-dispatch` `401`/`404`, live manifests & `/sw.js`) and Production (`3/3` W1 checks OK, 0 advisor ERRORs, `push-dispatch` `401`/`404`).
  - Released `Staging` → `main` via PR #41 (`8c5a70b`, includes W1 + U1 + PR #45 tab-bar banner lift) with all CI green. Still open: live device push smoke test on owner's phone (Chrome/Android + iPhone Home Screen) to confirm `@negrel/webpush` real delivery end-to-end.

- **2026-12-14 (U1 UX quick wins) · Claude (Tagdeer channel thread):**
  - Owner chose "quick wins first" from the UI/UX redesign proposal.
  - Mobile bottom tab bar, first-rating prompts instead of zero scores, `<html dir>` follows the language, Arabic merchant sign-in, focus outlines, reduced motion, 12px text floor, labelled icon buttons, accessible toasts. Details in `docs/releases/2026-12-14-ux-quick-wins.md`.
  - New strings live in `src/i18n/uxStrings.js` (not `translations.js`, which W1 edits). Move them after W1 merges.
  - Merged into Staging as PR #43 (after merging W1 in). The W1 install banner now sits above the tab bar on phones (`data-install-prompt` + `globals.css`), on owner's ask. Other deferred items are listed in the release note.

- **2026-12-14 (W1 PWA & Web Push) · Antigravity (`5694cc32`):**
  - Reviewed and implemented Steps 1–7 of the W1 installable PWA + Web Push plan on `feat/w1-pwa-web-push` (PR #42 into `Staging`).
  - Manifests & icons: updated `public/site.webmanifest`, added `public/merchant.webmanifest`, generated 14 PNG assets in `public/icons/` (separate `any` and `maskable` icons for public and distinct BIZ-badged merchant app, monochrome `badge-96.png`, and narrow/wide screenshots; kept root SEO/favicon icons intact). Refactored `(consumer)/layout.jsx` and `merchant/layout.jsx` to Server Components exporting `metadata.manifest` + `appleWebApp`; set `manifest: null` on `admin/layout.jsx`.
  - Middleware & headers: excluded `/sw.js`, `/offline.html`, `/*.webmanifest`, `/icons/*`, `/apple-touch-icon.png`, and root `.png/.svg/.ico` in `src/middleware.js` (`matcher` + early guard); added manifest and `/sw.js` headers (strict `default-src 'self'` CSP, `no-store`) in `next.config.js`.
  - Service worker & offline: added `public/sw.js`, `public/offline.html`, `/api/push/resubscribe` route, `ServiceWorkerRegister`, and `setAppBadge` sync in `useNotifications.js`.
  - Database & Edge Function: added `supabase/migrations/20261216000100_w1_web_push.sql`, rollback script, `supabase/tests/w1_web_push.test.sql`, updated `postdeploy_check.sql`, and built `supabase/functions/push-dispatch/` (`@negrel/webpush@0.5.0` with raw base64url → P-256 JWK conversion, 404/410 + 5-failure cleanup). Confirmed `vote_milestone` is sent to `businesses.claimed_by` in SQL, so routed it to **Merchant → `/dashboard`**.
  - UI & opt-in: added `InstallPrompt`, `PushToggle` (Profile & Merchant Settings, with per-type mutes), `FirstCouponPushCard` (`CouponAwardModal` & `WalletTab`), sign-out subscription cleanup in `AuthProvider`, and bilingual `src/i18n/translations.js` keys.
  - Verification: Vitest 64/64 files (326/326 tests), `next build` green, Playwright `tests/e2e/pwa.spec.js` 3/3 passed, GitHub Actions CI green (including `replay.sh` + `w1_web_push.test.sql`). Release note at `docs/releases/2026-12-14-pwa-web-push.md`.

- **2026-12-14 (P4) · Claude (Tagdeer channel thread):**
  - Owner asked to start P4. Built on `claude/p4-loyalty-mechanics`, PR #44 into Staging.
  - Owner approved release: migration rehearsed (rolled back) then applied on staging and production, fingerprints matched the local replay; then released Staging → main.
  - Migration `20261217000100_loyalty_p4_mechanics.sql`: five mechanics, `stamp_cards`/`stamp_ledger`, `apply_walk_in_offer`, `get_my_stamp_cards`, `expire_stamp_cards` (pg_cron hourly). Rollback in `supabase/rollback/`.
  - UI: program type step on the coupons page (`ProgramMechanicPicker`), scanner stamps + counter offers + basket check, basket check on verify and `/redeem/[serial]`, stamp cards in the wallet (`StampCardsSection`). Shared rules in `src/lib/loyaltyMechanics.js`.
  - Product defaults chosen are listed in the release note; the owner may change any of them.
  - Gotchas: `redeem_coupon` now has one 3-arg signature (`p_basket_confirmed` default false); `enforce_subscription_campaign_limits` has 5 args (old 4-arg named calls still work). Stamps use the Africa/Tripoli day. A second scan in the same transaction hits the `business_interactions` unique key, so tests insert the second visit directly.
  - `src/i18n/translations.js` not touched (W1); new strings are inline.

- **2026-12-14 (GA4 live) · Claude (Tagdeer channel):**
  - Owner created the GA4 property under his own Google account: measurement ID `G-Y9TXLXJ237`, time zone Libya, currency USD (GA4 offers no LYD).
  - `NEXT_PUBLIC_GA_MEASUREMENT_ID` set in Vercel (Production and Preview; previews are not tracked by the code).
  - GA4 linked to the Search Console domain property `tagdeer.app`.
  - Released `Staging` → `main` as PR #39 on the owner's go-ahead; Vercel production ready; GA4 showed its first active user within minutes.
  - Still open: mark `tagdeer_given`, `coupon_received` and `login` as key events in GA4 once each has been received (GA4 only lets you star an event it has seen).

- **2026-12-13 (GA4) · Claude Code (`01RF1Wwqq5mhTPN1WsxoUvaz`):**
  - Owner asked for GA4 tracking and whether a PWA with push notifications is possible.
  - A1:
    - GA4 site-wide via `GoogleAnalytics` in the root layout, gated by `NEXT_PUBLIC_GA_MEASUREMENT_ID`;
    - public site only (no staging, previews or portals);
    - events through `trackEvent` in `src/lib/analytics.js`, which drops personal parameters and sends only to Tagdeer's property;
    - CSP widened for GA4 hits; privacy policy section 9 (v1.3).
  - Use `trackEvent` for any new event; never send ids, names, phones or Tagdeer text.
  - Browser check: the tag loads on a public host and not on `admin.*`. CSP `upgrade-insecure-requests` blocks a plain-http local test (use `bypassCSP`).
  - W1 (PWA + Web Push) added to the roadmap as a proposal.

- **2026-12-13 (P3b) · Claude Code (`01RF1Wwqq5mhTPN1WsxoUvaz`):**
  - Owner answered Q-05 (D-17) and said to proceed.
  - P3b (`20261215000200`):
    - `run_vote_audit` auto-confirms open cases that meet the D-03 rule; it never auto-confirms staff accounts.
    - Confirming (by hand or automatically) also takes back Gader earned from Tagdeer, votes on them and pool redemptions; the balance is floored at 0, and Reverse gives back exactly what was taken.
    - Switch: `platform_config.vote_audit_auto_confirm` (default on), toggled on `/admin/vote-audit`, which also shows an "Automatic" badge.
  - Shared logic lives in `_confirm_vote_fraud`; earned Gader in `_vote_fraud_gader_earned`. There is no Gader ledger: the amount taken is in `vote_audit_actions.details.gader_taken`.
  - Test gotcha: a support_agent can't be demoted by a profile update (a trigger blocks it); use a separate account.
  - `vote_audit.test.sql` turns auto-confirm off so the manual flow stays deterministic.
  - PR #35 merged into `Staging`. Applied `20261215000200` to **staging** (33/33 checks; smoke test, rolled back: auto-confirm took 70 Gader and banned the account, reverse restored Gader, status and weights exactly) and **production** after a rolled-back rehearsal (0 cases there; advisor no errors).

- **2026-12-13 (SEO) · Claude Code (`01RF1Wwqq5mhTPN1WsxoUvaz`):**
  - Owner asked for SEO before the P3a production release.
  - Found:
    - a site-wide canonical pointing every page without metadata at the home page;
    - a client-only home page;
    - empty City × Category hubs in the sitemap;
    - no noindex on the portals in production.
  - Fixed all four (S1). Production has 185 businesses, all with published storefronts.
  - Hub counts live in `src/lib/seoHubs.js`; use it for any new listing page.
  - The home page is now a server `page.jsx` wrapping `HomeClient.jsx`.
  - PR #31 merged into `Staging`.
  - Released `Staging` → `main` as PR #33 (Vercel production green). The DB-tests job hit the runner's port 55432 problem once; a re-run passed.
  - Owner said "proceed": applied P3a (`20261215000100`) to **production** after a rolled-back rehearsal; 31/31 checks; no production Tagdeer yet, so no score changed; advisor shows no errors.

- **2026-12-13 (late night) · Claude Code (`01RF1Wwqq5mhTPN1WsxoUvaz`):**
  - Released P2 (PR #28 → `main`, Vercel production green).
  - P3a vote audit (`20261215000100`):
    - five signals, a nightly audit (pg_cron 01:41), cases and an append-only action log;
    - `/admin/vote-audit` with confirm / dismiss / reverse;
    - suspended accounts can't vote.
  - Gader Index fix: one score trigger (`refresh_business_gader_index`); weights and flags now count; the 1.2× redeemed bonus is gone.
  - Staging rehearsal (rolled back): 7 of 13 businesses change score, mostly stale rows; 0 cases on staging data.
  - PR #29 merged into `Staging`.
  - Applied `20261215000100` to **staging**: 31/31 checks; audit run gave 0 cases; confirm → reverse smoke test (rolled back) restored weights, score and status exactly.
  - Production apply and the `Staging` → `main` release wait for the owner's go-ahead.
  - Flaky test: `LoginModal.test.jsx` (Email OTP consent) failed once in CI and passed on re-run.
  - Raised Q-05 (Gader clawback).

- **2026-12-13 (night) · Claude Code (`01RF1Wwqq5mhTPN1WsxoUvaz`):**
  - Released PR #25 → `main` as PR #26 (Vercel production green).
  - P2 rest: merchant coupons page split into **Grow** (pool) and **Counter & disputes** (walk-in + apology) tabs; each tab lists, creates and edits only its own channels; cards show uses from `redemption_events`. New `src/lib/campaignChannels.js`, `CampaignChannelTabs`. No DB change.
  - Stamp cards moved from P2 to P4: there is no stamp mechanic yet (`mechanic` only allows `coupon`).

- **2026-12-13 (evening) · Claude Code (`01RF1Wwqq5mhTPN1WsxoUvaz`):**
  - Owner answered Q-01..Q-03 (D-14..D-16).
  - `20261214000200_align_new_user_trigger`: adds the sign-up trigger where missing and repairs accounts without a profile. Applied to staging (9 accounts repaired) and production (no-op, version recorded). Test: `supabase/tests/new_user_trigger.test.sql`.
  - Local harness: `drift_fixups.sql` adds `auth.users.phone` (the bare image lacks it); P0/P1 fixtures now delete the trigger-made profiles before inserting their own.
  - `AGENTS.md`: retired the `refactor-nextjs-phase2` rule; noted the Next.js migration is complete.
  - Netlify can't be disconnected from an agent session (no access); left to the owner.

- **2026-12-13 (later) · Claude Code (`01RF1Wwqq5mhTPN1WsxoUvaz`):**
  - Owner approved P1 (D-13). Applied `20261214000100` to **staging** and **production** (one transaction each, version recorded).
  - Both: post-deploy 26/26 OK; smoke test (rolled back) imported codes → de-duplicated inventory → FIFO issue → redeem → one pool event (15 Gader, attested) and code struck.
  - Production had no imported codes and no redeemed coupons, so nothing was backfilled there; staging backfilled 1 redemption event.
  - Security advisor: no ERRORs; nothing new from P1.
  - CI note: a `Database migrations & SQL tests` job once failed with "port 55432 already in use" on the runner; a re-run is the fix, not a code change.

- **2026-12-14 · Claude Code (`01RF1Wwqq5mhTPN1WsxoUvaz`):**
  - Built P1 (`20261214000100`) with 35 SQL tests and a rollback script; rehearsed on staging and production (rolled back).
  - Found and fixed: imported till codes readable by the public; a suspended or downgraded merchant's big campaign made customers' votes fail.
  - Learned:
    - Every coupon is issued by `_issue_coupon_from_campaign` (pool via `submit_vote`) and redeemed by `redeem_coupon`; build on those two points.
    - Subscription expiry pauses campaigns, but suspension doesn't.

- **2026-12-13 · Claude Code (`01RF1Wwqq5mhTPN1WsxoUvaz`):**
  - Applied P0 + baseline + advisor fixes + cron schedule to **production** in one transaction (22/22 checks, 14-step smoke test rolled back).
  - Deployed the production edge functions.
  - Merged PR #21 (→ `Staging`) and PR #22 (→ `main`); Vercel production is green.
  - Created this board and the collaboration protocol. Started P1.
- **2026-12-12 · Claude Code (`01RF1Wwqq5mhTPN1WsxoUvaz`):**
  - Built the loyalty design.
  - Shipped P0 (PR #20), C1 and C2.
  - Applied P0 to staging.

## 8. Where things are

| What | Where |
| --- | --- |
| Agent rules and glossary | `AGENTS.md` |
| Loyalty handoff, runbooks, troubleshooting | `docs/handoff/loyalty-next-steps.md` |
| Release notes | `docs/releases/` |
| Migrations / rollbacks | `supabase/migrations/`, `supabase/rollback/` |
| SQL tests, replay, post-deploy checks | `supabase/tests/` (README there) |
| Edge functions | `supabase/functions/` |
| E2E | `tests/e2e/` · CI in `.github/workflows/test.yml` |
| Older planning docs (historical, may be stale) | root `*.md`: `tagdeer_execution_plan.md`, `PLATFORM_AUDIT.md`, `PHASE_2/3_INSTRUCTIONS.md`, … |
