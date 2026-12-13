import { describe, it, expect } from 'vitest';
import {
    rulesForFamily,
    defaultRuleForFamily,
    familyOfRule,
    ruleWithinFamily,
    summarizeRedemptions,
    totalRedemptions,
} from './campaignChannels';

describe('campaign channel families', () => {
    it('groups the pool under grow and walk-in + apology under counter', () => {
        expect(rulesForFamily('grow')).toEqual(['PUBLIC_POOL']);
        expect(rulesForFamily('counter')).toEqual(['VIP_SCAN', 'RESOLUTION_ONLY']);
        expect(familyOfRule('PUBLIC_POOL')).toBe('grow');
        expect(familyOfRule('VIP_SCAN')).toBe('counter');
        expect(familyOfRule('RESOLUTION_ONLY')).toBe('counter');
    });

    it('falls back to grow for unknown values', () => {
        expect(rulesForFamily('nope')).toEqual(['PUBLIC_POOL']);
        expect(familyOfRule('SOMETHING_ELSE')).toBe('grow');
        expect(defaultRuleForFamily(undefined)).toBe('PUBLIC_POOL');
    });

    it('keeps a rule inside its family', () => {
        expect(ruleWithinFamily('RESOLUTION_ONLY', 'counter')).toBe('RESOLUTION_ONLY');
        expect(ruleWithinFamily('PUBLIC_POOL', 'counter')).toBe('VIP_SCAN');
        expect(ruleWithinFamily('VIP_SCAN', 'grow')).toBe('PUBLIC_POOL');
    });
});

describe('redemption summaries', () => {
    it('counts redemptions and Gader per program', () => {
        const summary = summarizeRedemptions([
            { program_id: 'p1', gader_awarded: 15 },
            { program_id: 'p1', gader_awarded: 10 },
            { program_id: 'p2', gader_awarded: 0 },
            { program_id: null, gader_awarded: 99 },
        ]);
        expect(summary).toEqual({ p1: { redeemed: 2, gader: 25 }, p2: { redeemed: 1, gader: 0 } });
        expect(totalRedemptions(summary)).toEqual({ redeemed: 3, gader: 25 });
    });

    it('handles empty input', () => {
        expect(summarizeRedemptions(null)).toEqual({});
        expect(totalRedemptions({})).toEqual({ redeemed: 0, gader: 0 });
    });
});
