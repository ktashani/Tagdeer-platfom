import { createClient } from '@supabase/supabase-js';
import { getSiteUrl } from '@/lib/seo';
import { SEO_CATEGORIES, SEO_REGIONS } from '@/lib/seoTaxonomy';
import { LIBYA_GUIDES } from '@/lib/libyaGuides';
import { LIBYA_BLOG_POSTS } from '@/lib/libyaBlog';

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

    // Programmatic Libyan City & City × Category SEO Hub URLs (AR + EN alternates)
    const hubEntries = [];
    for (const region of SEO_REGIONS) {
        const regAr = `${siteUrl}/discover/${region.slug}`;
        const regEn = `${regAr}?lang=en`;
        hubEntries.push({
            url: regAr,
            lastModified: now,
            changeFrequency: 'daily',
            priority: 0.85,
            alternates: bilingualAlternates(regAr, regEn),
        });
        hubEntries.push({
            url: regEn,
            lastModified: now,
            changeFrequency: 'daily',
            priority: 0.8,
            alternates: bilingualAlternates(regAr, regEn),
        });
        for (const cat of SEO_CATEGORIES) {
            const catAr = `${siteUrl}/discover/${region.slug}/${cat.slug}`;
            const catEn = `${catAr}?lang=en`;
            hubEntries.push({
                url: catAr,
                lastModified: now,
                changeFrequency: 'daily',
                priority: 0.8,
                alternates: bilingualAlternates(catAr, catEn),
            });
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

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    if (!supabaseUrl || !supabaseAnonKey) {
        return baseEntries;
    }

    try {
        const supabase = createClient(supabaseUrl, supabaseAnonKey, {
            auth: { persistSession: false, autoRefreshToken: false },
        });

        const { data: storefronts, error } = await supabase
            .from('storefronts')
            .select('slug, updated_at, created_at')
            .eq('status', 'published')
            .order('updated_at', { ascending: false })
            .limit(5000);

        if (error || !storefronts) {
            return baseEntries;
        }

        const storefrontEntries = storefronts
            .filter((sf) => sf.slug)
            .map((sf) => {
                const arUrl = `${siteUrl}/b/${sf.slug}`;
                const enUrl = `${arUrl}?lang=en`;
                return {
                    url: arUrl,
                    lastModified: new Date(sf.updated_at || sf.created_at || now),
                    changeFrequency: 'daily',
                    priority: 0.8,
                    alternates: bilingualAlternates(arUrl, enUrl),
                };
            });

        return [...baseEntries, ...storefrontEntries];
    } catch (err) {
        console.error('[sitemap] failed to fetch published storefronts:', err);
        return baseEntries;
    }
}
