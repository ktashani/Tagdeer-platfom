/**
 * Gader Pass helpers shared by the merchant scanner and the verify-user page.
 *
 * Pass formats (server-issued by issue_gader_pass_token):
 *   https://tagdeer.app/verify-user/p-<token>   — QR
 *   p-<token> / <token>                         — raw
 *   ABC234                                      — 6-character manual code
 * Coupon formats:
 *   https://tagdeer.app/redeem/<serial>, TAG-…
 */

import { isGiftVoucher, giftVoucherLabel } from './giftVouchers';

const SHORT_CODE_RE = /^[A-HJ-NP-Z2-9]{6}$/;
const TOKEN_RE = /^[A-Za-z0-9_-]{24,64}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * @param {string} raw - scanned or typed text
 * @returns {{kind: 'coupon', serial: string} | {kind: 'pass', pass: string} | {kind: 'legacy'} | {kind: 'invalid'}}
 */
export function parseScanInput(raw) {
    const text = String(raw || '').trim();
    if (!text) return { kind: 'invalid' };

    if (text.includes('/redeem/')) {
        const serial = decodeURIComponent(text.split('/redeem/')[1] || '').split(/[?#]/)[0].trim();
        return serial ? { kind: 'coupon', serial } : { kind: 'invalid' };
    }
    if (/^TAG-/i.test(text)) {
        return { kind: 'coupon', serial: text.toUpperCase() };
    }

    let candidate = text;
    if (text.includes('/verify-user/')) {
        candidate = (text.split('/verify-user/')[1] || '').split(/[?#]/)[0];
        if (!candidate.startsWith('p-')) return { kind: 'legacy' };
    }
    if (candidate.startsWith('p-')) candidate = candidate.slice(2);

    if (SHORT_CODE_RE.test(candidate.toUpperCase()) && candidate.length === 6) {
        return { kind: 'pass', pass: candidate.toUpperCase() };
    }
    // Old formats (raw profile id, unsigned t= payload, VIP- codes) are checked
    // before tokens: a UUID would otherwise look like a token.
    if (UUID_RE.test(candidate) || candidate.startsWith('t=') || /^VIP-/i.test(candidate)) {
        return { kind: 'legacy' };
    }
    if (TOKEN_RE.test(candidate)) {
        return { kind: 'pass', pass: candidate };
    }
    return { kind: 'invalid' };
}

/** Human text for why a scan recorded the visit but paid no Gader. */
export function describeSkippedGader(reason, isAr = false) {
    const map = {
        same_business_7_days: isAr ? 'زار هذا النشاط خلال آخر 7 أيام — سُجّلت الزيارة بدون قدر.' : 'Visited this business in the last 7 days — visit recorded, no Gader.',
        daily_limit: isAr ? 'وصل الحد اليومي للمسحات — سُجّلت الزيارة بدون قدر.' : 'Daily scan limit reached — visit recorded, no Gader.',
        cooldown_60_minutes: isAr ? 'مسحة أخرى خلال آخر ساعة — سُجّلت الزيارة بدون قدر.' : 'Scanned elsewhere within the hour — visit recorded, no Gader.',
        device_account_limit: isAr ? 'حسابات كثيرة على نفس الجهاز — سُجّلت الزيارة بدون قدر.' : 'Too many accounts on this device — visit recorded, no Gader.',
    };
    return map[reason] || (isAr ? 'سُجّلت الزيارة بدون قدر.' : 'Visit recorded, no Gader.');
}

export const LEGACY_PASS_MESSAGE = {
    en: 'This is an old Gader Pass. Ask the customer to open their Gader Pass in the app and show the live code.',
    ar: 'هذه بطاقة قديمة. اطلب من الزبون فتح بطاقة قَدِّر في التطبيق وإظهار الرمز الحي.',
};

export function campaignLabel(coupon) {
    if (!coupon) return '';
    if (isGiftVoucher(coupon)) return giftVoucherLabel(coupon.discount_value);
    if (coupon.offer_type === 'free_item') return coupon.item_name || coupon.title || 'Free item';
    return `${coupon.discount_value}${coupon.offer_type === 'percentage' ? '%' : ' LYD'} Off`;
}

/** Wallet validity a merchant sets per campaign: 3–90 days, 14 by default. */
export function clampValidityDays(value) {
    const n = parseInt(value, 10);
    if (Number.isNaN(n)) return 14;
    return Math.min(90, Math.max(3, n));
}
