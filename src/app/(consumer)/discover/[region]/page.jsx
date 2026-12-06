import { createClient } from '@supabase/supabase-js';
import { notFound } from 'next/navigation';
import DirectorySeoHub from '@/components/consumer/DirectorySeoHub';
import { SEO_REGIONS, resolveRegionBySlug } from '@/lib/seoTaxonomy';
import { getSiteUrl } from '@/lib/seo';

export const revalidate = 300;

export function generateStaticParams() {
    return SEO_REGIONS.map((r) => ({ region: r.slug }));
}

export async function generateMetadata({ params, searchParams }) {
    const regionSlug = (await params).region;
    const lang = (await searchParams)?.lang === 'en' ? 'en' : 'ar';
    const region = resolveRegionBySlug(regionSlug);

    if (!region) {
        return { title: 'غير موجود | تقدير', robots: { index: false } };
    }

    const siteUrl = getSiteUrl();
    const canonical = `${siteUrl}/discover/${region.slug}`;
    const isEn = lang === 'en';

    const title = isEn
        ? `Top Rated Businesses ${region.enIn} — Gader Index & Community Tagdeer | Tagdeer`
        : `دليل وتقييم أفضل الشركات والمصحات والخدمات ${region.arIn} — مؤشر القَدْر | تقدير`;

    const description = isEn ? region.introEn : region.introAr;

    const ogImage = `${siteUrl}/api/og?name=${encodeURIComponent(isEn ? `Top Businesses ${region.enIn}` : `دليل الأنشطة ${region.arIn}`)}&region=${encodeURIComponent(isEn ? region.en : region.ar)}&category=${encodeURIComponent(isEn ? 'Gader Index' : 'مؤشر القَدْر')}`;

    return {
        title,
        description,
        alternates: {
            canonical,
            languages: {
                'ar-LY': canonical,
                'en-US': `${canonical}?lang=en`,
            },
        },
        openGraph: {
            title,
            description,
            url: canonical,
            locale: isEn ? 'en_US' : 'ar_LY',
            siteName: 'تقدير | Tagdeer Libya',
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

export default async function RegionDiscoverHubPage({ params, searchParams }) {
    const regionSlug = (await params).region;
    const lang = (await searchParams)?.lang === 'en' ? 'en' : 'ar';
    const region = resolveRegionBySlug(regionSlug);

    if (!region) notFound();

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
                'slug, description, seo_metadata, businesses!inner ( id, name, region, neighborhood, category, display_score, recommends, complains, is_shielded )'
            )
            .eq('status', 'published')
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

    return <DirectorySeoHub region={region} storefronts={storefronts} lang={lang} />;
}
