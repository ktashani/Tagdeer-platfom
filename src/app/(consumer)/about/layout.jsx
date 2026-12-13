import { buildStaticPageMetadata } from '@/lib/seo';

export const metadata = buildStaticPageMetadata({
    path: '/about',
    title: 'عن تقدير ليبيا — سجل الثقة الليبي ومؤشر القَدْر | Tagdeer',
    description:
        'تقدير منصة ليبية يبنيها الليبيون لليبيين: سجل ثقة موثّق يجمع تقدير الزبائن الحقيقي للشركات والمطاعم والمصحات، ويحسب مؤشر القَدْر بعدالة ضد التقييمات المزيفة.',
    ogTitle: 'عن تقدير ليبيا',
});

export default function Layout({ children }) {
    return children;
}
