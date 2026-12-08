import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import {
    LIBYA_GUIDES,
    getGuideBySlug,
    sortGuidePlacesByCommunityRank,
    buildGuideMetadata,
    buildGuideJsonLd,
} from './libyaGuides';
import GuideShareButton from '@/components/consumer/GuideShareButton';

describe('libyaGuides SEO Catalog & Community Ranking', () => {
    it('defines 10 unique curated guides including UNESCO landmarks, International Dining & Women Beauty/Lifestyle with real photo credits', () => {
        expect(LIBYA_GUIDES.length).toBe(13);
        const slugs = new Set(LIBYA_GUIDES.map((g) => g.slug));
        expect(slugs.size).toBe(13);

        for (const guide of LIBYA_GUIDES) {
            expect(guide.titleAr.length).toBeGreaterThan(10);
            expect(guide.titleEn.length).toBeGreaterThan(10);
            expect(guide.places.length).toBeGreaterThanOrEqual(7);
            expect(guide.faqs.length).toBeGreaterThanOrEqual(1);
        }

        const womenGuide = getGuideBySlug('best-ladies-salons-spas-boutiques-libya');
        expect(womenGuide).not.toBeNull();
        expect(womenGuide.places.some((p) => p.slug === 'iconic-beauty-salon-spa-tripoli')).toBe(true);
        expect(womenGuide.places.some((p) => p.slug === 'seif-beauty-clinic-tripoli')).toBe(true);
        expect(womenGuide.places.some((p) => p.slug === 'souq-al-mushir-gold-souk-tripoli')).toBe(false);

        const unescoGuide = getGuideBySlug('unesco-heritage-tourist-landmarks-libya');
        expect(unescoGuide).not.toBeNull();
        expect(unescoGuide.places.length).toBe(10);
        expect(unescoGuide.places.filter((p) => p.isUnesco)).toHaveLength(5);
        for (const place of unescoGuide.places) {
            expect(place.photoUrl).toMatch(/^\/images\/(blog|landmarks)\/.+\.jpg$/);
            expect(place.photoCredit?.author).toBeTruthy();
            expect(place.photoCredit?.sourceUrl).toMatch(/^https:\/\/commons\.wikimedia\.org\//);
        }

        const intlGuide = getGuideBySlug('best-international-restaurants-libya');
        expect(intlGuide).not.toBeNull();
        expect(intlGuide.places.some((p) => p.slug === 'al-safeer-indian-tripoli')).toBe(true);
        expect(intlGuide.places.length).toBeGreaterThanOrEqual(10);
        expect(intlGuide.photoCredit?.sourceUrl).toMatch(/^https:\/\/commons\.wikimedia\.org\//);
    });

    it('resolves guides cleanly by slug and returns null for unknown slugs', () => {
        const tripoliCafes = getGuideBySlug('best-cafes-tripoli');
        expect(tripoliCafes).not.toBeNull();
        expect(tripoliCafes.citySlug).toBe('tripoli');
        expect(getGuideBySlug('non-existent-guide')).toBeNull();
    });

    it('ranks community-voted places above unranked ones by Gader Index then vote count', () => {
        const input = [
            { slug: 'unranked-first', editorialIndex: 0, totalVotes: 0, gaderScore: null },
            { slug: 'lower-score', editorialIndex: 1, totalVotes: 10, gaderScore: 72 },
            { slug: 'top-score', editorialIndex: 2, totalVotes: 5, gaderScore: 95 },
            { slug: 'unranked-second', editorialIndex: 3, totalVotes: 0, gaderScore: null },
        ];

        const ranked = sortGuidePlacesByCommunityRank(input);
        expect(ranked.map((r) => r.slug)).toEqual([
            'top-score',
            'lower-score',
            'unranked-first',
            'unranked-second',
        ]);
    });

    it('generates valid bilingual self-referencing metadata (ar-LY, en & x-default alternates) and GEO CollectionPage + ItemList + FAQPage JSON-LD', () => {
        const guide = getGuideBySlug('unesco-heritage-tourist-landmarks-libya');
        const metaAr = buildGuideMetadata(guide, 'ar');
        expect(metaAr.title).toContain('اليونسكو');
        expect(metaAr.alternates.canonical).toMatch(/\/guides\/unesco-heritage-tourist-landmarks-libya$/);
        expect(metaAr.alternates.languages.en).toMatch(/\/guides\/unesco-heritage-tourist-landmarks-libya\?lang=en$/);
        expect(metaAr.alternates.languages['x-default']).toMatch(/\/guides\/unesco-heritage-tourist-landmarks-libya$/);

        const metaEn = buildGuideMetadata(guide, 'en');
        expect(metaEn.title).toContain('UNESCO');
        expect(metaEn.alternates.canonical).toMatch(/\/guides\/unesco-heritage-tourist-landmarks-libya\?lang=en$/);
        expect(metaEn.openGraph.locale).toBe('en_US');
        expect(metaEn.openGraph.images[0].url).toMatch(/\/images\/landmarks\/leptis-magna\.jpg$/);

        const { collectionJsonLd, breadcrumbJsonLd, faqJsonLd } = buildGuideJsonLd(
            guide,
            [{ slug: 'leptis-magna-libya', name: 'لبدة الكبرى الأثرية', englishName: 'Leptis Magna Archaeological Site' }],
            'en'
        );

        expect(collectionJsonLd['@type']).toBe('CollectionPage');
        expect(collectionJsonLd.inLanguage).toBe('en');
        expect(collectionJsonLd.about.geo['@type']).toBe('GeoCoordinates');
        expect(collectionJsonLd.speakable['@type']).toBe('SpeakableSpecification');
        expect(collectionJsonLd.primaryImageOfPage['@type']).toBe('ImageObject');
        expect(collectionJsonLd.mainEntity['@type']).toBe('ItemList');
        expect(collectionJsonLd.mainEntity.itemListElement[0].name).toBe('Leptis Magna Archaeological Site');
        expect(collectionJsonLd.mainEntity.itemListElement[0].url).toMatch(/\/b\/leptis-magna-libya\?lang=en$/);
        expect(breadcrumbJsonLd['@type']).toBe('BreadcrumbList');
        expect(faqJsonLd['@type']).toBe('FAQPage');
    });

    it('separates Gold & Jewelry into its own guide without mixing gold stores into Women Beauty guide, and includes Gyms & Car Rental guides', () => {
        const womenGuide = getGuideBySlug('best-ladies-salons-spas-boutiques-libya');
        const goldGuide = getGuideBySlug('best-gold-jewelry-stores-libya');
        const gymsGuide = getGuideBySlug('best-gyms-fitness-clubs-libya');
        const rentalGuide = getGuideBySlug('best-car-rental-companies-libya');

        expect(womenGuide).not.toBeNull();
        expect(womenGuide.places.map((p) => p.slug)).not.toContain('souq-al-mushir-gold-souk-tripoli');
        expect(womenGuide.places.map((p) => p.slug)).toContain('seif-beauty-clinic-tripoli');

        expect(goldGuide?.categorySlug).toBe('gold-jewelry');
        expect(goldGuide?.places.map((p) => p.slug)).toContain('souq-al-mushir-gold-souk-tripoli');
        expect(goldGuide?.places.map((p) => p.slug)).toContain('abu-hajar-jewelry-tripoli');
        expect(goldGuide?.places.map((p) => p.slug)).toContain('gold-souk-sharee-20-benghazi');

        expect(gymsGuide?.categorySlug).toBe('gyms-fitness');
        expect(gymsGuide?.places.length).toBe(10);
        expect(gymsGuide?.places.map((p) => p.slug)).toContain('corinthia-spa-gym-tripoli');
        expect(gymsGuide?.places.map((p) => p.slug)).toContain('super-lady-gym-benghazi');

        expect(rentalGuide?.categorySlug).toBe('car-rental');
        expect(rentalGuide?.places.length).toBe(8);
        expect(rentalGuide?.places.map((p) => p.slug)).toContain('sixt-tripoli-mitiga-libya');
        expect(rentalGuide?.faqs.length).toBeGreaterThanOrEqual(2);
    });
});

describe('GuideShareButton Component', () => {
    it('mounts cleanly and renders a WhatsApp share link with guide URL', () => {
        render(
            <GuideShareButton
                title="دليل أفضل المقاهي في طرابلس"
                shareUrl="https://tagdeer.app/guides/best-cafes-tripoli"
                isRTL={true}
            />
        );

        const waLink = screen.getByRole('link', { name: /شارك الدليل على واتساب/ });
        expect(waLink).toHaveAttribute('href', expect.stringContaining('https://wa.me/?text='));
        expect(waLink).toHaveAttribute('href', expect.stringContaining(encodeURIComponent('https://tagdeer.app/guides/best-cafes-tripoli')));
        expect(screen.getByRole('button', { name: /نسخ رابط الدليل/ })).toBeInTheDocument();
    });
});
