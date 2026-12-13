import { getSiteUrl } from '@/lib/seo';
import { SEO_CATEGORIES, SEO_REGIONS } from '@/lib/seoTaxonomy';
import { LIBYA_GUIDES } from '@/lib/libyaGuides';
import { LIBYA_BLOG_POSTS } from '@/lib/libyaBlog';
import { countHubListings, fetchPublishedListings, isHubIndexable } from '@/lib/seoHubs';

export const revalidate = 3600;

function bilingualAlternates(arUrl, enUrl) {
    return {
        languages: {
            'ar-LY': arUrl,
            ar: arUrl,
            'en-LY': enUrl,
            en: enUrl,
            'x-default': arUrl,
        },
    };
}

const STATIC_ROUTES = [
    { path: '/', changeFrequency: 'daily', priority: 1.0, bilingual: false },
    { path: '/blog', changeFrequency: 'daily', priority: 0.95, bilingual: true },
    { path: '/guides', changeFrequency: 'daily', priority: 0.95, bilingual: true },
    { path: '/discover', changeFrequency: 'hourly', priority: 0.9, bilingual: false },
    { path: '/pricing', changeFrequency: 'weekly', priority: 0.7, bilingual: false },
    { path: '/about', changeFrequency: 'monthly', priority: 0.5, bilingual: false },
    { path: '/privacy', changeFrequency: 'yearly', priority: 0.3, bilingual: false },
    { path: '/terms', changeFrequency: 'yearly', priority: 0.3, bilingual: false },
];

export default async function sitemap() {
    const siteUrl = getSiteUrl();
    const now = new Date();

    const staticEntries = [];
    for (const route of STATIC_ROUTES) {
        const arUrl = `${siteUrl}${route.path}`;
        const enUrl = `${arUrl}?lang=en`;
        staticEntries.push({
            url: arUrl,
            lastModified: now,
            changeFrequency: route.changeFrequency,
            priority: route.priority,
            ...(route.bilingual ? { alternates: bilingualAlternates(arUrl, enUrl) } : {}),
        });
        if (route.bilingual) {
            staticEntries.push({
                url: enUrl,
                lastModified: now,
                changeFrequency: route.changeFrequency,
                priority: Math.max(0.85, route.priority - 0.05),
                alternates: bilingualAlternates(arUrl, enUrl),
            });
        }
    }

    // City and City × Category hub URLs (AR + EN). Hubs with no listings are thin
    // content: they are noindex and left out here.
    const listings = await fetchPublishedListings();
    const counts = listings ? countHubListings(listings) : null;
    const hubEntries = [];
    const pushHub = (path, priority) => {
        const arUrl = `${siteUrl}${path}`;
        const enUrl = `${arUrl}?lang=en`;
        const alternates = bilingualAlternates(arUrl, enUrl);
        hubEntries.push({ url: arUrl, lastModified: now, changeFrequency: 'daily', priority, alternates });
        hubEntries.push({ url: enUrl, lastModified: now, changeFrequency: 'daily', priority: priority - 0.05, alternates });
    };
    for (const region of SEO_REGIONS) {
        if (!isHubIndexable(counts, region.slug)) continue;
        pushHub(`/discover/${region.slug}`, 0.85);
        for (const cat of SEO_CATEGORIES) {
            if (isHubIndexable(counts, region.slug, cat.slug)) {
                pushHub(`/discover/${region.slug}/${cat.slug}`, 0.8);
            }
        }
    }

    // Editorial Libya Advised-Address, UNESCO, Dining & Women Guides (/guides/[slug] AR + EN)
    const guideEntries = [];
    for (const guide of LIBYA_GUIDES) {
        const arUrl = `${siteUrl}/guides/${guide.slug}`;
        const enUrl = `${arUrl}?lang=en`;
        const alternates = bilingualAlternates(arUrl, enUrl);
        guideEntries.push({
            url: arUrl,
            lastModified: now,
            changeFrequency: 'daily',
            priority: 0.92,
            alternates,
        });
        guideEntries.push({
            url: enUrl,
            lastModified: now,
            changeFrequency: 'daily',
            priority: 0.88,
            alternates,
        });
    }

    // Editorial Travel, Culinary & Women Lifestyle Blog Articles (/blog/[slug] AR + EN)
    const blogEntries = [];
    for (const post of LIBYA_BLOG_POSTS) {
        const arUrl = `${siteUrl}/blog/${post.slug}`;
        const enUrl = `${arUrl}?lang=en`;
        const alternates = bilingualAlternates(arUrl, enUrl);
        const lastMod = new Date(post.updatedAt || post.publishedAt || now);
        blogEntries.push({
            url: arUrl,
            lastModified: lastMod,
            changeFrequency: 'weekly',
            priority: 0.92,
            alternates,
        });
        blogEntries.push({
            url: enUrl,
            lastModified: lastMod,
            changeFrequency: 'weekly',
            priority: 0.88,
            alternates,
        });
    }

    const baseEntries = [...staticEntries, ...blogEntries, ...guideEntries, ...hubEntries];

    if (!listings) {
        return baseEntries;
    }

    const storefrontEntries = listings.flatMap((sf) => {
        const arUrl = `${siteUrl}/b/${sf.slug}`;
        const enUrl = `${arUrl}?lang=en`;
        const alternates = bilingualAlternates(arUrl, enUrl);
        const lastModified = new Date(sf.updatedAt || now);
        return [
            { url: arUrl, lastModified, changeFrequency: 'daily', priority: 0.8, alternates },
            { url: enUrl, lastModified, changeFrequency: 'daily', priority: 0.75, alternates },
        ];
    });

    return [...baseEntries, ...storefrontEntries];
}
