import { describe, it, expect } from 'vitest';
import {
    normalizeSearchText,
    parseSearchQuery,
    businessMatchesQuery,
    describeParsedQuery,
    nameSkeleton,
} from '@/lib/multilingualSearch';

const BUSINESSES = [
    { id: 1, name: 'حلويات العالم', englishName: null, region: 'Tripoli', category: 'Café & Restaurants', neighborhood: 'بن عاشور' },
    { id: 2, name: 'مصرف الجمهورية', englishName: 'Jumhouria Bank', region: 'Benghazi', category: 'Banking & Finance' },
    { id: 3, name: 'قاعة الياسمين', englishName: null, region: 'Misrata', category: 'Wedding Halls' },
    { id: 4, name: 'Libyana', englishName: 'Libyana', region: 'Tripoli', category: 'Tech & Telecommunication' },
    { id: 5, name: 'صيدلية الشفاء', englishName: null, region: 'Tripoli', category: 'Healthcare' },
    { id: 6, name: 'Al Waha Hotel', englishName: 'Al Waha Hotel', region: 'Tripoli', category: 'Travel' },
    { id: 7, name: 'مخبز النور', englishName: null, region: 'Benghazi', category: 'Bakery' },
];

const search = (q) => {
    const parsed = parseSearchQuery(q);
    return BUSINESSES.filter((b) => businessMatchesQuery(b, parsed)).map((b) => b.id);
};

describe('normalizeSearchText', () => {
    it('unifies Arabic letter variants and strips diacritics', () => {
        expect(normalizeSearchText('صَيْدَلِيَّة')).toBe('صيدليه');
        expect(normalizeSearchText('إنترنت')).toBe('انترنت');
        expect(normalizeSearchText('مستشفى')).toBe('مستشفي');
    });

    it('folds Turkish letters, accents and apostrophes', () => {
        expect(normalizeSearchText("Trablus'ta DÜĞÜN Salonu")).toBe('trablus ta dugun salonu');
        expect(normalizeSearchText('Pharmacie Hôpital')).toBe('pharmacie hopital');
        expect(normalizeSearchText('ılık')).toBe('ilik');
    });
});

describe('parseSearchQuery', () => {
    it('understands category and city words in many languages', () => {
        const cases = [
            ['Trablus restoran', 'restaurants', 'Tripoli'],
            ["tatlıcı Trablus'ta", 'restaurants', 'Tripoli'],
            ['pharmacie Tripoli', 'healthcare', 'Tripoli'],
            ['banka Bingazi', 'banks-fintech', 'Benghazi'],
            ['düğün salonu Misurata', 'wedding-halls', 'Misrata'],
            ['مطاعم طرابلس', 'restaurants', 'Tripoli'],
            ['en iyi otel Trablus', 'travel', 'Tripoli'],
            ['Autovermietung Bengasi', 'car-rental', 'Benghazi'],
            ['farmacia Misurata', 'healthcare', 'Misrata'],
        ];
        for (const [q, cat, city] of cases) {
            const parsed = parseSearchQuery(q);
            expect([...parsed.categories], q).toEqual([cat]);
            expect([...parsed.cities], q).toEqual([city]);
            expect(parsed.rest, q).toBe('');
        }
    });

    it('understands Libyan dialect words', () => {
        const cases = [
            ['كوشة طرابلس', 'restaurants', 'Tripoli'],
            ['مصحة بنغازي', 'healthcare', 'Benghazi'],
            ['حانوت مصراتة', 'shopping', 'Misrata'],
            ['ميكانيكي طرابلس', 'automotive', 'Tripoli'],
            ['كروت شحن طرابلس', 'telecom', 'Tripoli'],
            ['ايجار سيارات بنغازي', 'car-rental', 'Benghazi'],
            ['صالة أفراح مصراتة', 'wedding-halls', 'Misrata'],
            ['دليفري طرابلس', 'shipping', 'Tripoli'],
            ['سبيتار بنغازي', 'healthcare', 'Benghazi'],
            ['قوما طرابلس', 'automotive', 'Tripoli'],
            ['جمويستي مصراتة', 'automotive', 'Misrata'],
            ['قهاوي طرابلس', 'restaurants', 'Tripoli'],
            ['حلواني بنغازي', 'restaurants', 'Benghazi'],
            ['تيكت طرابلس', 'travel', 'Tripoli'],
            ['دكان مصراتة', 'shopping', 'Misrata'],
            ['سمكري طرابلس', 'automotive', 'Tripoli'],
        ];
        for (const [q, cat, city] of cases) {
            const parsed = parseSearchQuery(q);
            expect([...parsed.categories], q).toEqual([cat]);
            expect([...parsed.cities], q).toEqual([city]);
        }
        expect([...parseSearchQuery('سوق الذهب').categories]).toEqual(['gold-jewelry']);
        expect([...parseSearchQuery('ليلة الحنة').categories]).toEqual(['wedding-halls']);
    });

    it('keeps Tunisian, Egyptian and Algerian words out of the Libyan word list', () => {
        for (const w of ['اوتيل', 'كاوتش', 'كاوتشو', 'بنشر', 'كراء']) {
            expect(parseSearchQuery(w).categories.size, w).toBe(0);
        }
    });

    it('prefers the longer phrase ("düğün salonu" is a wedding hall, not a beauty salon)', () => {
        expect([...parseSearchQuery('düğün salonu').categories]).toEqual(['wedding-halls']);
        expect([...parseSearchQuery('kuaför salon').categories]).toEqual(['beauty-wellness']);
    });

    it('keeps words it does not know as name text', () => {
        const parsed = parseSearchQuery('Libyana');
        expect(parsed.categories.size).toBe(0);
        expect(parsed.cities.size).toBe(0);
        expect(parsed.rest).toBe('libyana');
    });
});

describe('businessMatchesQuery', () => {
    it('finds businesses by type and city typed in Turkish, French, German or Arabic', () => {
        expect(search('Trablus restoran')).toEqual([1]);
        expect(search('pharmacie Tripoli')).toEqual([5]);
        expect(search('eczane')).toEqual([5]);
        expect(search('banka Bingazi')).toEqual([2]);
        expect(search('düğün salonu Misurata')).toEqual([3]);
        expect(search('Bäckerei Bengasi')).toEqual([7]);
        expect(search('مطاعم طرابلس')).toEqual([1]);
        expect(search('en iyi otel Trablus')).toEqual([6]);
        expect(search('internet')).toEqual([4]);
    });

    it('matches names across Arabic and Latin letters', () => {
        expect(search('al aalam')).toEqual([1]);
        expect(search('alaalam')).toEqual([1]);
        expect(search('yasmin')).toEqual([3]);
        expect(search('shifa')).toEqual([5]);
        expect(search('jamhuria')).toEqual([2]);
        expect(search('مصرف الجمهوريه')).toEqual([2]);
    });

    it('keeps the old behaviour for plain name and neighborhood text', () => {
        expect(search('Libyana')).toEqual([4]);
        expect(search('بن عاشور')).toEqual([1]);
        expect(search('Al Waha')).toEqual([6]);
        expect(search('')).toEqual([1, 2, 3, 4, 5, 6, 7]);
    });

    it('does not match nonsense', () => {
        expect(search('zzz')).toEqual([]);
        expect(search('qwerty')).toEqual([]);
    });

    it('general searches like "Libya cafes" list that whole category', () => {
        expect(search('Libya cafes')).toEqual([1, 7]);
        expect(search('ليبيا مقاهي')).toEqual([1, 7]);
        expect(search('Libya kafeler')).toEqual([1, 7]);
        expect(search('restaurants near me')).toEqual([1, 7]);
        expect(search('Libya hotels')).toEqual([6]);
    });

    it('a city word alone lists that city', () => {
        expect(search('Trablus')).toEqual([1, 4, 5, 6]);
        expect(search('Misurata')).toEqual([3]);
    });
});

describe('nameSkeleton and labels', () => {
    it('gives the same skeleton for an Arabic name and its Latin spelling', () => {
        expect(nameSkeleton('العالم')).toEqual(nameSkeleton('Al Aalam'));
        expect(nameSkeleton('الياسمين')).toEqual(nameSkeleton('Yasmin'));
    });

    it('describes what the search understood in the page language', () => {
        expect(describeParsedQuery(parseSearchQuery('Trablus restoran'), 'en')).toEqual(['Restaurants & Cafés', 'Tripoli']);
        expect(describeParsedQuery(parseSearchQuery('Trablus restoran'), 'ar')).toEqual(['المطاعم والمقاهي والحلويات', 'طرابلس']);
    });
});
