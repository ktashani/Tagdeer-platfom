# Installable PWA & Web Push Notifications (W1)

Turns the public site (`tagdeer.app`) and the merchant portal (`merchant.tagdeer.app`) into installable web apps with free, self-hosted Web Push notifications triggered directly from `public.notifications`. Admin PWA remains out of scope until admin notifications exist.

Dormant until VAPID keys and the `push_dispatch_secret` Vault secret are configured — existing notifications and flows keep working with zero disruption.

## What it does

- **Per-subdomain manifests & icons (`public/site.webmanifest`, `public/merchant.webmanifest`, `public/icons/*`):**
  - Public app (`id: "/"`, `start_url: "/?source=pwa"`): Arabic RTL metadata, shortcuts to Wallet & Discover, separate `any` and `maskable` icons, narrow + wide install screenshots.
  - Merchant app (`id: "/merchant"`, `start_url: "/dashboard?source=pwa"`): distinct **BIZ** badge icons, shortcuts to Dashboard / Coupons / Inbox, narrow + wide screenshots, `appleWebApp` title `"تقدير للأعمال"`.
  - Monochrome `public/icons/badge-96.png` for Android notification status bars.
  - Consumer and merchant `layout.jsx` refactored to Server Components exporting `metadata.manifest` and `metadata.appleWebApp`; admin `layout.jsx` explicitly disables manifest inheritance.
- **Middleware static asset fix (`src/middleware.js`):**
  - Excludes `/sw.js`, `/offline.html`, `/*.webmanifest`, `/icons/*`, `/apple-touch-icon.png`, and root `.png`/`.svg`/`.ico` files from subdomain rewrites, auth redirects, and Staging Basic Auth so manifests and icons load cleanly on `merchant.*`, `admin.*`, and `staging.*`.
- **Shared service worker & offline page (`public/sw.js`, `public/offline.html`, `ServiceWorkerRegister`):**
  - Network-only for page navigations with cached `offline.html` fallback; never intercepts `/api/*`, Supabase, payment, analytics, or `/_next/static/*`.
  - Renders RTL Arabic push notifications with deterministic replacement `tag`s, focuses/opens same-origin target URLs on tap, syncs app icon badge counts (`setAppBadge`), and handles `pushsubscriptionchange` via `/api/push/resubscribe` and open client tabs.
  - Strict headers in `next.config.js` (`Content-Type: application/manifest+json` for manifests; `no-cache, no-store, must-revalidate` + `default-src 'self'` CSP for `/sw.js`).
- **Database schema & dispatch trigger (`supabase/migrations/20261216000100_w1_web_push.sql`):**
  - `public.push_subscriptions` and `public.push_preferences` with strict own-row RLS (`anon` revoked; `app = 'admin'` blocked).
  - `public.save_push_subscription(...)` `SECURITY DEFINER` RPC reassigns a shared phone's endpoint safely when another account logs in.
  - `public.notifications.pushed_at` column + `AFTER INSERT` trigger `notifications_push` calling `net.http_post` to `/functions/v1/push-dispatch` using Vault secrets (`project_url`, `push_dispatch_secret`). No-ops cleanly if Vault secrets or `pg_net` are not configured, and never fails notification inserts.
- **Supabase Edge Function (`supabase/functions/push-dispatch/`):**
  - Verifies bearer `PUSH_DISPATCH_SECRET`, atomically claims `pushed_at`, checks `push_preferences` (master switch + `muted_types`), resolves target app/URL/TTL/tag, encrypts and sends via `@negrel/webpush@0.5.0` (accepts raw base64url keys from `npx web-push generate-vapid-keys` or JWK JSON).
  - Deletes `404`/`410` gone subscriptions immediately; deletes after 5 consecutive failures.
  - **Verified notification routing:** `vote_milestone` is sent to `businesses.claimed_by` (merchant) in SQL, so it routes to **Merchant → `/dashboard`**. `coupon_redeemed` uses a 1-hour TTL (`/coupons`); all other types use 24-hour TTL.
- **Opt-in UX (`InstallPrompt`, `PushToggle`, `FirstCouponPushCard`):**
  - `InstallPrompt`: hidden in standalone mode; appears on 2nd visit or after a meaningful action; 30-day dismiss; native Install button on Chromium and Safari Share → Add to Home Screen guide on iOS.
  - `PushToggle`: placed in Customer Profile (`/profile`) and Merchant Settings (`/merchant/settings` → Account Details); handles `off`, `on` (with per-category mutes), `blocked` (browser/iOS settings steps), `needs_install` (iPhone Safari guide), and `unsupported`.
  - `FirstCouponPushCard`: one-time reminder prompt in `CouponAwardModal` and `/wallet`.
  - Sign-out (`AuthProvider.logout`) deletes the current device's `push_subscriptions` row before calling `supabase.auth.signOut()`.

## Owner steps (Staging first, then Production)

> Never reuse VAPID keys between Staging and Production, and never rotate keys once live (rotating invalidates every subscribed phone).

### 1. Generate keys (once per environment)

```bash
npx web-push generate-vapid-keys   # run twice: once for Staging, once for Production
openssl rand -base64 32            # run twice: PUSH_DISPATCH_SECRET for Staging & Production
```

### 2. Configure Vercel environment variables

- Preview target: `NEXT_PUBLIC_VAPID_PUBLIC_KEY` = Staging public key
- Production target: `NEXT_PUBLIC_VAPID_PUBLIC_KEY` = Production public key
- *(Optional, Staging QA only)* Add a Deployment Protection exception for `staging.tagdeer.app`, `merchant.staging.tagdeer.app`, and `admin.staging.tagdeer.app` while testing iOS Home Screen installs (`STAGING_ACCESS_PASSWORD` still gates public access).

### 3. Apply database migration & Vault secrets (per Supabase project)

1. Rehearse inside a rolled-back transaction first, then apply `supabase/migrations/20261216000100_w1_web_push.sql` as one transaction and record version `20261216000100` in `supabase_migrations.schema_migrations`.
2. Ensure `pg_net` is enabled (Dashboard → Database → Extensions → `pg_net`).
3. Store Vault secrets in SQL Editor (never commit values):
   ```sql
   SELECT vault.create_secret('https://<project-ref>.supabase.co', 'project_url');
   SELECT vault.create_secret('<env-push-dispatch-secret>', 'push_dispatch_secret');
   ```
4. Run `supabase/tests/staging/postdeploy_check.sql` and confirm all W1 checks are `OK` and `W1 push dispatch readiness` reports `READY`.

### 4. Set Edge Function secrets & deploy `push-dispatch`

```bash
supabase secrets set --project-ref <project-ref> \
  VAPID_PUBLIC_KEY="<env-public-key>" \
  VAPID_PRIVATE_KEY="<env-private-key>" \
  VAPID_SUBJECT="mailto:support@tagdeer.app" \
  PUSH_DISPATCH_SECRET="<env-push-dispatch-secret>"

supabase functions deploy push-dispatch --project-ref <project-ref> --no-verify-jwt
```

## Rollback

- **Instant kill switch (zero schema change):** delete `push_dispatch_secret` from Vault (`DELETE FROM vault.secrets WHERE name = 'push_dispatch_secret';`). The trigger immediately stops dispatching push notifications while in-app notifications continue normally.
- **Full DB rollback:** run `supabase/rollback/20261216000100_w1_web_push_rollback.sql`.
