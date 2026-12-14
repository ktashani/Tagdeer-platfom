# UX quick wins (U1)

Branch `claude/ux-quick-wins` · no DB change · no new packages · no env change.

Phase A of the owner's *UI/UX redesign proposal* (Claude Doc), chosen as "quick wins
first" on 2026-12-14. Items 1, 3, 4 and 5 of the proposal.

## What changes for people

**Mobile bottom tab bar** (`src/components/Navigation/BottomTabBar.jsx`).
- Phones only (hidden from `md` up). Home, Discover, a raised **أعطِ تقديرك** (Give
  Tagdeer), Wallet and Account.
- The wallet tab shows the Gader balance when signed in. Signed out, the last tab is
  **دخول** and opens the existing login modal.
- Hidden on storefronts (`/b/…`, which have their own sticky action bar) and on QR
  flows (`/redeem/…`, `/verify-user/…`, `/auth/…`).
- The centre action opens `/discover?rate=1`, which focuses the search box and shows a
  one-line hint on how to give a Tagdeer.
- Mounted from `Navigation.jsx`, so every consumer page that has the header gets it;
  `globals.css` pads the page bottom only when the bar is on the page.

**First-rating prompts instead of zeros.**
- A business with no Tagdeer yet shows "كن أول من يقدّر هذا النشاط" with a **جديد**
  badge instead of an empty Gader Index bar at 0%. The empty "community experiences
  (0)" toggle is hidden.
- The home page only features a "top" business once it has at least 3 Tagdeer;
  otherwise it shows the existing "explore the ledger" card.
- Discover's filter defaults read كل المدن / كل الفئات instead of "All".

**Right-to-left fixes.**
- `<html lang dir>` now follows the chosen language on the consumer site and the
  merchant portal (`useDocumentDirection`). The admin portal stays English and LTR.
- The merchant sign-in page is now Arabic by default (it was English-only), with
  bilingual toasts, logical spacing, and a 6-digit code that can be pasted in one go.
- Pagination chevrons flip in Arabic; the admin mobile drawer uses logical sides.
- The product detail dialog sets its own direction rather than reversing rows by hand.

**Accessibility basics.**
- A visible green focus outline on every link, button and field for keyboard users
  (the old rule targeted a class that never matched).
- `prefers-reduced-motion` turns animations and smooth scrolling down site-wide.
- Text below 12px raised to 12px on consumer and merchant pages.
- Icon-only buttons have labels; touch targets on cards, pagination, the admin menu
  and the password toggle are at least 40 to 44px.
- Toasts: errors are announced as alerts and stay 7s, others are polite; a labelled
  close button; placed above the tab bar on phones. They accept `{ text, type }` and
  otherwise guess the kind from Arabic or English wording.
- `<Link><Button>` nests on the pricing page became `Button asChild`.

## Deferred (files owned by other branches)

Left alone so W1 (`feat/w1-pwa-web-push`) and P4 (`claude/p4-loyalty-mechanics`)
merge cleanly. Pick these up after both land:
- Confetti in `CouponAwardModal` ignores reduced motion.
- The English "+Nx Impact" string in the consumer layout.
- Moving `src/i18n/uxStrings.js` into `translations.js`.
- Error toasts still clear after 4s inside `AuthProvider.showToast`.
- Wallet empty states (`WalletTab`).
- Small text on admin pages.

## Follow-up: install banner above the tab bar

After W1 merged, its install banner (`fixed bottom-4`) covered the tab bar on phones.
`InstallPrompt` now carries `data-install-prompt`, and `globals.css` lifts it to
`calc(5rem + safe area)` below 768px, only on pages that show the tab bar. The merchant
portal and desktop keep the original position.

## Follow-up: hero wording

The home hero chip said "اكسب نقاط قَدْر" / "Earn Loyalty Points". It now says
"اكسب قَدْرك" / "Earn Gader", following the glossary (Gader, never "points").

## Checks

- New tests: `BottomTabBar.test.jsx`, `Toast.test.jsx`, `useDocumentDirection.test.js`,
  and a first-rating case in `BusinessCard.test.jsx`.
- CI (Vitest) on the branch; Vercel preview build.
