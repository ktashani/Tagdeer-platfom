import { describe, it, expect } from 'vitest';
import { filterBroadcastRecipients, computeAgeYears } from './adminBroadcastTargeting';

const NOW = new Date('2026-12-15T00:00:00Z');

const PROFILES = [
    {
        id: 'u-tripoli-f-gold',
        role: 'user',
        status: 'Active',
        city: 'Tripoli',
        gender: 'female',
        birth_date: '1998-05-10', // age 28
        gader_points: 6000,
        vip_tier: 'Gold',
        phone_verified: true,
    },
    {
        id: 'u-benghazi-m-bronze',
        role: 'user',
        status: 'Active',
        city: 'Benghazi',
        gender: 'male',
        birth_date: '2004-01-15', // age 22
        gader_points: 80,
        vip_tier: 'Bronze',
        phone_verified: false,
    },
    {
        id: 'm-tripoli-cafe-pro',
        role: 'merchant',
        status: 'Active',
        city: 'Tripoli',
        gender: 'male',
        birth_date: '1988-09-01', // age 38
        gader_points: 150,
        vip_tier: 'Bronze',
        phone_verified: true,
    },
    {
        id: 'u-banned',
        role: 'user',
        status: 'Banned',
        city: 'Tripoli',
        gender: 'male',
        birth_date: '1995-01-01',
        gader_points: 0,
        vip_tier: 'Guest',
        phone_verified: true,
    },
];

const PUSH_SUBS = [
    { profile_id: 'u-tripoli-f-gold', app: 'public' },
    { profile_id: 'u-tripoli-f-gold', app: 'public' }, // 2 phones
    { profile_id: 'm-tripoli-cafe-pro', app: 'merchant' },
    { profile_id: 'u-banned', app: 'public' },
];

const BUSINESSES = [
    { claimed_by: 'm-tripoli-cafe-pro', category: 'Cafes', region: 'Tripoli' },
];

const PLANS = [
    { profile_id: 'm-tripoli-cafe-pro', tier: 'Pro', status: 'Active' },
];

describe('adminBroadcastTargeting', () => {
    it('computes age accurately', () => {
        expect(computeAgeYears('1998-05-10', NOW)).toBe(28);
        expect(computeAgeYears('1998-12-20', NOW)).toBe(27);
        expect(computeAgeYears(null, NOW)).toBeNull();
    });

    it('defaults to active push-subscribed users and excludes Banned accounts', () => {
        const res = filterBroadcastRecipients({
            profiles: PROFILES,
            pushSubscriptions: PUSH_SUBS,
            businesses: BUSINESSES,
            subscriptions: PLANS,
            filters: {},
            now: NOW,
        });

        expect(res.matchedProfileIds).toEqual(['u-tripoli-f-gold', 'm-tripoli-cafe-pro']);
        expect(res.matchedUsersCount).toBe(2);
        expect(res.pushReachableUsersCount).toBe(2);
        expect(res.publicDevicesCount).toBe(2);
        expect(res.merchantDevicesCount).toBe(1);
    });

    it('filters by demographics (city, gender, age range, tier, verified)', () => {
        const res = filterBroadcastRecipients({
            profiles: PROFILES,
            pushSubscriptions: PUSH_SUBS,
            businesses: BUSINESSES,
            subscriptions: PLANS,
            filters: {
                audience: 'consumers',
                cities: ['Tripoli'],
                gender: 'female',
                minAge: 25,
                maxAge: 35,
                tiers: ['Gold', 'VIP'],
                phoneVerified: 'verified',
            },
            now: NOW,
        });

        expect(res.matchedProfileIds).toEqual(['u-tripoli-f-gold']);
        expect(res.pushDevicesCount).toBe(2);
    });

    it('filters merchants by business category, region, and subscription plan', () => {
        const res = filterBroadcastRecipients({
            profiles: PROFILES,
            pushSubscriptions: PUSH_SUBS,
            businesses: BUSINESSES,
            subscriptions: PLANS,
            filters: {
                audience: 'merchants',
                app: 'merchant',
                merchantCategories: ['Cafes'],
                merchantRegions: ['Tripoli'],
                merchantPlan: 'Pro',
            },
            now: NOW,
        });

        expect(res.matchedProfileIds).toEqual(['m-tripoli-cafe-pro']);
        expect(res.merchantDevicesCount).toBe(1);
    });

    it('respects push_preferences muted system_announcement or enabled=false', () => {
        const res = filterBroadcastRecipients({
            profiles: PROFILES,
            pushSubscriptions: PUSH_SUBS,
            pushPreferences: [
                { profile_id: 'u-tripoli-f-gold', enabled: true, muted_types: ['system_announcement'] },
            ],
            filters: { pushOnly: true },
            now: NOW,
        });

        expect(res.matchedProfileIds).toEqual(['m-tripoli-cafe-pro']);
    });

    it('can include in-app-only users when pushOnly is false', () => {
        const res = filterBroadcastRecipients({
            profiles: PROFILES,
            pushSubscriptions: PUSH_SUBS,
            filters: { audience: 'consumers', pushOnly: false, cities: ['Benghazi'] },
            now: NOW,
        });

        expect(res.matchedProfileIds).toEqual(['u-benghazi-m-bronze']);
        expect(res.pushReachableUsersCount).toBe(0);
    });

    it('supports targeting a single profile ID for test sends', () => {
        const res = filterBroadcastRecipients({
            profiles: PROFILES,
            pushSubscriptions: PUSH_SUBS,
            filters: { specificProfileId: 'u-tripoli-f-gold', audience: 'merchants' },
            now: NOW,
        });

        expect(res.matchedProfileIds).toEqual(['u-tripoli-f-gold']);
        expect(res.publicDevicesCount).toBe(2);
    });
});
