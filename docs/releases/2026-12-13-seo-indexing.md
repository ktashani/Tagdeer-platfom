# SEO: indexing fixes and home-page directory links

No database change.

## What was wrong
- **Every page without its own metadata told Google it was a copy of the home page.**
  The root layout set `canonical = https://tagdeer.app`, and Next.js passes that to
  every page that doesn't set its own. That covered `/about`, `/pricing`, `/privacy`,
  `/terms` and the utility pages.
- **The home page's first HTML had almost no content.** Businesses load in the browser,
  so Google's first fetch saw skeletons and no links to the directory.
- **56 City × Category pages were in the sitemap, many of them empty** (e.g. education
  in every city). Empty pages are thin content and lower Google's view of the whole site.
- **The admin and merchant subdomains sent no noindex in production.**

## What changed
- **Canonicals.** No site-wide canonical any more.
  - Home, about, pricing, privacy and terms each get their own title, description,
    canonical and social image (`buildStaticPageMetadata`).
  - Add, wallet, profile, redeem, verify-user, data-deletion and auth callback are
    `noindex, follow` (`NOINDEX_METADATA`).
- **Home page.** It now has a server-rendered "دليل تقدير حسب المدينة والقسم" section
  (`HomeDirectoryLinks`) with links to:
  - every city;
  - every City × Category page that has businesses;
  - the six most active businesses per city.

  It is rebuilt at most once an hour.
- **Empty hubs.** A City × Category page with no businesses is `noindex, follow` and
  leaves the sitemap. It appears again by itself once a business is listed there
  (`src/lib/seoHubs.js`, one rule for pages, sitemap and home).
  - If the database can't be reached, nothing is de-indexed.
- **Sitemap.**
  - Adds the English (`?lang=en`) versions of businesses and hubs, which hreflang already
    pointed to.
  - Uses one query for hubs and businesses.
- **Portals.** `admin.` / `merchant.` / `business.` hosts and `/admin`, `/merchant` paths
  always send `X-Robots-Tag: noindex`.

## Tests
- `src/lib/seoHubs.test.js`: counting, indexability, top businesses, sitemap with listings.
- `src/components/consumer/HomeDirectoryLinks.test.jsx`.
- `src/middleware.test.js`: noindex on portals, none on public pages.
- Production build checked: canonical and robots tags on each page type.

## For the owner, after release (Google Search Console)
1. Open the `tagdeer.app` property and submit `https://tagdeer.app/sitemap.xml` under *Sitemaps*.
2. *URL inspection* → *Request indexing* for the home page, `/discover`, `/discover/tripoli`,
   `/discover/benghazi`, `/discover/misrata` and two or three busy business pages.
3. Check *Pages* → "Duplicate, Google chose different canonical" in 1–3 weeks; it should shrink.
4. Add the site to Bing Webmaster Tools (it can import from Search Console).
5. Ask listed businesses to link their Tagdeer page from Instagram, Facebook and Google
   Business Profile. Links from real Libyan pages are the biggest ranking signal left.
