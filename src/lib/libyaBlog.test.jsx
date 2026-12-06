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

    it('contains 9 complete bilingual editorial tourism, food-culture & international dining articles with real openly-licensed photos', () => {
        expect(LIBYA_BLOG_POSTS.length).toBe(9);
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

    it('builds bilingual BlogPosting, BreadcrumbList, and FAQPage JSON-LD plus article OpenGraph metadata', () => {
        vi.stubEnv('NEXT_PUBLIC_ROOT_DOMAIN', 'tagdeer.app');
        const post = getBlogPostBySlug('what-to-do-in-tripoli-libya-48-hour-guide');

        const indexMeta = buildBlogIndexMetadata('en');
        expect(indexMeta.alternates.canonical).toBe('https://tagdeer.app/blog');
        expect(indexMeta.openGraph.locale).toBe('en_US');

        const metaEn = buildBlogPostMetadata(post, 'en');
        expect(metaEn.title).toContain('Tripoli');
        expect(metaEn.openGraph.type).toBe('article');
        expect(metaEn.openGraph.images[0].url).toBe('https://tagdeer.app/images/blog/tripoli-old-city-guide.jpg');
        expect(metaEn.alternates.languages['en-US']).toBe(`https://tagdeer.app/blog/${post.slug}?lang=en`);

        const { articleJsonLd, breadcrumbJsonLd, faqJsonLd } = buildBlogPostJsonLd(
            post,
            [{ slug: 'al-athar-restaurant-tripoli', name: 'مطعم الآثار' }],
            'ar'
        );
        expect(articleJsonLd['@type']).toBe('BlogPosting');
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
        render(<HomeBlogShowcase lang="ar" isRTL={true} />);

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
});
