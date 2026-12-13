import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
    cityHubForRegion,
    countHubListings,
    isHubIndexable,
    nonEmptyHubs,
    topListingsByCity,
} from './seoHubs';

const LISTINGS = [
    { slug: 'cafe-a', name: 'Cafe A', region: 'Tripoli', category: 'Café & Restaurants', recommends: 5, complains: 1, display_score: 80 },
    { slug: 'cafe-b', name: 'Cafe B', region: 'Tripoli', category: 'Bakery', recommends: 9, complains: 0, display_score: 70 },
    { slug: 'bank-c', name: 'Bank C', region: 'Benghazi', category: 'Banking & Finance', recommends: 0, complains: 0 },
    { slug: 'ruin-d', name: 'Ruin D', region: 'Ghadames', category: 'Tourism & Landmarks', recommends: 2, complains: 0 },
    { slug: 'hidden', name: 'Hidden', region: 'Tripoli', category: 'Healthcare', recommends: 50, complains: 0, is_shielded: true },
];

describe('seoHubs', () => {
    it('maps database regions to city hubs (other towns only count under Libya)', () => {
        expect(cityHubForRegion('Tripoli')).toBe('tripoli');
        expect(cityHubForRegion('بنغازي')).toBe('benghazi');
        expect(cityHubForRegion('Ghadames')).toBeNull();
        expect(cityHubForRegion(null)).toBeNull();
    });

    it('counts listings per city and City × Category hub', () => {
        const counts = countHubListings(LISTINGS);
        expect(counts.get('libya')).toBe(5);
        expect(counts.get('tripoli')).toBe(3);
        expect(counts.get('tripoli/restaurants')).toBe(2); // Bakery maps to restaurants
        expect(counts.get('libya/landmarks')).toBe(1);
        expect(counts.get('benghazi/banks-fintech')).toBe(1);
        expect(counts.get('tripoli/education')).toBeUndefined();
    });

    it('only empty hubs are non-indexable; unknown counts keep everything indexable', () => {
        const counts = countHubListings(LISTINGS);
        expect(isHubIndexable(counts, 'tripoli', 'restaurants')).toBe(true);
        expect(isHubIndexable(counts, 'tripoli', 'education')).toBe(false);
        expect(isHubIndexable(counts, 'misrata')).toBe(false);
        expect(isHubIndexable(null, 'tripoli', 'education')).toBe(true);

        const hubs = nonEmptyHubs(counts).map((h) => `${h.region.slug}/${h.category.slug}`);
        expect(hubs).toContain('libya/landmarks');
        expect(hubs).not.toContain('tripoli/education');
    });

    it('lists the most active businesses per city, skipping shielded ones', () => {
        const top = topListingsByCity(LISTINGS, 6);
        const tripoli = top.find((t) => t.region.slug === 'tripoli');
        expect(tripoli.listings.map((l) => l.slug)).toEqual(['cafe-b', 'cafe-a']);
        expect(top.find((t) => t.region.slug === 'benghazi').listings).toHaveLength(1);
    });
});

describe('sitemap with live listings', () => {
    beforeEach(() => {
        vi.resetModules();
        vi.unstubAllEnvs();
    });

    it('leaves out empty hubs and lists both language versions of each business', async () => {
        vi.stubEnv('NEXT_PUBLIC_ROOT_DOMAIN', 'tagdeer.app');
        vi.doMock('./seoHubs', async (importOriginal) => ({
            ...(await importOriginal()),
            fetchPublishedListings: async () => LISTINGS,
        }));
        const { default: sitemap } = await import('@/app/sitemap');
        const urls = (await sitemap()).map((e) => e.url);

        expect(urls).toContain('https://tagdeer.app/discover/tripoli/restaurants');
        expect(urls).toContain('https://tagdeer.app/discover/tripoli/restaurants?lang=en');
        expect(urls).not.toContain('https://tagdeer.app/discover/tripoli/education');
        expect(urls).not.toContain('https://tagdeer.app/discover/misrata');
        expect(urls).toContain('https://tagdeer.app/b/cafe-a');
        expect(urls).toContain('https://tagdeer.app/b/cafe-a?lang=en');
        vi.doUnmock('./seoHubs');
    });
});
