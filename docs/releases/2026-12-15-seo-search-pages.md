# S2 · Free search pages (Ramadan 2027, wedding halls, shipping to Libya)

Date: 2026-12-15 · Item: S2 · Owner request: "Build the top 3"

## What ships

- Three new bilingual guides on the blog (Arabic default, English with `?lang=en`):
  - `/blog/ramadan-2027-libya-iftar-suhoor-sweets-guide`
  - `/blog/wedding-halls-libya-how-to-choose-tripoli-benghazi-misrata`
  - `/blog/shipping-from-turkey-china-to-libya-guide`
- Two new blog filter tabs: "Ramadan, Weddings & Occasions" and "Shipping & Shopping from Abroad".
- A new directory category, Wedding & Event Halls (`wedding-halls`), so `/discover/{libya,tripoli,benghazi,misrata}/wedding-halls` exist.

All three pages are in the sitemap with hreflang, and carry Article, breadcrumb and FAQ structured data through the existing blog code.

## What does not change

- No database migration, no environment variable, no new images (covers reuse existing openly licensed photos and credits).
- The add-business category list comes from the database and was not changed.

## After release

1. In Search Console, request indexing for the three URLs above.
2. Wedding hall hubs stay out of Google (noindex) until at least one published business has a category name that matches, such as "Wedding Halls" or "قاعات الأفراح".
3. The Ramadan page says the start is expected around 8 February 2027. After the official moon sighting, update the first section and `updatedAt`.
