# Push UX Fixes, Opt-In Gader Milestone & Admin Targeted Broadcasts (W1b)

Follow-up release to W1 (Installable PWA & Web Push) addressing mobile RTL switch visuals, direct navigation to `/notifications`, a one-time Gader milestone with automatic clawback for enabling device push notifications, and an Admin Broadcast & User Classification panel for dispatching targeted push and in-app notifications.

## What it does

- **RTL-safe `<Switch />` styling (`src/components/ui/switch.tsx`):**
  - Enforces `dir="ltr"` on `SwitchPrimitive.Root` so the thumb never overflows the right edge of the pill track inside Arabic RTL containers.
  - Upgraded to touch-friendly `h-6 w-11` pill geometry, crisp white `size-5` thumb with shadow, emerald active state (`bg-emerald-600`), and slate inactive track (`bg-slate-300`).
- **Direct access to `/notifications` (`Navigation.jsx`, `profile/page.jsx`, `notifications/page.jsx`):**
  - Added a live unread-badge Notification Bell link in the desktop top bar, mobile top bar (`44x44` tap target), and mobile drawer menu for signed-in users.
  - Added a "View Notifications / عرض الإشعارات" button inside the Device Notifications card on `/profile` (with anchor `#device-notifications`).
  - Improved `/notifications`: safe back button fallback to `/profile` on PWA cold launches, added icons/styles for `system_announcement` and `coupon_expiring`, RTL-aware unread indicator (`end-4`), direct gear link to `/profile#device-notifications`, and `navigator.clearAppBadge()` on mark-all-read.
- **Push Notification Opt-In Gader Milestone with Clawback (`supabase/migrations/20261218000100_w1b_push_gader_and_admin_broadcasts.sql`):**
  - Awards `+25 Gader` (configurable via `platform_config.push_optin_gader_bonus`) **once per account** when the user has at least one active push subscription (`public` or `merchant`) and `push_preferences.enabled` is not `false`.
  - **Anti-farming & multi-phone safe:** Enabling push on a 2nd or 3rd phone grants **0 extra Gader**. Removing 1 of 2 phones keeps the `+25 Gader` as long as another active subscription remains.
  - **Automatic clawback:** Turning off notifications on the last device, setting `push_preferences.enabled = false`, handing off a shared phone to another account, or having the last subscription deleted by `push-dispatch` (on HTTP `404`/`410` or 5 failures) automatically deducts the exact awarded amount (`profiles.push_gader_awarded_amount`) floored at `0`, and recalculates `vip_tier`.
  - `protect_profile_sensitive_columns()` blocks direct client edits to `push_gader_awarded_amount`; `_reconcile_push_gader`, `_sync_push_sub_gader`, and `_sync_push_pref_gader` are `SECURITY DEFINER` with `search_path = public` and revoked from `PUBLIC, anon, authenticated`.
  - One-time backfill in the migration awards existing active push subscribers immediately on apply.
  - UI surfaces the `+25 Gader` milestone in `MilestoneChecklist.jsx` and `PushToggle.jsx`, refreshing profile `gader` and `vipTier` immediately after toggling.
- **Admin Broadcast & User Classification Panel (`/admin/notifications`):**
  - Restricted to `super_admin` and `admin` roles in both `AdminGuard` and `/api/admin/notifications/*` (`verifyAdmin()`).
  - Classifies users by **role** (`all` / `consumers` / `merchants`), **push-subscribed only vs. all matching**, **installed PWA app** (`any` / `public` / `merchant`), **city**, **gender**, **age range**, **Gader tier**, **min/max Gader**, **phone verification**, **merchant business category / region / subscription plan**, or **single user search (for test pushes)**.
  - Excludes `Banned` and `Restricted` accounts and respects `push_preferences` (`enabled = false` or muted `system_announcement`).
  - Live audience reach preview (`/api/admin/notifications/preview`) showing matched users and active push devices split by Public vs. Merchant app.
  - Two-step confirmation before dispatch (`/api/admin/notifications/send`), optional internal deep-link path (`metadata.url`, validated relative-only) and optional single-app routing (`metadata.target_app`), chunked inserts into `public.notifications`, and campaign audit logging in `public.admin_broadcasts` (RLS enabled, `service_role` only).
  - Updated `supabase/functions/push-dispatch/routing.ts` and `src/lib/pushRouting.js` so `system_announcement` honors safe relative `metadata.url` and `metadata.target_app`.

## Owner deploy steps (Staging first, then Production)

1. **Apply DB migration:** Rehearse inside a rolled-back transaction first, then apply `supabase/migrations/20261218000100_w1b_push_gader_and_admin_broadcasts.sql` in one transaction and record version `20261218000100` in `supabase_migrations.schema_migrations`.
2. **Verify post-deploy checks:** Run `supabase/tests/staging/postdeploy_check.sql` and confirm all W1b checks are `OK`.
3. **Redeploy `push-dispatch` Edge Function** (so custom deep-link URLs and single-app targeting in `routing.ts` take effect):
   ```bash
   supabase functions deploy push-dispatch --project-ref <project-ref> --no-verify-jwt
   ```

## Rollback

- Run `supabase/rollback/20261218000100_w1b_push_gader_and_admin_broadcasts_rollback.sql` to drop triggers, functions, `admin_broadcasts`, `push_gader_awarded_amount`, and restore the previous `protect_profile_sensitive_columns()`.
