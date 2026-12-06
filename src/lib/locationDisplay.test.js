import { describe, it, expect } from 'vitest';
import {
    extractCleanNeighborhood,
    formatBusinessLocation,
    isSameRegionContext,
    extractCityNeighborhoodChips,
} from './locationDisplay';

describe('locationDisplay — context-aware UX, UI, and SEO location formatting', () => {
    it('detects same-city context across English, Arabic, and slug forms', () => {
        expect(isSameRegionContext('Tripoli', 'Tripoli')).toBe(true);
        expect(isSameRegionContext('Tripoli', 'tripoli')).toBe(true);
        expect(isSameRegionContext('Tripoli', 'طرابلس')).toBe(true);
        expect(isSameRegionContext('Benghazi', 'Tripoli')).toBe(false);
        expect(isSameRegionContext('Tripoli', 'All')).toBe(false);
        expect(isSameRegionContext('Tripoli', 'libya')).toBe(false);
        expect(isSameRegionContext('Tripoli', null)).toBe(false);
    });

    it('strips redundant city tokens from neighborhoods without mangling other-city street names', () => {
        expect(extractCleanNeighborhood({ neighborhoodAr: 'طرابلس', region: 'Tripoli', lang: 'ar' })).toBeNull();
        expect(extractCleanNeighborhood({ neighborhoodEn: 'Tripoli', region: 'Tripoli', lang: 'en' })).toBeNull();
        expect(extractCleanNeighborhood({ neighborhoodAr: 'حي الأندلس / طرابلس', region: 'Tripoli', lang: 'ar' })).toBe('حي الأندلس');
        expect(extractCleanNeighborhood({ neighborhoodAr: 'المدينة القديمة طرابلس', region: 'Tripoli', lang: 'ar' })).toBe('المدينة القديمة');
        expect(extractCleanNeighborhood({ neighborhoodEn: 'Tripoli Old City', region: 'Tripoli', lang: 'en' })).toBe('Old City');
        expect(extractCleanNeighborhood({ neighborhoodAr: 'مصراتة / قصر أحمد', region: 'Misrata', lang: 'ar' })).toBe('قصر أحمد');
        // Misrata's "Tripoli Street" (شارع طرابلس) must NEVER be stripped because the city is Misrata!
        expect(extractCleanNeighborhood({ neighborhoodAr: 'شارع طرابلس', region: 'Misrata', lang: 'ar' })).toBe('شارع طرابلس');
        expect(extractCleanNeighborhood({ neighborhoodEn: 'Tripoli Street', region: 'Misrata', lang: 'en' })).toBe('Tripoli Street');
    });

    it('shows neighborhood + city in nationwide context and ONLY neighborhood in same-city context', () => {
        const nationwideAr = formatBusinessLocation({
            region: 'Tripoli',
            neighborhoodAr: 'شارع الزاوية',
            contextRegion: 'All',
            lang: 'ar',
        });
        expect(nationwideAr.sameCityContext).toBe(false);
        expect(nationwideAr.primary).toBe('شارع الزاوية');
        expect(nationwideAr.secondary).toBe('طرابلس');
        expect(nationwideAr.cardLabel).toBe('شارع الزاوية، طرابلس');
        expect(nationwideAr.seoInPhrase).toBe('في شارع الزاوية، طرابلس');

        const tripoliContextAr = formatBusinessLocation({
            region: 'Tripoli',
            neighborhoodAr: 'شارع الزاوية',
            contextRegion: 'Tripoli',
            lang: 'ar',
        });
        expect(tripoliContextAr.sameCityContext).toBe(true);
        expect(tripoliContextAr.primary).toBe('شارع الزاوية');
        expect(tripoliContextAr.secondary).toBeNull();
        expect(tripoliContextAr.cardLabel).toBe('شارع الزاوية');
        // fullLabel still retains city for storefront headers & SEO
        expect(tripoliContextAr.fullLabel).toBe('شارع الزاوية، طرابلس');

        const tripoliContextEn = formatBusinessLocation({
            region: 'Tripoli',
            neighborhoodEn: 'Zawiya Street',
            contextRegion: 'tripoli',
            lang: 'en',
        });
        expect(tripoliContextEn.cardLabel).toBe('Zawiya Street');
        expect(tripoliContextEn.fullLabel).toBe('Zawiya Street, Tripoli');
        expect(tripoliContextEn.seoInPhrase).toBe('in Zawiya Street, Tripoli');
    });

    it('omits redundant city badge on city-scoped cards when business has no specific neighborhood', () => {
        const cityOnlyInSameCity = formatBusinessLocation({
            region: 'Tripoli',
            neighborhoodAr: 'طرابلس',
            contextRegion: 'Tripoli',
            lang: 'ar',
        });
        expect(cityOnlyInSameCity.neighborhood).toBeNull();
        expect(cityOnlyInSameCity.primary).toBeNull();
        expect(cityOnlyInSameCity.cardLabel).toBeNull();
        expect(cityOnlyInSameCity.fullLabel).toBe('طرابلس');
        expect(cityOnlyInSameCity.seoInPhrase).toBe('في طرابلس');

        const cityOnlyNationwide = formatBusinessLocation({
            region: 'Tripoli',
            neighborhoodAr: null,
            contextRegion: 'All',
            lang: 'ar',
        });
        expect(cityOnlyNationwide.primary).toBe('طرابلس');
        expect(cityOnlyNationwide.secondary).toBeNull();
        expect(cityOnlyNationwide.cardLabel).toBe('طرابلس');
    });

    it('extracts ranked neighborhood quick-filter chips only when a specific city is active', () => {
        const sample = [
            { region: 'Tripoli', neighborhoodAr: 'حي الأندلس / قرقارش' },
            { region: 'Tripoli', neighborhoodAr: 'حي الأندلس' },
            { region: 'Tripoli', neighborhoodAr: 'بن عاشور' },
            { region: 'Benghazi', neighborhoodAr: 'شارع فينيسيا' },
        ];

        expect(extractCityNeighborhoodChips(sample, 'All', 'ar')).toEqual([]);
        const tripoliChips = extractCityNeighborhoodChips(sample, 'Tripoli', 'ar');
        expect(tripoliChips[0]).toEqual({ label: 'حي الأندلس', count: 2 });
        expect(tripoliChips.map((c) => c.label)).toContain('بن عاشور');
        expect(tripoliChips.map((c) => c.label)).toContain('قرقارش');
        expect(tripoliChips.map((c) => c.label)).not.toContain('شارع فينيسيا');
    });
});
