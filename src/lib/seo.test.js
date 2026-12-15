import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
    buildFaqJsonLd,
    buildOrganizationJsonLd,
    buildSiteNavigationJsonLd,
    buildStorefrontBreadcrumbJsonLd,
    buildStorefrontFaqItems,
    buildStorefrontJsonLd,
    buildStorefrontMetadata,
    buildWebsiteJsonLd,
    getSiteUrl,
    sanitizeTrackingIds,
    serializeJsonLd,
} from './seo';
import { getSchemaTypeForBusiness, resolveCategoryByDbName, resolveCategoryBySlug, resolveRegionBySlug } from './seoTaxonomy';
import robots from '@/app/robots';
import sitemap from '@/app/sitemap';

describe('SEO helpers, Libyan taxonomy, sitemap, and robots', () => {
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

    it('maps specific Schema.org subtypes and excludes flagged logs from JSON-LD reviews', () => {
        expect(getSchemaTypeForBusiness({ name: 'مصحة المسرة الطبية', category: 'Healthcare' })).toBe('MedicalClinic');
        expect(getSchemaTypeForBusiness({ name: 'مستشفى السلام الدولي بنغازي', category: 'Healthcare' })).toBe('Hospital');
        expect(getSchemaTypeForBusiness({ name: 'مصرف التجارة والتنمية', category: 'Banking & Finance' })).toBe('BankOrCreditUnion');
        expect(getSchemaTypeForBusiness({ name: 'برنيق للطيران', category: 'Travel' })).toBe('Airline');
        expect(getSchemaTypeForBusiness({ name: 'فندق كورنثيا طرابلس', category: 'Travel' })).toBe('Hotel');
        expect(getSchemaTypeForBusiness({ name: 'ليبيا مول طرابلس', category: 'Fashion & Retail' })).toBe('ShoppingCenter');
        expect(getSchemaTypeForBusiness({ name: 'لبدة الكبرى الأثرية', category: 'Tourism & Landmarks' })).toBe('TouristAttraction');
        expect(getSchemaTypeForBusiness({ name: 'صالون وسبا أيكونيك للسيدات', category: 'Beauty & Salon' })).toBe('BeautySalon');
        expect(getSchemaTypeForBusiness({ name: 'فيلا سيلين سبا للسيدات', category: 'Beauty & Salon' })).toBe('DaySpa');
        expect(getSchemaTypeForBusiness({ name: 'عيادة كليوباترا للجلدية والتجميل', category: 'Beauty & Salon' })).toBe('MedicalClinic');

        const jsonLd = buildStorefrontJsonLd({
            slug: 'al-masarra-clinic-tripoli',
            storefront: {
                slug: 'al-masarra-clinic-tripoli',
                seo_metadata: { english_name: 'Al-Masarra Medical Clinic' },
            },
            business: { name: 'مصحة المسرة الطبية', region: 'Tripoli', category: 'Healthcare' },
            gaderScore: 88,
            totalVotes: 12,
            logs: [
                { interaction_type: 'recommend', reason_text: 'خدمة طبية ممتازة وتعامل راقي جداً', is_flagged: false, created_at: '2026-12-01T10:00:00Z' },
                { interaction_type: 'complain', reason_text: 'محتوى مخالف محجوب من القاضي', is_flagged: true, created_at: '2026-12-02T10:00:00Z' },
            ],
        });

        expect(jsonLd['@type']).toBe('MedicalClinic');
        expect(jsonLd.alternateName).toBe('Al-Masarra Medical Clinic');
        expect(jsonLd.review).toHaveLength(1);
        expect(jsonLd.review[0].reviewBody).toContain('خدمة طبية ممتازة');
    });

    it('builds high-CTR Arabic search-intent metadata by default for storefronts', () => {
        vi.stubEnv('NEXT_PUBLIC_ROOT_DOMAIN', 'tagdeer.app');
        const meta = buildStorefrontMetadata({
            slug: 'al-masarra-clinic-tripoli',
            storefront: {
                description: 'مصحة المسرة الطبية في بن عاشور بطرابلس.',
                seo_metadata: { english_name: 'Al-Masarra Clinic' },
            },
            business: {
                name: 'مصحة المسرة الطبية',
                region: 'Tripoli',
                category: 'Healthcare',
                display_score: 91,
                recommends: 10,
                complains: 1,
            },
            lang: 'ar',
        });

        expect(meta.title).toContain('تقييم مصحة المسرة الطبية');
        expect(meta.title).toContain('في طرابلس');
        expect(meta.title).toContain('91%');
        expect(meta.alternates.canonical).toBe('https://tagdeer.app/b/al-masarra-clinic-tripoli');
        expect(meta.openGraph.locale).toBe('ar_LY');
    });

    it('embeds structured streetAddress in PostalAddress JSON-LD and neighborhood in local SEO metadata without polluting brand name', () => {
        vi.stubEnv('NEXT_PUBLIC_ROOT_DOMAIN', 'tagdeer.app');
        const storefront = {
            slug: 'pizza-fakhry-tripoli',
            seo_metadata: {
                english_name: 'Pizza Fakhry',
                neighborhood_ar: 'شارع الزاوية',
                neighborhood_en: 'Zawiya Street',
            },
        };
        const business = {
            name: 'بيتزا فخري',
            region: 'Tripoli',
            neighborhood: 'شارع الزاوية',
            category: 'Café & Restaurants',
            recommends: 0,
            complains: 0,
        };

        const metaAr = buildStorefrontMetadata({ slug: 'pizza-fakhry-tripoli', storefront, business, lang: 'ar' });
        expect(metaAr.title).toContain('بيتزا فخري');
        expect(metaAr.title).toContain('في شارع الزاوية، طرابلس');

        const metaEn = buildStorefrontMetadata({ slug: 'pizza-fakhry-tripoli', storefront, business, lang: 'en' });
        expect(metaEn.title).toContain('in Zawiya Street, Tripoli');
        expect(metaEn.alternates.canonical).toBe('https://tagdeer.app/b/pizza-fakhry-tripoli?lang=en');
        expect(metaEn.alternates.languages['x-default']).toBe('https://tagdeer.app/b/pizza-fakhry-tripoli');
        expect(metaEn.keywords).toContain('Tagdeer Libya');

        const jsonLd = buildStorefrontJsonLd({ slug: 'pizza-fakhry-tripoli', storefront, business });
        expect(jsonLd.name).toBe('بيتزا فخري');
        expect(jsonLd.address.streetAddress).toBe('شارع الزاوية');
        expect(jsonLd.address.addressLocality).toBe('Tripoli');
        expect(jsonLd.address.addressCountry).toBe('LY');
        expect(jsonLd.geo['@type']).toBe('GeoCoordinates');
    });

    it('builds BreadcrumbList, FAQPage, and WebSite SearchAction JSON-LD', () => {
        vi.stubEnv('NEXT_PUBLIC_ROOT_DOMAIN', 'tagdeer.app');
        const breadcrumb = buildStorefrontBreadcrumbJsonLd({
            slug: 'libyana-libya',
            business: { name: 'ليبيانا للهاتف المحمول', region: 'Tripoli', category: 'Tech & Telecommunication' },
            lang: 'ar',
        });
        expect(breadcrumb['@type']).toBe('BreadcrumbList');
        expect(breadcrumb.itemListElement.map((i) => i.item)).toContain('https://tagdeer.app/discover/tripoli/telecom');

        const faqItems = buildStorefrontFaqItems({
            business: { name: 'ليبيانا للهاتف المحمول', region: 'Tripoli', category: 'Tech & Telecommunication' },
            gaderScore: 76,
            totalVotes: 30,
            isClaimed: false,
            lang: 'ar',
        });
        const faqLd = buildFaqJsonLd(faqItems);
        expect(faqLd['@type']).toBe('FAQPage');
        expect(faqLd.mainEntity).toHaveLength(3);

        const webLd = buildWebsiteJsonLd();
        expect(webLd['@type']).toBe('WebSite');
        expect(webLd.name).toBe('تقدير ليبيا');
        expect(webLd.alternateName).toContain('Tagdeer Libya');
        expect(webLd.potentialAction.target.urlTemplate).toBe('https://tagdeer.app/discover?q={search_term_string}');

        const orgLd = buildOrganizationJsonLd();
        expect(orgLd['@type']).toBe('Organization');
        expect(orgLd.logo['@type']).toBe('ImageObject');
        expect(orgLd.logo.url).toBe('https://tagdeer.app/icon-512x512.png');
        expect(orgLd.logo.width).toBe(512);
        expect(orgLd.address.addressCountry).toBe('LY');

        const navLd = buildSiteNavigationJsonLd();
        expect(navLd['@type']).toBe('ItemList');
        expect(navLd.itemListElement).toHaveLength(6);
        expect(navLd.itemListElement[0]['@type']).toBe('SiteNavigationElement');
        expect(navLd.itemListElement.map((i) => i.url)).toContain('https://tagdeer.app/guides/unesco-heritage-tourist-landmarks-libya');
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

    it('returns valid robots.txt disallowing admin/merchant/api and linking sitemap on production, and blocks crawling on staging', () => {
        vi.stubEnv('NEXT_PUBLIC_ROOT_DOMAIN', 'tagdeer.app');
        const cfg = robots();
        expect(cfg.sitemap).toBe('https://tagdeer.app/sitemap.xml');
        expect(cfg.rules[0].disallow).toContain('/admin');
        expect(cfg.rules[0].disallow).toContain('/merchant');
        expect(cfg.rules[0].disallow).toContain('/api/');

        vi.stubEnv('NEXT_PUBLIC_ROOT_DOMAIN', 'staging.tagdeer.app');
        const stgCfg = robots();
        expect(stgCfg.rules[0].disallow).toBe('/');
        expect(stgCfg.sitemap).toBeUndefined();
    });

    it('includes static routes and programmatic City × Category hubs in sitemap', async () => {
        vi.stubEnv('NEXT_PUBLIC_ROOT_DOMAIN', 'tagdeer.app');
        vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '');
        vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', '');

        const entries = await sitemap();
        const urls = entries.map((e) => e.url);
        expect(urls).toContain('https://tagdeer.app/');
        expect(urls).toContain('https://tagdeer.app/discover');
        expect(urls).toContain('https://tagdeer.app/discover/tripoli');
        expect(urls).toContain('https://tagdeer.app/discover/benghazi');
        expect(urls).toContain('https://tagdeer.app/discover/misrata');
        expect(urls).toContain('https://tagdeer.app/discover/tripoli/healthcare');
        expect(urls).toContain('https://tagdeer.app/discover/libya/telecom');
        expect(urls).toContain('https://tagdeer.app/discover/libya/banks-fintech');
        expect(urls).toContain('https://tagdeer.app/discover/libya/shipping');
        expect(urls).toContain('https://tagdeer.app/discover/libya/landmarks');
        expect(urls).toContain('https://tagdeer.app/discover/libya/beauty-wellness');
        expect(urls).toContain('https://tagdeer.app/discover/libya/gold-jewelry');
        expect(urls).toContain('https://tagdeer.app/discover/libya/gyms-fitness');
        expect(urls).toContain('https://tagdeer.app/discover/libya/car-rental');
        expect(urls).toContain('https://tagdeer.app/guides/unesco-heritage-tourist-landmarks-libya');
        expect(urls).toContain('https://tagdeer.app/guides/unesco-heritage-tourist-landmarks-libya?lang=en');
        expect(urls).toContain('https://tagdeer.app/guides/best-ladies-salons-spas-boutiques-libya');
        expect(urls).toContain('https://tagdeer.app/guides/best-gold-jewelry-stores-libya');
        expect(urls).toContain('https://tagdeer.app/guides/best-gyms-fitness-clubs-libya');
        expect(urls).toContain('https://tagdeer.app/guides/best-car-rental-companies-libya');
        expect(urls).toContain('https://tagdeer.app/blog/best-ladies-salons-spas-skincare-tripoli-benghazi?lang=en');
        expect(urls).toContain('https://tagdeer.app/blog/libya-gold-markets-jewelry-buying-guide');
        expect(urls).toContain('https://tagdeer.app/blog/best-gyms-fitness-salons-clubs-libya-guide?lang=en');
        expect(urls).toContain('https://tagdeer.app/blog/how-to-rent-a-car-libya-tourist-driving-guide?lang=en');
    });

    it('resolves canonical Libyan regions and categories by slug', () => {
        expect(resolveRegionBySlug('tripoli')?.ar).toBe('طرابلس');
        expect(resolveRegionBySlug('misrata')?.ar).toBe('مصراتة');
        expect(resolveCategoryBySlug('banks-fintech')?.dbValues).toContain('Banking & Finance');
        expect(resolveCategoryBySlug('landmarks')?.schemaType).toBe('TouristAttraction');
        expect(resolveCategoryBySlug('beauty-wellness')?.schemaType).toBe('BeautySalon');
        expect(resolveCategoryBySlug('gold-jewelry')?.schemaType).toBe('JewelryStore');
        expect(resolveCategoryBySlug('gyms-fitness')?.schemaType).toBe('ExerciseGym');
        expect(resolveCategoryBySlug('car-rental')?.schemaType).toBe('AutoRental');
        expect(resolveCategoryBySlug('wedding-halls')?.schemaType).toBe('EventVenue');
        expect(resolveCategoryByDbName('قاعات الأفراح')?.slug).toBe('wedding-halls');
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
