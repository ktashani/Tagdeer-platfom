import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const mockRpc = vi.fn();
const mockShowToast = vi.fn();

vi.mock('next/navigation', () => ({
    usePathname: () => '/merchant/draws',
}));

// Stable references, like the real providers: a new supabase object on every
// render would re-run loadDraws and unmount the form mid-test.
const mockTagdeer = {
    supabase: { rpc: (...args) => mockRpc(...args) },
    user: { id: 'owner-1', full_name: 'Merchant Owner' },
    showToast: (...args) => mockShowToast(...args),
};
const mockActiveBusiness = { activeBusiness: { id: 'biz-1', name: 'Cafe Tripoli' } };

vi.mock('@/context/TagdeerContext', () => ({
    useTagdeer: () => mockTagdeer,
}));

vi.mock('@/context/providers/ActiveBusinessProvider', () => ({
    useActiveBusiness: () => mockActiveBusiness,
}));

import MerchantDrawsPage from './page';

describe('MerchantDrawsPage (D1+D2)', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('shows upgrade plan gate when merchant plan_limit is 0 (Free tier)', async () => {
        mockRpc.mockResolvedValue({
            data: { plan_limit: 0, active_count: 0, draws: [] },
            error: null,
        });

        render(<MerchantDrawsPage />);

        await waitFor(() => expect(screen.getByTestId('draws-plan-gate')).toBeInTheDocument());
        expect(screen.getByTestId('merchant-draw-quota')).toHaveTextContent('0 / 0');
        expect(screen.queryByTestId('merchant-draw-form')).not.toBeInTheDocument();
    });

    it('lets Pro/Business merchant configure tier-weighted chances and launch a draw', async () => {
        mockRpc.mockImplementation((fn) => {
            if (fn === 'merchant_list_draws') {
                return Promise.resolve({
                    data: { plan_limit: 3, active_count: 0, draws: [] },
                    error: null,
                });
            }
            if (fn === 'create_business_draw') {
                return Promise.resolve({
                    data: { success: true, draw_id: 'draw-new' },
                    error: null,
                });
            }
            return Promise.resolve({ data: null, error: null });
        });

        render(<MerchantDrawsPage />);

        await waitFor(() => expect(screen.getByTestId('merchant-draw-form')).toBeInTheDocument());
        expect(screen.getByTestId('merchant-draw-quota')).toHaveTextContent('0 / 3');

        fireEvent.change(screen.getByPlaceholderText('سحب نهاية الأسبوع لمتابعينا'), {
            target: { value: 'سحب رمضان الموثّق' },
        });
        fireEvent.change(screen.getByPlaceholderText('عشاء فاخر لشخصين أو قسيمة تسوّق بقيمة 200 د.ل'), {
            target: { value: 'قسيمة 300 د.ل' },
        });

        // Switch to merchant-configurable tier weighting
        fireEvent.click(screen.getByRole('button', { name: /Tier-Weighted/i }));
        const vipInput = screen.getByLabelText(/VIP Chances/i);
        fireEvent.change(vipInput, { target: { value: '7' } });

        fireEvent.click(screen.getByRole('button', { name: /Launch Verified Draw/i }));

        await waitFor(() =>
            expect(mockRpc).toHaveBeenCalledWith(
                'create_business_draw',
                expect.objectContaining({
                    p_business_id: 'biz-1',
                    p_title_ar: 'سحب رمضان الموثّق',
                    p_prize_title_ar: 'قسيمة 300 د.ل',
                    p_entry_mode: 'follow_opt_in',
                    p_chance_mode: 'tier_weighted',
                    p_tier_weights: { Bronze: 1, Silver: 2, Gold: 3, VIP: 7 },
                })
            )
        );
    });
});
