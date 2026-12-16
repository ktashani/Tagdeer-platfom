/**
 * Loyalty mechanics (P4) for the merchant portal, scanner and wallet.
 *
 * The database enforces the same matrix and rules (migration
 * 20261217000100_loyalty_p4_mechanics.sql); this module only shapes the UI
 * and catches mistakes before a round trip.
 *
 *   coupon       – single-use coupon on any channel (every plan)
 *   promotion    – time-boxed offer with a per-person limit (pool or walk-in)
 *   buy_x_get_y  – "buy 2, get 1"; the merchant confirms the basket (pool or walk-in)
 *   stamp_card   – N verified walk-ins, one a day, earn a reward coupon (walk-in)
 *   tier_perk    – standing benefit for Silver / Gold / VIP members (walk-in)
 */

export const MECHANICS = ['coupon', 'promotion', 'buy_x_get_y', 'stamp_card', 'tier_perk'];

const MECHANIC_RULES = {
    coupon: ['PUBLIC_POOL', 'VIP_SCAN', 'RESOLUTION_ONLY'],
    promotion: ['PUBLIC_POOL', 'VIP_SCAN'],
    buy_x_get_y: ['PUBLIC_POOL', 'VIP_SCAN'],
    stamp_card: ['VIP_SCAN'],
    tier_perk: ['VIP_SCAN'],
};

export const MECHANIC_LABELS = {
    coupon: { en: 'Coupon', ar: 'كوبون' },
    promotion: { en: 'Promotion', ar: 'عرض لفترة محدودة' },
    buy_x_get_y: { en: 'Buy X get Y', ar: 'اشترِ واحصل' },
    stamp_card: { en: 'Stamp card', ar: 'بطاقة أختام' },
    tier_perk: { en: 'Tier perk', ar: 'ميزة المستوى' },
};

export const MECHANIC_HINTS = {
    coupon: 'A single-use coupon.',
    promotion: 'A time-boxed offer with a limit per person, e.g. 15% during Ramadan.',
    buy_x_get_y: 'Buy a set quantity, get something free. You confirm the basket at the counter.',
    stamp_card: 'Each verified visit adds a stamp (one a day). A full card earns the reward below.',
    tier_perk: 'A standing benefit for Silver, Gold or VIP members, applied after scanning their Gader Pass.',
};

export const PERK_TIERS = ['SILVER_ONLY', 'GOLD_ONLY', 'VIP_ONLY'];

export const DEFAULT_RULES = {
    coupon: {},
    promotion: { per_person_limit: 1 },
    buy_x_get_y: { buy_quantity: 2, buy_item: '', get_quantity: 1, get_item: '' },
    stamp_card: { stamps_required: 10, card_validity_days: 90, starter_stamps: 1 },
    tier_perk: {},
};

export function mechanicLabel(mechanic, lang = 'en') {
    const entry = MECHANIC_LABELS[mechanic] || MECHANIC_LABELS.coupon;
    return entry[lang] || entry.en;
}

/** Channels (distribution rules) a mechanic may run on. */
export function rulesForMechanic(mechanic) {
    return MECHANIC_RULES[mechanic] || MECHANIC_RULES.coupon;
}

export function mechanicAllowsRule(mechanic, rule) {
    return rulesForMechanic(mechanic).includes(rule);
}

/** Mechanics that can run on a channel. */
export function mechanicsForRule(rule) {
    return MECHANICS.filter((m) => mechanicAllowsRule(m, rule));
}

/** Free keeps the coupon only; Pro and Enterprise get every mechanic (D-08). */
export function mechanicsForPlan(tier) {
    return !tier || tier === 'Free' ? ['coupon'] : [...MECHANICS];
}

export function isMechanicAllowedOnPlan(mechanic, tier) {
    return mechanicsForPlan(tier).includes(mechanic || 'coupon');
}

/** Offers that staff apply at the counter instead of giving a wallet coupon. */
export function isCounterMechanic(mechanic) {
    return mechanic === 'promotion' || mechanic === 'buy_x_get_y' || mechanic === 'tier_perk';
}

function wholeBetween(value, min, max) {
    const n = Number(value);
    return value !== '' && value !== null && value !== undefined && Number.isInteger(n) && n >= min && n <= max;
}

/**
 * Builds the `rules` object stored on the program from form values.
 * Numbers are coerced; text is trimmed; empty optional text is dropped.
 */
export function buildRules(mechanic, values = {}, { walkIn = false } = {}) {
    switch (mechanic) {
        case 'promotion':
            return { per_person_limit: Number(values.per_person_limit ?? 1), ...(walkIn ? buildTimingRules(values) : {}) };
        case 'buy_x_get_y': {
            const rules = {
                buy_quantity: Number(values.buy_quantity),
                buy_item: String(values.buy_item ?? '').trim(),
                get_quantity: Number(values.get_quantity),
            };
            const getItem = String(values.get_item ?? '').trim();
            if (getItem) rules.get_item = getItem;
            return { ...rules, ...(walkIn ? buildTimingRules(values) : {}) };
        }
        case 'stamp_card': {
            const rules = {
                stamps_required: Number(values.stamps_required),
                card_validity_days: Number(values.card_validity_days),
            };
            // L1c: starter stamps every new card begins with (0 to 2).
            const starter = Number(values.starter_stamps ?? 0);
            if (starter > 0) rules.starter_stamps = starter;
            return rules;
        }
        default:
            return {};
    }
}

/** Mechanics that can take the welcome (first visit) and offer-hours rules. */
export const TIMED_MECHANICS = ['promotion', 'buy_x_get_y'];

export function supportsTimingRules(mechanic, distributionRule) {
    return TIMED_MECHANICS.includes(mechanic) && distributionRule === 'VIP_SCAN';
}

/**
 * L1b: optional walk-in rules from form values.
 * first_visit_only: the offer is only for a customer's first visit here.
 * hours: { from, to } whole hours 0–23, Libya time; "to" is not included
 * and the window may pass midnight (22 → 2).
 */
export function buildTimingRules(values = {}) {
    const rules = {};
    if (values.first_visit_only === true) rules.first_visit_only = true;
    if (values.hours_enabled) {
        rules.hours = { from: Number(values.hours_from), to: Number(values.hours_to) };
    }
    return rules;
}

function timingRulesError(mechanic, distributionRule, rules) {
    const hasTiming = rules.first_visit_only !== undefined || rules.hours !== undefined;
    if (!hasTiming) return null;
    if (!supportsTimingRules(mechanic, distributionRule)) {
        return 'Welcome and quiet-hours rules are for walk-in promotions and Buy X get Y.';
    }
    if (rules.first_visit_only !== undefined && typeof rules.first_visit_only !== 'boolean') {
        return 'First visit only must be yes or no.';
    }
    if (rules.hours !== undefined) {
        const h = rules.hours;
        if (!h || typeof h !== 'object' || !wholeBetween(h.from, 0, 23) || !wholeBetween(h.to, 0, 23) || Number(h.from) === Number(h.to)) {
            return 'Offer hours need a start and an end hour from 0 to 23, and they can\'t be the same.';
        }
    }
    return null;
}

function pad2(n) {
    return String(n).padStart(2, '0');
}

/** "14:00–17:00", or null when the program has no hours rule. */
export function offerHoursLabel(rules = {}) {
    const h = rules?.hours;
    if (!h || h.from === undefined || h.to === undefined) return null;
    return `${pad2(h.from)}:00–${pad2(h.to)}:00`;
}

/** The hour now in Libya (Africa/Tripoli), 0–23. */
export function libyaHour(now = new Date()) {
    const hour = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: 'Africa/Tripoli' }).format(now);
    return Number(hour) % 24;
}

/** Mirrors _offer_hours_open: true when there is no hours rule or Libya time is inside it. */
export function offerOpenNow(rules = {}, now = new Date()) {
    const h = rules?.hours;
    if (!h || h.from === undefined || h.to === undefined) return true;
    const from = Number(h.from);
    const to = Number(h.to);
    if (from === to) return true;
    const hour = libyaHour(now);
    return from < to ? hour >= from && hour < to : hour >= from || hour < to;
}

/**
 * Returns a message for the merchant, or null when the program is valid.
 * Mirrors _validate_program_mechanic in the database.
 */
export function validateProgram({ mechanic = 'coupon', distributionRule, rules = {}, targetTier = 'ALL', expiryDate } = {}) {
    if (!MECHANICS.includes(mechanic)) return 'Unknown program type.';
    if (!mechanicAllowsRule(mechanic, distributionRule)) {
        if (mechanic === 'stamp_card' || mechanic === 'tier_perk') return 'Stamp cards and tier perks are walk-in programs.';
        return 'Promotions and Buy X get Y run in the community pool or at walk-in, not as apology coupons.';
    }
    const timingError = timingRulesError(mechanic, distributionRule, rules);
    if (timingError) return timingError;
    switch (mechanic) {
        case 'promotion':
            if (!expiryDate) return 'A promotion needs an end date.';
            if (rules.per_person_limit !== undefined && !wholeBetween(rules.per_person_limit, 1, 10)) {
                return 'Uses per person must be a whole number from 1 to 10.';
            }
            return null;
        case 'buy_x_get_y':
            if (!wholeBetween(rules.buy_quantity, 1, 20)) return 'Buy quantity must be a whole number from 1 to 20.';
            if (!wholeBetween(rules.get_quantity, 1, 10)) return 'Get quantity must be a whole number from 1 to 10.';
            if (!rules.buy_item || String(rules.buy_item).trim().length === 0 || String(rules.buy_item).length > 80) {
                return 'Say what the customer buys (up to 80 characters).';
            }
            if (rules.get_item && String(rules.get_item).length > 80) return 'What the customer gets can be up to 80 characters.';
            return null;
        case 'stamp_card':
            if (!wholeBetween(rules.stamps_required, 3, 20)) return 'A stamp card needs from 3 to 20 stamps.';
            if (!wholeBetween(rules.card_validity_days, 14, 365)) return 'A stamp card lasts from 14 to 365 days.';
            if (rules.starter_stamps !== undefined) {
                if (!wholeBetween(rules.starter_stamps, 0, 2)) return 'Starter stamps must be 0, 1 or 2.';
                if (Number(rules.stamps_required) - Number(rules.starter_stamps) < 2) return 'Leave at least 2 stamps to earn by visiting.';
            }
            return null;
        case 'tier_perk':
            if (!PERK_TIERS.includes(targetTier)) return 'A tier perk is for Silver, Gold or VIP members.';
            return null;
        default:
            return null;
    }
}

/** One plain line describing a program's rules, for cards and the scanner. */
export function describeRules(mechanic, rules = {}, targetTier) {
    const base = describeMechanicRules(mechanic, rules, targetTier);
    const extras = [];
    if (rules?.first_visit_only === true) extras.push('First visit only');
    const hours = offerHoursLabel(rules);
    if (hours) extras.push(`${hours} Libya time`);
    return [base, ...extras].filter(Boolean).join(' · ');
}

function describeMechanicRules(mechanic, rules = {}, targetTier) {
    switch (mechanic) {
        case 'promotion': {
            const n = Number(rules.per_person_limit || 1);
            return n === 1 ? 'Once per person' : `Up to ${n} times per person`;
        }
        case 'buy_x_get_y': {
            const get = rules.get_item ? `${rules.get_quantity} × ${rules.get_item}` : `${rules.get_quantity} free`;
            return `Buy ${rules.buy_quantity} × ${rules.buy_item}, get ${get}`;
        }
        case 'stamp_card': {
            const starter = Number(rules.starter_stamps || 0);
            const base = `${rules.stamps_required} stamps, card lasts ${rules.card_validity_days} days`;
            if (!starter) return base;
            return `${base}, starts with ${starter} free ${starter === 1 ? 'stamp' : 'stamps'}`;
        }
        case 'tier_perk':
            return `For ${tierName(targetTier)} members and above`;
        default:
            return '';
    }
}

export function tierName(targetTier) {
    switch (targetTier) {
        case 'SILVER_ONLY': return 'Silver';
        case 'GOLD_ONLY': return 'Gold';
        case 'VIP_ONLY': return 'VIP';
        case 'BRONZE_ONLY': return 'Bronze';
        default: return 'all';
    }
}

/** Migdar (progress bar) values for a stamp card. */
export function stampProgress(card) {
    const required = Math.max(1, Number(card?.stamps_required) || 1);
    const count = Math.min(required, Math.max(0, Number(card?.stamps_count) || 0));
    return { count, required, remaining: required - count, percent: Math.round((count / required) * 100) };
}

/**
 * Whole days left on a stamp card before it ends (0 on its last day),
 * or null when the card has no end date or is not active.
 */
export function stampCardDaysLeft(card, now = new Date()) {
    if (!card?.expires_at || (card.status && card.status !== 'active')) return null;
    const end = new Date(card.expires_at).getTime();
    if (Number.isNaN(end)) return null;
    const ms = end - now.getTime();
    if (ms <= 0) return 0;
    return Math.floor(ms / 86400000);
}
