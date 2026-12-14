# G2: Gader terms and "My coupons" naming (2026-12-15)

Branch `claude/g2-terms-naming`, PR into `Staging`. No database change, no new environment variable.

## What changes for people

- **Terms page** (`/terms`): new section 12 "Gader and Coupons" / "القَدْر والكوبونات" with 7 clauses in Arabic and English. The Arabic text prevails. It says Gader is a non-cash, non-transferable recognition score (owner decision D-18), that it is never spent to get an offer, that coupons are offers made and paid for by the named business, the coupon rules, availability, and what happens when an account closes or is inactive for 24 months after notice. Version 1.3, effective 15 December 2026.
- **Wallet becomes "My coupons" / "كوبوناتي"**: tab bar, profile tab, help text, coupon screens, merchant screens that tell customers where coupons go, toasts, push copy and the PWA manifest shortcut and short name.
- **No more "points" for Gader**: the last "نقاط" and "points" strings (profile, help, log history, QR kit, SEO description, translations, welcome toast) now say قَدْر / Gader.

## What does not change

- The `/wallet` route, component and file names, analytics event names and push routing.
- Merchant billing and crypto wallet labels (those are real payment wallets).
- `libyaGuides.js` and `libyaBlog.js`, where نقاط means checkpoints or meeting spots.

## Tests

- `terms/page.test.jsx`: section 12 in both languages, the key clauses, 7 list items, version 1.3.
- `src/lib/glossaryGuard.test.js`: fails if any source file (outside the two travel files) says نقاط / نقطة or المحفظة / محفظتي / محفظتك, and checks the tab label.
- Updated `PlatformHelp.test.jsx` and `BottomTabBar.test.jsx` for the new wording.
- Vitest: 72 files, 371 tests pass. ESLint: no new findings on changed files.

## Release notes for the owner

- Installed PWAs keep their old name until the phone refreshes the manifest; nothing to do.
- People who already accepted terms v1.2 are not asked again; if you want a re-accept prompt for 1.3, that is a separate change.
- `PROGRESS.md` rows for G1 and G2 sit next to each other, so whichever PR merges second may need a one-line conflict fix.

## Rollback

Revert the merge commit. No data to undo.
