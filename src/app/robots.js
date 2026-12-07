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

    const publicAllows = [
        '/',
        '/blog',
        '/blog/',
        '/guides',
        '/guides/',
        '/discover',
        '/discover/',
        '/b/',
        '/llms.txt',
        '/api/og',
        '/about',
        '/pricing',
        '/privacy',
        '/terms',
    ];

    const privateDisallows = [
        '/admin',
        '/admin/',
        '/merchant',
        '/merchant/',
        '/api/',
        '/profile',
        '/wallet',
        '/verify-user/',
    ];

    return {
        rules: [
            {
                userAgent: '*',
                allow: publicAllows,
                disallow: privateDisallows,
            },
            {
                userAgent: [
                    'Googlebot',
                    'Bingbot',
                    'Applebot',
                    'OAI-SearchBot',
                    'ChatGPT-User',
                    'PerplexityBot',
                    'Claude-Web',
                    'ClaudeBot',
                ],
                allow: publicAllows,
                disallow: privateDisallows,
            },
        ],
        sitemap: `${siteUrl}/sitemap.xml`,
        host: siteUrl,
    };
}
