import { describe, it, expect } from 'vitest';
import { findPlan, planLabel, yearlyPrice, planRequest, upgradeOptions, addonInfo } from './plans';

const PLANS = [
    { id: 'free', name: 'Free', name_ar: 'مجانية', price: 0, isActive: true },
    { id: 'pro', name: 'Pro', name_ar: 'برو', price: 99, price_yearly: 990, isActive: true },
    { id: 'enterprise', name: 'Enterprise', label: 'Business', name_ar: 'أعمال', price: 299, isActive: true },
    { id: 'old', name: 'Growth', price: 50, isActive: false },
];

describe('plans', () => {
    it('finds a plan by internal name or id', () => {
        expect(findPlan(PLANS, 'pro').name).toBe('Pro');
        expect(findPlan(PLANS, 'Enterprise').id).toBe('enterprise');
        expect(findPlan(PLANS, 'nope')).toBeNull();
    });

    it('shows Enterprise as Business, and the Arabic name in Arabic', () => {
        expect(planLabel('Enterprise', 'en', PLANS)).toBe('Business');
        expect(planLabel('Enterprise', 'ar', PLANS)).toBe('أعمال');
        expect(planLabel({ name: 'Enterprise' }, 'en')).toBe('Business');
        expect(planLabel('Pro', 'en', PLANS)).toBe('Pro');
    });

    it('yearly price is the set figure, else 10 months', () => {
        expect(yearlyPrice(PLANS[1])).toBe(990);
        expect(yearlyPrice(PLANS[2])).toBe(2990);
        expect(yearlyPrice(PLANS[0])).toBe(0);
    });

    it('builds a monthly or yearly request', () => {
        expect(planRequest(PLANS[1], 'monthly')).toEqual({ requested_tier: 'Pro', amount: 99, duration: '1 Month' });
        expect(planRequest(PLANS[1], 'yearly')).toEqual({ requested_tier: 'Pro', amount: 990, duration: 'Year 1' });
    });

    it('lists active paid plans other than the current one', () => {
        expect(upgradeOptions(PLANS, 'Free').map((p) => p.name)).toEqual(['Pro', 'Enterprise']);
        expect(upgradeOptions(PLANS, 'Pro').map((p) => p.name)).toEqual(['Enterprise']);
    });

    it('knows the add-ons', () => {
        expect(addonInfo('location').request).toBe('Branch Addon');
        expect(addonInfo('shield')).toBeNull();
    });
});
