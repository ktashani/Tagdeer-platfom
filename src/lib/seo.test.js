import { describe, it, expect, vi, beforeEach } from 'vitest';
import { buildStorefrontJsonLd, serializeJsonLd, sanitizeTrackingIds, getSiteUrl } from './seo';
import robots from '@/app/robots';
import sitemap from '@/app/sitemap';

describe('SEO helpers, sitemap, and robots', () => {
    beforeEach(() => {
        vi.unstubAllEnvs();
    });

    it('builds LocalBusiness JSON-LD with Gader Index AggregateRating when votes exist', () => {
        vi.stubEnv('NEXT_PUBLIC_ROOT_DOMAIN', 'tagdeer.app');
        const jsonLd = buildStorefrontJsonLd({
            slug: 'koffee-haus',
            storefront: {
                slug: 'koffee-haus',
                description: 'Specialty coffee in Tripoli',
                logo_url: 'https://pub.r2.dev/logo.png',
            },
            business: { name: 'Koffee Haus', region: 'Tripoli' },
            contacts: { phone: '+218911234567', instagram: '@koffeehaus_ly' },
            gaderScore: 92,
            totalVotes: 45,
        });

        expect(jsonLd['@type']).toBe('LocalBusiness');
        expect(jsonLd.url).toBe('https://tagdeer.app/b/koffee-haus');
        expect(jsonLd.address.addressCountry).toBe('LY');
        expect(jsonLd.sameAs).toContain('https://instagram.com/koffeehaus_ly');
        expect(jsonLd.aggregateRating).toEqual({
            '@type': 'AggregateRating',
            ratingValue: 92,
            bestRating: 100,
            worstRating: 0,
            ratingCount: 45,
        });
    });

    it('omits aggregateRating when business has zero votes', () => {
        const jsonLd = buildStorefrontJsonLd({
            slug: 'new-cafe',
            storefront: { slug: 'new-cafe' },
            business: { name: 'New Cafe', region: 'Benghazi' },
            gaderScore: null,
            totalVotes: 0,
        });
        expect(jsonLd.aggregateRating).toBeUndefined();
    });

    it('escapes closing script tags in serializeJsonLd', () => {
        const serialized = serializeJsonLd({ name: 'Test </script><script>alert(1)</script>' });
        expect(serialized).not.toContain('</script>');
        expect(serialized).toContain('\\u003c/script>');
    });

    it('returns valid robots.txt disallowing admin/merchant/api and linking sitemap', () => {
        vi.stubEnv('NEXT_PUBLIC_ROOT_DOMAIN', 'tagdeer.app');
        const cfg = robots();
        expect(cfg.sitemap).toBe('https://tagdeer.app/sitemap.xml');
        expect(cfg.rules[0].disallow).toContain('/admin');
        expect(cfg.rules[0].disallow).toContain('/merchant');
        expect(cfg.rules[0].disallow).toContain('/api/');
    });

    it('returns static consumer routes in sitemap when DB env vars are absent', async () => {
        vi.stubEnv('NEXT_PUBLIC_ROOT_DOMAIN', 'tagdeer.app');
        vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '');
        vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', '');

        const entries = await sitemap();
        const urls = entries.map((e) => e.url);
        expect(urls).toContain('https://tagdeer.app/');
        expect(urls).toContain('https://tagdeer.app/discover');
        expect(urls).toContain('https://tagdeer.app/pricing');
    });

    it('uses http protocol for localhost domains in getSiteUrl', () => {
        vi.stubEnv('NEXT_PUBLIC_ROOT_DOMAIN', 'localhost:3000');
        expect(getSiteUrl()).toBe('http://localhost:3000');
    });

    it('accepts valid Meta Pixel, Google Ads, and GTM IDs and blocks XSS payloads', () => {
        expect(
            sanitizeTrackingIds({
                meta_pixel_id: '123456789012345',
                google_ads_id: 'AW-123456789',
                gtm_id: 'GTM-ABCD123',
            })
        ).toEqual({
            metaPixelId: '123456789012345',
            googleAdsId: 'AW-123456789',
            gtmId: 'GTM-ABCD123',
        });

        expect(
            sanitizeTrackingIds({
                meta_pixel_id: "12345'); alert(document.cookie); //",
                google_ads_id: 'javascript:alert(1)',
                gtm_id: 'GTM-123<script>evil()</script>',
            })
        ).toEqual({
            metaPixelId: null,
            googleAdsId: null,
            gtmId: null,
        });
    });
});
