import { describe, it, expect } from 'vitest';
import { isEligibleForCoupon, getBarrierProgress, calculateLogThreshold, parsePoolCouponsPerWeek, poolCouponsPerWeekFor, DEFAULT_POOL_COUPONS_PER_WEEK } from './couponEngine';

describe('couponEngine – isEligibleForCoupon (Barrier + Phone Gate)', () => {
    it('returns false for null user', () => {
        expect(isEligibleForCoupon(null)).toBe(false);
    });

    it('returns false when Gader below the default 500 barrier', () => {
        expect(isEligibleForCoupon({ gader_points: 499, phone_verified: true, status: 'Active' })).toBe(false);
    });

    it('returns false when phone not verified even with sufficient Gader', () => {
        expect(isEligibleForCoupon({ gader_points: 500, phone_verified: false, status: 'Active' })).toBe(false);
    });

    it('returns true when both gates pass', () => {
        expect(isEligibleForCoupon({ gader_points: 500, phone_verified: true, status: 'Active' })).toBe(true);
    });

    it('returns false when status is Banned', () => {
        expect(isEligibleForCoupon({ gader_points: 500, phone_verified: true, status: 'Banned' })).toBe(false);
    });

    it('accepts overrideMinGader parameter', () => {
        expect(isEligibleForCoupon({ gader_points: 100, phone_verified: true, status: 'Active' }, 100)).toBe(true);
        expect(isEligibleForCoupon({ gader_points: 100, phone_verified: true, status: 'Active' }, 200)).toBe(false);
    });

    it('uses user.gader as fallback for user.gader_points', () => {
        expect(isEligibleForCoupon({ gader: 500, phone_verified: true, status: 'Active' })).toBe(true);
    });
});

describe('couponEngine – getBarrierProgress', () => {
    it('returns 0% for new user', () => {
        const progress = getBarrierProgress({ gader: 0, phone_verified: false });
        expect(progress.current).toBe(0);
        expect(progress.required).toBe(500);
        expect(progress.remaining).toBe(500);
        expect(progress.percentage).toBe(0);
        expect(progress.meetsBarrier).toBe(false);
        expect(progress.meetsPhone).toBe(false);
        expect(progress.isFullyEligible).toBe(false);
    });

    it('returns correct progress at 250 Gader', () => {
        const progress = getBarrierProgress({ gader: 250, phone_verified: true });
        expect(progress.percentage).toBe(50);
        expect(progress.remaining).toBe(250);
        expect(progress.meetsBarrier).toBe(false);
        expect(progress.meetsPhone).toBe(true);
        expect(progress.isFullyEligible).toBe(false);
    });

    it('returns fully eligible at 500+ with phone verified', () => {
        const progress = getBarrierProgress({ gader: 600, phone_verified: true });
        expect(progress.percentage).toBe(100);
        expect(progress.remaining).toBe(0);
        expect(progress.meetsBarrier).toBe(true);
        expect(progress.meetsPhone).toBe(true);
        expect(progress.isFullyEligible).toBe(true);
    });

    it('respects custom minGader parameter', () => {
        const progress = getBarrierProgress({ gader: 150, phone_verified: true }, 100);
        expect(progress.isFullyEligible).toBe(true);
    });
});

describe('couponEngine – calculateLogThreshold (difficulty escalation)', () => {
    it('first coupon needs 4 logs (3 + difficulty 1)', () => {
        expect(calculateLogThreshold(1)).toBe(4);
    });

    it('5th coupon needs 8 logs', () => {
        expect(calculateLogThreshold(5)).toBe(8);
    });

    it('10th coupon needs 13 logs (very hard)', () => {
        expect(calculateLogThreshold(10)).toBe(13);
    });

    it('defaults to difficulty 1 if not provided', () => {
        expect(calculateLogThreshold(undefined)).toBe(4);
        expect(calculateLogThreshold(null)).toBe(4);
    });
});

describe('couponEngine – pool coupons a week by tier', () => {
    it('reads the admin setting and keeps defaults for missing tiers', () => {
        const map = parsePoolCouponsPerWeek({ Bronze: 2, Gold: '5', VIP: -1 });
        expect(map.Bronze).toBe(2);
        expect(map.Gold).toBe(5);
        expect(map.VIP).toBe(DEFAULT_POOL_COUPONS_PER_WEEK.VIP);
        expect(map.Silver).toBe(DEFAULT_POOL_COUPONS_PER_WEEK.Silver);
    });

    it('accepts the setting as a JSON string and falls back on junk', () => {
        expect(parsePoolCouponsPerWeek('{"Silver": 3}').Silver).toBe(3);
        expect(parsePoolCouponsPerWeek('not json')).toEqual({ ...DEFAULT_POOL_COUPONS_PER_WEEK });
        expect(parsePoolCouponsPerWeek(null)).toEqual({ ...DEFAULT_POOL_COUPONS_PER_WEEK });
    });

    it('gives the number for a tier, Bronze for unknown tiers', () => {
        expect(poolCouponsPerWeekFor(DEFAULT_POOL_COUPONS_PER_WEEK, 'Gold')).toBe(3);
        expect(poolCouponsPerWeekFor(DEFAULT_POOL_COUPONS_PER_WEEK, 'Nope')).toBe(1);
        expect(poolCouponsPerWeekFor(undefined, 'VIP')).toBe(4);
    });
});
