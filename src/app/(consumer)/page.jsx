import HomeClient from './HomeClient';
import HomeDirectoryLinks from '@/components/consumer/HomeDirectoryLinks';
import { buildStaticPageMetadata } from '@/lib/seo';
import { fetchPublishedListings } from '@/lib/seoHubs';

// The directory links are rebuilt at most once an hour.
export const revalidate = 3600;

export const metadata = buildStaticPageMetadata({
    path: '/',
    title: 'تقدير ليبيا | تقييم الشركات، المصحات، المصارف والمطاعم — مؤشر القَدْر',
    description:
        'أعطيهم تقديرك، واكسب قدرك — سجل الثقة الليبي الموثّق لتقييم الشركات، المصحات والعيادات، المصارف، شركات الشحن، الطيران، المقاهي والمطاعم في طرابلس وبنغازي ومصراتة عبر مؤشر القَدْر.',
    ogTitle: 'تقدير ليبيا — أعطيهم تقديرك، واكسب قدرك',
    ogDescription:
        'اطلع على مؤشر القَدْر وتجارب الزبائن الحقيقية لأشهر الشركات، المقاهي، المطاعم، المصحات وصالونات التجميل في ليبيا قبل ما تدفع.',
});

export default async function HomePage() {
    const listings = await fetchPublishedListings();
    return (
        <>
            <HomeClient />
            <HomeDirectoryLinks listings={listings} />
        </>
    );
}
