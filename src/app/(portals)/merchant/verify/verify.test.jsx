import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import MerchantVerifyPage from './page';

const mockRpc = vi.fn();
const mockGetUser = vi.fn();

vi.mock('@/lib/supabaseClient', () => ({
    supabase: {
        auth: { getUser: () => mockGetUser() },
        rpc: (...args) => mockRpc(...args),
    },
}));

describe('MerchantVerifyPage — serial lookup & redemption', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockGetUser.mockResolvedValue({ data: { user: { id: 'merchant-1' } } });
        mockRpc.mockImplementation((fnName) => {
            if (fnName === 'get_recent_merchant_redemptions') {
                return Promise.resolve({ data: [], error: null });
            }
            if (fnName === 'lookup_coupon_for_redemption') {
                return Promise.resolve({
                    data: {
                        success: true,
                        coupon: {
                            id: 'uc-1',
                            serial_code: 'TAG-CAF-123456',
                            status: 'ACTIVE',
                            offer_type: 'percentage',
                            discount_value: 25,
                            business_id: 'biz-1',
                            business_name: 'Cafe Tagdeer',
                            holder_name: 'Safwan',
                            holder_tier: 'Bronze',
                            created_at: '2026-12-10T08:00:00Z',
                            valid_until: '2027-01-09T08:00:00Z',
                        },
                    },
                    error: null,
                });
            }
            if (fnName === 'redeem_coupon') {
                return Promise.resolve({
                    data: {
                        success: true,
                        business_name: 'Cafe Tagdeer',
                        points_awarded: 15,
                        hot_coupon: true,
                        verified_at: '2026-12-10T09:00:00Z',
                    },
                    error: null,
                });
            }
            return Promise.resolve({ data: null, error: null });
        });
    });

    it('looks up coupon by serial code and redeems via redeem_coupon RPC', async () => {
        render(<MerchantVerifyPage />);

        const input = screen.getByPlaceholderText('TAG-XXX-YYYYYY');
        fireEvent.change(input, { target: { value: 'TAG-CAF-123456' } });
        fireEvent.click(screen.getByRole('button', { name: /بحث/ }));

        await waitFor(() => {
            expect(mockRpc).toHaveBeenCalledWith('lookup_coupon_for_redemption', { p_lookup: 'TAG-CAF-123456' });
            expect(screen.getByText('25%')).toBeInTheDocument();
        });

        fireEvent.click(screen.getByRole('button', { name: /تأكيد التحقق واستخدام الكوبون/ }));

        await waitFor(() => {
            expect(mockRpc).toHaveBeenCalledWith('redeem_coupon', {
                p_serial_code: 'TAG-CAF-123456',
                p_merchant_id: 'biz-1',
            });
            expect(screen.getByText(/تم استخدام الكوبون بنجاح/)).toBeInTheDocument();
        });
    });

    it('asks the cashier to confirm the basket for a Buy X get Y coupon, then redeems', async () => {
        const base = mockRpc.getMockImplementation();
        let redeemCalls = 0;
        mockRpc.mockImplementation((fnName, args) => {
            if (fnName === 'redeem_coupon') {
                redeemCalls += 1;
                if (redeemCalls === 1) {
                    return Promise.resolve({ data: { success: false, error_code: 'basket_confirmation_required', error: 'Confirm the basket first: the customer buys 2 × coffee.' }, error: null });
                }
            }
            return base(fnName, args);
        });
        render(<MerchantVerifyPage />);

        fireEvent.change(screen.getByPlaceholderText('TAG-XXX-YYYYYY'), { target: { value: 'TAG-CAF-123456' } });
        fireEvent.click(screen.getByRole('button', { name: /بحث/ }));
        fireEvent.click(await screen.findByRole('button', { name: /تأكيد التحقق واستخدام الكوبون/ }));

        await waitFor(() => expect(screen.getByTestId('basket-check')).toHaveTextContent('buys 2 × coffee'));
        fireEvent.click(screen.getByRole('button', { name: /تم التأكد من السلة/ }));

        await waitFor(() => expect(mockRpc).toHaveBeenCalledWith('redeem_coupon', {
            p_serial_code: 'TAG-CAF-123456',
            p_merchant_id: 'biz-1',
            p_basket_confirmed: true,
        }));
        await waitFor(() => expect(screen.getByText(/تم استخدام الكوبون بنجاح/)).toBeInTheDocument());
    });
});
