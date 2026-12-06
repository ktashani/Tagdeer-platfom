import { createClient } from '@supabase/supabase-js';
import { getSiteUrl } from '@/lib/seo';
import { SEO_CATEGORIES, SEO_REGIONS } from '@/lib/seoTaxonomy';
import { LIBYA_GUIDES } from '@/lib/libyaGuides';
import { LIBYA_BLOG_POSTS } from '@/lib/libyaBlog';

export const revalidate = 3600;

const STATIC_ROUTES = [
    { path: '/', changeFrequency: 'daily', priority: 1.0 },
    { path: '/blog', changeFrequency: 'daily', priority: 0.95 },
    { path: '/guides', changeFrequency: 'daily', priority: 0.95 },
    { path: '/discover', changeFrequency: 'hourly', priority: 0.9 },
    { path: '/pricing', changeFrequency: 'weekly', priority: 0.7 },
    { path: '/about', changeFrequency: 'monthly', priority: 0.5 },
    { path: '/privacy', changeFrequency: 'yearly', priority: 0.3 },
    { path: '/terms', changeFrequency: 'yearly', priority: 0.3 },
];

export default async function sitemap() {
    const siteUrl = getSiteUrl();
    const now = new Date();

    const staticEntries = STATIC_ROUTES.map((route) => ({
        url: `${siteUrl}${route.path}`,
        lastModified: now,
        changeFrequency: route.changeFrequency,
        priority: route.priority,
    }));

    // Programmatic Libyan City & City × Category SEO Hub URLs
    const hubEntries = [];
    for (const region of SEO_REGIONS) {
        hubEntries.push({
            url: `${siteUrl}/discover/${region.slug}`,
            lastModified: now,
            changeFrequency: 'daily',
            priority: 0.85,
        });
        for (const cat of SEO_CATEGORIES) {
            hubEntries.push({
                url: `${siteUrl}/discover/${region.slug}/${cat.slug}`,
                lastModified: now,
                changeFrequency: 'daily',
                priority: 0.8,
            });
        }
    }

    // Editorial Libya Advised-Address & UNESCO Guides (/guides/[slug]) with Arabic + English alternates
    const guideEntries = LIBYA_GUIDES.map((guide) => {
        const url = `${siteUrl}/guides/${guide.slug}`;
        return {
            url,
            lastModified: now,
            changeFrequency: 'daily',
            priority: 0.9,
            alternates: {
                languages: {
                    'ar-LY': url,
                    'en-US': `${url}?lang=en`,
                },
            },
        };
    });

    // Editorial Travel & Advisory Blog Articles (/blog/[slug]) with Arabic + English alternates
    const blogEntries = LIBYA_BLOG_POSTS.map((post) => {
        const url = `${siteUrl}/blog/${post.slug}`;
        return {
            url,
            lastModified: new Date(post.updatedAt || post.publishedAt || now),
            changeFrequency: 'weekly',
            priority: 0.9,
            alternates: {
                languages: {
                    'ar-LY': url,
                    'en-US': `${url}?lang=en`,
                },
            },
        };
    });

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
            .map((sf) => ({
                url: `${siteUrl}/b/${sf.slug}`,
                lastModified: new Date(sf.updated_at || sf.created_at || now),
                changeFrequency: 'daily',
                priority: 0.8,
            }));

        return [...baseEntries, ...storefrontEntries];
    } catch (err) {
        console.error('[sitemap] failed to fetch published storefronts:', err);
        return baseEntries;
    }
}
