// --- Gamification Helpers ---
// Gader needed for each tier. Same defaults as platform_config vip_thresholds;
// the database also asks for a tier's gate (G3: verified phone, account age,
// businesses voted at), so profiles.vip_tier is the member's real tier.
export const DEFAULT_VIP_THRESHOLDS = { guest: 0, bronze: 20, silver: 1000, gold: 5000, vip: 30000 };

export const TIER_ORDER = ['Guest', 'Bronze', 'Silver', 'Gold', 'VIP'];

const TIER_STYLE = {
    Guest: { ar: 'ضيف', emoji: '👤', color: 'text-slate-600' },
    Bronze: { ar: 'برونزي', emoji: '🥉', color: 'text-amber-700' },
    Silver: { ar: 'فضي', emoji: '🥈', color: 'text-slate-600' },
    Gold: { ar: 'ذهبي', emoji: '🥇', color: 'text-yellow-700' },
    VIP: { ar: 'VIP', emoji: '💎', color: 'text-indigo-700' },
};

// "Silver Tier", "silver", "SILVER_ONLY" -> "Silver"; anything else -> null.
export const normalizeTier = (tier) => {
    const head = String(tier || '').trim().split(/[\s_]/)[0].toLowerCase();
    return TIER_ORDER.find(t => t.toLowerCase() === head) || null;
};

export const tierRank = (tier) => TIER_ORDER.indexOf(normalizeTier(tier) || 'Guest');

// Tier from Gader alone (no gate). Prefer the member's vip_tier when you have it.
export const tierFromGader = (points, vipThresholds) => {
    const th = { ...DEFAULT_VIP_THRESHOLDS, ...(vipThresholds || {}) };
    const p = Number(points) || 0;
    if (p >= th.vip) return 'VIP';
    if (p >= th.gold) return 'Gold';
    if (p >= th.silver) return 'Silver';
    if (p >= th.bronze) return 'Bronze';
    return 'Guest';
};

// Display info for a tier. `max` is the Gader where the next tier starts.
export const calculateTier = (points, lang, vipThresholds, tierOverride) => {
    const th = { ...DEFAULT_VIP_THRESHOLDS, ...(vipThresholds || {}) };
    const name = normalizeTier(tierOverride) || tierFromGader(points, th);
    const style = TIER_STYLE[name];
    const next = TIER_ORDER[TIER_ORDER.indexOf(name) + 1];
    return {
        name: lang === 'ar' ? style.ar : name,
        key: name,
        emoji: style.emoji,
        color: style.color,
        max: next ? th[next.toLowerCase()] : Infinity,
    };
};

export const getRandomCommunityTitle = (lang) => {
    const titles = lang === 'ar' ? [
        'كريم التقدير', 'ولد البلاد', 'بنت البلاد', 'البوصلة', 'الميزان',
        'مدمر البرجر', 'راعي المزاج', 'قناص الشاورما', 'الذوّاق',
        'وحش السوق', 'صياد اللقطات', 'مفتش الجودة',
        'من الأخير', 'كاشف المستور', 'فزّاع المجتمع'
    ] : [
        'The Generous', 'Local Expert', 'The Compass', 'The Fair Judge',
        'Burger Smasher', 'The Vibe Checker', 'Shawarma Sniper', 'Fine Diner',
        'Shopping Monster', 'Deal Hunter', 'Quality Inspector',
        'The Bottom Liner', 'The Myth Buster', 'The Volunteer'
    ];
    return titles[Math.floor(Math.random() * titles.length)];
};
