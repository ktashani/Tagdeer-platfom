import { buildStaticPageMetadata } from '@/lib/seo';

export const metadata = buildStaticPageMetadata({
    path: '/pricing',
    title: 'باقات تقدير لأصحاب الأنشطة التجارية — إدارة السمعة وكوبونات الولاء | Tagdeer',
    description:
        'وثّق نشاطك التجاري على تقدير ليبيا، تابع مؤشر القَدْر، ردّ على تقدير الزبائن، واجذب زبائن جدد بكوبونات الولاء. باقة مجانية وباقات احترافية.',
    ogTitle: 'باقات تقدير لأصحاب الأنشطة',
});

export default function Layout({ children }) {
    return children;
}
