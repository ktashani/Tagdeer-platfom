import { buildStaticPageMetadata } from '@/lib/seo';

export const metadata = buildStaticPageMetadata({
    path: '/terms',
    title: 'شروط الاستخدام | تقدير ليبيا',
    description: 'شروط استخدام منصة تقدير ليبيا للزبائن وأصحاب الأنشطة التجارية.',
});

export default function Layout({ children }) {
    return children;
}
