# U2: Home page layout and loading on slow connections

Owner ask (2026-12-14): some home page sections are poorly designed or hard to use, and the site must load well in places with weak internet.

## What changed

**Order on the home page (phone first):**

1. Search, with category shortcuts under it (only categories that have businesses, biggest first).
2. **Most rated in Libya**: up to 8 real businesses, built on the server from published storefronts (refreshed hourly). Before this, the first real business appeared only in the last section.
3. This week's leaders (unchanged, still only when at least 3 businesses had Tagdeer in 72 hours).
4. Guides (4 cards). The button now says "اقرأ الدليل" (read the guide), not "ابدأ الترتيب الآن" (start ranking now).
5. Blog: 3 stories instead of 8.
6. Why it matters, now with a link to how the Trust Engine works.
7. FAQ (unchanged content and FAQPage JSON-LD; the bouncing icons are gone).
8. One merchant section (pre-register + plans). It replaces three banners: the shield promo, the Trust Engine banner and "Grow your business".
9. Directory by city (unchanged, its subtitle is now Arabic).

The hero is shorter on phones, its subtitle no longer repeats the headline, and the search box is a real search form (the phone keyboard shows "search").

**Loading:**

| | Before | After |
| --- | --- | --- |
| Blog photos on the home page | 8 full JPEGs, about 3,070 KB | 3 WebP copies, about 50 KB on a phone |
| Blog and guide text in the home page JavaScript | all of `libyaBlog.js` and `libyaGuides.js` (about 370 KB of source) | none; the server passes about 4 KB of card data |
| First real businesses | after the client loads 200 businesses from Supabase, and only below the fold | in the first HTML, right under the search |

- `scripts/build-cover-thumbs.py` makes the WebP copies in `public/images/covers/` (480 and 960 px wide). Run it after adding or replacing a cover photo; `src/lib/homeContent.test.js` fails if a copy is missing.
- `src/lib/homeContent.js` builds the cards on the server. It must never be imported from a client component; a test checks the home page client files.

## No database or environment change

## Next steps for slow connections (not in this PR)

1. **Business data on every page.** `BusinessDataProvider` loads 200 businesses with up to 15 logs each, plus two realtime subscriptions, on every public page. Pages should fetch only what they show, on the server where possible.
2. **Offline and repeat visits.** `public/sw.js` (PWA work) only shows an offline page. It could keep the last copy of pages the visitor opened and the app's static files, so a second visit works on a weak signal. This belongs to the PWA owner.
3. **Install banner timing.** The install banner covers half the first screen on the first visit. Showing it after the visitor has looked around (for example a second visit or after a rating) would be kinder. Also PWA owned.
4. **Default avatar.** `public/avatars/default.png` is 570 KB.
