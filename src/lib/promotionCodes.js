/**
 * F2: public promotion codes. One written code with many uses that a
 * business can share openly. The database checks the same rules again
 * (set_promotion_code).
 */

const CODE_RE = /^[A-Z0-9-]{4,20}$/;
// No 0/O or 1/I, so a code read aloud at the till is not mistaken.
const GENERATE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function normalizePromotionCode(raw) {
    return String(raw ?? '').replace(/\s+/g, '').toUpperCase();
}

/** Only walk-in promotions can have a code anyone can see. */
export function canHavePublicCode(mechanic, distributionRule) {
    return mechanic === 'promotion' && distributionRule === 'VIP_SCAN';
}

/** Error text for a code, or null when the code is fine (or empty: no code). */
export function promotionCodeProblem(raw, { firstVisitOnly = false, targetTier = 'ALL', lang = 'en' } = {}) {
    const ar = lang === 'ar';
    const code = normalizePromotionCode(raw);
    if (!code) return null;
    if (firstVisitOnly) {
        return ar
            ? 'عروض الترحيب تعمل ببطاقة القَدْر فقط، فلا يمكن أن يكون لها رمز عام.'
            : 'Welcome offers work with the Gader Pass only, so they can\'t have a public code.';
    }
    if (targetTier && targetTier !== 'ALL') {
        return ar
            ? 'العروض المخصصة لمستوى واحد تعمل ببطاقة القَدْر فقط، فلا يمكن أن يكون لها رمز عام.'
            : 'Promotions for one member level work with the Gader Pass only, so they can\'t have a public code.';
    }
    if (!CODE_RE.test(code)) {
        return ar ? 'استخدم من 4 إلى 20 حرفاً إنجليزياً أو رقماً أو شرطة.' : 'Use 4 to 20 letters (A-Z), numbers or dashes.';
    }
    if (code.startsWith('TAG-')) {
        return ar ? 'الرموز التي تبدأ بـ TAG- محجوزة لكوبونات تقدير.' : 'Codes starting with TAG- are kept for Tagdeer coupons.';
    }
    return null;
}

/** A readable code from the business name, e.g. "Cafe Nour" -> "CAFENO-7K3P". */
export function generatePromotionCode(businessName = '', random = Math.random) {
    const stem = normalizePromotionCode(businessName).replace(/[^A-Z0-9]/g, '').slice(0, 6);
    let tail = '';
    for (let i = 0; i < 4; i += 1) {
        tail += GENERATE_ALPHABET[Math.floor(random() * GENERATE_ALPHABET.length) % GENERATE_ALPHABET.length];
    }
    return stem.length >= 2 ? `${stem}-${tail}` : `PROMO-${tail}`;
}

/** "Used 23 times · 77 left" for a promotion card. */
export function usageLine(uses, usesLeft, lang = 'en') {
    const u = Number(uses) || 0;
    const left = Number(usesLeft) || 0;
    if (lang === 'ar') {
        const used = u === 0 ? 'لم يُستخدم بعد' : `استُخدم ${u} ${u === 1 ? 'مرة' : 'مرات'}`;
        return `${used} · بقي ${left}`;
    }
    const used = u === 0 ? 'Not used yet' : `Used ${u} ${u === 1 ? 'time' : 'times'}`;
    return `${used} · ${left} left`;
}
