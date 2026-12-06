import BlogIndexClient from '@/components/consumer/BlogIndexClient';
import { LIBYA_BLOG_POSTS, buildBlogIndexMetadata } from '@/lib/libyaBlog';
import { getSiteUrl, serializeJsonLd } from '@/lib/seo';

export const revalidate = 300;

export async function generateMetadata({ searchParams }) {
    const langParam = (await searchParams)?.lang;
    const lang = langParam === 'en' ? 'en' : 'ar';
    return buildBlogIndexMetadata(lang);
}

export default async function LibyaBlogIndexPage({ searchParams }) {
    const langParam = (await searchParams)?.lang;
    const explicitLang = langParam === 'en' ? 'en' : langParam === 'ar' ? 'ar' : null;
    const isAr = explicitLang !== 'en';
    const siteUrl = getSiteUrl();

    const blogCollectionJsonLd = {
        '@context': 'https://schema.org',
        '@type': 'Blog',
        name: isAr ? 'مدونة تقدير ليبيا' : 'Tagdeer Libya Journal',
        description: isAr
            ? 'أدلة ومقالات الزوار والسياحة وأفضل الأماكن والمقاهي والمطاعم في ليبيا.'
            : 'Editorial travel guides and local advisory for Tripoli, Benghazi, and Misrata, Libya.',
        url: `${siteUrl}/blog`,
        inLanguage: ['ar-LY', 'en'],
        blogPost: LIBYA_BLOG_POSTS.map((post) => ({
            '@type': 'BlogPosting',
            headline: isAr ? post.titleAr : post.titleEn,
            url: `${siteUrl}/blog/${post.slug}`,
            datePublished: post.publishedAt,
            image: `${siteUrl}${post.coverImage}`,
        })),
    };

    const breadcrumbJsonLd = {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
            { '@type': 'ListItem', position: 1, name: isAr ? 'الرئيسية' : 'Home', item: siteUrl },
            { '@type': 'ListItem', position: 2, name: isAr ? 'المدونة' : 'Blog', item: `${siteUrl}/blog` },
        ],
    };

    return (
        <>
            <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(blogCollectionJsonLd) }} />
            <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbJsonLd) }} />
            <BlogIndexClient initialLang={explicitLang} />
        </>
    );
}
