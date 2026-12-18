import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import {
    BLOG_CATEGORIES,
    LIBYA_BLOG_POSTS,
    getBlogPostBySlug,
    getRelatedBlogPosts,
    buildBlogIndexMetadata,
    buildBlogPostMetadata,
    buildBlogPostJsonLd,
} from './libyaBlog';
import BlogIndexClient from '@/components/consumer/BlogIndexClient';
import HomeBlogShowcase from '@/components/consumer/HomeBlogShowcase';
import { buildHomeBlogCards } from '@/lib/homeContent';
import robots from '@/app/robots';
import sitemap from '@/app/sitemap';

vi.mock('@/context/TagdeerContext', () => ({
    useTagdeer: () => ({
        lang: 'ar',
        isRTL: true,
    }),
}));

describe('Tagdeer Libya Editorial Blog & Visitor Advisory', () => {
    beforeEach(() => {
        vi.unstubAllEnvs();
    });

    it('contains 12 complete bilingual editorial tourism, food-culture, international dining & women lifestyle articles with real openly-licensed photos', () => {
        expect(LIBYA_BLOG_POSTS.length).toBe(25);
        const slugs = new Set();
        for (const post of LIBYA_BLOG_POSTS) {
            expect(post.slug).toBeTruthy();
            expect(slugs.has(post.slug)).toBe(false);
            slugs.add(post.slug);
            expect(post.titleAr.length).toBeGreaterThan(15);
            expect(post.titleEn.length).toBeGreaterThan(15);
            expect(post.coverImage).toMatch(/^\/images\/(blog|landmarks)\/.+\.jpg$/);
            expect(post.photoCredit?.author).toBeTruthy();
            expect(post.photoCredit?.license).toBeTruthy();
            expect(post.photoCredit?.sourceUrl).toMatch(/^https:\/\/commons\.wikimedia\.org\//);
            expect(post.sections.length).toBeGreaterThanOrEqual(2);
            expect(post.featuredPlaceSlugs.length).toBeGreaterThanOrEqual(4);
            expect(BLOG_CATEGORIES.some((c) => c.id === post.category)).toBe(true);
        }

        // Verify coffee blog no longer shows tea image
        const coffeePost = getBlogPostBySlug('specialty-coffee-culture-tripoli-neighborhood-walk');
        expect(coffeePost).not.toBeNull();
        expect(coffeePost.coverAltEn.toLowerCase()).not.toContain('tea');
        expect(coffeePost.coverAltEn.toLowerCase()).toContain('cappuccino');
        expect(coffeePost.photoCredit.sourceUrl).not.toContain('%D8%B4%D8%A7%D9%87%D9%8A');

        // Verify Libyan photographers are credited on upgraded food, skyline, and bridal gold souk articles
        expect(getBlogPostBySlug('libyan-food-guide-bazeen-couscous-seafood')?.photoCredit?.author).toBe('Saleh Al-Zahaf');
        expect(getBlogPostBySlug('best-hotels-malls-family-outings-libya')?.photoCredit?.author).toBe('Sulaiman Al-Barghouthi');
        expect(getBlogPostBySlug('libyan-traditional-sandwiches-street-food-culture-guide')?.photoCredit?.author).toBe('Wesam alhmale');

        // Verify 3 new women-interest blogs with inline tryAtPlaces venue cards
        const womenPosts = LIBYA_BLOG_POSTS.filter((p) => p.category === 'women');
        expect(womenPosts).toHaveLength(3);
        for (const wp of womenPosts) {
            expect(wp.sections.every((s) => Array.isArray(s.tryAtPlaces) && s.tryAtPlaces.length >= 2)).toBe(true);
        }
        expect(getBlogPostBySlug('libyan-bridal-guide-gold-souk-rida-preparations')?.photoCredit?.author).toBe('Abdul-Jawad Elhusuni');

        const foodCulturePost = getBlogPostBySlug('libyan-traditional-sandwiches-street-food-culture-guide');
        expect(foodCulturePost).not.toBeNull();
        expect(foodCulturePost.sections.every((s) => Array.isArray(s.tryAtPlaces) && s.tryAtPlaces.length >= 2)).toBe(true);

        const intlDiningPost = getBlogPostBySlug('international-restaurants-libya-indian-italian-turkish-asian-guide');
        expect(intlDiningPost).not.toBeNull();
        expect(intlDiningPost.featuredPlaceSlugs).toContain('al-safeer-indian-tripoli');
        expect(intlDiningPost.sections.every((s) => Array.isArray(s.tryAtPlaces) && s.tryAtPlaces.length >= 3)).toBe(true);

        const tripoliGuide = getBlogPostBySlug('what-to-do-in-tripoli-libya-48-hour-guide');
        expect(tripoliGuide).not.toBeNull();
        expect(getRelatedBlogPosts(tripoliGuide.slug, 3)).toHaveLength(3);
    });

    it('builds bilingual self-referencing metadata, GEO BlogPosting, BreadcrumbList, and FAQPage JSON-LD', () => {
        vi.stubEnv('NEXT_PUBLIC_ROOT_DOMAIN', 'tagdeer.app');
        const post = getBlogPostBySlug('what-to-do-in-tripoli-libya-48-hour-guide');

        const indexMeta = buildBlogIndexMetadata('en');
        expect(indexMeta.alternates.canonical).toBe('https://tagdeer.app/blog?lang=en');
        expect(indexMeta.alternates.languages['x-default']).toBe('https://tagdeer.app/blog');
        expect(indexMeta.openGraph.locale).toBe('en_US');

        const metaEn = buildBlogPostMetadata(post, 'en');
        expect(metaEn.title).toContain('Tripoli');
        expect(metaEn.alternates.canonical).toBe(`https://tagdeer.app/blog/${post.slug}?lang=en`);
        expect(metaEn.openGraph.type).toBe('article');
        expect(metaEn.openGraph.images[0].url).toBe('https://tagdeer.app/images/blog/tripoli-old-city-guide.jpg');
        expect(metaEn.alternates.languages.en).toBe(`https://tagdeer.app/blog/${post.slug}?lang=en`);
        expect(metaEn.alternates.languages['ar-LY']).toBe(`https://tagdeer.app/blog/${post.slug}`);
        expect(metaEn.alternates.languages['x-default']).toBe(`https://tagdeer.app/blog/${post.slug}`);

        const { articleJsonLd, breadcrumbJsonLd, faqJsonLd } = buildBlogPostJsonLd(
            post,
            [{ slug: 'al-athar-restaurant-tripoli', name: 'مطعم الآثار' }],
            'ar'
        );
        expect(articleJsonLd['@type']).toBe('BlogPosting');
        expect(articleJsonLd.about['@type']).toBe('Place');
        expect(articleJsonLd.about.geo['@type']).toBe('GeoCoordinates');
        expect(articleJsonLd.speakable['@type']).toBe('SpeakableSpecification');
        expect(articleJsonLd.isAccessibleForFree).toBe(true);
        expect(articleJsonLd.image['@type']).toBe('ImageObject');
        expect(articleJsonLd.image.creator.name).toBe('Abdulaziz alkeelani');
        expect(articleJsonLd.image.creditText).toContain('Abdulaziz alkeelani');
        expect(articleJsonLd.mentions[0].url).toBe('https://tagdeer.app/b/al-athar-restaurant-tripoli');
        expect(breadcrumbJsonLd['@type']).toBe('BreadcrumbList');
        expect(faqJsonLd['@type']).toBe('FAQPage');
    });

    it('mounts BlogIndexClient cleanly and filters editorial stories when clicking category pills', () => {
        render(<BlogIndexClient initialLang="en" />);

        expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/Where to Go & What to Do in Libya/i);
        expect(screen.getByText(/48-Hour First-Timer/i)).toBeInTheDocument();
        expect(screen.getAllByText(/Abdulaziz alkeelani/i).length).toBeGreaterThanOrEqual(1);

        const coffeeFilterBtn = screen.getByRole('button', { name: 'Café Culture' });
        fireEvent.click(coffeeFilterBtn);

        expect(coffeeFilterBtn).toHaveAttribute('aria-pressed', 'true');
        expect(screen.getByText(/Tripoli’s Booming Café Culture/i)).toBeInTheDocument();
        expect(screen.queryByText(/Visiting Libya for the First Time/i)).not.toBeInTheDocument();
    });

    it('mounts HomeBlogShowcase cleanly and renders crawlable links to /blog and featured stories', () => {
        render(<HomeBlogShowcase cards={buildHomeBlogCards(LIBYA_BLOG_POSTS)} lang="ar" isRTL={true} />);

        expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent(/تخطط لزيارة ليبيا/);
        expect(screen.getByRole('link', { name: /تصفح المدونة الكاملة/ })).toHaveAttribute('href', '/blog');
        expect(screen.getByText(/Abdulaziz alkeelani/)).toBeInTheDocument();
        const tripoliLinks = screen.getAllByRole('link', { name: /48 ساعة/ });
        expect(tripoliLinks[0]).toHaveAttribute('href', '/blog/what-to-do-in-tripoli-libya-48-hour-guide');
    });

    it('exposes /blog and all blog articles in sitemap.xml and allows /blog in robots.txt', async () => {
        vi.stubEnv('NEXT_PUBLIC_ROOT_DOMAIN', 'tagdeer.app');
        vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '');
        vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', '');

        const robotsCfg = robots();
        expect(robotsCfg.rules[0].allow).toContain('/blog');

        const entries = await sitemap();
        const urls = entries.map((e) => e.url);
        expect(urls).toContain('https://tagdeer.app/blog');
        for (const post of LIBYA_BLOG_POSTS) {
            expect(urls).toContain(`https://tagdeer.app/blog/${post.slug}`);
        }
    });

    it('includes dedicated Gold Markets, Gyms & Fitness, and Tourist Rent-a-Car blogs with verified place cards', () => {
        const goldBlog = getBlogPostBySlug('libya-gold-markets-jewelry-buying-guide');
        const gymsBlog = getBlogPostBySlug('best-gyms-fitness-salons-clubs-libya-guide');
        const rentalBlog = getBlogPostBySlug('how-to-rent-a-car-libya-tourist-driving-guide');

        expect(goldBlog?.category).toBe('gold');
        expect(goldBlog?.sections.some((s) => s.tryAtPlaces?.some((p) => p.slug === 'abu-hajar-jewelry-tripoli'))).toBe(true);

        expect(gymsBlog?.category).toBe('fitness');
        expect(gymsBlog?.sections.some((s) => s.tryAtPlaces?.some((p) => p.slug === 'corinthia-spa-gym-tripoli'))).toBe(true);
        expect(gymsBlog?.sections.some((s) => s.tryAtPlaces?.some((p) => p.slug === 'super-lady-gym-benghazi'))).toBe(true);

        expect(rentalBlog?.category).toBe('transport');
        expect(rentalBlog?.sections.some((s) => s.tryAtPlaces?.some((p) => p.slug === 'sixt-tripoli-mitiga-libya'))).toBe(true);
        expect(rentalBlog?.faqs.length).toBeGreaterThanOrEqual(2);
    });

    it('includes the S8 Libyan Airlines guide targeting Berniq, Afriqiyah, Buraq & Medsky', () => {
        const airlines = getBlogPostBySlug('libyan-airlines-guide-berniq-afriqiyah-buraq-medsky');
        expect(airlines?.category).toBe('travel');
        expect(airlines.keywords).toContain('berniq airways');
        expect(airlines.keywords).toContain('afriqiyah airways');
        expect(airlines.keywords).toContain('شركات الطيران في ليبيا');
        expect(airlines.faqs.length).toBeGreaterThanOrEqual(4);
        const text = JSON.stringify(airlines);
        expect(text).not.toMatch(/نقاط|نقطة|points/i);
        const { faqJsonLd } = buildBlogPostJsonLd(airlines, [], 'ar');
        expect(faqJsonLd?.mainEntity).toHaveLength(airlines.faqs.length);
    });

    it('includes the S7 high-intent guides: dental clinics & labs, solar power & inverters, and travel & Umrah agencies', () => {
        const dental = getBlogPostBySlug('dental-clinics-medical-labs-libya-guide');
        const solar = getBlogPostBySlug('solar-power-inverters-libya-guide');
        const travel = getBlogPostBySlug('travel-agencies-umrah-visas-libya-guide');

        expect(dental?.category).toBe('health');
        expect(solar?.category).toBe('home-energy');
        expect(travel?.category).toBe('travel');

        expect(dental.keywords).toContain('افضل عيادة اسنان في طرابلس');
        expect(solar.keywords).toContain('تركيب الطاقة الشمسية في ليبيا');
        expect(travel.keywords).toContain('مكاتب العمرة في طرابلس');

        for (const post of [dental, solar, travel]) {
            expect(post.faqs.length).toBeGreaterThanOrEqual(3);
            const text = JSON.stringify(post);
            // Gader is never called points.
            expect(text).not.toMatch(/نقاط|نقطة|points/i);
            const { faqJsonLd } = buildBlogPostJsonLd(post, [], 'ar');
            expect(faqJsonLd?.mainEntity).toHaveLength(post.faqs.length);
        }
    });

    it('includes the S6 answer guides: internet packages, e-wallets, and bank account and Visa', () => {
        const internet = getBlogPostBySlug('internet-packages-libya-libyana-almadar-ltt-guide');
        const wallets = getBlogPostBySlug('e-wallets-libya-how-to-pay-electronically-guide');
        const bank = getBlogPostBySlug('open-bank-account-visa-card-libya-guide');

        expect(internet?.category).toBe('internet');
        expect(wallets?.category).toBe('money');
        expect(bank?.category).toBe('money');

        expect(internet.keywords).toContain('باقات الانترنت ليبيانا');
        expect(wallets.keywords).toContain('محفظة الكترونية ليبيا');
        expect(bank.keywords).toContain('الاغراض الشخصية ليبيا');

        for (const post of [internet, wallets, bank]) {
            expect(post.faqs.length).toBeGreaterThanOrEqual(3);
            const text = JSON.stringify(post);
            // Gader is never called points.
            expect(text).not.toMatch(/نقاط|نقطة|points/i);
            // Prices change often, so the guides quote no package or card prices.
            expect(text).not.toMatch(/\d+\s*(د\.ل|دينار ليبي|LYD)\s*(للباقة|per package)/);
            const { faqJsonLd } = buildBlogPostJsonLd(post, [], 'ar');
            expect(faqJsonLd?.mainEntity).toHaveLength(post.faqs.length);
        }
    });

    it('includes the S2 seasonal search pages: Ramadan 2027, wedding halls and shipping to Libya', () => {
        const ramadan = getBlogPostBySlug('ramadan-2027-libya-iftar-suhoor-sweets-guide');
        const weddings = getBlogPostBySlug('wedding-halls-libya-how-to-choose-tripoli-benghazi-misrata');
        const shipping = getBlogPostBySlug('shipping-from-turkey-china-to-libya-guide');

        expect(ramadan?.category).toBe('occasions');
        expect(weddings?.category).toBe('occasions');
        expect(shipping?.category).toBe('shipping');

        expect(ramadan.keywords).toContain('رمضان 2027 ليبيا');
        expect(weddings.keywords).toContain('قاعات افراح طرابلس');
        expect(shipping.keywords).toContain('الشحن من تركيا الى ليبيا');

        for (const post of [ramadan, weddings, shipping]) {
            expect(post.faqs.length).toBeGreaterThanOrEqual(3);
            const text = JSON.stringify(post);
            // Gader is never called points, and coupons live under "My coupons".
            expect(text).not.toMatch(/نقاط|نقطة|points/i);
            const { faqJsonLd } = buildBlogPostJsonLd(post, [], 'ar');
            expect(faqJsonLd?.mainEntity).toHaveLength(post.faqs.length);
        }

        // Dates that depend on the moon sighting are written as expected, never as fixed.
        expect(ramadan.sections[0].paragraphsAr.join(' ')).toContain('يُتوقّع');
        expect(ramadan.sections[0].paragraphsEn.join(' ')).toContain('expected');
    });
});
