# Swipeable stamp card wallet (L1a), 2026-12-15

Kosay asked (Dec 15) for a stamp card wallet he can swipe through, with each
business's card, and then said "Start building" phase 1 of the loyalty toolkit.
This is the first, UI-only part.

## What changes

- The wallet's stamp cards are now a row of cards to swipe, one in view at a time
  (85% wide on phones, two side by side on wide screens), in RTL and LTR.
- Each card shows the business's first letter (a stand-in until businesses have a
  logo), the reward, one dot per stamp, the Migdar bar and how many days the card
  has left (red in the last 3 days). Full and expired cards say so.
- Dots under the row jump to a card; "2 of 5" says which card is showing.
- New helper `stampCardDaysLeft()` in `src/lib/loyaltyMechanics.js`.

No database or environment change. Stamps still come only from staff scanning the
member's Gader Pass (one a day).

## Still to come in phase 1

- Business logo upload (storage + a column on businesses: database change).
- Add a card before the first visit, with a starter stamp (database change).

## Tests

`StampCardsSection.test.jsx` (new), `loyaltyMechanics.test.js` (days left), and the
existing `WalletTab.test.jsx` stamp card cases.
