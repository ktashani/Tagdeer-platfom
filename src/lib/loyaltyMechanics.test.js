import { describe, it, expect } from 'vitest';
import {
    MECHANICS, rulesForMechanic, mechanicsForRule, mechanicsForPlan, isMechanicAllowedOnPlan,
    isCounterMechanic, buildRules, validateProgram, describeRules, stampProgress, mechanicLabel, stampCardDaysLeft,
    supportsTimingRules, buildTimingRules, offerHoursLabel, offerOpenNow, libyaHour,
} from './loyaltyMechanics';

describe('loyaltyMechanics', () => {
    it('follows the mechanics matrix', () => {
        expect(rulesForMechanic('coupon')).toEqual(['PUBLIC_POOL', 'VIP_SCAN', 'RESOLUTION_ONLY']);
        expect(rulesForMechanic('stamp_card')).toEqual(['VIP_SCAN']);
        expect(mechanicsForRule('RESOLUTION_ONLY')).toEqual(['coupon']);
        expect(mechanicsForRule('PUBLIC_POOL')).toEqual(['coupon', 'promotion', 'buy_x_get_y']);
        expect(mechanicsForRule('VIP_SCAN')).toEqual(MECHANICS);
    });

    it('gates the new mechanics to paid plans', () => {
        expect(mechanicsForPlan('Free')).toEqual(['coupon']);
        expect(mechanicsForPlan(undefined)).toEqual(['coupon']);
        expect(mechanicsForPlan('Pro')).toEqual(MECHANICS);
        expect(isMechanicAllowedOnPlan('stamp_card', 'Free')).toBe(false);
        expect(isMechanicAllowedOnPlan('stamp_card', 'Enterprise')).toBe(true);
    });

    it('knows which offers are applied at the counter', () => {
        expect(isCounterMechanic('promotion')).toBe(true);
        expect(isCounterMechanic('tier_perk')).toBe(true);
        expect(isCounterMechanic('coupon')).toBe(false);
        expect(isCounterMechanic('stamp_card')).toBe(false);
    });

    it('builds rules with numbers and trimmed text', () => {
        expect(buildRules('buy_x_get_y', { buy_quantity: '2', buy_item: ' Tea ', get_quantity: '1', get_item: '' }))
            .toEqual({ buy_quantity: 2, buy_item: 'Tea', get_quantity: 1 });
        expect(buildRules('stamp_card', { stamps_required: '8', card_validity_days: '60' }))
            .toEqual({ stamps_required: 8, card_validity_days: 60 });
        expect(buildRules('coupon', { anything: 1 })).toEqual({});
    });

    it('validates like the database', () => {
        expect(validateProgram({ mechanic: 'coupon', distributionRule: 'RESOLUTION_ONLY' })).toBeNull();
        expect(validateProgram({ mechanic: 'stamp_card', distributionRule: 'PUBLIC_POOL', rules: {} })).toMatch(/walk-in/);
        expect(validateProgram({ mechanic: 'promotion', distributionRule: 'VIP_SCAN', rules: { per_person_limit: 1 } })).toMatch(/end date/);
        expect(validateProgram({ mechanic: 'promotion', distributionRule: 'VIP_SCAN', rules: { per_person_limit: 1 }, expiryDate: '2027-01-01' })).toBeNull();
        expect(validateProgram({ mechanic: 'buy_x_get_y', distributionRule: 'VIP_SCAN', rules: { buy_quantity: 2.5, buy_item: 'Tea', get_quantity: 1 } })).toMatch(/Buy quantity/);
        expect(validateProgram({ mechanic: 'stamp_card', distributionRule: 'VIP_SCAN', rules: { stamps_required: 2, card_validity_days: 30 } })).toMatch(/3 to 20/);
        expect(validateProgram({ mechanic: 'tier_perk', distributionRule: 'VIP_SCAN', targetTier: 'ALL' })).toMatch(/Silver, Gold or VIP/);
        expect(validateProgram({ mechanic: 'tier_perk', distributionRule: 'VIP_SCAN', targetTier: 'GOLD_ONLY' })).toBeNull();
    });

    it('describes rules in one line', () => {
        expect(describeRules('buy_x_get_y', { buy_quantity: 2, buy_item: 'Croissant', get_quantity: 1 })).toBe('Buy 2 × Croissant, get 1 free');
        expect(describeRules('promotion', { per_person_limit: 3 })).toBe('Up to 3 times per person');
        expect(describeRules('tier_perk', {}, 'GOLD_ONLY')).toBe('For Gold members and above');
        expect(mechanicLabel('stamp_card', 'ar')).toBe('بطاقة أختام');
    });

    it('builds welcome and quiet-hours rules for walk-in offers only', () => {
        expect(supportsTimingRules('promotion', 'VIP_SCAN')).toBe(true);
        expect(supportsTimingRules('buy_x_get_y', 'VIP_SCAN')).toBe(true);
        expect(supportsTimingRules('promotion', 'PUBLIC_POOL')).toBe(false);
        expect(supportsTimingRules('stamp_card', 'VIP_SCAN')).toBe(false);
        expect(buildTimingRules({ first_visit_only: true, hours_enabled: true, hours_from: '14', hours_to: '17' }))
            .toEqual({ first_visit_only: true, hours: { from: 14, to: 17 } });
        expect(buildTimingRules({ first_visit_only: false, hours_enabled: false, hours_from: 14 })).toEqual({});
        const values = { per_person_limit: '1', first_visit_only: true, hours_enabled: true, hours_from: 22, hours_to: 2 };
        expect(buildRules('promotion', values, { walkIn: true })).toEqual({ per_person_limit: 1, first_visit_only: true, hours: { from: 22, to: 2 } });
        expect(buildRules('promotion', values)).toEqual({ per_person_limit: 1 });
    });

    it('validates welcome and quiet-hours rules like the database', () => {
        const promo = (rules, distributionRule = 'VIP_SCAN') => validateProgram({ mechanic: 'promotion', distributionRule, rules: { per_person_limit: 1, ...rules }, expiryDate: '2027-01-01' });
        expect(promo({ first_visit_only: true, hours: { from: 14, to: 17 } })).toBeNull();
        expect(promo({ hours: { from: 14, to: 17 } }, 'PUBLIC_POOL')).toMatch(/walk-in promotions/);
        expect(promo({ first_visit_only: 'yes' })).toMatch(/yes or no/);
        expect(promo({ hours: { from: 14, to: 14 } })).toMatch(/can't be the same/);
        expect(promo({ hours: { from: 14, to: 24 } })).toMatch(/0 to 23/);
        expect(validateProgram({ mechanic: 'stamp_card', distributionRule: 'VIP_SCAN', rules: { stamps_required: 5, card_validity_days: 30, first_visit_only: true } }))
            .toMatch(/walk-in promotions/);
    });

    it('describes and checks offer hours in Libya time', () => {
        expect(offerHoursLabel({ hours: { from: 9, to: 17 } })).toBe('09:00–17:00');
        expect(offerHoursLabel({})).toBeNull();
        expect(describeRules('promotion', { per_person_limit: 1, first_visit_only: true, hours: { from: 14, to: 17 } }))
            .toBe('Once per person · First visit only · 14:00–17:00 Libya time');
        // Libya is UTC+2 all year.
        expect(libyaHour(new Date('2027-01-04T14:30:00Z'))).toBe(16);
        expect(offerOpenNow({ hours: { from: 14, to: 17 } }, new Date('2027-01-04T14:59:00Z'))).toBe(true);
        expect(offerOpenNow({ hours: { from: 14, to: 17 } }, new Date('2027-01-04T15:00:00Z'))).toBe(false);
        expect(offerOpenNow({ hours: { from: 22, to: 2 } }, new Date('2027-01-04T22:30:00Z'))).toBe(true);
        expect(offerOpenNow({ hours: { from: 22, to: 2 } }, new Date('2027-01-04T01:00:00Z'))).toBe(false);
        expect(offerOpenNow({})).toBe(true);
    });

    it('handles starter stamps on stamp cards', () => {
        expect(buildRules('stamp_card', { stamps_required: '10', card_validity_days: '90', starter_stamps: 1 }))
            .toEqual({ stamps_required: 10, card_validity_days: 90, starter_stamps: 1 });
        expect(buildRules('stamp_card', { stamps_required: '10', card_validity_days: '90', starter_stamps: 0 }))
            .toEqual({ stamps_required: 10, card_validity_days: 90 });
        const card = (rules) => validateProgram({ mechanic: 'stamp_card', distributionRule: 'VIP_SCAN', rules: { stamps_required: 6, card_validity_days: 60, ...rules } });
        expect(card({ starter_stamps: 2 })).toBeNull();
        expect(card({ starter_stamps: 3 })).toMatch(/0, 1 or 2/);
        expect(validateProgram({ mechanic: 'stamp_card', distributionRule: 'VIP_SCAN', rules: { stamps_required: 3, card_validity_days: 60, starter_stamps: 2 } }))
            .toMatch(/at least 2 stamps/);
        expect(describeRules('stamp_card', { stamps_required: 10, card_validity_days: 90, starter_stamps: 1 }))
            .toBe('10 stamps, card lasts 90 days, starts with 1 free stamp');
    });

    it('computes Migdar progress for a stamp card', () => {
        expect(stampProgress({ stamps_count: 3, stamps_required: 10 })).toEqual({ count: 3, required: 10, remaining: 7, percent: 30 });
        expect(stampProgress({ stamps_count: 12, stamps_required: 10 }).percent).toBe(100);
    });

    it('counts whole days left on an active stamp card', () => {
        const now = new Date('2026-12-15T10:00:00Z');
        expect(stampCardDaysLeft({ status: 'active', expires_at: '2026-12-20T09:00:00Z' }, now)).toBe(4);
        expect(stampCardDaysLeft({ status: 'active', expires_at: '2026-12-15T20:00:00Z' }, now)).toBe(0);
        expect(stampCardDaysLeft({ status: 'active', expires_at: '2026-12-14T20:00:00Z' }, now)).toBe(0);
        expect(stampCardDaysLeft({ status: 'completed', expires_at: '2026-12-20T09:00:00Z' }, now)).toBeNull();
        expect(stampCardDaysLeft({ status: 'active' }, now)).toBeNull();
    });
});

