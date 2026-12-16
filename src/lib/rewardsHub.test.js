import { describe, it, expect } from 'vitest';
import {
    gaderBar, hoursOpenAt, hubTabFromQuery, normalizeTierName, offerHours, offerKindLabel, offerRuleLine,
    offerState, offerStateText, offerValueLabel, sortOffers, tierRows, tierSettingsFromConfig, DEFAULT_TIER_SETTINGS,
} from './rewardsHub';

const promo = (rules = {}, extra = {}) => ({
    program_id: 'p', mechanic: 'promotion', offer_type: 'percentage', discount_value: 20, rules,
    visited_before: false, tier_ok: true, ...extra,
});

describe('rewardsHub tabs', () => {
    it('opens a known tab and falls back to My coupons', () => {
        expect(hubTabFromQuery('near')).toBe('near');
        expect(hubTabFromQuery('level')).toBe('level');
        expect(hubTabFromQuery('missions')).toBe('coupons');
        expect(hubTabFromQuery(null)).toBe('coupons');
    });
});

describe('rewardsHub offers', () => {
    it('reads well-formed hours only', () => {
        expect(offerHours({ hours: { from: 14, to: 17 } })).toEqual({ from: 14, to: 17 });
        expect(offerHours({ hours: { from: 5, to: 5 } })).toBeNull();
        expect(offerHours({ hours: { from: 25, to: 3 } })).toBeNull();
        expect(offerHours({})).toBeNull();
    });

    it('opens hours windows, including past midnight', () => {
        expect(hoursOpenAt({ from: 14, to: 17 }, 14)).toBe(true);
        expect(hoursOpenAt({ from: 14, to: 17 }, 17)).toBe(false);
        expect(hoursOpenAt({ from: 22, to: 2 }, 1)).toBe(true);
        expect(hoursOpenAt({ from: 22, to: 2 }, 12)).toBe(false);
    });

    it('says what the member gets', () => {
        expect(offerValueLabel(promo(), 'en')).toBe('20% off');
        expect(offerValueLabel(promo({}, { offer_type: 'fixed', discount_value: 5 }), 'ar')).toBe('خصم 5 د.ل');
        expect(offerValueLabel({ mechanic: 'stamp_card', offer_type: 'free_item', item_name: 'Coffee' }, 'en')).toBe('Free Coffee');
        expect(offerValueLabel({ mechanic: 'buy_x_get_y', rules: { buy_quantity: 2, buy_item: 'Shirt', get_quantity: 1, get_item: 'Sock' } }, 'en'))
            .toBe('Buy 2 × Shirt, get 1 × Sock');
    });

    it('names welcome and quiet-hours offers', () => {
        expect(offerKindLabel(promo({ first_visit_only: true }), 'en')).toBe('First visit offer');
        expect(offerKindLabel(promo({ hours: { from: 14, to: 17 } }), 'en')).toBe('Quiet hours offer');
        expect(offerKindLabel(promo(), 'ar')).toBe('عرض عند الكاونتر');
        expect(offerKindLabel({ mechanic: 'stamp_card' }, 'en')).toBe('Stamp card');
    });

    it('puts the rule on the reward', () => {
        expect(offerRuleLine({ mechanic: 'stamp_card', rules: { stamps_required: 8, starter_stamps: 1 } }, 'en'))
            .toBe('8 stamps · starts with 1 free · one stamp a day');
        expect(offerRuleLine(promo({ first_visit_only: true, hours: { from: 14, to: 17 } }), 'en'))
            .toBe('your first visit only · 14:00–17:00 Libya time');
        expect(offerRuleLine({ mechanic: 'tier_perk', target_tier: 'GOLD_ONLY', rules: {} }, 'en')).toBe('Gold members and up');
    });

    it('works out whether the member can use it next visit', () => {
        expect(offerState(promo(), 12)).toBe('ready');
        expect(offerState(promo({ hours: { from: 14, to: 17 } }), 12)).toBe('later');
        expect(offerState(promo({ first_visit_only: true }, { visited_before: true }), 12)).toBe('visited');
        expect(offerState(promo({}, { tier_ok: false }), 12)).toBe('tier');
        expect(offerStateText('later', promo({ hours: { from: 14, to: 17 } }), 'en')).toBe('Starts at 14:00 Libya time');
        expect(offerStateText('tier', { target_tier: 'SILVER_ONLY' }, 'en')).toBe('Opens at Silver level');
    });

    it('lists ready offers first and keeps the rest in order', () => {
        const a = promo({ hours: { from: 14, to: 17 } }, { program_id: 'a' });
        const b = promo({}, { program_id: 'b', tier_ok: false });
        const c = promo({}, { program_id: 'c' });
        expect(sortOffers([a, b, c], 12).map((o) => o.program_id)).toEqual(['c', 'a', 'b']);
    });
});

describe('rewardsHub level', () => {
    it('reads Tier rules with defaults for anything missing', () => {
        const s = tierSettingsFromConfig([
            { key: 'vip_thresholds', value: { bronze: 20, silver: 1200, gold: 5000, vip: 30000 } },
            { key: 'pool_coupons_per_week_by_tier', value: '{"Silver": 3}' },
            { key: 'gader_weekly_earn_cap', value: 250 },
            { key: 'pool_early_access', value: { hours: 12, min_tier: 'VIP' } },
        ]);
        const rows = tierRows(s);
        expect(rows.map((r) => r.tier)).toEqual(['Bronze', 'Silver', 'Gold', 'VIP']);
        expect(rows[1]).toEqual({ tier: 'Silver', gader: 1200, poolPerWeek: 3, earlyAccess: false, weeklyCap: 400 });
        expect(rows[0].weeklyCap).toBe(250);
        expect(rows[2].earlyAccess).toBe(false);
        expect(rows[3].earlyAccess).toBe(true);
        expect(tierRows(DEFAULT_TIER_SETTINGS)[2].earlyAccess).toBe(true);
    });

    it('normalizes tier names', () => {
        expect(normalizeTierName('Silver Tier')).toBe('Silver');
        expect(normalizeTierName('vip')).toBe('VIP');
        expect(normalizeTierName(undefined)).toBe('Guest');
    });

    it('fills a Migdar bar toward a target', () => {
        expect(gaderBar(600, 1000)).toEqual({ value: 600, target: 1000, pct: 60, left: 400, done: false });
        expect(gaderBar(1200, 1000).done).toBe(true);
        expect(gaderBar(1200, 1000).pct).toBe(100);
    });
});
