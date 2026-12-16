// L1d Rewards hub: helpers for the Near me and My level tabs.
// Pure functions only, so they are easy to test.

export const HUB_TABS = ['near', 'coupons', 'level'];

/** ?tab=near|coupons|level -> a known tab; My coupons is the default. */
export function hubTabFromQuery(value) {
    return HUB_TABS.includes(value) ? value : 'coupons';
}

export const TIER_NAMES_AR = { Guest: 'ضيف', Bronze: 'برونزي', Silver: 'فضي', Gold: 'ذهبي', VIP: 'VIP' };
export const TIER_ORDER = ['Guest', 'Bronze', 'Silver', 'Gold', 'VIP'];
const TARGET_TIER_NAME = { SILVER_ONLY: 'Silver', GOLD_ONLY: 'Gold', VIP_ONLY: 'VIP' };

export function tierLabel(tier, lang) {
    if (!tier) return '';
    return lang === 'ar' ? (TIER_NAMES_AR[tier] || tier) : tier;
}

const num = (v) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
};

const fmt = (n, lang) => Number(n).toLocaleString(lang === 'ar' ? 'ar-LY' : 'en-US');

/** The hour (0-23) in Libya right now. */
export function libyaHourNow(date = new Date()) {
    const h = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Tripoli', hour: '2-digit', hourCycle: 'h23' }).format(date);
    return Number(h) % 24;
}

/** {from, to} from rules.hours when it is well formed, else null. */
export function offerHours(rules) {
    const h = rules?.hours;
    if (!h || typeof h !== 'object') return null;
    const from = num(h.from);
    const to = num(h.to);
    if (from === null || to === null || from === to) return null;
    if (from < 0 || from > 23 || to < 0 || to > 23) return null;
    return { from, to };
}

const pad = (n) => String(n).padStart(2, '0');

export function hoursText(hours) {
    return hours ? `${pad(hours.from)}:00–${pad(hours.to)}:00` : '';
}

/** Is a time window open at this Libya hour? From is included, to is not; it may wrap past midnight. */
export function hoursOpenAt(hours, hour) {
    if (!hours) return true;
    return hours.from < hours.to
        ? hour >= hours.from && hour < hours.to
        : hour >= hours.from || hour < hours.to;
}

/** What the member gets, in a few words. */
export function offerValueLabel(offer, lang) {
    const ar = lang === 'ar';
    const rules = offer?.rules || {};
    if (offer?.mechanic === 'buy_x_get_y') {
        const get = rules.get_item ? `${rules.get_quantity} × ${rules.get_item}` : null;
        return ar
            ? `اشترِ ${rules.buy_quantity} × ${rules.buy_item} واحصل على ${get || `${rules.get_quantity} مجاناً`}`
            : `Buy ${rules.buy_quantity} × ${rules.buy_item}, get ${get || `${rules.get_quantity} free`}`;
    }
    if (offer?.offer_type === 'free_item') {
        const item = offer.item_name || offer.title || '';
        return ar ? `${item} مجاناً` : `Free ${item}`;
    }
    const v = num(offer?.discount_value);
    if (v === null) return offer?.title || '';
    if (offer.offer_type === 'percentage') return ar ? `خصم ${v}%` : `${v}% off`;
    return ar ? `خصم ${v} د.ل` : `${v} LYD off`;
}

/** The kind of offer, as a short tag. */
export function offerKindLabel(offer, lang) {
    const ar = lang === 'ar';
    const rules = offer?.rules || {};
    switch (offer?.mechanic) {
        case 'stamp_card':
            return ar ? 'بطاقة أختام' : 'Stamp card';
        case 'tier_perk':
            return ar ? 'ميزة المستوى' : 'Level perk';
        case 'buy_x_get_y':
            return ar ? 'اشترِ واحصل' : 'Buy and get';
        default:
            if (rules.first_visit_only === true) return ar ? 'عرض الزيارة الأولى' : 'First visit offer';
            if (offerHours(rules)) return ar ? 'عرض الأوقات الهادئة' : 'Quiet hours offer';
            return ar ? 'عرض عند الكاونتر' : 'At the counter';
    }
}

/** The rule line under an offer, so the rule is on the reward. */
export function offerRuleLine(offer, lang) {
    const ar = lang === 'ar';
    const rules = offer?.rules || {};
    const parts = [];
    if (offer?.mechanic === 'stamp_card') {
        const need = num(rules.stamps_required);
        const starter = num(rules.starter_stamps) || 0;
        if (need) parts.push(ar ? `${need} أختام` : `${need} stamps`);
        if (starter > 0) parts.push(ar ? `تبدأ بـ ${starter} مجاناً` : `starts with ${starter} free`);
        parts.push(ar ? 'ختم واحد في اليوم' : 'one stamp a day');
    }
    if (offer?.mechanic === 'tier_perk') {
        const t = TARGET_TIER_NAME[offer.target_tier];
        if (t) parts.push(ar ? `لمستوى ${tierLabel(t, 'ar')} وأعلى` : `${t} members and up`);
    }
    if (rules.first_visit_only === true) parts.push(ar ? 'لزيارتك الأولى فقط' : 'your first visit only');
    const hours = offerHours(rules);
    if (hours) parts.push(ar ? `${hoursText(hours)} بتوقيت ليبيا` : `${hoursText(hours)} Libya time`);
    if (offer?.expiry_date) {
        const d = new Date(offer.expiry_date);
        if (!Number.isNaN(d.getTime())) {
            const day = d.toLocaleDateString(ar ? 'ar-LY' : 'en-GB', { day: 'numeric', month: 'short', timeZone: 'Africa/Tripoli' });
            parts.push(ar ? `حتى ${day}` : `until ${day}`);
        }
    }
    return parts.join(' · ');
}

/**
 * Can the member use it on their next visit?
 *   'ready'         yes
 *   'later'         a quiet-hours offer outside its hours right now
 *   'visited'       a first-visit offer at a place they already visited
 *   'tier'          a perk for a higher level
 */
export function offerState(offer, hour = libyaHourNow()) {
    if (offer?.tier_ok === false) return 'tier';
    if (offer?.rules?.first_visit_only === true && offer?.visited_before) return 'visited';
    const hours = offerHours(offer?.rules);
    if (hours && !hoursOpenAt(hours, hour)) return 'later';
    return 'ready';
}

export function offerStateText(state, offer, lang) {
    const ar = lang === 'ar';
    switch (state) {
        case 'later':
            return ar
                ? `يبدأ عند ${hoursText(offerHours(offer.rules)).split('–')[0]} بتوقيت ليبيا`
                : `Starts at ${hoursText(offerHours(offer.rules)).split('–')[0]} Libya time`;
        case 'visited':
            return ar ? 'زرت هذا المكان من قبل، وهذا العرض للزيارة الأولى' : "You've been here before; this offer is for first visits";
        case 'tier': {
            const t = TARGET_TIER_NAME[offer?.target_tier];
            return ar ? `يُفتح عند مستوى ${tierLabel(t, 'ar')}` : `Opens at ${t} level`;
        }
        default:
            return ar ? 'أظهر بطاقة القَدْر عند الدفع' : 'Show your Gader Pass when you pay';
    }
}

/** Ready offers first, then later today, then the rest; order inside each group is kept. */
export function sortOffers(offers, hour = libyaHourNow()) {
    const rank = { ready: 0, later: 1, visited: 2, tier: 3 };
    return (offers || [])
        .map((o, i) => ({ o, i, r: rank[offerState(o, hour)] }))
        .sort((a, b) => a.r - b.r || a.i - b.i)
        .map((x) => x.o);
}

// ── My level ───────────────────────────────────────────────────────────────

export const DEFAULT_TIER_SETTINGS = Object.freeze({
    thresholds: { guest: 0, bronze: 20, silver: 1000, gold: 5000, vip: 30000 },
    poolPerWeek: { Guest: 1, Bronze: 1, Silver: 2, Gold: 3, VIP: 4 },
    earlyAccess: { hours: 24, min_tier: 'Gold' },
    caps: { Silver: { daily: 100, weekly: 400 }, Gold: { daily: 120, weekly: 500 }, VIP: { daily: 150, weekly: 600 } },
    baseCaps: { daily: 80, weekly: 300 },
});

const parseJson = (v) => {
    if (typeof v !== 'string') return v;
    try { return JSON.parse(v); } catch { return null; }
};

/** platform_config rows -> the settings the level table needs, with defaults for anything missing. */
export function tierSettingsFromConfig(rows) {
    const byKey = {};
    for (const r of rows || []) byKey[r.key] = parseJson(r.value);
    const out = {
        thresholds: { ...DEFAULT_TIER_SETTINGS.thresholds },
        poolPerWeek: { ...DEFAULT_TIER_SETTINGS.poolPerWeek },
        earlyAccess: { ...DEFAULT_TIER_SETTINGS.earlyAccess },
        caps: { ...DEFAULT_TIER_SETTINGS.caps },
        baseCaps: { ...DEFAULT_TIER_SETTINGS.baseCaps },
    };
    const th = byKey.vip_thresholds;
    if (th && typeof th === 'object') {
        for (const k of Object.keys(out.thresholds)) if (num(th[k]) !== null) out.thresholds[k] = num(th[k]);
    }
    const pw = byKey.pool_coupons_per_week_by_tier;
    if (pw && typeof pw === 'object') {
        for (const k of TIER_ORDER) if (num(pw[k]) !== null && num(pw[k]) >= 0) out.poolPerWeek[k] = Math.floor(num(pw[k]));
    }
    const ea = byKey.pool_early_access;
    if (ea && typeof ea === 'object') {
        if (num(ea.hours) !== null) out.earlyAccess.hours = num(ea.hours);
        if (TIER_ORDER.includes(ea.min_tier)) out.earlyAccess.min_tier = ea.min_tier;
    }
    const caps = byKey.gader_earn_caps_by_tier;
    if (caps && typeof caps === 'object') {
        for (const k of TIER_ORDER) {
            const c = caps[k];
            if (c && num(c.daily) !== null && num(c.weekly) !== null) out.caps[k] = { daily: num(c.daily), weekly: num(c.weekly) };
        }
    }
    if (num(byKey.gader_daily_earn_cap) !== null) out.baseCaps.daily = num(byKey.gader_daily_earn_cap);
    if (num(byKey.gader_weekly_earn_cap) !== null) out.baseCaps.weekly = num(byKey.gader_weekly_earn_cap);
    return out;
}

/** One row per tier from Bronze up: Gader needed, pool coupons a week, first look, weekly Gader cap. */
export function tierRows(settings) {
    const s = settings || DEFAULT_TIER_SETTINGS;
    const earlyRank = TIER_ORDER.indexOf(s.earlyAccess?.min_tier || 'Gold');
    return TIER_ORDER.slice(1).map((tier) => ({
        tier,
        gader: s.thresholds[tier.toLowerCase()] ?? 0,
        poolPerWeek: s.poolPerWeek[tier] ?? 1,
        earlyAccess: earlyRank >= 0 && TIER_ORDER.indexOf(tier) >= earlyRank,
        weeklyCap: (s.caps[tier] || s.baseCaps).weekly,
    }));
}

/** Member's tier name as one of TIER_ORDER (Guest when unknown). */
export function normalizeTierName(tier) {
    const t = String(tier || '').split(' ')[0].toLowerCase();
    return TIER_ORDER.find((x) => x.toLowerCase() === t) || 'Guest';
}

/** Bar toward a Gader target: {value, target, pct, left, done}. */
export function gaderBar(value, target) {
    const v = Math.max(0, num(value) || 0);
    const t = Math.max(0, num(target) || 0);
    if (t === 0) return { value: v, target: t, pct: 100, left: 0, done: true };
    const pct = Math.min(100, Math.round((v / t) * 100));
    return { value: v, target: t, pct, left: Math.max(0, t - v), done: v >= t };
}

export function gaderLeftText(bar, lang) {
    return lang === 'ar' ? `باقي ${fmt(bar.left, 'ar')} قَدْر` : `${fmt(bar.left, 'en')} Gader to go`;
}
