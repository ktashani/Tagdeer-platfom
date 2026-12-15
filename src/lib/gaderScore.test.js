import { describe, it, expect } from 'vitest';
import { formatGaderPercent } from './gaderScore';

describe('formatGaderPercent', () => {
    it('shows an unclaimed business at the cap as 70%+', () => {
        expect(formatGaderPercent(70, false)).toBe('70%+');
    });
    it('shows an unclaimed business below the cap as its number', () => {
        expect(formatGaderPercent(58, false)).toBe('58%');
        expect(formatGaderPercent(10, false)).toBe('10%');
    });
    it('shows a claimed business as its own score, even above 70', () => {
        expect(formatGaderPercent(90, true)).toBe('90%');
        expect(formatGaderPercent(70, true)).toBe('70%');
    });
    it('rounds and handles missing values', () => {
        expect(formatGaderPercent('57.6', true)).toBe('58%');
        expect(formatGaderPercent(null, false)).toBeNull();
        expect(formatGaderPercent(undefined, true)).toBeNull();
        expect(formatGaderPercent('abc', true)).toBeNull();
    });
});
