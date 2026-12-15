# Stale page guard for the installed app (2026-12-15)

## Problem
After a release, the installed app on an iPhone can bring back a page that was saved before the release. That page asks for the old build's stylesheet, which the new deployment no longer has, so it shows as plain unstyled text and links (seen by the owner on 2026-12-15 with the pre-release hero text).

## Change
- `globals.css` sets a marker variable `--tg-css-ok` on `:root`.
- `src/lib/staleCssGuard.js` runs as a tiny inline script from the root layout. When the page has loaded, or comes back from the back/forward cache, and the marker is missing, it reloads once to get the current page and files.
- It skips the reload while offline and allows at most one reload per 30 seconds per tab, so it can't loop.
- No change to `public/sw.js` (owned by the PWA work); the service worker already never caches pages.

## Still worth doing
- Vercel Skew Protection keeps the previous deployment's files reachable for a while after a release, so old pages keep their styling. It is a project setting and depends on the Vercel plan; it needs the owner's decision.
