# F2: public promotion codes

Date: 2026-12-16 · Branch `claude/public-promotions` · Migration `20270105000100_public_promotions.sql`

## What changes

A business can give a **walk-in promotion** one written code that anyone can use, many times, until the total runs out or the end date passes. It is for sharing: on the business page, in its own posts, on a poster.

- **Merchant studio (create form, step 4):** for a walk-in promotion, a "A code anyone can see" box fills in a readable code (for example `CAFENO-7K3P`); the merchant can type their own (4 to 20 letters A-Z, numbers or dashes; `TAG-` is kept for Tagdeer coupons). Each promotion card in the list shows its code and how often the cashier typed it, with Add, Change and Remove.
- **Business page (/b/[slug]):** "Running promotions" cards you swipe through: the offer, the end date and hours, "Used 23 times · 77 left". Signed-in members see the code with a Copy button. Visitors see "Sign up to see the code".
- **Discover:** a "Promotion running" / "عرض جارٍ" mark on the business card.
- **Scanner:** a third tab, **Promotion**. The cashier types the code and is told what to give and how many uses are left. Wrong, ended, used-up or out-of-hours codes are refused with the reason.

## Rules

- Only walk-in promotions (`mechanic = 'promotion'`, `VIP_SCAN`) with an end date can have a code.
- No code for a **welcome offer** (first visit only) or a promotion for **one member level**: a code can't tell a first visit or a Gold member from anyone else. Those keep working with the Gader Pass only.
- One code per promotion, unique within the business.
- A code use is anonymous: no customer is recorded and **no Gader is paid** (D-06). Code uses and Gader Pass uses share the same total. The "uses per person" limit applies on the Gader Pass path only.
- Quiet hours (L1b) apply to code uses too.
- When the uses left fall to a fifth of the total (at least 1), the owner gets one heads-up (`codes_low_stock`, kind `promotion_uses`).

## Database

- New tables `promotion_codes` (one row per promotion) and `promotion_code_uses` (when and which staff member), RLS on, no direct access. The code is not stored on `merchant_coupons`, which anyone can read while a program is active.
- RPCs: `set_promotion_code` and `promotion_codes_for_business` (staff), `use_promotion_code` (staff, at the till), `get_business_promotions` and `businesses_with_public_promotions` (anyone; the code only to signed-in users).
- Idempotent. Test: `supabase/tests/public_promotions.test.sql`.

## Release steps

1. Merge into Staging, apply the migration to the staging DB, set a code on a walk-in promotion and use it from the scanner.
2. Release PR Staging → main, apply the migration to the production DB.
