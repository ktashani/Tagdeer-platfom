/**
 * Business gift vouchers (V1).
 *
 * A gift voucher is a coupon program (mechanic 'coupon', offer_type 'fixed')
 * with rules.gift_voucher = true. It is worth a fixed amount in LYD for one
 * visit at the business that gave it. Staff enter the bill at the till; the
 * voucher pays up to its value and anything left is lost: no change, no cash,
 * no second visit. The database enforces the same rules
 * (migration 20270107000100_gift_vouchers.sql).
 */

export const GIFT_VOUCHER_VALIDITY_DAYS = 60;
export const GIFT_VOUCHER_MAX_VALUE = 1000;

/** True for a program row, or a wallet item carrying the program's rules. */
export function isGiftVoucher(item) {
    if (!item) return false;
    const rules = item.rules ?? item.merchant_coupons?.rules ?? item.coupon_details?.rules;
    return rules?.gift_voucher === true;
}

function formatAmount(n) {
    const v = Number(n);
    if (!Number.isFinite(v)) return '0';
    return Number.isInteger(v) ? String(v) : v.toFixed(2).replace(/\.?0+$/, '');
}

/** "50 LYD gift voucher" / "قسيمة هدية بقيمة 50 د.ل" */
export function giftVoucherLabel(value, lang = 'en') {
    const amount = formatAmount(value);
    return lang === 'ar' ? `قسيمة هدية بقيمة ${amount} د.ل` : `${amount} LYD gift voucher`;
}

export function giftVoucherTerms(lang = 'en') {
    return lang === 'ar'
        ? 'تُستخدم في زيارة واحدة. لا يُرد الباقي ولا تُصرف نقدًا.'
        : 'One visit only. No change or cash back.';
}

/** Reads what staff typed as the bill. Returns a positive number or null. */
export function parseBillAmount(input) {
    if (input === null || input === undefined) return null;
    const text = String(input).trim().replace(',', '.');
    if (!/^\d+(\.\d{1,3})?$/.test(text)) return null;
    const n = Number(text);
    return n > 0 ? n : null;
}

/** How much of the voucher a bill uses, and how much is lost. */
export function splitVoucher(value, bill) {
    const v = Number(value) || 0;
    const b = Number(bill) || 0;
    const used = Math.round(Math.min(v, b) * 1000) / 1000;
    const unused = Math.round((v - used) * 1000) / 1000;
    const toPay = Math.round(Math.max(b - v, 0) * 1000) / 1000;
    return { used, unused, toPay };
}

/** Checks the merchant form for a gift voucher; returns an error or null. */
export function giftVoucherError({ offerType, mechanic, value }) {
    if (mechanic && mechanic !== 'coupon') return 'A gift voucher is a plain coupon, not a promotion or stamp card.';
    if (offerType !== 'fixed') return 'A gift voucher has a fixed value in LYD.';
    const v = Number(value);
    if (!Number.isFinite(v) || v <= 0) return 'Enter what the gift voucher is worth in LYD.';
    if (v > GIFT_VOUCHER_MAX_VALUE) return `A gift voucher can be worth up to ${GIFT_VOUCHER_MAX_VALUE} LYD.`;
    return null;
}
