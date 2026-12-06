import { createClient } from '@supabase/supabase-js';
import { getSiteUrl } from '@/lib/seo';
import { formatBusinessLocation } from '@/lib/locationDisplay';

const siteUrl = getSiteUrl();
const discoverOgImage = `${siteUrl}/api/og?name=${encodeURIComponent('دليل الأنشطة التجارية في ليبيا')}&region=${encodeURIComponent('ليبيا')}&category=${encodeURIComponent('مؤشر القَدْر')}`;

export const metadata = {
    title: 'استكشف دليل الشركات، المقاهي والمطاعم في ليبيا | تقدير',
    description:
        'ابحث وقيّم أشهر الشركات، المقاهي، المطاعم، المصحات والمصارف في طرابلس وبنغازي ومصراتة وجميع المدن الليبية عبر مؤشر القَدْر الموثّق.',
    alternates: {
        canonical: `${siteUrl}/discover`,
    },
    openGraph: {
        title: 'استكشف دليل الأنشطة التجارية في ليبيا — تقدير',
        description: 'اطلع على تجارب العملاء الحقيقية ومؤشر القَدْر لأكثر من 130 نشاطاً تجارياً في ليبيا.',
        url: `${siteUrl}/discover`,
        siteName: 'تقدير | Tagdeer Libya',
        locale: 'ar_LY',
        type: 'website',
        images: [{ url: discoverOgImage, width: 1200, height: 630, alt: 'دليل تقدير ليبيا' }],
    },
    twitter: {
        card: 'summary_large_image',
        title: 'استكشف دليل الأنشطة التجارية في ليبيا — تقدير',
        description: 'تقييمات حقيقية ومؤشر القَدْر للشركات والمطاعم والمقاهي في ليبيا.',
        images: [discoverOgImage],
    },
};

// ISR: Revalidate every 5 minutes for SEO crawlers
export const revalidate = 300;

async function getBusinessesForSEO() {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!supabaseUrl || !supabaseAnonKey) return [];

    const supabase = createClient(supabaseUrl, supabaseAnonKey);
    const { data } = await supabase
        .from('businesses')
        .select('id, name, region, neighborhood, category, recommends, complains, storefronts(slug, seo_metadata)')
        .eq('status', 'published')
        .order('recommends', { ascending: false })
        .limit(50);

    return data || [];
}

export default async function DiscoverLayout({ children }) {
    const businesses = await getBusinessesForSEO();

    return (
        <>
            {children}
            {/* No-JS crawler fallback (uses h2 so child SSR hubs keep a single clean h1) */}
            <noscript>
                <div style={{ padding: '2rem', maxWidth: '800px', margin: '0 auto' }}>
                    <h2>دليل الأنشطة التجارية الموثّقة على تقدير ليبيا</h2>
                    <ul>
                        {businesses.map((b) => {
                            const sf = Array.isArray(b.storefronts) ? b.storefronts[0] : b.storefronts;
                            const slug = sf?.slug;
                            const loc = formatBusinessLocation({
                                region: b.region,
                                neighborhood: b.neighborhood,
                                seoMetadata: sf?.seo_metadata,
                                lang: 'ar',
                            });
                            return (
                                <li key={b.id}>
                                    {slug ? (
                                        <a href={`/b/${slug}`}>{b.name}</a>
                                    ) : (
                                        <span>{b.name}</span>
                                    )}
                                    {' — '}{b.category}، {loc.fullLabel}
                                </li>
                            );
                        })}
                    </ul>
                </div>
            </noscript>
        </>
    );
}
