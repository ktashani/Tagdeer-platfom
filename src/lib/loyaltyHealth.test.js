import { describe, it, expect } from 'vitest';
import {
    summarize,
    buildChannelFunnel,
    buildCodeStock,
    latestSnapshot,
    daysBetween,
    configNumber,
    formatPercent,
} from './loyaltyHealth';

const R = (day, metric, dim, value) => ({ day, metric, dim, value });

const ROWS = [
    R('2026-12-13', 'coupons_issued', 'pool', 4),
    R('2026-12-14', 'coupons_issued', 'pool', 6),
    R('2026-12-14', 'coupons_issued', 'walk_in', 2),
    R('2026-12-14', 'coupons_issued', 'mystery', 1),
    R('2026-12-14', 'coupons_redeemed', 'pool', 5),
    R('2026-12-14', 'coupons_expired', 'pool', 1),
    R('2026-12-13', 'open_coupons', 'pool', 99),
    R('2026-12-14', 'open_coupons', 'pool', 3),
    R('2026-12-14', 'open_coupons', 'walk_in', 2),
    R('2026-12-14', 'gader_earned', 'vote', 40),
    R('2026-12-14', 'gader_earned', 'walk_in_scan', 10),
    R('2026-12-14', 'gader_capped_away', 'daily_cap', 12),
    R('2026-12-14', 'members_hit_cap', 'daily_cap', 2),
    R('2026-12-14', 'gader_outstanding', 'all', 700),
    R('2026-12-14', 'members_by_tier', 'Bronze', 3),
    R('2026-12-14', 'members_by_tier', 'Guest', 7),
    R('2026-12-14', 'codes_available', 'p1', 14),
    R('2026-12-14', 'codes_issued_7d', 'p1', 7),
    R('2026-12-14', 'codes_available', 'p2', 50),
    R('2026-12-14', 'codes_issued_7d', 'p2', 0),
    R('2026-12-14', 'odoo_sync_runs', 'ok', 90),
    R('2026-12-14', 'odoo_sync_runs', 'failed', 2),
    R('2026-12-14', 'ratings_given', 'recommend', 8),
    R('2026-12-14', 'ratings_given', 'complain', 1),
];

describe('loyalty health numbers (P7a)', () => {
    it('builds the channel funnel with use rate, latest open counts and an Other line', () => {
        const f = buildChannelFunnel(ROWS);
        const pool = f.find((l) => l.id === 'pool');
        expect(pool).toMatchObject({ issued: 10, redeemed: 5, expired: 1, open: 3 });
        expect(pool.redemptionRate).toBe(0.5);
        expect(f.find((l) => l.id === 'walk_in')).toMatchObject({ issued: 2, redeemed: 0, open: 2, redemptionRate: 0 });
        expect(f.find((l) => l.id === 'apology').redemptionRate).toBeNull();
        expect(f.find((l) => l.id === 'other')).toMatchObject({ issued: 1 });
    });

    it('takes snapshots from the latest day only', () => {
        expect(latestSnapshot(ROWS, 'open_coupons')).toEqual({ day: '2026-12-14', values: { pool: 3, walk_in: 2 } });
        expect(latestSnapshot(ROWS, 'nothing')).toEqual({ day: null, values: {} });
    });

    it('works out days of code stock left at last week\'s pace, soonest first', () => {
        const stock = buildCodeStock(ROWS, [{ id: 'p1', title: 'Coffee 10%', business: 'Cafe A' }]);
        expect(stock[0]).toMatchObject({ id: 'p1', title: 'Coffee 10%', available: 14, daysLeft: 14 });
        expect(stock[1]).toMatchObject({ id: 'p2', daysLeft: null, title: 'Campaign' });
    });

    it('summarizes the whole answer', () => {
        const s = summarize({
            rows: ROWS,
            from: '2026-12-12',
            today: '2026-12-15',
            last_computed_at: '2026-12-15T10:00:00Z',
            settings: { gader_daily_earn_cap: 80, gader_weekly_earn_cap: '300', gader_earning_paused: false, pool_coupons_per_week_by_tier: { Gold: 3 } },
        });
        expect(s.hasData).toBe(true);
        expect(s.top).toMatchObject({ ratings: 9, gaderEarned: 50, couponsIssued: 13, couponsRedeemed: 5 });
        expect(s.series.map((d) => d.day)).toEqual(['2026-12-12', '2026-12-13', '2026-12-14', '2026-12-15']);
        expect(s.series[2]).toMatchObject({ gaderEarned: 50, gaderCappedAway: 12, membersHitCap: 2, couponsIssued: 9 });
        expect(s.pacing).toMatchObject({ dailyCap: 80, weeklyCap: 300, paused: false, gaderCappedAway: 12, capDays: 1, gaderOutstanding: 700, openCoupons: 5 });
        expect(s.pacing.membersByTier).toEqual({ Bronze: 3, Guest: 7 });
        expect(s.pacing.poolPerWeek).toEqual({ Gold: 3 });
        expect(s.health).toMatchObject({ odooRunsOk: 90, odooRunsFailed: 2 });
    });

    it('handles an empty answer', () => {
        const s = summarize(null);
        expect(s.hasData).toBe(false);
        expect(s.series).toEqual([]);
        expect(s.codeStock).toEqual([]);
    });

    it('reads settings and formats safely', () => {
        expect(configNumber('"80"')).toBe(80);
        expect(configNumber(null)).toBeNull();
        expect(configNumber('abc')).toBeNull();
        expect(formatPercent(null)).toBe('–');
        expect(formatPercent(0.256)).toBe('26%');
        expect(daysBetween('2026-12-30', '2027-01-02')).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
    });
});
