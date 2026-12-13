import { buildStaticPageMetadata } from '@/lib/seo';

export const metadata = buildStaticPageMetadata({
    path: '/privacy',
    title: 'سياسة الخصوصية | تقدير ليبيا',
    description: 'كيف يحمي تقدير ليبيا بياناتك: ما نجمعه، ولماذا، وكيف تحذف حسابك.',
});

export default function Layout({ children }) {
    return children;
}
