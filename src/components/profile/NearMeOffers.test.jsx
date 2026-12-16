import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockRpc = vi.fn();
let mockUser = { id: 'u1', city: 'Tripoli' };
let mockLang = 'en';

vi.mock('@/context/TagdeerContext', () => ({
    useTagdeer: () => ({ supabase: { rpc: mockRpc }, user: mockUser, lang: mockLang }),
}));

// Noon in Libya, so quiet-hours offers are judged the same on any machine.
vi.mock('@/lib/rewardsHub', async (importOriginal) => ({
    ...(await importOriginal()),
    libyaHourNow: () => 12,
}));

import NearMeOffers from './NearMeOffers';

const offers = [
    {
        program_id: 'later', business_name: 'Cafe Sea', slug: 'cafe-sea', mechanic: 'promotion', offer_type: 'percentage',
        discount_value: 20, rules: { hours: { from: 14, to: 17 } }, visited_before: false, tier_ok: true,
    },
    {
        program_id: 'welcome', business_name: 'Cafe Sea', slug: 'cafe-sea', mechanic: 'promotion', offer_type: 'free_item',
        item_name: 'dessert', rules: { first_visit_only: true }, visited_before: false, tier_ok: true,
    },
    {
        program_id: 'perk', business_name: 'Gym One', slug: null, mechanic: 'tier_perk', offer_type: 'percentage',
        discount_value: 10, target_tier: 'SILVER_ONLY', rules: {}, visited_before: false, tier_ok: false,
    },
];

describe('NearMeOffers', () => {
    beforeEach(() => {
        mockRpc.mockReset();
        mockRpc.mockResolvedValue({ data: offers, error: null });
        mockUser = { id: 'u1', city: 'Tripoli' };
        mockLang = 'en';
    });

    it("asks for offers in the member's city and lists ready ones first", async () => {
        render(<NearMeOffers />);
        await waitFor(() => expect(mockRpc).toHaveBeenCalledWith('get_offers_near_me', { p_region: 'Tripoli' }));
        const items = await screen.findAllByTestId(/^near-offer-/);
        expect(items.map((el) => el.dataset.testid)).toEqual(['near-offer-welcome', 'near-offer-later', 'near-offer-perk']);
        expect(screen.getByText('Free dessert')).toBeInTheDocument();
        expect(screen.getByText('First visit offer')).toBeInTheDocument();
        expect(screen.getByTestId('near-state-later')).toHaveTextContent('Starts at 14:00 Libya time');
        expect(screen.getByTestId('near-state-perk')).toHaveTextContent('Opens at Silver level');
        expect(screen.getByTestId('near-city-Tripoli')).toHaveAttribute('aria-pressed', 'true');
    });

    it('links an offer to its business page when the page is published', async () => {
        render(<NearMeOffers />);
        const welcome = await screen.findByTestId('near-offer-welcome');
        expect(welcome.querySelector('a')).toHaveAttribute('href', '/b/cafe-sea');
        expect(screen.getByTestId('near-offer-perk').querySelector('a')).toBeNull();
    });

    it('switches to every city', async () => {
        render(<NearMeOffers />);
        await screen.findAllByTestId(/^near-offer-/);
        fireEvent.click(screen.getByTestId('near-city-all'));
        await waitFor(() => expect(mockRpc).toHaveBeenLastCalledWith('get_offers_near_me', { p_region: null }));
    });

    it('starts on every city when the member has no city', async () => {
        mockUser = { id: 'u1' };
        render(<NearMeOffers />);
        await waitFor(() => expect(mockRpc).toHaveBeenCalledWith('get_offers_near_me', { p_region: null }));
    });

    it('says so when there is nothing nearby, in Arabic', async () => {
        mockLang = 'ar';
        mockRpc.mockResolvedValue({ data: [], error: null });
        render(<NearMeOffers />);
        expect(await screen.findByTestId('near-empty')).toHaveTextContent('لا توجد عروض عند الكاونتر هنا بعد.');
    });

    it('says when offers could not load', async () => {
        mockRpc.mockResolvedValue({ data: null, error: { message: 'boom' } });
        render(<NearMeOffers />);
        expect(await screen.findByTestId('near-empty')).toHaveTextContent("Offers couldn't load right now.");
    });
});
