import { describe, it, expect } from 'vitest';
import {
    normalizePromotionCode, canHavePublicCode, promotionCodeProblem, generatePromotionCode, usageLine,
} from './promotionCodes';

describe('promotionCodes', () => {
    it('normalizes codes', () => {
        expect(normalizePromotionCode(' summer 20 ')).toBe('SUMMER20');
        expect(normalizePromotionCode(null)).toBe('');
    });

    it('allows codes on walk-in promotions only', () => {
        expect(canHavePublicCode('promotion', 'VIP_SCAN')).toBe(true);
        expect(canHavePublicCode('promotion', 'PUBLIC_POOL')).toBe(false);
        expect(canHavePublicCode('stamp_card', 'VIP_SCAN')).toBe(false);
    });

    it('checks codes like the database does', () => {
        expect(promotionCodeProblem('')).toBeNull();
        expect(promotionCodeProblem('summer20')).toBeNull();
        expect(promotionCodeProblem('A!')).toMatch(/4 to 20/);
        expect(promotionCodeProblem('ABC')).toMatch(/4 to 20/);
        expect(promotionCodeProblem('TAG-1234')).toMatch(/TAG-/);
        expect(promotionCodeProblem('HELLO10', { firstVisitOnly: true })).toMatch(/Welcome/);
        expect(promotionCodeProblem('A!', { lang: 'ar' })).toMatch(/من 4 إلى 20/);
        expect(promotionCodeProblem('GOLD25', { targetTier: 'GOLD_ONLY' })).toMatch(/one member level/);
    });

    it('generates a readable, valid code', () => {
        const code = generatePromotionCode('Cafe Nour', () => 0);
        expect(code).toBe('CAFENO-AAAA');
        expect(promotionCodeProblem(code)).toBeNull();
        expect(generatePromotionCode('مقهى', () => 0.99)).toMatch(/^PROMO-[A-Z2-9]{4}$/);
    });

    it('writes the usage line', () => {
        expect(usageLine(0, 50, 'en')).toBe('Not used yet · 50 left');
        expect(usageLine(23, 77, 'en')).toBe('Used 23 times · 77 left');
        expect(usageLine(1, 9, 'ar')).toBe('استُخدم 1 مرة · بقي 9');
    });
});
