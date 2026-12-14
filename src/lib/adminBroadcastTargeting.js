/**
 * Shared user-classification & audience-targeting engine for Admin Push Broadcasts.
 * Used by both /api/admin/notifications/preview and /api/admin/notifications/send
 * so preview counts match actual recipients 1:1.
 */

const VALID_AUDIENCES = new Set(['all', 'consumers', 'merchants']);
const VALID_APPS = new Set(['any', 'public', 'merchant']);
const VALID_GENDERS = new Set(['all', 'male', 'female']);
const VALID_VERIFICATION = new Set(['all', 'verified', 'unverified']);
const VALID_PLANS = new Set(['all', 'Free', 'Pro', 'Enterprise']);
const VALID_TIERS = new Set(['Guest', 'Bronze', 'Silver', 'Gold', 'VIP']);

function toStringArray(value) {
    if (!Array.isArray(value)) return [];
    return value
        .map((v) => (typeof v === 'string' ? v.trim() : ''))
        .filter(Boolean);
}

function toOptionalInt(value) {
    if (value === '' || value === null || value === undefined) return null;
    const n = Number(value);
    return Number.isFinite(n) ? Math.floor(n) : null;
}

export function normalizeBroadcastFilters(raw = {}) {
    const f = raw && typeof raw === 'object' ? raw : {};
    return {
        audience: VALID_AUDIENCES.has(f.audience) ? f.audience : 'all',
        pushOnly: f.pushOnly !== false,
        app: VALID_APPS.has(f.app) ? f.app : 'any',
        cities: toStringArray(f.cities),
        gender: VALID_GENDERS.has(f.gender) ? f.gender : 'all',
        minAge: toOptionalInt(f.minAge),
        maxAge: toOptionalInt(f.maxAge),
        tiers: toStringArray(f.tiers).filter((t) => VALID_TIERS.has(t)),
        minGader: toOptionalInt(f.minGader),
        maxGader: toOptionalInt(f.maxGader),
        phoneVerified: VALID_VERIFICATION.has(f.phoneVerified) ? f.phoneVerified : 'all',
        merchantCategories: toStringArray(f.merchantCategories),
        merchantRegions: toStringArray(f.merchantRegions),
        merchantPlan: VALID_PLANS.has(f.merchantPlan) ? f.merchantPlan : 'all',
        specificProfileId:
            typeof f.specificProfileId === 'string' && f.specificProfileId.trim()
                ? f.specificProfileId.trim()
                : null,
    };
}

export function computeAgeYears(birthDate, now = new Date()) {
    if (!birthDate) return null;
    const dob = new Date(birthDate);
    if (Number.isNaN(dob.getTime())) return null;
    let age = now.getUTCFullYear() - dob.getUTCFullYear();
    const monthDiff = now.getUTCMonth() - dob.getUTCMonth();
    if (monthDiff < 0 || (monthDiff === 0 && now.getUTCDate() < dob.getUTCDate())) {
        age -= 1;
    }
    return age >= 0 && age <= 120 ? age : null;
}

function isMerchantRole(role) {
    return String(role || '').toLowerCase() === 'merchant';
}

function isConsumerRole(role) {
    const r = String(role || 'user').toLowerCase();
    return r === 'user' || r === 'consumer';
}

export function filterBroadcastRecipients({
    profiles = [],
    pushSubscriptions = [],
    pushPreferences = [],
    businesses = [],
    subscriptions = [],
    filters: rawFilters = {},
    now = new Date(),
}) {
    const filters = normalizeBroadcastFilters(rawFilters);

    // 1. Index muted/disabled push preferences
    const blockedPushProfiles = new Set();
    for (const pref of pushPreferences || []) {
        const muted = Array.isArray(pref.muted_types) ? pref.muted_types : [];
        if (pref.enabled === false || muted.includes('system_announcement')) {
            blockedPushProfiles.add(pref.profile_id);
        }
    }

    // 2. Index active push subscriptions per profile & app
    const devicesByProfile = new Map();
    for (const sub of pushSubscriptions || []) {
        if (!sub?.profile_id || (sub.app !== 'public' && sub.app !== 'merchant')) continue;
        if (blockedPushProfiles.has(sub.profile_id)) continue;
        if (!devicesByProfile.has(sub.profile_id)) {
            devicesByProfile.set(sub.profile_id, { public: 0, merchant: 0 });
        }
        devicesByProfile.get(sub.profile_id)[sub.app] += 1;
    }

    // 3. Index businesses (claimed_by -> categories & regions) and active subscription tier
    const businessesByOwner = new Map();
    for (const biz of businesses || []) {
        if (!biz?.claimed_by) continue;
        if (!businessesByOwner.has(biz.claimed_by)) {
            businessesByOwner.set(biz.claimed_by, { categories: new Set(), regions: new Set() });
        }
        const entry = businessesByOwner.get(biz.claimed_by);
        if (biz.category) entry.categories.add(String(biz.category).trim().toLowerCase());
        if (biz.region) entry.regions.add(String(biz.region).trim().toLowerCase());
    }

    const activePlanByOwner = new Map();
    const ACTIVE_SUB_STATUSES = new Set(['Active', 'Expiring Soon', 'Grace Period']);
    for (const sub of subscriptions || []) {
        if (!sub?.profile_id || !ACTIVE_SUB_STATUSES.has(sub.status)) continue;
        if (sub.tier) {
            activePlanByOwner.set(sub.profile_id, String(sub.tier));
        }
    }

    const citySet = new Set(filters.cities.map((c) => c.toLowerCase()));
    const tierSet = new Set(filters.tiers);
    const bizCatSet = new Set(filters.merchantCategories.map((c) => c.toLowerCase()));
    const bizRegionSet = new Set(filters.merchantRegions.map((r) => r.toLowerCase()));

    const matchedProfileIds = [];
    let pushReachableUsersCount = 0;
    let publicDevicesCount = 0;
    let merchantDevicesCount = 0;

    for (const profile of profiles || []) {
        if (!profile?.id) continue;

        // Direct single-user test / VIP targeting bypasses segment filters
        if (filters.specificProfileId) {
            if (profile.id !== filters.specificProfileId) continue;
            const dev = devicesByProfile.get(profile.id) || { public: 0, merchant: 0 };
            matchedProfileIds.push(profile.id);
            if (dev.public + dev.merchant > 0) {
                pushReachableUsersCount += 1;
                publicDevicesCount += dev.public;
                merchantDevicesCount += dev.merchant;
            }
            continue;
        }

        // Never spam Banned or Restricted accounts in bulk broadcasts
        if (profile.status === 'Banned' || profile.status === 'Restricted') {
            continue;
        }

        // Role / audience filter
        if (filters.audience === 'consumers' && !isConsumerRole(profile.role)) continue;
        if (filters.audience === 'merchants' && !isMerchantRole(profile.role)) continue;

        // Device push availability & app filter
        const dev = devicesByProfile.get(profile.id) || { public: 0, merchant: 0 };
        const matchingPublic = filters.app === 'merchant' ? 0 : dev.public;
        const matchingMerchant = filters.app === 'public' ? 0 : dev.merchant;
        const matchingDevices = matchingPublic + matchingMerchant;

        if (filters.pushOnly && matchingDevices === 0) continue;
        if (!filters.pushOnly && filters.app !== 'any' && matchingDevices === 0) continue;

        // City filter
        if (citySet.size > 0) {
            const pCity = String(profile.city || '').trim().toLowerCase();
            if (!pCity || !citySet.has(pCity)) continue;
        }

        // Gender filter
        if (filters.gender !== 'all') {
            const pGender = String(profile.gender || '').trim().toLowerCase();
            if (pGender !== filters.gender) continue;
        }

        // Age range filter
        if (filters.minAge !== null || filters.maxAge !== null) {
            const age = computeAgeYears(profile.birth_date, now);
            if (age === null) continue;
            if (filters.minAge !== null && age < filters.minAge) continue;
            if (filters.maxAge !== null && age > filters.maxAge) continue;
        }

        // Gader tier & points filters
        if (tierSet.size > 0) {
            const pTier = String(profile.vip_tier || 'Guest');
            if (!tierSet.has(pTier)) continue;
        }
        const gader = Number(profile.gader_points || 0);
        if (filters.minGader !== null && gader < filters.minGader) continue;
        if (filters.maxGader !== null && gader > filters.maxGader) continue;

        // Phone verification filter
        if (filters.phoneVerified === 'verified' && profile.phone_verified !== true) continue;
        if (filters.phoneVerified === 'unverified' && profile.phone_verified === true) continue;

        // Merchant business specs filters
        if (bizCatSet.size > 0 || bizRegionSet.size > 0 || filters.merchantPlan !== 'all') {
            const ownerBiz = businessesByOwner.get(profile.id);
            if (bizCatSet.size > 0) {
                const hasCat = ownerBiz && [...ownerBiz.categories].some((c) => bizCatSet.has(c));
                if (!hasCat) continue;
            }
            if (bizRegionSet.size > 0) {
                const hasReg = ownerBiz && [...ownerBiz.regions].some((r) => bizRegionSet.has(r));
                if (!hasReg) continue;
            }
            if (filters.merchantPlan !== 'all') {
                const plan = activePlanByOwner.get(profile.id) || 'Free';
                if (plan.toLowerCase() !== filters.merchantPlan.toLowerCase()) continue;
            }
        }

        matchedProfileIds.push(profile.id);
        if (matchingDevices > 0) {
            pushReachableUsersCount += 1;
            publicDevicesCount += matchingPublic;
            merchantDevicesCount += matchingMerchant;
        }
    }

    return {
        filters,
        matchedProfileIds,
        matchedUsersCount: matchedProfileIds.length,
        pushReachableUsersCount,
        pushDevicesCount: publicDevicesCount + merchantDevicesCount,
        publicDevicesCount,
        merchantDevicesCount,
    };
}

/**
 * Loads current audience datasets via service-role client and evaluates filters.
 */
export async function resolveBroadcastAudience(supabaseAdmin, rawFilters = {}) {
    const filters = normalizeBroadcastFilters(rawFilters);

    const [profilesRes, subsRes, prefsRes, bizRes, plansRes] = await Promise.all([
        supabaseAdmin
            .from('profiles')
            .select('id, role, status, city, gender, birth_date, gader_points, vip_tier, phone_verified'),
        supabaseAdmin
            .from('push_subscriptions')
            .select('profile_id, app'),
        supabaseAdmin
            .from('push_preferences')
            .select('profile_id, enabled, muted_types'),
        supabaseAdmin
            .from('businesses')
            .select('claimed_by, category, region')
            .not('claimed_by', 'is', null),
        supabaseAdmin
            .from('subscriptions')
            .select('profile_id, tier, status'),
    ]);

    if (profilesRes.error) throw profilesRes.error;
    if (subsRes.error) throw subsRes.error;
    if (prefsRes.error) throw prefsRes.error;

    return filterBroadcastRecipients({
        profiles: profilesRes.data || [],
        pushSubscriptions: subsRes.data || [],
        pushPreferences: prefsRes.data || [],
        businesses: bizRes.data || [],
        subscriptions: plansRes.data || [],
        filters,
    });
}
