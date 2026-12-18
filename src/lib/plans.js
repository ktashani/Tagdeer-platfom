// Plans: one list (platform_config.tier_pricing), shown with friendly names.
// The internal plan name (`name`) is what subscriptions store and what the
// database compares ("Free", "Pro", "Enterprise"). Shops see `label`
// ("Business" for Enterprise) or the Arabic name.

const DEFAULT_LABELS = {
    free: { en: 'Free', ar: 'مجانية' },
    pro: { en: 'Pro', ar: 'برو' },
    enterprise: { en: 'Business', ar: 'أعمال' },
};

const ADDON_TYPES = {
    location: { en: 'Extra branch', ar: 'فرع إضافي', request: 'Branch Addon' },
    campaign: { en: 'Extra campaign', ar: 'حملة إضافية', request: 'Campaign Addon' },
    ribbon: { en: 'Extra ribbon', ar: 'شريط إضافي', request: 'Ribbon Addon' },
};

/** Find a plan in the list by its internal name or id (case-insensitive). */
export function findPlan(plans, nameOrId) {
    if (!Array.isArray(plans) || !nameOrId) return null;
    const key = String(nameOrId).toLowerCase();
    return (
        plans.find((p) => String(p?.name || '').toLowerCase() === key) ||
        plans.find((p) => String(p?.id || '').toLowerCase() === key) ||
        null
    );
}

/** Name to show a shop: Arabic name in Arabic, else the label, else the internal name. */
export function planLabel(planOrName, lang = 'en', plans = null) {
    const plan =
        typeof planOrName === 'string' ? findPlan(plans, planOrName) || { name: planOrName } : planOrName;
    if (!plan) return '';
    const key = String(plan.id || plan.name || '').toLowerCase();
    const fallback = DEFAULT_LABELS[key] || DEFAULT_LABELS[String(plan.name || '').toLowerCase()];
    if (lang === 'ar') return plan.name_ar || fallback?.ar || plan.label || plan.name || '';
    return plan.label || fallback?.en || plan.name || '';
}

/** Yearly price: the plan's own figure, else 10 months of the monthly price. */
export function yearlyPrice(plan) {
    if (!plan) return 0;
    const set = Number(plan.price_yearly);
    if (Number.isFinite(set) && set > 0) return set;
    const monthly = Number(plan.price || 0);
    return monthly > 0 ? monthly * 10 : 0;
}

/** What a request for this plan and cycle costs and how long it lasts. */
export function planRequest(plan, cycle = 'monthly') {
    const yearly = cycle === 'yearly';
    return {
        requested_tier: plan?.name,
        amount: yearly ? yearlyPrice(plan) : Number(plan?.price || 0),
        duration: yearly ? 'Year 1' : '1 Month',
    };
}

/** Paid plans a shop can move to, cheapest first. */
export function upgradeOptions(plans, currentTier) {
    const current = String(currentTier || '').toLowerCase();
    return (Array.isArray(plans) ? plans : [])
        .filter((p) => p && p.isActive !== false && Number(p.price || 0) > 0)
        .filter((p) => String(p.name || '').toLowerCase() !== current)
        .sort((a, b) => Number(a.price || 0) - Number(b.price || 0));
}

export function addonInfo(type) {
    return ADDON_TYPES[type] || null;
}

export const ADDON_KEYS = Object.keys(ADDON_TYPES);
