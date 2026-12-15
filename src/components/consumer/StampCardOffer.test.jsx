import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockRpc = vi.fn();
const mockLogin = vi.fn();
const mockToast = vi.fn();
// One stable client, like the real context, so effects keyed on it don't refetch every render.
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

import StampCardOffer from './StampCardOffer';

const program = {
    program_id: 'p1', title: 'Juice card', offer_type: 'free_item', item_name: 'Free juice',
    stamps_required: 6, starter_stamps: 1, card_validity_days: 60, my_state: null, my_stamps: null,
};

function rpcWith(programs, collectResult = { success: true, state: 'saved' }) {
    mockRpc.mockImplementation((fn) => Promise.resolve(fn === 'get_business_stamp_programs'
        ? { data: programs, error: null }
        : { data: collectResult, error: null }));
}

describe('StampCardOffer', () => {
    beforeEach(() => {
        mockRpc.mockReset();
        mockLogin.mockReset();
        mockToast.mockReset();
        mockUser = { id: 'u1' };
    });

    it('shows nothing when the business offers no stamp card', async () => {
        rpcWith([]);
        render(<StampCardOffer businessId="b1" isRTL={false} />);
        await waitFor(() => expect(mockRpc).toHaveBeenCalledWith('get_business_stamp_programs', { p_business_id: 'b1' }));
        expect(screen.queryByTestId('stamp-card-offer')).not.toBeInTheDocument();
    });

    it('lets a member save the card before visiting', async () => {
        rpcWith([program]);
        render(<StampCardOffer businessId="b1" isRTL={false} />);
        expect(await screen.findByText('Stamp card: Free juice')).toBeInTheDocument();
        expect(screen.getByTestId('stamp-card-offer')).toHaveTextContent('Starts with 1 free stamp, so 5 visits to go.');

        fireEvent.click(screen.getByTestId('stamp-offer-collect-p1'));
        await waitFor(() => expect(screen.getByTestId('stamp-offer-saved-p1')).toHaveTextContent('In My coupons'));
        expect(mockRpc).toHaveBeenCalledWith('collect_stamp_card', { p_program_id: 'p1' });
        expect(screen.getByText('Open My coupons')).toHaveAttribute('href', '/wallet');
    });

    it('asks visitors to sign in first', async () => {
        mockUser = null;
        rpcWith([program]);
        render(<StampCardOffer businessId="b1" isRTL={false} />);
        fireEvent.click(await screen.findByTestId('stamp-offer-collect-p1'));
        expect(mockLogin).toHaveBeenCalledWith(true);
        expect(mockRpc).not.toHaveBeenCalledWith('collect_stamp_card', expect.anything());
    });

    it('shows the stamps of a card already in use and speaks Arabic', async () => {
        rpcWith([{ ...program, my_state: 'active', my_stamps: 3 }]);
        render(<StampCardOffer businessId="b1" isRTL />);
        expect(await screen.findByTestId('stamp-offer-active-p1')).toHaveTextContent('لديك 3 من 6');
        expect(screen.getByText('بطاقة أختام: Free juice')).toBeInTheDocument();
    });

    it('shows the server message when saving fails', async () => {
        rpcWith([program], { success: false, error: 'This stamp card is not available right now.' });
        render(<StampCardOffer businessId="b1" isRTL={false} />);
        fireEvent.click(await screen.findByTestId('stamp-offer-collect-p1'));
        await waitFor(() => expect(mockToast).toHaveBeenCalledWith('This stamp card is not available right now.'));
    });
});
