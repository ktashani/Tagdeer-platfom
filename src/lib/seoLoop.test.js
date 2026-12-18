import { describe, it, expect } from 'vitest';
import {
    findCtrLeaks,
    findStrikingDistance,
    classifyKeyEvents,
    formatSeoLoopMarkdown,
} from './seoLoop';

describe('seoLoop analysis helpers', () => {
    const sampleQueries = [
        { key: 'berniq airways', impressions: 306, clicks: 0, ctr: 0, position: 4.2 },
        { key: 'مطاعم طرابلس', impressions: 51, clicks: 0, ctr: 0, position: 9.7 },
        { key: 'سداد ليبيا', impressions: 18, clicks: 2, ctr: 0.111, position: 10.7 },
        { key: 'تاج مول تاجوراء', impressions: 56, clicks: 2, ctr: 0.036, position: 4.8 },
        { key: 'low volume', impressions: 3, clicks: 0, ctr: 0, position: 12.0 },
    ];

    it('identifies high-impression low-CTR leaks on page 1', () => {
        const leaks = findCtrLeaks(sampleQueries);
        expect(leaks.map((r) => r.key)).toEqual(['berniq airways', 'مطاعم طرابلس']);
    });

    it('identifies page-2 striking distance queries (positions 8-20)', () => {
        const striking = findStrikingDistance(sampleQueries);
        expect(striking.map((r) => r.key)).toEqual(['مطاعم طرابلس', 'سداد ليبيا']);
    });

    it('classifies GA4 target key events accurately', () => {
        const res = classifyKeyEvents(
            ['page_view', 'login', 'tagdeer_given'],
            ['login', 'purchase']
        );
        expect(res.alreadyMarked).toEqual(['login']);
        expect(res.readyToMark).toEqual(['tagdeer_given']);
        expect(res.notYetSeen).toEqual(['coupon_received', 'share']);
    });

    it('renders a clean Markdown report with both Search Console and GA4 sections', () => {
        const md = formatSeoLoopMarkdown({
            generatedAt: '2026-12-18T20:00:00Z',
            days: 28,
            siteUrl: 'sc-domain:tagdeer.app',
            propertyId: '569752115',
            gsc: {
                totals: { clicks: 57, impressions: 6990, ctr: 0.008, position: 7.7 },
                queries: sampleQueries,
                sitemaps: [{ path: 'https://tagdeer.app/sitemap.xml', errors: 0, warnings: 0 }],
            },
            ga4: {
                keyEvents: {
                    alreadyMarked: ['login'],
                    readyToMark: ['tagdeer_given'],
                    notYetSeen: ['coupon_received', 'share'],
                    newlyMarked: [],
                },
                topPages: [{ path: '/discover/libya/telecom', views: 25, activeUsers: 12 }],
            },
        });

        expect(md).toContain('# Tagdeer Weekly SEO & Analytics Report');
        expect(md).toContain('berniq airways');
        expect(md).toContain('مطاعم طرابلس');
        expect(md).toContain('Key events already ON:** login');
        expect(md).toContain('/discover/libya/telecom');
    });
});
