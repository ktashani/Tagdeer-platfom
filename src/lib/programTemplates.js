/**
 * L1e: ready-made loyalty programs per business category for the merchant studio.
 *
 * A template only fills the create form; the merchant can change every field
 * before launching, and the usual checks (plan, channel, rules) still run.
 * Nothing here touches the database.
 *
 * Form rule keys used by templates:
 *   per_person_limit                 promotion (P4)
 *   buy_quantity, buy_item, get_quantity   Buy X get Y (P4)
 *   stamps_required, card_validity_days    stamp card (P4)
 *   starter_stamps                   stamp card starter stamps (L1c)
 *   first_visit_only, hours_enabled, hours_from, hours_to   welcome / quiet hours (L1b)
 * Keys from L1b and L1c are saved once those changes are in Staging; until then
 * buildRules leaves them out, so merge L1b and L1c before this.
 */

import { resolveCategoryByDbName } from './seoTaxonomy';
import { rulesForFamily } from './campaignChannels';
import { isMechanicAllowedOnPlan } from './loyaltyMechanics';

export const TEMPLATE_GOALS = {
    new: { en: 'Win new customers', ar: 'زبائن جدد' },
    back: { en: 'Bring them back', ar: 'يرجعون مرة ثانية' },
    quiet: { en: 'Fill quiet hours', ar: 'تعبئة الأوقات الهادئة' },
    sorry: { en: 'Put things right', ar: 'اعتذار لزبون' },
};

const GOAL_ORDER = ['new', 'back', 'quiet', 'sorry'];

// Reusable programs. Text is plain and short; amounts are starting points.
const T = {
    poolCoupon: {
        id: 'pool_coupon',
        goal: 'new',
        channel: 'PUBLIC_POOL',
        mechanic: 'coupon',
        name: { en: 'Pool coupon for new customers', ar: 'كوبون للزبائن الجدد' },
        line: { en: 'Tagdeer sends 15% off to members who haven’t visited you yet.', ar: 'تقدير يرسل خصم 15% لأعضاء لم يزوروك بعد.' },
        offer: { offerType: 'percentage', value: 15 },
        quantity: 25,
        days: 30,
    },
    welcomeOffer: {
        id: 'welcome_offer',
        goal: 'new',
        channel: 'VIP_SCAN',
        mechanic: 'promotion',
        name: { en: 'Welcome offer', ar: 'عرض الزيارة الأولى' },
        line: { en: '15% off a customer’s first visit, applied when you scan their Gader Pass.', ar: 'خصم 15% في أول زيارة للزبون، يُطبَّق عند مسح بطاقة القَدْر.' },
        offer: { offerType: 'percentage', value: 15 },
        quantity: 50,
        days: 60,
        rules: { per_person_limit: 1, first_visit_only: true },
    },
    apologyCoupon: {
        id: 'apology_coupon',
        goal: 'sorry',
        channel: 'RESOLUTION_ONLY',
        mechanic: 'coupon',
        name: { en: 'Apology coupon', ar: 'كوبون اعتذار' },
        line: { en: '20% off to send with your reply when you settle a complaint.', ar: 'خصم 20% ترسله مع ردّك عند حل شكوى.' },
        offer: { offerType: 'percentage', value: 20 },
        quantity: 10,
        days: 90,
    },
};

const CATEGORY_TEMPLATES = {
    cafe: [
        {
            id: 'cafe_stamp_card',
            goal: 'back',
            channel: 'VIP_SCAN',
            mechanic: 'stamp_card',
            name: { en: 'Coffee stamp card', ar: 'بطاقة أختام القهوة' },
            line: { en: '8 visits for a free drink, starting with 1 free stamp.', ar: '8 زيارات مقابل مشروب مجاني، وتبدأ بختم مجاني.' },
            offer: { offerType: 'free_item', itemName: { en: 'Free drink', ar: 'مشروب مجاني' } },
            quantity: 50,
            days: 90,
            rules: { stamps_required: 8, card_validity_days: 90, starter_stamps: 1 },
        },
        T.welcomeOffer,
        T.poolCoupon,
        T.apologyCoupon,
    ],
    restaurant: [
        {
            id: 'restaurant_welcome_dessert',
            goal: 'new',
            channel: 'VIP_SCAN',
            mechanic: 'promotion',
            name: { en: 'Welcome dessert', ar: 'حلى الزيارة الأولى' },
            line: { en: 'A free dessert on a customer’s first visit.', ar: 'حلى مجاني في أول زيارة للزبون.' },
            offer: { offerType: 'free_item', itemName: { en: 'Free dessert', ar: 'حلى مجاني' } },
            quantity: 50,
            days: 60,
            rules: { per_person_limit: 1, first_visit_only: true },
        },
        {
            id: 'restaurant_quiet_lunch',
            goal: 'quiet',
            channel: 'VIP_SCAN',
            mechanic: 'promotion',
            name: { en: 'Quiet-hours lunch', ar: 'غداء الأوقات الهادئة' },
            line: { en: '15% off from 3 to 6 pm, Libya time, up to twice per person.', ar: 'خصم 15% من 3 إلى 6 مساءً بتوقيت ليبيا، حتى مرتين لكل شخص.' },
            offer: { offerType: 'percentage', value: 15 },
            quantity: 100,
            days: 30,
            rules: { per_person_limit: 2, hours_enabled: true, hours_from: 15, hours_to: 18 },
        },
        T.poolCoupon,
        T.apologyCoupon,
    ],
    salon: [
        {
            id: 'salon_stamp_card',
            goal: 'back',
            channel: 'VIP_SCAN',
            mechanic: 'stamp_card',
            name: { en: 'Fifth visit at half price', ar: 'الزيارة الخامسة بنصف السعر' },
            line: { en: '4 visits fill the card; the next one is 50% off.', ar: '4 زيارات تكمل البطاقة، والزيارة التالية بخصم 50%.' },
            offer: { offerType: 'percentage', value: 50 },
            quantity: 30,
            days: 120,
            rules: { stamps_required: 4, card_validity_days: 120, starter_stamps: 0 },
        },
        T.welcomeOffer,
        T.poolCoupon,
        T.apologyCoupon,
    ],
    gym: [
        {
            id: 'gym_silver_class',
            goal: 'back',
            channel: 'VIP_SCAN',
            mechanic: 'tier_perk',
            name: { en: 'Free class for Silver members', ar: 'حصة مجانية لأعضاء الفضي' },
            line: { en: 'Silver members and above get a free class, once a day at most.', ar: 'أعضاء الفضي فما فوق يحصلون على حصة مجانية، مرة في اليوم كحد أقصى.' },
            offer: { offerType: 'free_item', itemName: { en: 'Free class', ar: 'حصة مجانية' } },
            quantity: 30,
            days: 90,
            targetTier: 'SILVER_ONLY',
        },
        T.welcomeOffer,
        T.poolCoupon,
        T.apologyCoupon,
    ],
    shop: [
        {
            id: 'shop_buy2_get1',
            goal: 'back',
            channel: 'VIP_SCAN',
            mechanic: 'buy_x_get_y',
            name: { en: 'Buy 2, get 1 free', ar: 'اشترِ 2 واحصل على 1 مجاناً' },
            line: { en: 'Buy two items, get a third free. You confirm the basket at the till.', ar: 'اشترِ قطعتين واحصل على الثالثة مجاناً. تؤكد السلة عند الكاشير.' },
            offer: { offerType: 'free_item', itemName: { en: 'Third item free', ar: 'القطعة الثالثة مجاناً' } },
            quantity: 50,
            days: 30,
            rules: { buy_quantity: 2, buy_item: { en: 'item', ar: 'قطعة' }, get_quantity: 1 },
        },
        T.poolCoupon,
        T.apologyCoupon,
    ],
    carwash: [
        {
            id: 'carwash_stamp_card',
            goal: 'back',
            channel: 'VIP_SCAN',
            mechanic: 'stamp_card',
            name: { en: 'Fourth wash free', ar: 'الغسلة الرابعة مجاناً' },
            line: { en: '3 washes fill the card; the fourth is free.', ar: '3 غسلات تكمل البطاقة، والرابعة مجاناً.' },
            offer: { offerType: 'free_item', itemName: { en: 'Free car wash', ar: 'غسيل سيارة مجاني' } },
            quantity: 40,
            days: 90,
            rules: { stamps_required: 3, card_validity_days: 90, starter_stamps: 0 },
        },
        T.apologyCoupon,
        T.poolCoupon,
    ],
    weddingHall: [
        {
            id: 'hall_season_pool',
            goal: 'new',
            channel: 'PUBLIC_POOL',
            mechanic: 'coupon',
            name: { en: 'Wedding season coupon', ar: 'كوبون موسم الأعراس' },
            line: { en: '10% off a booking, sent by Tagdeer to members who haven’t booked with you.', ar: 'خصم 10% على الحجز، يرسله تقدير لأعضاء لم يحجزوا عندك.' },
            offer: { offerType: 'percentage', value: 10 },
            quantity: 15,
            days: 60,
        },
        T.apologyCoupon,
    ],
    general: [T.welcomeOffer, T.poolCoupon, T.apologyCoupon],
};

const CAFE_WORDS = /caf[eé]|coffee|bakery|sweet|قهو|مقه|كافي|حلو|مخبز/i;
const WASH_WORDS = /wash|غسيل|مغسل/i;
// Fallbacks for names the category list doesn't know yet.
const KEYWORD_SETS = [
    [/wedding|event hall|قاع[ةا]|أفراح|افراح|مناسبات/i, 'weddingHall'],
    [/salon|beauty|barber|spa\b|صالون|حلاق|تجميل/i, 'salon'],
    [/gym|fitness|sport|رياض|لياقة/i, 'gym'],
    [/restaurant|مطعم|مطاعم/i, 'restaurant'],
    [/retail|shop|store|متجر|محل/i, 'shop'],
];

/** Which template set fits a business category (as stored on the business). */
export function templateSetFor(category) {
    const raw = String(category || '').trim();
    const slug = resolveCategoryByDbName(raw)?.slug;
    if (slug === 'restaurants') {
        return CAFE_WORDS.test(raw) && !/restaurant|مطعم|مطاعم/i.test(raw) ? 'cafe' : 'restaurant';
    }
    if (CAFE_WORDS.test(raw)) return 'cafe';
    switch (slug) {
        case 'beauty-wellness': return 'salon';
        case 'gyms-fitness': return 'gym';
        case 'shopping':
        case 'gold-jewelry': return 'shop';
        case 'automotive':
        case 'car-rental': return 'carwash';
        case 'wedding-halls': return 'weddingHall';
        default: {
            if (WASH_WORDS.test(raw)) return 'carwash';
            const hit = KEYWORD_SETS.find(([re]) => re.test(raw));
            return hit ? hit[1] : 'general';
        }
    }
}

/**
 * Templates for a business, limited to the channels of the open tab
 * ('grow' = community pool, 'counter' = walk-in and apology), each marked
 * locked when the merchant's plan doesn't include its program type.
 */
export function templatesFor(category, family, merchantTier = 'Free') {
    const rules = rulesForFamily(family);
    return (CATEGORY_TEMPLATES[templateSetFor(category)] || CATEGORY_TEMPLATES.general)
        .filter((t) => rules.includes(t.channel))
        .map((t) => ({ ...t, locked: !isMechanicAllowedOnPlan(t.mechanic, merchantTier) }))
        .sort((a, b) => GOAL_ORDER.indexOf(a.goal) - GOAL_ORDER.indexOf(b.goal));
}

function pick(text, lang) {
    if (text && typeof text === 'object') return text[lang] || text.en;
    return text;
}

function addDays(days, today = new Date()) {
    const d = new Date(today);
    d.setDate(d.getDate() + days);
    return d.toISOString().split('T')[0];
}

/**
 * The create-form fields a template sets. Timing rules are switched off unless
 * the template turns them on, so a template never inherits an earlier choice.
 */
export function applyTemplate(template, currentRules = {}, { lang = 'en', today = new Date() } = {}) {
    const rules = { ...currentRules, first_visit_only: false, hours_enabled: false };
    for (const [key, value] of Object.entries(template.rules || {})) {
        rules[key] = pick(value, lang);
    }
    return {
        title: pick(template.name, lang),
        offerType: template.offer.offerType,
        value: template.offer.value !== undefined ? String(template.offer.value) : '',
        itemName: template.offer.itemName ? pick(template.offer.itemName, lang) : '',
        quantity: String(template.quantity),
        distributionRule: template.channel,
        mechanic: template.mechanic,
        rules,
        targetTier: template.targetTier || 'ALL',
        expiryDate: addDays(template.days, today),
    };
}

export function goalLabel(goal, lang = 'en') {
    return pick(TEMPLATE_GOALS[goal] || TEMPLATE_GOALS.new, lang);
}

export function templateText(template, lang = 'en') {
    return { name: pick(template.name, lang), line: pick(template.line, lang) };
}

function formatNumber(n) {
    return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.?0+$/, '');
}

/**
 * The most a campaign can cost if every coupon or reward is used, shown
 * before launch. Percentages depend on the bill, so they get no total.
 */
export function campaignCostLine({ offerType, value, itemName, quantity } = {}, lang = 'en') {
    const qty = parseInt(quantity, 10);
    if (!Number.isFinite(qty) || qty <= 0) return null;
    const ar = lang === 'ar';
    if (offerType === 'fixed') {
        const amount = parseFloat(value);
        if (!Number.isFinite(amount) || amount <= 0) return null;
        const total = formatNumber(amount * qty);
        return ar
            ? `${qty} كوبون × ${formatNumber(amount)} د.ل = حتى ${total} د.ل إذا استُخدمت كلها.`
            : `${qty} coupons × ${formatNumber(amount)} LYD = up to ${total} LYD if all are used.`;
    }
    if (offerType === 'percentage') {
        const pct = parseFloat(value);
        if (!Number.isFinite(pct) || pct <= 0) return null;
        return ar
            ? `${qty} كوبون بخصم ${formatNumber(pct)}%. التكلفة تعتمد على قيمة كل فاتورة.`
            : `${qty} coupons at ${formatNumber(pct)}% off. The cost depends on each bill.`;
    }
    if (offerType === 'free_item') {
        const item = String(itemName || '').trim();
        if (!item) return null;
        return ar
            ? `حتى ${qty} × ${item} إذا استُخدمت كلها.`
            : `Up to ${qty} × ${item} if all are used.`;
    }
    return null;
}
