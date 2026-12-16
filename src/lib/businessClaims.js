// Shared helpers for business ownership claims (claim review step A).
// The database does the checks (submit_business_claim, admin_decide_claim);
// these helpers only turn its answers into words and shape data for screens.

export const OPEN_CLAIM_STATUSES = ['pending', 'missing_docs'];
export const CLOSED_CLAIM_STATUSES = ['rejected', 'expired'];

const MESSAGES = {
    NOT_SIGNED_IN: { en: 'Please sign in first.', ar: 'يرجى تسجيل الدخول أولاً.' },
    ADMIN_CANNOT_CLAIM: { en: 'Admin accounts cannot claim businesses.', ar: 'لا يمكن لحسابات الإدارة المطالبة بملكية نشاط.' },
    DOCUMENT_REQUIRED: { en: 'Upload a proof document first.', ar: 'يرجى رفع مستند إثبات أولاً.' },
    DOCUMENT_TOO_LARGE: { en: 'The document must be 10 MB or smaller.', ar: 'يجب ألا يتجاوز حجم المستند 10 ميغابايت.' },
    DOCUMENT_TYPE: { en: 'Upload a photo or a PDF.', ar: 'يرجى رفع صورة أو ملف PDF.' },
    BUSINESS_NOT_FOUND: { en: 'We could not find this business.', ar: 'لم نجد هذا النشاط.' },
    ALREADY_CLAIMED: { en: 'This business already has a confirmed owner. If you are the owner, contact us.', ar: 'لهذا النشاط مالك مؤكد بالفعل. إذا كنت المالك، تواصل معنا.' },
    ALREADY_OWNER: { en: 'You already own this business.', ar: 'أنت مالك هذا النشاط بالفعل.' },
    INVITE_NOT_FOUND: { en: 'This claim link is not valid.', ar: 'رابط التوثيق هذا غير صالح.' },
    INVITE_USED: { en: 'This claim link was already used.', ar: 'تم استخدام رابط التوثيق هذا من قبل.' },
    INVITE_CANCELLED: { en: 'This claim link was cancelled. Ask the Tagdeer team for a new one.', ar: 'تم إلغاء رابط التوثيق هذا. اطلب رابطاً جديداً من فريق تقدير.' },
    INVITE_EXPIRED: { en: 'This claim link has expired. Ask the Tagdeer team for a new one.', ar: 'انتهت صلاحية رابط التوثيق. اطلب رابطاً جديداً من فريق تقدير.' },
    PHONE_NOT_VERIFIED: { en: 'Verify your phone number on WhatsApp first.', ar: 'يرجى تأكيد رقم هاتفك عبر واتساب أولاً.' },
    PROOF_TYPE: { en: 'Choose a licence photo or a shop-front photo.', ar: 'اختر صورة الرخصة أو صورة واجهة المحل.' },
    QUOTA_EXCEEDED: { en: 'You have reached your plan\'s number of locations. Upgrade your plan to claim more businesses.', ar: 'لقد وصلت إلى الحد الأقصى لعدد المواقع في باقتك. قم بترقية باقتك للمطالبة بمواقع أكثر.' },
};

/** Error code (e.g. 'ALREADY_CLAIMED') at the start of a database error, or null. */
export function claimErrorCode(error) {
    const msg = typeof error === 'string' ? error : error?.message;
    if (!msg) return null;
    const match = /^([A-Z_]+):/.exec(msg);
    return match && MESSAGES[match[1]] ? match[1] : null;
}

/** Words for the claimant, in their language, for a submit_business_claim error. */
export function claimErrorMessage(error, lang = 'en') {
    const code = claimErrorCode(error);
    const key = lang === 'ar' ? 'ar' : 'en';
    if (code) return MESSAGES[code][key];
    return key === 'ar' ? 'تعذر إرسال الطلب. حاول مرة أخرى.' : 'We could not send your claim. Please try again.';
}

/**
 * Shape the admin claims API answer for the requests queue.
 * Adds how many other open claims each business has, so the admin sees when
 * two people say they own the same shop.
 */
export function mapAdminClaims(claims = [], profiles = [], businesses = []) {
    const profileById = Object.fromEntries((profiles || []).map((p) => [p.id, p]));
    const businessById = Object.fromEntries((businesses || []).map((b) => [b.id, b]));

    const openByBusiness = {};
    for (const c of claims || []) {
        if (OPEN_CLAIM_STATUSES.includes(c.status)) {
            openByBusiness[c.business_id] = (openByBusiness[c.business_id] || 0) + 1;
        }
    }

    return (claims || []).map((c) => {
        const profile = profileById[c.user_id];
        const reviewer = c.reviewed_by ? profileById[c.reviewed_by] : null;
        const status = c.status || c.claim_status || 'pending';
        const open = OPEN_CLAIM_STATUSES.includes(status);
        return {
            id: c.id,
            businessId: c.business_id,
            businessName: c.business_name || businessById[c.business_id]?.name || 'Unknown Business',
            requester: profile?.full_name || 'Anonymous',
            phone: profile?.phone || 'No Phone',
            email: profile?.email || 'No Email',
            status,
            date: c.created_at ? new Date(c.created_at).toLocaleDateString() : '',
            documentUrl: c.document_url || null,
            mimeType: c.mime_type || '',
            proofType: c.proof_type || 'licence',
            claimCode: c.claim_code || '',
            phoneVerified: profile?.phone_verified === true,
            source: c.source || 'self',
            note: c.decision_note || '',
            reviewer: reviewer?.full_name || (c.reviewed_by ? 'Admin' : ''),
            reviewedAt: c.reviewed_at ? new Date(c.reviewed_at).toLocaleDateString() : '',
            expiresAt: c.expires_at ? new Date(c.expires_at).toLocaleDateString() : '',
            otherOpenClaims: open ? Math.max(0, (openByBusiness[c.business_id] || 0) - 1) : 0,
        };
    });
}

/** Which actions the admin may take on a claim in this status. */
export function allowedDecisions(status) {
    if (status === 'pending') return ['approved', 'missing_docs', 'rejected'];
    if (status === 'missing_docs') return ['approved', 'rejected'];
    return [];
}

// ── Claim links (step B) ────────────────────────────────────────────────────

export const PROOF_TYPES = ['licence', 'shop_front'];
const CLAIM_INTENT_KEY = 'tagdeer_claim_business';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isBusinessId(value) {
    return typeof value === 'string' && UUID_RE.test(value);
}

/**
 * Where the "claim this business" button on a public page goes.
 * The claim page lives on the main site under /claim/<storefront slug>; a
 * business with no storefront falls back to the merchant sign-in with its id.
 */
export function claimHref(business) {
    const storefront = business?.storefront;
    const published = !storefront?.status || storefront.status === 'published';
    const slug = (published && storefront?.slug) || business?.slug;
    if (slug) return `/claim/${encodeURIComponent(slug)}`;
    if (isBusinessId(business?.id)) return `/merchant/login?claim=${business.id}`;
    return '/merchant/login';
}

/** Remember which business someone came to claim, across the sign-in. */
export function saveClaimIntent(businessId, storage = globalThis.localStorage) {
    if (!isBusinessId(businessId) || !storage) return false;
    try {
        storage.setItem(CLAIM_INTENT_KEY, JSON.stringify({ id: businessId, at: Date.now() }));
        return true;
    } catch {
        return false;
    }
}

/** The business id saved by saveClaimIntent, if it is less than a week old. */
export function readClaimIntent(storage = globalThis.localStorage, now = Date.now()) {
    if (!storage) return null;
    try {
        const raw = storage.getItem(CLAIM_INTENT_KEY);
        if (!raw) return null;
        const { id, at } = JSON.parse(raw);
        if (!isBusinessId(id) || typeof at !== 'number' || now - at > 7 * 24 * 60 * 60 * 1000) return null;
        return id;
    } catch {
        return null;
    }
}

export function clearClaimIntent(storage = globalThis.localStorage) {
    try {
        storage?.removeItem(CLAIM_INTENT_KEY);
    } catch {
        // storage can be blocked in private browsing; nothing to clear then
    }
}

/** Words for the admin about how the claimant proved ownership. */
export function proofLabel(proofType, lang = 'en') {
    const ar = lang === 'ar';
    if (proofType === 'shop_front') return ar ? 'صورة واجهة المحل مع الرمز' : 'Shop-front photo with code';
    return ar ? 'صورة الرخصة أو السجل التجاري' : 'Licence or register photo';
}

// ── Claim invite links (step C) ─────────────────────────────────────────────

const INVITE_INTENT_KEY = 'tagdeer_claim_invite';
const INVITE_TOKEN_RE = /^[0-9a-f]{40}$/;

export function isInviteToken(value) {
    return typeof value === 'string' && INVITE_TOKEN_RE.test(value);
}

/** Keep an invite token across the sign-in (one week). */
export function saveInviteIntent(token, storage = globalThis.localStorage) {
    if (!isInviteToken(token) || !storage) return false;
    try {
        storage.setItem(INVITE_INTENT_KEY, JSON.stringify({ token, at: Date.now() }));
        return true;
    } catch {
        return false;
    }
}

export function readInviteIntent(storage = globalThis.localStorage, now = Date.now()) {
    if (!storage) return null;
    try {
        const raw = storage.getItem(INVITE_INTENT_KEY);
        if (!raw) return null;
        const { token, at } = JSON.parse(raw);
        if (!isInviteToken(token) || typeof at !== 'number' || now - at > 7 * 24 * 60 * 60 * 1000) return null;
        return token;
    } catch {
        return null;
    }
}

export function clearInviteIntent(storage = globalThis.localStorage) {
    try {
        storage?.removeItem(INVITE_INTENT_KEY);
    } catch {
        // nothing to clear when storage is blocked
    }
}

/**
 * The public address of an invite link, built from the admin portal's host:
 * admin.tagdeer.app gives https://tagdeer.app, admin.localhost:3000 gives
 * http://localhost:3000.
 */
export function claimInviteLink(adminHost, token) {
    const host = String(adminHost || 'tagdeer.app').toLowerCase().replace(/^admin\./, '');
    const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host);
    return `${local ? 'http' : 'https'}://${host}/claim/invite/${token}`;
}

/** The WhatsApp message an admin sends with a link. */
export function claimInviteMessage({ businessName, link, mode, lang = 'ar' }) {
    if (lang === 'en') {
        return mode === 'in_person'
            ? `Here is your link to claim ${businessName} on Tagdeer. Open it, sign in and verify your phone, and the page is yours: ${link}`
            : `Here is your link to claim ${businessName} on Tagdeer. Open it, sign in, verify your phone and send a photo of your licence or shop front: ${link}`;
    }
    return mode === 'in_person'
        ? `هذا رابط توثيق ${businessName} على تقدير. افتحه، سجّل الدخول وأكّد رقم هاتفك، وتصبح الصفحة لك: ${link}`
        : `هذا رابط توثيق ${businessName} على تقدير. افتحه، سجّل الدخول، أكّد رقم هاتفك وأرسل صورة الرخصة أو واجهة المحل: ${link}`;
}

/** Shape an admin invite row for the list. */
export function inviteStatus(invite, now = Date.now()) {
    if (!invite) return 'unknown';
    if (invite.used_at) return 'used';
    if (invite.cancelled_at) return 'cancelled';
    if (invite.expires_at && new Date(invite.expires_at).getTime() <= now) return 'expired';
    if (invite.business_claimed) return 'claimed';
    if (invite.first_opened_at) return 'opened';
    return 'sent';
}

/** Counts for the funnel: made, opened, used. */
export function inviteFunnel(invites = [], now = Date.now()) {
    const out = { made: 0, opened: 0, used: 0, open: 0 };
    for (const i of invites || []) {
        out.made += 1;
        if (i.first_opened_at || i.used_at) out.opened += 1;
        if (i.used_at) out.used += 1;
        const st = inviteStatus(i, now);
        if (st === 'sent' || st === 'opened') out.open += 1;
    }
    return out;
}
