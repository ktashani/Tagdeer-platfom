# Loyalty studio templates by category (L1e)

**Date:** 2026-12-15 · **Branch:** `claude/loyalty-category-templates` · **Database change:** none

## What merchants see

- **Templates at the top of "Create campaign".** The merchant sees two or three ready programs that fit their business's category and the tab they are on (Grow: community pool; Counter: walk-in and apology). Each shows its goal (new customers, bring them back, quiet hours, put things right), a name and one line on how it works.
- **"Use this template" fills the form.** Title, offer, quantity, channel, program type, rules and end date are filled in. Nothing is launched; the merchant can change any field and the usual checks still run.
- **Pro programs are shown locked on the Free plan**, as in the program type picker. Every counter tab offers at least one template that works on Free (the apology coupon).
- **Cost line before launch**, under the quantity: "25 coupons × 10 LYD = up to 250 LYD if all are used". For percentages it says the cost depends on each bill; for free items, "Up to 50 × Free dessert if all are used". Arabic and English.

## Templates

| Category | Templates |
| --- | --- |
| Cafes and bakeries | Coffee stamp card (8 visits, 1 starter stamp, free drink), welcome offer, pool coupon, apology coupon |
| Restaurants | Welcome dessert (first visit), quiet-hours lunch (15% off 3 to 6 pm, Libya time), pool coupon, apology coupon |
| Salons and barbers | Fifth visit at half price (4 stamps), welcome offer, pool coupon, apology coupon |
| Gyms | Free class for Silver members and above (tier perk), welcome offer, pool coupon, apology coupon |
| Shops and jewellery | Buy 2 get 1, pool coupon, apology coupon |
| Car wash, automotive, car rental | Fourth wash free (3 stamps), apology coupon, pool coupon |
| Wedding and event halls | Wedding season pool coupon (10% off a booking), apology coupon; no stamp card |
| Anything else | Welcome offer, pool coupon, apology coupon |

## Merge order

Merge after L1b (#94, welcome and quiet-hours rules) and L1c (#95, starter stamps). Before those are in Staging, the form keeps those template rules but saving drops them.

## Tests

- `src/lib/programTemplates.test.js`: category mapping, tab filter, locks, every template passes `validateProgram` once applied, text in both languages without "points", cost lines.
- `src/components/merchant/ProgramTemplatePicker.test.jsx`.
- `src/app/(portals)/merchant/coupons/page.test.jsx`: a template fills the form, shows the cost line and saves.
