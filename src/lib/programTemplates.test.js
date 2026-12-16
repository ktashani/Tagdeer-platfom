import { describe, it, expect } from 'vitest';
import {
    templateSetFor,
    templatesFor,
    applyTemplate,
    campaignCostLine,
    goalLabel,
    templateText,
} from './programTemplates';
import { buildRules, validateProgram, mechanicsForRule } from './loyaltyMechanics';

const ids = (list) => list.map((t) => t.id);

describe('templateSetFor', () => {
    it('tells cafes from restaurants and maps other categories', () => {
        expect(templateSetFor('Cafes')).toBe('cafe');
        expect(templateSetFor('Bakery')).toBe('cafe');
        expect(templateSetFor('Restaurants')).toBe('restaurant');
        expect(templateSetFor('Café & Restaurants')).toBe('restaurant');
        expect(templateSetFor('Automotive')).toBe('carwash');
        expect(templateSetFor('Wedding & Event Halls')).toBe('weddingHall');
        expect(templateSetFor('قاعات الأفراح')).toBe('weddingHall');
        expect(templateSetFor('Beauty & Salon')).toBe('salon');
        expect(templateSetFor('Barber shop')).toBe('salon');
        expect(templateSetFor('Gyms & Fitness')).toBe('gym');
        expect(templateSetFor('Retail')).toBe('shop');
        expect(templateSetFor('Car wash')).toBe('carwash');
        expect(templateSetFor('')).toBe('general');
        expect(templateSetFor(null)).toBe('general');
        expect(templateSetFor('Telecom')).toBe('general');
    });
});

describe('templatesFor', () => {
    it('keeps to the open tab and puts new-customer programs first', () => {
        expect(ids(templatesFor('Cafes', 'counter', 'Pro'))).toEqual(['welcome_offer', 'cafe_stamp_card', 'apology_coupon']);
        expect(ids(templatesFor('Cafes', 'grow', 'Pro'))).toEqual(['pool_coupon']);
        expect(ids(templatesFor('Restaurants', 'counter', 'Pro'))).toEqual(['restaurant_welcome_dessert', 'restaurant_quiet_lunch', 'apology_coupon']);
    });

    it('marks programs the Free plan lacks as locked', () => {
        const free = templatesFor('Cafes', 'counter', 'Free');
        expect(free.find((t) => t.id === 'cafe_stamp_card').locked).toBe(true);
        expect(templatesFor('Shopping', 'counter', 'Free').find((t) => t.id === 'apology_coupon').locked).toBe(false);
        expect(templatesFor('Cafes', 'grow', 'Free')[0].locked).toBe(false);
    });

    it('never offers a stamp card to wedding halls', () => {
        const all = [...templatesFor('Wedding & Event Halls', 'grow', 'Pro'), ...templatesFor('Wedding & Event Halls', 'counter', 'Pro')];
        expect(all.some((t) => t.mechanic === 'stamp_card')).toBe(false);
    });
});

describe('every template', () => {
    const sets = ['Cafes', 'Restaurants', 'Beauty & Salon', 'Gyms & Fitness', 'Retail', 'Automotive', 'Wedding & Event Halls', 'Telecom'];
    const all = sets.flatMap((c) => [...templatesFor(c, 'grow', 'Pro'), ...templatesFor(c, 'counter', 'Pro')]);

    it('passes the studio checks once applied', () => {
        for (const t of all) {
            const form = applyTemplate(t, {}, { lang: 'en', today: new Date('2026-12-15T10:00:00Z') });
            expect(mechanicsForRule(form.distributionRule)).toContain(form.mechanic);
            const rules = buildRules(form.mechanic, form.rules);
            const problem = validateProgram({
                mechanic: form.mechanic,
                distributionRule: form.distributionRule,
                rules,
                targetTier: form.targetTier,
                expiryDate: form.expiryDate,
            });
            expect(problem, t.id).toBeNull();
            expect(Number(form.quantity)).toBeGreaterThan(0);
        }
    });

    it('has Arabic and English text without the word points', () => {
        for (const t of all) {
            for (const lang of ['ar', 'en']) {
                const { name, line } = templateText(t, lang);
                expect(name.length).toBeGreaterThan(0);
                expect(line.length).toBeGreaterThan(0);
                expect(`${name} ${line}`).not.toMatch(/points|نقاط|محفظ/i);
            }
        }
    });
});

describe('applyTemplate', () => {
    const today = new Date('2026-12-15T10:00:00Z');

    it('fills a stamp card with its starter stamp and end date', () => {
        const t = templatesFor('Cafes', 'counter', 'Pro').find((x) => x.id === 'cafe_stamp_card');
        const form = applyTemplate(t, { per_person_limit: 3, first_visit_only: true }, { lang: 'ar', today });
        expect(form).toMatchObject({
            title: 'بطاقة أختام القهوة',
            offerType: 'free_item',
            itemName: 'مشروب مجاني',
            value: '',
            quantity: '50',
            distributionRule: 'VIP_SCAN',
            mechanic: 'stamp_card',
            targetTier: 'ALL',
            expiryDate: '2027-03-15',
        });
        expect(form.rules).toMatchObject({ stamps_required: 8, card_validity_days: 90, starter_stamps: 1, first_visit_only: false, hours_enabled: false });
    });

    it('turns on quiet hours only for the quiet-hours template', () => {
        const [, quiet] = templatesFor('Restaurants', 'counter', 'Pro');
        const form = applyTemplate(quiet, {}, { today });
        expect(form.rules).toMatchObject({ per_person_limit: 2, hours_enabled: true, hours_from: 15, hours_to: 18, first_visit_only: false });
        expect(form.value).toBe('15');
    });

    it('sets the tier for a tier perk and the buy item in the merchant’s language', () => {
        const gym = templatesFor('Gyms & Fitness', 'counter', 'Pro').find((x) => x.mechanic === 'tier_perk');
        expect(applyTemplate(gym, {}, { today }).targetTier).toBe('SILVER_ONLY');
        const shop = templatesFor('Retail', 'counter', 'Pro').find((x) => x.mechanic === 'buy_x_get_y');
        expect(applyTemplate(shop, {}, { lang: 'ar', today }).rules.buy_item).toBe('قطعة');
    });
});

describe('campaignCostLine', () => {
    it('totals fixed amounts', () => {
        expect(campaignCostLine({ offerType: 'fixed', value: '10', quantity: '25' })).toBe('25 coupons × 10 LYD = up to 250 LYD if all are used.');
        expect(campaignCostLine({ offerType: 'fixed', value: '2.5', quantity: '4' }, 'ar')).toBe('4 كوبون × 2.5 د.ل = حتى 10 د.ل إذا استُخدمت كلها.');
    });

    it('explains percentages and free items without a made-up total', () => {
        expect(campaignCostLine({ offerType: 'percentage', value: '15', quantity: '25' })).toBe('25 coupons at 15% off. The cost depends on each bill.');
        expect(campaignCostLine({ offerType: 'free_item', itemName: 'Free dessert', quantity: '50' })).toBe('Up to 50 × Free dessert if all are used.');
    });

    it('shows nothing until the form has what it needs', () => {
        expect(campaignCostLine({ offerType: 'fixed', value: '', quantity: '25' })).toBeNull();
        expect(campaignCostLine({ offerType: 'free_item', itemName: ' ', quantity: '5' })).toBeNull();
        expect(campaignCostLine({ offerType: 'percentage', value: '10', quantity: '0' })).toBeNull();
    });
});

describe('goalLabel', () => {
    it('names goals in both languages', () => {
        expect(goalLabel('quiet', 'en')).toBe('Fill quiet hours');
        expect(goalLabel('back', 'ar')).toBe('يرجعون مرة ثانية');
    });
});
