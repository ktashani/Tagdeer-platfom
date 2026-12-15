# Merchant & Admin Mobile PWA Experience (W2)

Brings full installable PWA support to the Admin portal (`admin.tagdeer.app`) and upgrades both the Admin and Merchant portals (`merchant.tagdeer.app`) with native-feeling mobile bottom navigation, quick view switching, mobile store switching, and responsive review/management/configuration screens.

## What it does

### 1. Admin Portal PWA (`admin.tagdeer.app`)
- **Manifest & distinct icons (`public/admin.webmanifest`, `public/icons/admin-*.png`):**
  - Separate dark-slate/emerald `ADMIN`-badged `any`, `maskable`, and `apple-touch-icon` icons so Consumer (**تقدير**), Merchant (**تقدير للأعمال / BIZ**), and Admin (**Tagdeer Admin / ADMIN**) are visually distinct on the Home Screen.
  - Home Screen shortcuts directly to Pulse (`/`), Requests (`/requests`), Disputes (`/disputes`), and Broadcasts (`/notifications`).
- **Service Worker & Install UI (`AdminLayout`, `AdminShell`, `ServiceWorkerRegister`, `InstallAppButton`, `InstallPrompt`):**
  - Registers `/sw.js` on `admin.tagdeer.app` for installability and offline fallback (while keeping `push_subscriptions` strictly scoped to `public` and `merchant`).
  - Adds the one-tap **Install App / iPhone Guide** button in `AdminTopNav` and the non-intrusive `InstallPrompt` banner in `AdminShell`.

### 2. Mobile-Friendly Admin Navigation & Tab Switching
- **New `AdminBottomNav` (`src/components/admin/AdminBottomNav.jsx`):**
  - Thumb-reach bottom tab bar (`Pulse`, `Claims`, `Disputes`, `Push` — swapping to `Users` for `support_agent` roles) with live pending counts (`business_claims`, flagged logs/reports, `vote_audit_cases`, pending transfers).
  - **More** opens a categorized bottom sheet (**Command**, **Review & Moderation**, **Directory**, **Revenue & Growth**, **Configuration**) respecting role permissions, plus Sign Out.
  - Sets `data-bottom-tabbar=""` so page content and install banners stay clear on phones.
- **Upgraded `AdminTopNav` (`src/components/admin/AdminTopNav.jsx`):**
  - Shows active section badge on mobile, adds a scrollable tablet quick-tab strip (`md`–`xl`), and groups the slide-in drawer cleanly by category.

### 3. Responsive Admin Management, Review & Configuration Views
- **Dashboard (`/admin`):** 2-column compact mobile KPI grid, quick-jump mobile shortcuts (Broadcasts, Vote Audit, Treasury, Settings), and mobile approval cards alongside the desktop table.
- **Business Requests (`/admin/requests`):** Mobile status tabs (`Pending`, `Missing`, `Approved`) instead of cramped side-by-side Kanban columns, full-width search, and a full-screen mobile **Verification Tool** sheet with `← Back` and large Approve / Request Docs actions.
- **Business Registry (`/admin/businesses`):** Responsive search/filter toolbar, mobile business cards with Gader Index pill and `View & Manage` CTA, and stacked Merge Tool panel on mobile.
- **User Management (`/admin/users`):** Mobile user cards, full-screen mobile profile detail sheet (`z-[60]`) with clear `← Back to Users` + `X` controls, and responsive edit/status controls.
- **Financials (`/admin/financials`):** Horizontally scrollable 5-tab bar and full-screen mobile transaction verification sheet with `← Back` / close control.
- **Platform Control Center (`/admin/settings`):** Horizontally scrollable configuration tab pills on mobile, natural scrolling without the desktop height clamp, full-width Add inputs, and touch-visible delete/edit controls.

### 4. Merchant Portal Mobile PWA (`merchant.tagdeer.app`)
- **New `MerchantBottomNav` (`src/components/merchant/MerchantBottomNav.jsx`) & `MerchantShell`:**
  - Thumb-reach mobile bottom tab bar (`Home`, `Inbox` with live open-thread badge, `Coupons`, `Analytics`, `More` → Verify Coupon, Billing & Plan, Settings & Device Push Alerts, Log out) respecting pending-approval locks.
- **Upgraded Merchant `TopNav` (`src/components/merchant/TopNav.jsx`):**
  - Moves the 6 cramped top-bar icons into the bottom nav on phones (`hidden md:flex`), exposes the **Store Switcher** on mobile so multi-branch merchants can switch businesses on their phone, and replaces the static bell placeholder with live `useNotifications` alerts + unread badge + mark-all-read.

## Verification
- Vitest: full suite including new `AdminBottomNav.test.jsx` and `MerchantBottomNav.test.jsx`.
- `next build`: clean production build with zero errors.
- Playwright E2E: extended `tests/e2e/pwa.spec.js` to verify `/admin.webmanifest` on `admin.localhost:3000` and `<link rel="manifest">` on `/admin/login`.
- No database migrations required (frontend & static PWA assets only).
