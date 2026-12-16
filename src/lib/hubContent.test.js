import { describe, it, expect } from 'vitest';
import { buildHubContent, CATEGORY_TIPS, topRatedListings, topNeighbourhoods } from './hubContent';
import { SEO_CATEGORIES, resolveCategoryBySlug, resolveRegionBySlug } from './seoTaxonomy';

const sf = (slug, name, extra = {}) => ({
    slug,
    seo_metadata: {},
    businesses: {
        name,
        region: 'Tripoli',
        neighborhood: null,
        category: 'Healthcare',
        display_score: null,
        recommends: 0,
        complains: 0,
        is_shielded: false,
        claimed_by: null,
        ...extra,
    },
});

describe('hub content', () => {
    it('has choosing tips in Arabic and English for every hub category', () => {
        for (const c of SEO_CATEGORIES) {
            expect(CATEGORY_TIPS[c.slug], c.slug).toBeTruthy();
            expect(CATEGORY_TIPS[c.slug].ar.length).toBeGreaterThanOrEqual(3);
            expect(CATEGORY_TIPS[c.slug].en.length).toBe(CATEGORY_TIPS[c.slug].ar.length);
        }
    });

    it('ranks only rated, unshielded listings by score, then ratings', () => {
        const list = [
            sf('a', 'A', { display_score: 80, recommends: 3 }),
            sf('b', 'B', { display_score: 90, recommends: 1 }),
            sf('c', 'C', { display_score: 99, recommends: 5, is_shielded: true }),
            sf('d', 'D', { display_score: 80, recommends: 9 }),
            sf('e', 'E'),
        ];
        expect(topRatedListings(list).map((x) => x.slug)).toEqual(['b', 'd', 'a']);
    });

    it('writes counts from the hub itself and names the top rated in the first answer', () => {
        const content = buildHubContent({
            region: resolveRegionBySlug('tripoli'),
            category: resolveCategoryBySlug('healthcare'),
            lang: 'ar',
            storefronts: [
                sf('a', 'مصحة الأمل', { display_score: 80, recommends: 4, neighborhood: 'حي الأندلس' }),
                sf('b', 'مصحة النور', { neighborhood: 'بن عاشور' }),
                sf('c', 'مصحة السلام', { neighborhood: 'حي الأندلس' }),
            ],
        });
        expect(content.paragraphs[0]).toContain('3');
        expect(content.paragraphs[0]).toContain('منها 1');
        expect(content.paragraphs[1]).toContain('حي الأندلس');
        expect(content.faqs[0].a).toContain('مصحة الأمل');
        expect(content.tips).toEqual(CATEGORY_TIPS.healthcare.ar);
        expect(content.tipsHeading).toContain('مصحة أو عيادة');
    });

    it('says plainly when nothing is rated yet, in English too', () => {
        const content = buildHubContent({
            region: resolveRegionBySlug('benghazi'),
            category: resolveCategoryBySlug('restaurants'),
            lang: 'en',
            storefronts: [sf('a', 'Cafe One', { region: 'Benghazi' })],
        });
        expect(content.paragraphs[0]).toContain('none has been rated');
        expect(content.topRated).toEqual([]);
        expect(content.faqs[0].a).toContain('no ratings yet');
    });

    it('lists the most common categories on a city-wide hub', () => {
        const content = buildHubContent({
            region: resolveRegionBySlug('tripoli'),
            lang: 'ar',
            storefronts: [
                sf('a', 'A'),
                sf('b', 'B'),
                sf('c', 'C', { category: 'Automotive' }),
            ],
        });
        expect(content.tips).toEqual([]);
        expect(content.paragraphs.some((p) => p.includes('المصحات والعيادات (2)'))).toBe(true);
    });

    it('drops the city name from neighbourhoods', () => {
        const hoods = topNeighbourhoods([sf('a', 'A', { neighborhood: 'قرقارش / طرابلس' }), sf('b', 'B', { neighborhood: 'طرابلس' })]);
        expect(hoods).toEqual(['قرقارش']);
    });

    it('never calls Gader points', () => {
        for (const lang of ['ar', 'en']) {
            const content = buildHubContent({
                region: resolveRegionBySlug('libya'),
                category: resolveCategoryBySlug('shipping'),
                lang,
                storefronts: [sf('a', 'A', { display_score: 70, recommends: 2 })],
            });
            const text = JSON.stringify(content);
            expect(text).not.toMatch(/نقاط|نقطة|\bpoints?\b/i);
        }
    });
});
