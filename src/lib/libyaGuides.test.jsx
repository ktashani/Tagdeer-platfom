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
    it('defines 7 unique curated guides with non-empty places, Arabic/English titles, and FAQs', () => {
        expect(LIBYA_GUIDES.length).toBe(7);
        const slugs = new Set(LIBYA_GUIDES.map((g) => g.slug));
        expect(slugs.size).toBe(7);

        for (const guide of LIBYA_GUIDES) {
            expect(guide.titleAr.length).toBeGreaterThan(10);
            expect(guide.titleEn.length).toBeGreaterThan(10);
            expect(guide.places.length).toBeGreaterThanOrEqual(7);
            expect(guide.faqs.length).toBeGreaterThanOrEqual(1);
        }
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

    it('generates valid Arabic-first metadata and Schema.org CollectionPage + ItemList + FAQPage JSON-LD', () => {
        const guide = getGuideBySlug('best-cafes-tripoli');
        const meta = buildGuideMetadata(guide, 'ar');
        expect(meta.title).toContain('طرابلس');
        expect(meta.alternates.canonical).toMatch(/\/guides\/best-cafes-tripoli$/);

        const { collectionJsonLd, breadcrumbJsonLd, faqJsonLd } = buildGuideJsonLd(
            guide,
            [{ slug: 'espressolab-tripoli', name: 'إسبريسولاب ليبيا — حي الأندلس' }],
            'ar'
        );

        expect(collectionJsonLd['@type']).toBe('CollectionPage');
        expect(collectionJsonLd.mainEntity['@type']).toBe('ItemList');
        expect(collectionJsonLd.mainEntity.itemListElement[0].url).toMatch(/\/b\/espressolab-tripoli$/);
        expect(breadcrumbJsonLd['@type']).toBe('BreadcrumbList');
        expect(faqJsonLd['@type']).toBe('FAQPage');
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
