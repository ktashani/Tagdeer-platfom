// Server-side helpers that build the small pieces of content the home page shows.
//
// The blog posts and guides modules hold the full article text (about 370 KB of
// source). The home page only needs a title, a photo and a link for a few cards,
// so page.jsx calls these helpers on the server and passes the slim result to the
// client component. Never import this file from a 'use client' component.
import { LIBYA_BLOG_POSTS } from './libyaBlog';
import { LIBYA_GUIDES } from './libyaGuides';
import { cityHubForRegion, countHubListings, nonEmptyHubs, ALL_LIBYA_REGION } from './seoHubs';
import { resolveCategoryByDbName, resolveRegionBySlug } from './seoTaxonomy';

/** Small WebP copies made by scripts/build-cover-thumbs.py. */
export function coverVariants(coverImage) {
    const match = /^\/images\/(?:blog|landmarks)\/([^/]+)\.jpg$/.exec(coverImage || '');
    if (!match) return { src: coverImage, small: null, large: null };
    const name = match[1];
    return {
        src: coverImage,
        small: `/images/covers/${name}-480.webp`,
        large: `/images/covers/${name}-960.webp`,
    };
}

function slimPost(post) {
    return {
        slug: post.slug,
        titleAr: post.titleAr,
        titleEn: post.titleEn,
        excerptAr: post.excerptAr,
        excerptEn: post.excerptEn,
        badgeAr: post.badgeAr,
        badgeEn: post.badgeEn,
        cityTagAr: post.cityTagAr,
        cityTagEn: post.cityTagEn,
        readMinutes: post.readMinutes,
        coverAltAr: post.coverAltAr,
        coverAltEn: post.coverAltEn,
        cover: coverVariants(post.coverImage),
        photoCredit: post.photoCredit
            ? {
                  author: post.photoCredit.author,
                  license: post.photoCredit.license,
                  sourceUrl: post.photoCredit.sourceUrl,
              }
            : null,
    };
}

const PREFERRED_SIDE_SLUGS = [
    'best-ladies-salons-spas-skincare-tripoli-benghazi',
    'specialty-coffee-culture-tripoli-neighborhood-walk',
];

/** One featured story and two side stories, with only the fields the cards use. */
export function buildHomeBlogCards(posts = LIBYA_BLOG_POSTS) {
    if (!Array.isArray(posts) || posts.length === 0) return null;
    const featured = posts.find((p) => p.featured) || posts[0];
    const side = [
        ...PREFERRED_SIDE_SLUGS.map((slug) => posts.find((p) => p.slug === slug)),
        ...posts.filter((p) => p.slug !== featured.slug && !PREFERRED_SIDE_SLUGS.includes(p.slug)),
    ]
        .filter((p) => p && p.slug !== featured.slug)
        .slice(0, 2);
    return { featured: slimPost(featured), side: side.map(slimPost), total: posts.length };
}

export const HOME_GUIDES_COUNT = LIBYA_GUIDES.length;

// Short labels for the category shortcuts under the search box; the full
// taxonomy names ("المطاعم والمقاهي والحلويات") are too long for a chip.
const SHORT_CATEGORY_LABELS = {
    restaurants: { icon: '🍽️', ar: 'مطاعم ومقاهي', en: 'Food & cafés' },
    healthcare: { icon: '🏥', ar: 'مصحات وعيادات', en: 'Clinics' },
    'banks-fintech': { icon: '🏦', ar: 'مصارف ودفع', en: 'Banks & pay' },
    telecom: { icon: '📶', ar: 'اتصالات وإنترنت', en: 'Telecom' },
    shipping: { icon: '📦', ar: 'شحن وتوصيل', en: 'Delivery' },
    travel: { icon: '✈️', ar: 'طيران وفنادق', en: 'Travel' },
    shopping: { icon: '🛍️', ar: 'مولات ومتاجر', en: 'Shopping' },
    automotive: { icon: '🔧', ar: 'سيارات وصيانة', en: 'Car service' },
    education: { icon: '🎓', ar: 'تعليم وتدريب', en: 'Education' },
    landmarks: { icon: '🏛️', ar: 'معالم سياحية', en: 'Landmarks' },
    'beauty-wellness': { icon: '💅', ar: 'تجميل وسبا', en: 'Beauty & spa' },
    'gold-jewelry': { icon: '💍', ar: 'ذهب ومجوهرات', en: 'Gold' },
    'gyms-fitness': { icon: '🏋️', ar: 'جيم ولياقة', en: 'Gyms' },
    'car-rental': { icon: '🚗', ar: 'تأجير سيارات', en: 'Car rental' },
};

const votesOf = (l) => (l.recommends || 0) + (l.complains || 0);

/**
 * The businesses to show right under the search box: most Tagdeer first, then
 * Gader Index, then name. Shielded businesses are left out, as on the hubs.
 */
export function buildTopListings(listings, limit = 8) {
    if (!Array.isArray(listings)) return [];
    return listings
        .filter((l) => l && l.slug && l.name && !l.is_shielded)
        .sort(
            (a, b) =>
                votesOf(b) - votesOf(a) ||
                (b.display_score || 0) - (a.display_score || 0) ||
                String(a.name).localeCompare(String(b.name))
        )
        .slice(0, limit)
        .map((l) => {
            const category = resolveCategoryByDbName(l.category);
            const short = category ? SHORT_CATEGORY_LABELS[category.slug] : null;
            const city = resolveRegionBySlug(cityHubForRegion(l.region));
            const votes = votesOf(l);
            return {
                slug: l.slug,
                name: l.name,
                cityAr: city?.ar || null,
                cityEn: city?.en || null,
                categoryAr: short?.ar || category?.ar || null,
                categoryEn: short?.en || category?.en || null,
                votes,
                score: votes > 0 && l.display_score != null ? Math.round(l.display_score) : null,
            };
        });
}

/** Categories with at least one listing anywhere in Libya, biggest first. */
export function buildCategoryShortcuts(listings, limit = 8) {
    if (!Array.isArray(listings) || listings.length === 0) return [];
    return nonEmptyHubs(countHubListings(listings))
        .filter((h) => h.region.slug === ALL_LIBYA_REGION)
        .sort((a, b) => b.count - a.count)
        .slice(0, limit)
        .map(({ category, count }) => ({
            slug: category.slug,
            icon: SHORT_CATEGORY_LABELS[category.slug]?.icon || '📍',
            ar: SHORT_CATEGORY_LABELS[category.slug]?.ar || category.ar,
            en: SHORT_CATEGORY_LABELS[category.slug]?.en || category.en,
            count,
            href: `/discover/${ALL_LIBYA_REGION}/${category.slug}`,
        }));
}
