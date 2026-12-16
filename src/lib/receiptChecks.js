// Receipt checks (D-24): free for every shop, the same rule for praise and
// complaints. Level 0 = open, 1 = signed-in member with a verified phone,
// 2 = that plus a receipt photo.

export const RECEIPT_CHECK_LEVELS = [0, 1, 2];

export function receiptCheckLevel(business) {
    const level = Number(business?.shield_level ?? 0);
    if (level >= 2) return 2;
    if (level >= 1 || business?.isShielded) return 1;
    return 0;
}

export function needsReceipt(business) {
    return receiptCheckLevel(business) === 2;
}

export function needsSignIn(business) {
    return receiptCheckLevel(business) >= 1;
}

const RECEIPT_KEY = /^review_receipts\/[0-9a-f-]{36}\.(jpg|jpeg|png|webp|heic|heif)$/;
export function isReceiptKey(key) {
    return typeof key === 'string' && RECEIPT_KEY.test(key);
}

export const RECEIPT_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];
export const RECEIPT_MAX_BYTES = 8 * 1024 * 1024;

/** Why a picked file can't be used, or null when it is fine. */
export function receiptFileProblem(file) {
    if (!file) return 'missing';
    const type = String(file.type || '').toLowerCase();
    const name = String(file.name || '').toLowerCase();
    const okType = RECEIPT_IMAGE_TYPES.includes(type) || /\.(jpe?g|png|webp|heic|heif)$/.test(name);
    if (!okType) return 'type';
    if (Number(file.size || 0) > RECEIPT_MAX_BYTES) return 'size';
    return null;
}

export function receiptCheckCopy(level, lang = 'en') {
    const ar = lang === 'ar';
    if (level === 2) {
        return ar
            ? 'هذا المحل يطلب من كل مقيّم، مادحاً أو شاكياً، رقم هاتف موثّقاً وصورة الفاتورة. لا تُعرض الصورة لأحد غير فريق تقدير.'
            : 'This shop asks every reviewer, praise or complaint, for a verified phone and a receipt photo. Only the Tagdeer team sees the photo.';
    }
    if (level === 1) {
        return ar
            ? 'هذا المحل يطلب من كل مقيّم، مادحاً أو شاكياً، تسجيل الدخول برقم هاتف موثّق.'
            : 'This shop asks every reviewer, praise or complaint, to sign in with a verified phone.';
    }
    return '';
}
