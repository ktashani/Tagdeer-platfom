import { getSiteUrl } from '@/lib/seo';

export default function robots() {
    const siteUrl = getSiteUrl();
    const isStagingOrPreview =
        siteUrl.includes('staging.') ||
        siteUrl.includes('.vercel.app');

    // Prevent Staging/Preview environments from competing with tagdeer.app in Google Search
    if (isStagingOrPreview) {
        return {
            rules: [
                {
                    userAgent: '*',
                    disallow: '/',
                },
            ],
        };
    }

    return {
        rules: [
            {
                userAgent: '*',
                allow: ['/', '/blog', '/guides', '/discover', '/b/', '/api/og', '/about', '/pricing', '/privacy', '/terms'],
                disallow: ['/admin', '/admin/', '/merchant', '/merchant/', '/api/', '/profile', '/wallet', '/verify-user/'],
            },
        ],
        sitemap: `${siteUrl}/sitemap.xml`,
    };
}
