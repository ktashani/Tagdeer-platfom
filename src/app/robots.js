import { getSiteUrl } from '@/lib/seo';

export default function robots() {
    const siteUrl = getSiteUrl();

    return {
        rules: [
            {
                userAgent: '*',
                allow: ['/', '/discover', '/b/', '/about', '/pricing', '/privacy', '/terms'],
                disallow: ['/admin', '/admin/', '/merchant', '/merchant/', '/api/', '/profile', '/wallet', '/verify-user/'],
            },
        ],
        sitemap: `${siteUrl}/sitemap.xml`,
    };
}
