import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockRpc = vi.fn();
const mockLogin = vi.fn();
const mockToast = vi.fn();
const mockSupabase = { rpc: (...args) => mockRpc(...args) };
let mockUser = { id: 'u1' };

vi.mock('@/context/TagdeerContext', () => ({
    useTagdeer: () => ({
        supabase: mockSupabase,
        user: mockUser,
        setShowLoginModal: mockLogin,
        showToast: mockToast,
    }),
}));

import PromotionOffers from './PromotionOffers';

const promo = {
    program_id: 'p1', title: 'Summer', offer_type: 'percentage', discount_value: 20,
    ends_at: '2027-01-31T21:00:00Z', uses: 23, uses_left: 77, code: 'SUMMER20', code_hidden: false, hours: null,
};

describe('PromotionOffers', () => {
    beforeEach(() => {
        mockRpc.mockReset();
        mockLogin.mockReset();
        mockToast.mockReset();
        mockUser = { id: 'u1' };
    });

    it('shows nothing when the business has no promotion', async () => {
        mockRpc.mockResolvedValue({ data: [], error: null });
        const { container } = render(<PromotionOffers businessId="b1" isRTL={false} />);
        await waitFor(() => expect(mockRpc).toHaveBeenCalledWith('get_business_promotions', { p_business_id: 'b1' }));
        expect(container.textContent).toBe('');
    });

    it('shows the offer, its use and the code to a member', async () => {
        mockRpc.mockResolvedValue({ data: [promo], error: null });
        render(<PromotionOffers businessId="b1" isRTL={false} />);
        expect(await screen.findByText('20% off')).toBeTruthy();
        expect(screen.getByText('Used 23 times · 77 left')).toBeTruthy();
        expect(screen.getByTestId('promotion-code-p1').textContent).toBe('SUMMER20');
    });

    it('asks a visitor to sign up to see the code', async () => {
        mockUser = null;
        mockRpc.mockResolvedValue({ data: [{ ...promo, code: null, code_hidden: true }], error: null });
        render(<PromotionOffers businessId="b1" isRTL={false} />);
        fireEvent.click(await screen.findByTestId('promotion-signup-p1'));
        expect(mockLogin).toHaveBeenCalledWith(true);
        expect(screen.queryByText('SUMMER20')).toBeNull();
    });

    it('writes Arabic', async () => {
        mockRpc.mockResolvedValue({ data: [promo], error: null });
        render(<PromotionOffers businessId="b1" isRTL />);
        expect(await screen.findByText('خصم 20%')).toBeTruthy();
        expect(screen.getByText('العروض الجارية')).toBeTruthy();
    });
});
