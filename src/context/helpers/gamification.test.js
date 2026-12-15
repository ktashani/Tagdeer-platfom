import { describe, it, expect } from 'vitest';
import { calculateTier, normalizeTier, tierFromGader, tierRank, DEFAULT_VIP_THRESHOLDS } from './gamification';

describe('gamification tiers', () => {
    it('normalizes stored tier labels', () => {
        expect(normalizeTier('Bronze Tier')).toBe('Bronze');
        expect(normalizeTier('silver')).toBe('Silver');
        expect(normalizeTier('VIP_ONLY')).toBe('VIP');
        expect(normalizeTier('something')).toBeNull();
        expect(tierRank('Gold Tier')).toBe(3);
    });

    it('maps Gader to the right tier (VIP now at 30,000)', () => {
        expect(DEFAULT_VIP_THRESHOLDS.vip).toBe(30000);
        expect(tierFromGader(0)).toBe('Guest');
        expect(tierFromGader(20)).toBe('Bronze');
        expect(tierFromGader(999)).toBe('Bronze');
        expect(tierFromGader(1000)).toBe('Silver');
        expect(tierFromGader(5000)).toBe('Gold');
        expect(tierFromGader(25000)).toBe('Gold');
        expect(tierFromGader(30000)).toBe('VIP');
    });

    it('prefers the stored tier over Gader', () => {
        const t = calculateTier(1500, 'en', null, 'Bronze');
        expect(t.key).toBe('Bronze');
        expect(t.max).toBe(1000);
        expect(calculateTier(1500, 'ar', null, 'Silver').name).toBe('فضي');
        expect(calculateTier(40000, 'en').max).toBe(Infinity);
    });
});
