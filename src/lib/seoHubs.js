/**
 * Which /discover hub pages have businesses, and the public listings behind them.
 *
 * One rule shared by the hub pages (noindex when empty), the sitemap (empty hubs left
 * out) and the server-rendered home links, so Google is never pointed at an empty page.
 */
import { createClient } from '@supabase/supabase-js';
import { SEO_CATEGORIES, SEO_REGIONS, resolveCategoryByDbName } from './seoTaxonomy';

export const ALL_LIBYA_REGION = 'libya';

/** The hub region a business belongs to besides "libya" (null when it has no city hub). */
export function cityHubForRegion(dbRegion) {
    if (!dbRegion) return null;
    const normalized = String(dbRegion).trim().toLowerCase();
    const match = SEO_REGIONS.find(
        (r) => Array.isArray(r.dbValues) && r.dbValues.some((v) => v.toLowerCase() === normalized)
    );
    return match ? match.slug : null;
}

export function hubKey(regionSlug, categorySlug) {
    return categorySlug ? `${regionSlug}/${categorySlug}` : regionSlug;
}

/**
 * Count listings per hub. `rows` are businesses ({ region, category }).
 * Returns a Map: "libya" → n, "tripoli" → n, "tripoli/restaurants" → n, …
 */
export function countHubListings(rows = []) {
    const counts = new Map();
    const bump = (key) => counts.set(key, (counts.get(key) || 0) + 1);

    for (const row of rows) {
        if (!row) continue;
        const regions = [ALL_LIBYA_REGION];
        const city = cityHubForRegion(row.region);
        if (city && city !== ALL_LIBYA_REGION) regions.push(city);
        const category = resolveCategoryByDbName(row.category);

        for (const regionSlug of regions) {
            bump(hubKey(regionSlug));
            if (category) bump(hubKey(regionSlug, category.slug));
        }
    }
    return counts;
}

/** Every hub with at least one listing, in taxonomy order. */
export function nonEmptyHubs(counts) {
    const hubs = [];
    for (const region of SEO_REGIONS) {
        for (const category of SEO_CATEGORIES) {
            const n = counts.get(hubKey(region.slug, category.slug)) || 0;
            if (n > 0) hubs.push({ region, category, count: n });
        }
    }
    return hubs;
}

/**
 * Should a hub be indexed? Unknown counts (no database) → yes, so a missing
 * env var never de-indexes the site.
 */
export function isHubIndexable(counts, regionSlug, categorySlug) {
    if (!counts) return true;
    return (counts.get(hubKey(regionSlug, categorySlug)) || 0) > 0;
}

/**
 * Published storefronts with their business, or null when the database is unreachable.
 * Small table (hundreds of rows); pages that call this use ISR.
 */
export async function fetchPublishedListings() {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!supabaseUrl || !supabaseAnonKey) return null;

    try {
        const supabase = createClient(supabaseUrl, supabaseAnonKey, {
            auth: { persistSession: false, autoRefreshToken: false },
        });
        const { data, error } = await supabase
            .from('storefronts')
            .select('slug, updated_at, businesses!inner ( name, region, category, display_score, recommends, complains, is_shielded )')
            .eq('status', 'published')
            .limit(5000);
        if (error || !Array.isArray(data)) return null;
        return data
            .filter((sf) => sf.slug && sf.businesses)
            .map((sf) => ({ slug: sf.slug, updatedAt: sf.updated_at, ...sf.businesses }));
    } catch (err) {
        console.error('[seoHubs] failed to load listings:', err);
        return null;
    }
}

export async function fetchHubCounts() {
    const listings = await fetchPublishedListings();
    return listings ? countHubListings(listings) : null;
}

/** Top listings per city hub for internal links: most Tagdeer first, then Gader Index. */
export function topListingsByCity(listings = [], perCity = 6) {
    const byCity = new Map();
    for (const l of listings) {
        if (l.is_shielded) continue;
        const city = cityHubForRegion(l.region);
        if (!city) continue;
        if (!byCity.has(city)) byCity.set(city, []);
        byCity.get(city).push(l);
    }
    const votes = (l) => (l.recommends || 0) + (l.complains || 0);
    const result = [];
    for (const region of SEO_REGIONS) {
        const list = byCity.get(region.slug);
        if (!list?.length) continue;
        list.sort((a, b) => votes(b) - votes(a) || (b.display_score || 0) - (a.display_score || 0) || a.name.localeCompare(b.name));
        result.push({ region, listings: list.slice(0, perCity) });
    }
    return result;
}
