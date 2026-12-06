/**
 * Business listing name validation for Tagdeer's Businesses-Only Policy.
 * Prevents URLs, raw phone numbers, social handles, and standalone real-person
 * listings while allowing legitimate named commercial entities (e.g. "عيادة د. أحمد").
 */

const URL_RE = /https?:\/\/|www\.|facebook\.com|instagram\.com|tiktok\.com|wa\.me|t\.me/i;
const HANDLE_RE = /^@[a-zA-Z0-9._-]{2,}$/;
const PHONE_ONLY_RE = /^[\s+\-()0-9]{7,}$/;

// Prefixes strongly indicating a private individual rather than a commercial brand
const PERSON_PREFIX_RE =
    /^(?:السيد|السيدة|الأستاذ|الاستاذ|أستاذ|استاذ|الأخ|الاخ|الأخت|الاخت|الدكتور|الدكتورة|دكتور|دكتورة|د\.\s*|المهندس|المهندسة|مهندس|م\.\s*|المحامي|المحامية|الأستاذة|الاستاذة|فلان|mr\.?|mrs\.?|ms\.?|miss|dr\.?|eng\.?|prof\.?)\s+/i;

// Commercial / institutional words that confirm a business entity even if a founder's title appears
const COMMERCIAL_ENTITY_RE =
    /(?:عيادة|عيادات|مصحة|مستشفى|مركز|مجمع|مكتب|صيدلية|شركة|مؤسسة|مختبر|معمل|معهد|مدرسة|أكاديمية|جامعة|مطعم|مقهى|كافيه|مخبز|باتيسري|متجر|محل|محلات|ورشة|معرض|فندق|مول|سوق|أسواق|مصرف|بنك|وكالة|دار|صالون|مجموعة|قروب|توكيل|clinic|hospital|medical|center|centre|office|law firm|pharmacy|company|co\.|ltd|llc|studio|lab|institute|academy|school|restaurant|cafe|coffee|bakery|shop|store|market|supermarket|hotel|mall|bank|agency|group|salon|workshop|garage)/i;

export function validateBusinessListingName(rawName, isAr = true) {
    const trimmed = String(rawName || '').trim();

    if (!trimmed) {
        return {
            valid: false,
            code: 'empty',
            message: isAr ? 'يرجى إدخال اسم النشاط التجاري' : 'Please enter a business name.',
        };
    }

    if (trimmed.length < 2) {
        return {
            valid: false,
            code: 'too_short',
            message: isAr ? 'اسم النشاط التجاري قصير جداً.' : 'Business name is too short.',
        };
    }

    if (URL_RE.test(trimmed)) {
        return {
            valid: false,
            code: 'url_not_allowed',
            message: isAr
                ? 'يرجى كتابة اسم النشاط التجاري فقط وليس رابط صفحة فيسبوك أو موقع إلكتروني.'
                : 'Please enter the business name itself, not a website or social media URL.',
        };
    }

    if (HANDLE_RE.test(trimmed)) {
        return {
            valid: false,
            code: 'handle_not_allowed',
            message: isAr
                ? 'يرجى إدخال الاسم التجاري الرسمي بدلاً من معرف حساب شخصي (@).'
                : 'Please enter the official business name instead of a personal social handle (@).',
        };
    }

    if (PHONE_ONLY_RE.test(trimmed)) {
        return {
            valid: false,
            code: 'phone_not_allowed',
            message: isAr
                ? 'لا يمكن إدراج رقم هاتف كاسم للنشاط التجاري.'
                : 'A phone number cannot be used as a business listing name.',
        };
    }

    if (PERSON_PREFIX_RE.test(trimmed) && !COMMERCIAL_ENTITY_RE.test(trimmed)) {
        return {
            valid: false,
            code: 'person_not_allowed',
            message: isAr
                ? 'منصة تقدير مخصصة لتقييم الأنشطة التجارية والمؤسسات فقط وليس الأشخاص الطبيعيين. يرجى إدخال اسم العيادة أو المكتب أو الشركة (مثال: عيادة النخبة) وليس اسم فرد.'
                : 'Tagdeer is strictly for evaluating businesses and institutions — not real persons. Please enter the clinic, office, or company name (e.g., Elite Clinic) instead of an individual.',
        };
    }

    return { valid: true, code: null, message: null };
}
