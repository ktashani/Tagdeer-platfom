import { resolveRegionByDbName, resolveRegionBySlug } from './seoTaxonomy';

function escapeRegExp(value) {
    return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function resolveCanonicalRegionSlug(value) {
    if (!value) return null;
    const trimmed = String(value).trim();
    if (!trimmed) return null;
    const lower = trimmed.toLowerCase();
    if (lower === 'all' || lower === 'libya' || trimmed === 'الكل' || trimmed === 'ليبيا') {
        return null;
    }
    const bySlug = resolveRegionBySlug(lower);
    if (bySlug && bySlug.slug !== 'libya') return bySlug.slug;
    const byDb = resolveRegionByDbName(trimmed);
    if (byDb && byDb.slug !== 'libya') return byDb.slug;
    return lower;
}

/**
 * Checks whether a business's region matches the active page/filter region context.
 */
export function isSameRegionContext(businessRegion, contextRegion) {
    const bizSlug = resolveCanonicalRegionSlug(businessRegion);
    const ctxSlug = resolveCanonicalRegionSlug(contextRegion);
    if (!bizSlug || !ctxSlug) return false;
    return bizSlug === ctxSlug;
}

/**
 * Extracts a clean neighborhood/street string and strips any redundant repetition
 * of the business's own city name (e.g. "حي الأندلس / طرابلس" -> "حي الأندلس",
 * "طرابلس" in Tripoli -> null), while preserving genuine street names referencing
 * another city (e.g. "شارع طرابلس" in Misrata stays "شارع طرابلس").
 */
export function extractCleanNeighborhood({
    neighborhood = null,
    neighborhoodAr = null,
    neighborhoodEn = null,
    seoMetadata = null,
    region = null,
    lang = 'ar',
} = {}) {
    const isEn = lang === 'en';
    const raw = isEn
        ? (neighborhoodEn || seoMetadata?.neighborhood_en || neighborhood || seoMetadata?.neighborhood_ar)
        : (neighborhoodAr || seoMetadata?.neighborhood_ar || neighborhood || seoMetadata?.neighborhood_en);

    if (!raw || typeof raw !== 'string') return null;

    let cleaned = raw.trim();
    if (!cleaned) return null;

    const regionInfo = resolveRegionByDbName(region);
    const cityTokens = [regionInfo?.ar, regionInfo?.en, region]
        .filter((v) => typeof v === 'string' && v.trim().length > 0 && v.trim().toLowerCase() !== 'libya' && v.trim() !== 'ليبيا');

    // Deduplicate case-insensitively
    const uniqueCityTokens = Array.from(new Set(cityTokens.map((t) => t.trim())));

    for (const token of uniqueCityTokens) {
        const escaped = escapeRegExp(token);
        // 1. Exact city-only match -> not a neighborhood
        if (new RegExp(`^${escaped}$`, 'i').test(cleaned)) {
            return null;
        }
        // 2. Strip separated city prefix/suffix: "حي الأندلس / طرابلس", "المدينة القديمة — طرابلس", "مصراتة / قصر أحمد", "Old City, Tripoli"
        cleaned = cleaned
            .replace(new RegExp(`\\s*[/—\\-،,]\\s*${escaped}\\s*$`, 'i'), '')
            .replace(new RegExp(`^\\s*${escaped}\\s*[/—\\-،,]\\s*`, 'i'), '')
            // 3. Strip trailing/leading standalone city word when another district word remains:
            //    "المدينة القديمة طرابلس" -> "المدينة القديمة", "Tripoli Old City" -> "Old City"
            .replace(new RegExp(`\\s+${escaped}\\s*$`, 'i'), '')
            .replace(new RegExp(`^${escaped}\\s+`, 'i'), '')
            .trim();
    }

    // Remove stray edge separators left behind after stripping
    cleaned = cleaned.replace(/^[/—\-،,\s]+|[/—\-،,\s]+$/g, '').trim();

    if (!cleaned) return null;

    // Final safety check in case cleaning reduced it to the city token
    for (const token of uniqueCityTokens) {
        if (cleaned.toLowerCase() === token.toLowerCase()) return null;
    }

    return cleaned;
}

/**
 * Context-aware location display formatter for Tagdeer UI cards, hubs, guides, storefronts, and SEO.
 *
 * - In a same-city context (e.g. Discover filtered to Tripoli, /discover/tripoli, Tripoli Guides):
 *   shows ONLY the specific neighborhood/street when available, and omits redundant city repetition.
 * - In a nationwide/multi-city context (e.g. Discover "All", /discover/libya, Libya-wide Guides):
 *   shows two-tier hierarchy: specific neighborhood first + city second ("شارع الزاوية، طرابلس"),
 *   or just the city ("طرابلس") when no specific neighborhood exists.
 * - Always exposes `fullLabel` (neighborhood + city) and `seoInPhrase` for storefront pages & metadata.
 */
export function formatBusinessLocation({
    region = null,
    neighborhood = null,
    neighborhoodAr = null,
    neighborhoodEn = null,
    seoMetadata = null,
    contextRegion = null,
    lang = 'ar',
    t = null,
} = {}) {
    const isEn = lang === 'en';
    const regionInfo = resolveRegionByDbName(region);

    let cityLabel = '';
    if (regionInfo && regionInfo.slug !== 'libya') {
        cityLabel = isEn ? regionInfo.en : regionInfo.ar;
    } else if (region) {
        const translated = typeof t === 'function' ? t(region) : null;
        cityLabel = translated && translated !== region ? translated : (isEn ? regionInfo.en : regionInfo.ar);
    } else {
        cityLabel = isEn ? 'Libya' : 'ليبيا';
    }

    const cleanNeighborhood = extractCleanNeighborhood({
        neighborhood,
        neighborhoodAr,
        neighborhoodEn,
        seoMetadata,
        region,
        lang,
    });

    const sameCity = isSameRegionContext(region, contextRegion);
    const separator = isEn ? ', ' : '، ';

    const primary = cleanNeighborhood || (sameCity ? null : cityLabel);
    const secondary = cleanNeighborhood && !sameCity ? cityLabel : null;
    const cardLabel = primary ? (secondary ? `${primary}${separator}${secondary}` : primary) : null;
    const fullLabel = cleanNeighborhood ? `${cleanNeighborhood}${separator}${cityLabel}` : cityLabel;

    const seoInPhrase = cleanNeighborhood
        ? (isEn ? `in ${cleanNeighborhood}, ${cityLabel}` : `في ${cleanNeighborhood}، ${cityLabel}`)
        : (isEn ? regionInfo.enIn : regionInfo.arIn);

    return {
        neighborhood: cleanNeighborhood,
        city: cityLabel,
        sameCityContext: sameCity,
        primary,
        secondary,
        cardLabel,
        fullLabel,
        seoInPhrase,
    };
}

/**
 * Extracts ranked, distinct neighborhood/street quick-filter chips for a city-filtered
 * business list (splits slash-separated multi-branch districts like "حي الأندلس / قرقارش"
 * into clean individual chips ordered by business frequency).
 */
export function extractCityNeighborhoodChips(businesses = [], selectedRegion = 'All', lang = 'ar', limit = 8) {
    if (!selectedRegion || !resolveCanonicalRegionSlug(selectedRegion)) return [];

    const counts = new Map();

    for (const biz of businesses) {
        if (!isSameRegionContext(biz?.region, selectedRegion)) continue;
        const clean = extractCleanNeighborhood({
            neighborhood: biz?.neighborhood,
            neighborhoodAr: biz?.neighborhoodAr,
            neighborhoodEn: biz?.neighborhoodEn,
            seoMetadata: biz?.storefront?.seo_metadata || biz?.seo_metadata,
            region: biz?.region,
            lang,
        });
        if (!clean) continue;

        const parts = clean
            .split(/\s*\/\s*/)
            .map((p) => p.replace(/^قرب\s+|^Near\s+/i, '').trim())
            .filter((p) => p.length >= 2);

        for (const part of parts) {
            counts.set(part, (counts.get(part) || 0) + 1);
        }
    }

    return Array.from(counts.entries())
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], lang === 'en' ? 'en' : 'ar'))
        .slice(0, limit)
        .map(([label, count]) => ({ label, count }));
}
