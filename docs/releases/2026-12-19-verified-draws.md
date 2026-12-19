# D1 + D2: Verified Draws (`Çekiliş` / السحب الموثّق)

Date: 2026-12-19 · Branch `feat/verified-draws` · Migration `20270115000100_verified_draws.sql` · Decision `D-25`

## Why

Tagdeer and merchants needed a trustworthy, culturally resonant giveaway engine that grows verified members and store foot traffic without violating the Fair Judge rule (`D-02`) or turning Gader into a paid/transferable currency (`D-10`, `D-18`).

## What changes

### Unified Engine (two scopes)
- **Tagdeer Platform Draws (`scope = 'platform'`):** Launched by admins in `/admin/draws` to drive bulk verified-member sign-ups. Entry modes: `free_opt_in` (1-tap free entry) or `community_votes` (automatic daily entry from honest unflagged Tagdeer on any business). Surfaced on Home (`HomePlatformDrawBanner`), `/draws`, and `/draws/[id]`.
- **Merchant Draws (`scope = 'business'`):** Launched by claimed **Pro (1 active)** and **Business/Enterprise (3 active)** merchants in `/merchant/draws` (Free = 0, upgrade prompt shown). Entry modes: `follow_opt_in` (auto-follows the business) or `walk_in_scan` (counter Gader Pass scan via `ScannerModal` — 1 ticket per Libya visit day). **Never tied to voting on that business** (strictly enforced by SQL CHECK constraint + RPCs, preserving `D-02`).

### Guardrails & Configurable Chances
- **100% free & non-cash (`D-10`, `D-18`):** zero paid tickets, zero Gader deducted, non-cash prizes (products/services/vouchers).
- **Configurable chances:** `equal` (`1×` everyone) or `tier_weighted` (custom `1×`–`10×` multipliers for Bronze/Silver/Gold/VIP, default `1/2/3/5`) plus optional `min_tier` (`ALL`, `SILVER_ONLY`, `GOLD_ONLY`, `VIP_ONLY`).
- **Security:** All writes run through `SECURITY DEFINER` RPCs with strict RLS on `draws`, `draw_entries`, and `draw_winners`. Only WhatsApp-verified, active (non-suspended) accounts may participate or win. Business owners cannot join their own draw.

### Automatic System Pull, Notifications & Live Display
- **`process_ended_draws()` (`pg_cron`, every 10 minutes `*/10 * * * *`, `service_role` only):** executes ended active draws using deterministic weighted sampling without replacement (A-Res: `-ln(u) / total_weight`) with a cryptographic `draw_seed` and public SHA-256 `audit_hash`, records masked winners, expires unclaimed prizes past `claim_deadline_days`, and notifies winners (`draw_won`) and business hosts (`draw_completed`).
- **Counter claim verification & audited redraws:** `verify_draw_winner_claim` verifies winner `WIN-XXXXXX` codes at the till or admin portal; `redraw_expired_winner` draws a replacement verified winner for expired unclaimed prizes.
- **Live Display & Proof:** `/draws/[id]?live=1` and `/merchant/draws/[id]/live` provide a full-screen counter/TV/livestream display with scannable QR code, live countdown/participant counts, confetti winner reveal, and public SHA-256 fairness proof.
- **Push routing:** Added `draw_won`, `draw_open`, and `draw_completed` to `src/lib/pushRouting.js` and `supabase/functions/push-dispatch/routing.ts`.

## Deploy note

- Apply `supabase/migrations/20270115000100_verified_draws.sql` and record `20270115000100` in `supabase_migrations.schema_migrations`.
- Redeploy the `push-dispatch` Edge Function so the updated routing table is active for `draw_won`, `draw_open`, and `draw_completed` (until then, `metadata.url` routes users cleanly to `/draws/[id]` or `/merchant/draws/[id]/live`).

## Verification

- SQL integration test: `supabase/tests/verified_draws.test.sql` (run by CI `replay.sh`).
- Rollback script: `supabase/rollback/20270115000100_verified_draws_rollback.sql`.
- Unit & component tests: `verifiedDraws.test.js`, `DrawCard.test.jsx`, `merchant/draws/page.test.jsx`, `pushRouting.test.js`, `glossaryGuard.test.js`, `AdminBottomNav.test.jsx`, `MerchantBottomNav.test.jsx`, `ScannerModal.test.jsx`.
