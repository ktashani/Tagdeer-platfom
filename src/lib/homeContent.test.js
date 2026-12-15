import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
    buildCategoryShortcuts,
    buildHomeBlogCards,
    buildTopListings,
    coverVariants,
    HOME_GUIDES_COUNT,
} from './homeContent';
import { LIBYA_BLOG_POSTS } from './libyaBlog';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

describe('home page content built on the server', () => {
    it('maps every cover photo to small WebP copies that exist', () => {
        for (const post of LIBYA_BLOG_POSTS) {
            const { small, large } = coverVariants(post.coverImage);
            expect(small).toMatch(/-480\.webp$/);
            expect(large).toMatch(/-960\.webp$/);
            expect(fs.existsSync(path.join(ROOT, 'public', small))).toBe(true);
            expect(fs.existsSync(path.join(ROOT, 'public', large))).toBe(true);
        }
        expect(coverVariants('https://example.com/a.png').small).toBeNull();
    });

    it('keeps the blog cards small: three stories, no article sections', () => {
        const cards = buildHomeBlogCards();
        expect(cards.featured.slug).toBe('what-to-do-in-tripoli-libya-48-hour-guide');
        expect(cards.side).toHaveLength(2);
        expect(cards.side.map((p) => p.slug)).not.toContain(cards.featured.slug);
        const json = JSON.stringify(cards);
        expect(json).not.toContain('"sections"');
        expect(json.length).toBeLessThan(8000);
        expect(buildHomeBlogCards([])).toBeNull();
    });

    it('ranks top businesses by Tagdeer, leaves out shielded ones, and hides a score with no votes', () => {
        const top = buildTopListings([
            { slug: 'quiet', name: 'Quiet', region: 'Tripoli', category: 'Restaurants', recommends: 0, complains: 0, display_score: 50 },
            { slug: 'busy', name: 'Busy', region: 'Benghazi', category: 'Restaurants', recommends: 9, complains: 2, display_score: 77.6 },
            { slug: 'shielded', name: 'Shielded', region: 'Tripoli', recommends: 99, complains: 0, is_shielded: true },
            { slug: '', name: 'No slug', recommends: 50 },
        ]);
        expect(top.map((b) => b.slug)).toEqual(['busy', 'quiet']);
        expect(top[0]).toMatchObject({ votes: 11, score: 78, cityAr: 'بنغازي' });
        expect(top[1].score).toBeNull();
        expect(buildTopListings(null)).toEqual([]);
    });

    it('offers only categories that have businesses, biggest first, with short names', () => {
        const shortcuts = buildCategoryShortcuts([
            { region: 'Tripoli', category: 'Restaurants' },
            { region: 'Benghazi', category: 'Restaurants' },
            { region: 'Tripoli', category: 'Healthcare' },
        ]);
        expect(shortcuts.map((c) => c.slug)).toEqual(['restaurants', 'healthcare']);
        expect(shortcuts[0]).toMatchObject({ ar: 'مطاعم ومقاهي', href: '/discover/libya/restaurants', count: 2 });
        expect(buildCategoryShortcuts(null)).toEqual([]);
    });

    it('counts the guides', () => {
        expect(HOME_GUIDES_COUNT).toBeGreaterThan(0);
    });

    it('keeps the blog and guide text out of the home page JavaScript', () => {
        const clientFiles = [
            'src/app/(consumer)/HomeClient.jsx',
            'src/components/Hero/Hero.jsx',
            'src/components/consumer/HomeBlogShowcase.jsx',
            'src/components/consumer/HomeTopBusinesses.jsx',
        ];
        for (const rel of clientFiles) {
            const text = fs.readFileSync(path.join(ROOT, rel), 'utf8');
            expect(text, rel).not.toMatch(/from ['"][^'"]*(libyaBlog|libyaGuides|homeContent)['"]/);
        }
    });
});
