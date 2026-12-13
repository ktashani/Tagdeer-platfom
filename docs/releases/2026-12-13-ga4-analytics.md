# Site analytics with Google Analytics 4 (A1)

No database change. Off until the owner sets the measurement id.

## What it does

- Loads GA4 once, site-wide (`src/components/analytics/GoogleAnalytics.jsx` in the root layout), when
  `NEXT_PUBLIC_GA_MEASUREMENT_ID` is a GA4 id (`G-…`).
- **Only the public site is tracked.** GA4 is off on:
  - `staging.*`, `*.vercel.app` previews and localhost;
  - the admin and merchant portals (hosts and `/admin`, `/merchant` paths).
- **Page views**, including in-app navigation, come from GA4 enhanced measurement. Keep
  "Page changes based on browser history events" on in the data stream settings.
- **Key events** (`src/lib/analytics.js`, `trackEvent`, sent only to Tagdeer's property with `send_to`):

  | Event | When | Parameters |
  | --- | --- | --- |
  | `tagdeer_given` | a Tagdeer is saved | `tagdeer_type` (recommend/complain), `signed_in`, `flagged` |
  | `coupon_received` | a pool coupon is won after a Tagdeer | `channel` |
  | `login` | first sign-in per account per browser session | `method` (email, phone, facebook, google) |
  | `share` | WhatsApp share button | `method`, `content_type` |

- **Privacy:**
  - No names, emails, phones, profile ids or Tagdeer text are sent; `sanitizeParams` drops them.
  - Google signals and ad personalisation are off.
  - Privacy policy section 9 is added (version 1.3).
- **CSP:** allows `*.google-analytics.com`, `*.analytics.google.com` and `www.googletagmanager.com`
  for GA4 hits.
- Merchants' own pixels on storefront pages are unchanged. Their `view_item` events also reach
  Tagdeer's property, which is harmless.

## Owner steps

1. In analytics.google.com: create a GA4 property "Tagdeer", time zone Libya, currency LYD.
   Add a **Web** data stream for `https://tagdeer.app` and copy the Measurement ID (`G-…`).
2. In Vercel → Project → Settings → Environment Variables: add `NEXT_PUBLIC_GA_MEASUREMENT_ID`
   for **Production** only. Redeploy.
3. In GA4 → Admin → Events: mark `tagdeer_given`, `coupon_received` and `login` as **key events**.
4. Optional: link GA4 to Search Console (Admin → Product links) to see search queries next to traffic.
5. Check: open tagdeer.app, then GA4 → Reports → Realtime shows you within a minute.
