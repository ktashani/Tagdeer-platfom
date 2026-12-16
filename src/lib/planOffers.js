// Free-plan offers ("Pro for N months"), PL-3.
// An admin makes an offer; it goes out by a public link (/offer/<token>) or
// attached to a claim link. The shop saves it at sign-up and the free plan
// starts when its claim is approved. At the end the shop moves to Free:
// nothing is charged and nothing is deleted.

import { planLabel } from './plans';

const OFFER_TOKEN_RE = /^[0-9a-f]{40}$/;
const OFFER_INTENT_KEY = 'tagdeer_plan_offer';
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

export function isOfferToken(value) {
    return typeof value === 'string' && OFFER_TOKEN_RE.test(value);
}

/** Keep an offer token across the sign-in (one week). */
export function saveOfferIntent(token, storage = globalThis.localStorage) {
    if (!isOfferToken(token) || !storage) return false;
    try {
        storage.setItem(OFFER_INTENT_KEY, JSON.stringify({ token, at: Date.now() }));
        return true;
    } catch {
        return false;
    }
}

export function readOfferIntent(storage = globalThis.localStorage, now = Date.now()) {
    if (!storage) return null;
    try {
        const raw = storage.getItem(OFFER_INTENT_KEY);
        if (!raw) return null;
        const { token, at } = JSON.parse(raw);
        if (!isOfferToken(token) || typeof at !== 'number' || now - at > WEEK_MS) return null;
        return token;
    } catch {
        return null;
    }
}

export function clearOfferIntent(storage = globalThis.localStorage) {
    try {
        storage?.removeItem(OFFER_INTENT_KEY);
    } catch {
        // nothing to clear when storage is blocked
    }
}

/**
 * The public address of an offer link, built from the admin portal's host:
 * admin.tagdeer.app gives https://tagdeer.app/offer/<token>.
 */
export function offerLink(adminHost, token) {
    const host = String(adminHost || 'tagdeer.app').toLowerCase().replace(/^admin\./, '');
    const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host);
    return `${local ? 'http' : 'https'}://${host}/offer/${token}`;
}

/** Where "Start" on the public offer page sends someone. */
export function offerStartUrl(host, token) {
    const safe = encodeURIComponent(token || '');
    const bare = String(host || '').toLowerCase().split(':')[0];
    if (bare === 'tagdeer.app' || bare === 'www.tagdeer.app') {
        return `https://merchant.tagdeer.app/login?offer=${safe}`;
    }
    return `/merchant/login?offer=${safe}`;
}

/** "free Pro for 3 months" in either language. */
export function offerSummary({ tier, months }, lang = 'ar') {
    const n = Number(months) || 0;
    if (lang === 'en') {
        return `${planLabel(tier, 'en')} free for ${n} ${n === 1 ? 'month' : 'months'}`;
    }
    const m = n === 1 ? 'شهر واحد' : n === 2 ? 'شهرين' : n <= 10 ? `${n} أشهر` : `${n} شهراً`;
    return `باقة ${planLabel(tier, 'ar')} مجاناً لمدة ${m}`;
}

/** The WhatsApp message an admin sends with an offer link. */
export function offerMessage({ tier, months, link }, lang = 'ar') {
    if (lang === 'en') {
        return `Tagdeer is giving your shop ${offerSummary({ tier, months }, 'en')}. Open the link, sign in and claim your business page. The free months start when your page is confirmed, and nothing is charged afterwards: ${link}`;
    }
    return `تقدير يقدّم لمحلك ${offerSummary({ tier, months }, 'ar')}. افتح الرابط، سجّل الدخول ووثّق صفحة نشاطك. تبدأ الأشهر المجانية عند توثيق الصفحة، ولا يُخصم منك أي مبلغ بعدها: ${link}`;
}

/** The line added to a claim link's WhatsApp message when it carries an offer. */
export function offerClaimNote({ tier, months }, lang = 'ar') {
    if (lang === 'en') {
        return `The link also gives you ${offerSummary({ tier, months }, 'en')}, starting when your page is confirmed. Nothing is charged afterwards.`;
    }
    return `ويمنحك الرابط أيضاً ${offerSummary({ tier, months }, 'ar')}، تبدأ عند توثيق صفحتك، ولا يُخصم منك أي مبلغ بعدها.`;
}

const RESULT_TEXT = {
    saved: {
        ar: 'تم حفظ عرض الباقة المجانية. يبدأ عند توثيق نشاطك.',
        en: 'Your free plan is saved. It starts when your business is confirmed.',
    },
    started: {
        ar: 'بدأت باقتك المجانية. ترى تاريخ انتهائها في صفحة الفوترة.',
        en: 'Your free plan has started. Billing shows when it ends.',
    },
    paid_plan: {
        ar: 'لديك باقة مدفوعة بالفعل، فلا يمكن استبدالها بالعرض المجاني.',
        en: 'You already have a paid plan, so the free offer cannot replace it.',
    },
    free_plan_running: {
        ar: 'لديك باقة مجانية تعمل الآن.',
        en: 'You already have a free plan running.',
    },
    account_used: {
        ar: 'استخدم هذا الحساب باقة مجانية من قبل. العرض مرة واحدة لكل حساب.',
        en: 'This account already had a free plan. The offer is once per account.',
    },
    business_used: {
        ar: 'حصل هذا النشاط على باقة مجانية من قبل.',
        en: 'This business already had a free plan.',
    },
    phone_used: {
        ar: 'استُخدم رقم الهاتف هذا لباقة مجانية من قبل.',
        en: 'This phone number was already used for a free plan.',
    },
    full: { ar: 'اكتملت أماكن هذا العرض.', en: 'This offer is full.' },
    offer_full: { ar: 'اكتملت أماكن هذا العرض.', en: 'This offer is full.' },
    ended: { ar: 'انتهى هذا العرض.', en: 'This offer has ended.' },
    offer_ended: { ar: 'انتهى هذا العرض.', en: 'This offer has ended.' },
    paused: { ar: 'هذا العرض متوقف الآن.', en: 'This offer is paused for now.' },
    cancelled: { ar: 'تم إلغاء هذا العرض.', en: 'This offer was cancelled.' },
    offer_cancelled: { ar: 'تم إلغاء هذا العرض.', en: 'This offer was cancelled.' },
    not_found: { ar: 'رابط العرض هذا غير صالح.', en: 'This offer link is not valid.' },
};

/** What to tell the shop after trying to save an offer. */
export function offerResultMessage(status, lang = 'ar') {
    const entry = RESULT_TEXT[status] || RESULT_TEXT.not_found;
    return lang === 'en' ? entry.en : entry.ar;
}

export function offerResultIsGood(status) {
    return status === 'saved' || status === 'started';
}

/** Funnel rate as a whole percent, or null when there is nothing to divide by. */
export function funnelRate(part, whole) {
    const p = Number(part) || 0;
    const w = Number(whole) || 0;
    if (w <= 0) return null;
    return Math.round((p / w) * 100);
}

function shortDate(value, lang) {
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString(lang === 'en' ? 'en-GB' : 'ar-LY', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Tripoli' });
}

/**
 * The line the Billing page shows about a free-plan offer, or null.
 * `redemption` is the shop's newest started or ended offer row
 * ({ status, ends_at, ended_at }); `tier` is the offer plan's tier name.
 */
export function offerBillingNote(redemption, tier, lang = 'ar') {
    if (!redemption || !redemption.ends_at) return null;
    const plan = planLabel(tier || 'Pro', lang);
    if (redemption.status === 'started') {
        const date = shortDate(redemption.ends_at, lang);
        return lang === 'en'
            ? `Free ${plan} until ${date}. After that your shop moves to the Free plan. Nothing is charged and nothing is deleted.`
            : `باقة ${plan} مجانية حتى ${date}. بعدها ينتقل محلك إلى الباقة المجانية، دون أي خصم ودون حذف أي شيء.`;
    }
    if (redemption.status === 'ended') {
        const date = shortDate(redemption.ended_at || redemption.ends_at, lang);
        return lang === 'en'
            ? `Your free ${plan} ended on ${date}. Nothing was charged and nothing was deleted; extras above the Free plan are paused until you upgrade.`
            : `انتهت باقة ${plan} المجانية في ${date}. لم يُخصم أي مبلغ ولم يُحذف شيء، والمزايا الزائدة عن الباقة المجانية متوقفة حتى الترقية.`;
    }
    return null;
}
