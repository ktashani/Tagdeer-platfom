import { createClient } from '@supabase/supabase-js';
import { notFound } from 'next/navigation';
import DirectorySeoHub from '@/components/consumer/DirectorySeoHub';
import {
    SEO_CATEGORIES,
    SEO_REGIONS,
    resolveCategoryBySlug,
    resolveRegionBySlug,
} from '@/lib/seoTaxonomy';
import { NOINDEX_METADATA, getSiteUrl } from '@/lib/seo';
import { fetchHubCounts, isHubIndexable } from '@/lib/seoHubs';

export const revalidate = 300;

export function generateStaticParams() {
    const params = [];
    for (const r of SEO_REGIONS) {
        for (const c of SEO_CATEGORIES) {
            params.push({ region: r.slug, category: c.slug });
        }
    }
    return params;
}

export async function generateMetadata({ params, searchParams }) {
    const { region: regionSlug, category: categorySlug } = await params;
    const lang = (await searchParams)?.lang === 'en' ? 'en' : 'ar';
    const region = resolveRegionBySlug(regionSlug);
    const category = resolveCategoryBySlug(categorySlug);

    if (!region || !category) {
        return { title: 'غير موجود | تقدير', robots: { index: false } };
    }

    // An empty hub is thin content: keep it reachable but out of the index (and the sitemap).
    const indexable = isHubIndexable(await fetchHubCounts(), region.slug, category.slug);

    const siteUrl = getSiteUrl();
    const baseUrl = `${siteUrl}/discover/${region.slug}/${category.slug}`;
    const isEn = lang === 'en';
    const selfCanonical = isEn ? `${baseUrl}?lang=en` : baseUrl;

    const title = isEn
        ? `Best ${category.en} ${region.enIn} (2027) — Phone, Location & Gader Index | Tagdeer`
        : `أفضل ${category.ar} ${region.arIn} (دليل 2027) — العناوين وتجارب الزبائن | تقدير`;

    const description = isEn
        ? `${category.introEn} Compare top ${category.en.toLowerCase()} ${region.enIn} with phone numbers, locations, and real customer Tagdeer.`
        : `${category.introAr} قارن أفضل ${category.ar} ${region.arIn} مع طرق التواصل والعناوين وتجارب الزبائن الحقيقية على تقدير ليبيا.`;

    const ogImage = `${siteUrl}/api/og?name=${encodeURIComponent(isEn ? `${category.en} ${region.enIn}` : `${category.ar} ${region.arIn}`)}&region=${encodeURIComponent(isEn ? region.en : region.ar)}&category=${encodeURIComponent(isEn ? 'Gader Index' : 'مؤشر القَدْر')}`;

    return {
        ...(indexable ? {} : NOINDEX_METADATA),
        title,
        description,
        keywords: [
            `أفضل ${category.ar} ${region.arIn}`,
            `تقييم ${category.ar} ${region.ar}`,
            `مؤشر القَدْر ${region.ar}`,
            `best ${category.en} ${region.enIn}`,
            `${category.en} ${region.en} Libya reviews`,
            'Tagdeer Libya',
        ],
        alternates: {
            canonical: selfCanonical,
            languages: {
                'ar-LY': baseUrl,
                ar: baseUrl,
                'en-LY': `${baseUrl}?lang=en`,
                en: `${baseUrl}?lang=en`,
                'x-default': baseUrl,
            },
        },
        openGraph: {
            title,
            description,
            url: selfCanonical,
            locale: isEn ? 'en_US' : 'ar_LY',
            alternateLocale: isEn ? ['ar_LY'] : ['en_US'],
            siteName: 'تقدير ليبيا | Tagdeer Libya',
            type: 'website',
            images: [{ url: ogImage, width: 1200, height: 630, alt: title }],
        },
        twitter: {
            card: 'summary_large_image',
            title,
            description,
            images: [ogImage],
        },
    };
}

export default async function RegionCategoryDiscoverHubPage({ params, searchParams }) {
    const { region: regionSlug, category: categorySlug } = await params;
    const lang = (await searchParams)?.lang === 'en' ? 'en' : 'ar';
    const region = resolveRegionBySlug(regionSlug);
    const category = resolveCategoryBySlug(categorySlug);

    if (!region || !category) notFound();

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    let storefronts = [];
    if (supabaseUrl && supabaseAnonKey) {
        const supabase = createClient(supabaseUrl, supabaseAnonKey, {
            auth: { persistSession: false, autoRefreshToken: false },
        });

        let query = supabase
            .from('storefronts')
            .select(
                'slug, description, seo_metadata, businesses!inner ( id, name, region, neighborhood, category, display_score, recommends, complains, is_shielded, claimed_by )'
            )
            .eq('status', 'published')
            .in('businesses.category', category.dbValues)
            .limit(120);

        if (Array.isArray(region.dbValues)) {
            query = query.in('businesses.region', region.dbValues);
        }

        const { data } = await query;
        if (Array.isArray(data)) {
            storefronts = data
                .filter((sf) => sf.slug && sf.businesses)
                .sort((a, b) => {
                    const aVotes = (a.businesses.recommends || 0) + (a.businesses.complains || 0);
                    const bVotes = (b.businesses.recommends || 0) + (b.businesses.complains || 0);
                    if (bVotes !== aVotes) return bVotes - aVotes;
                    return (b.businesses.display_score || 0) - (a.businesses.display_score || 0);
                });
        }
    }

    return <DirectorySeoHub region={region} category={category} storefronts={storefronts} lang={lang} />;
}
