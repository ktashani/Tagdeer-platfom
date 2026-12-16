import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { createQueryMock } from '@/test-utils/supabaseQueryMock';

const mockRpc = vi.fn();
let queryMock;

vi.mock('@/lib/supabaseClient', () => ({
    supabase: {
        rpc: (...args) => mockRpc(...args),
        from: (...args) => queryMock.from(...args),
    },
}));

vi.mock('@/context/TagdeerContext', () => ({
    useTagdeer: () => ({ user: { id: 'owner-1', role: 'merchant' } }),
}));

vi.mock('html5-qrcode', () => ({
    Html5QrcodeScanner: vi.fn().mockImplementation(() => ({
        render: vi.fn(),
        clear: vi.fn().mockResolvedValue(undefined),
    })),
    Html5QrcodeSupportedFormats: { QR_CODE: 0 },
}));

vi.mock('sonner', () => ({
    toast: { success: vi.fn(), error: vi.fn(), message: vi.fn() },
}));

import ScannerModal from './ScannerModal';
import { libyaHour } from '@/lib/loyaltyMechanics';

const customer = {
    id: 'cust-1', full_name: 'Salma', avatar_url: null, gader_points: 1200, vip_tier: 'Silver', phone_verified: true,
};

function openManual() {
    render(<ScannerModal isOpen onClose={() => {}} businessId="biz-1" />);
    fireEvent.click(screen.getByText('Enter Code'));
}

describe('ScannerModal', () => {
    beforeEach(() => {
        mockRpc.mockReset();
        queryMock = createQueryMock({
            merchant_coupons: [{ id: 'camp-walk', offer_type: 'percentage', discount_value: 10, remaining_quantity: 4, distribution_rule: 'VIP_SCAN' }],
        });
    });

    it('mounts without crashing', () => {
        render(<ScannerModal isOpen onClose={() => {}} businessId="biz-1" />);
        expect(screen.getByText('Scan Gader Pass')).toBeInTheDocument();
    });

    it('scans a pass short code through scan_gader_pass and shows the customer card', async () => {
        mockRpc.mockResolvedValue({ data: { success: true, points_awarded: 15, customer }, error: null });
        openManual();

        fireEvent.change(screen.getByLabelText('Pass or coupon code'), { target: { value: 'k7m2qx' } });
        fireEvent.click(screen.getByText('Verify Code'));

        await waitFor(() => expect(screen.getByTestId('scanned-customer')).toBeInTheDocument());
        expect(mockRpc).toHaveBeenCalledWith('scan_gader_pass', { p_pass: 'K7M2QX', p_business_id: 'biz-1' });
        expect(screen.getByText('Salma')).toBeInTheDocument();
        expect(screen.getByText('+15 Gader awarded')).toBeInTheDocument();
        // award_scan_points is no longer called from the client
        expect(mockRpc).not.toHaveBeenCalledWith('award_scan_points', expect.anything());
    });

    it('explains when the visit is recorded without Gader', async () => {
        mockRpc.mockResolvedValue({ data: { success: true, points_awarded: 0, points_skipped_reason: 'same_business_7_days', customer }, error: null });
        openManual();
        fireEvent.change(screen.getByLabelText('Pass or coupon code'), { target: { value: 'K7M2QX' } });
        fireEvent.click(screen.getByText('Verify Code'));
        await waitFor(() => expect(screen.getByText(/last 7 days/)).toBeInTheDocument());
    });

    it('offers only walk-in campaigns and grants through grant_direct_coupon', async () => {
        mockRpc.mockImplementation((fn) => {
            if (fn === 'scan_gader_pass') return Promise.resolve({ data: { success: true, points_awarded: 5, customer }, error: null });
            if (fn === 'grant_direct_coupon') return Promise.resolve({ data: { success: true, user_name: 'Salma' }, error: null });
            return Promise.resolve({ data: null, error: null });
        });
        openManual();
        fireEvent.change(screen.getByLabelText('Pass or coupon code'), { target: { value: 'K7M2QX' } });
        fireEvent.click(screen.getByText('Verify Code'));

        await waitFor(() => screen.getByText('Give walk-in offer'));
        fireEvent.click(screen.getByText('Give walk-in offer'));
        await waitFor(() => screen.getByText('10% Off'));

        expect(queryMock.calls('merchant_coupons')).toContainEqual(['eq', 'distribution_rule', 'VIP_SCAN']);

        fireEvent.click(screen.getByText('10% Off'));
        await waitFor(() => expect(mockRpc).toHaveBeenCalledWith('grant_direct_coupon', {
            p_campaign_id: 'camp-walk', p_target_user_id: 'cust-1', p_merchant_id: 'owner-1',
        }));
    });

    it('disables the walk-in coupon for unverified customers', async () => {
        mockRpc.mockResolvedValue({ data: { success: true, points_awarded: 5, customer: { ...customer, phone_verified: false } }, error: null });
        openManual();
        fireEvent.change(screen.getByLabelText('Pass or coupon code'), { target: { value: 'K7M2QX' } });
        fireEvent.click(screen.getByText('Verify Code'));
        await waitFor(() => expect(screen.getByText('Give walk-in offer').closest('button')).toBeDisabled());
    });

    it('redeems TAG- coupon serials', async () => {
        mockRpc.mockResolvedValue({ data: { success: true, coupon_details: { title: 'Coffee' } }, error: null });
        openManual();
        fireEvent.change(screen.getByLabelText('Pass or coupon code'), { target: { value: 'TAG-CAF-123456' } });
        fireEvent.click(screen.getByText('Verify Code'));
        await waitFor(() => expect(screen.getByText('Coupon redeemed.')).toBeInTheDocument());
        expect(mockRpc).toHaveBeenCalledWith('redeem_coupon', { p_serial_code: 'TAG-CAF-123456', p_merchant_id: 'biz-1' });
        expect(screen.queryByText('Give walk-in offer')).not.toBeInTheDocument();
    });

    it('shows stamp card progress from the scan as Migdar bars', async () => {
        mockRpc.mockResolvedValue({ data: { success: true, points_awarded: 5, customer, stamps: [
            { card_id: 'card-1', title: 'Coffee card', stamps_count: 3, stamps_required: 8, status: 'active', stamped_this_visit: true },
        ] }, error: null });
        openManual();
        fireEvent.change(screen.getByLabelText('Pass or coupon code'), { target: { value: 'K7M2QX' } });
        fireEvent.click(screen.getByText('Verify Code'));

        await waitFor(() => expect(screen.getByTestId('scan-stamps')).toHaveTextContent('3 / 8'));
        expect(screen.getByRole('progressbar', { name: /Coffee card/ })).toHaveAttribute('aria-valuenow', '3');
        expect(screen.getByText('+1 stamp for this visit.')).toBeInTheDocument();
    });

    it('applies a Buy X get Y counter offer only after the basket is confirmed, and hides stamp cards', async () => {
        queryMock = createQueryMock({
            merchant_coupons: [
                { id: 'bxgy', title: 'Coffee deal', mechanic: 'buy_x_get_y', rules: { buy_quantity: 2, buy_item: 'coffee', get_quantity: 1 }, offer_type: 'free_item', item_name: 'Coffee', remaining_quantity: 9, distribution_rule: 'VIP_SCAN' },
                { id: 'stamps', title: 'Coffee card', mechanic: 'stamp_card', rules: { stamps_required: 8, card_validity_days: 60 }, offer_type: 'free_item', item_name: 'Coffee', remaining_quantity: 9, distribution_rule: 'VIP_SCAN' },
            ],
        });
        mockRpc.mockImplementation((fn) => {
            if (fn === 'scan_gader_pass') return Promise.resolve({ data: { success: true, points_awarded: 5, customer }, error: null });
            if (fn === 'apply_walk_in_offer') return Promise.resolve({ data: { success: true, mechanic: 'buy_x_get_y' }, error: null });
            return Promise.resolve({ data: null, error: null });
        });
        openManual();
        fireEvent.change(screen.getByLabelText('Pass or coupon code'), { target: { value: 'K7M2QX' } });
        fireEvent.click(screen.getByText('Verify Code'));
        fireEvent.click(await screen.findByText('Give walk-in offer'));

        fireEvent.click(await screen.findByTestId('walk-in-bxgy'));
        expect(screen.queryByTestId('walk-in-stamps')).not.toBeInTheDocument();
        expect(screen.getByTestId('basket-check')).toHaveTextContent('buys 2 × coffee');
        expect(mockRpc).not.toHaveBeenCalledWith('apply_walk_in_offer', expect.anything());

        fireEvent.click(screen.getByText('Basket confirmed, apply'));
        await waitFor(() => expect(mockRpc).toHaveBeenCalledWith('apply_walk_in_offer', {
            p_program_id: 'bxgy', p_customer_id: 'cust-1', p_basket_confirmed: true,
        }));
    });

    it('shows a quiet-hours offer outside its hours but does not let staff apply it', async () => {
        const h = libyaHour();
        queryMock = createQueryMock({
            merchant_coupons: [
                { id: 'quiet', title: 'Afternoon 10%', mechanic: 'promotion', rules: { per_person_limit: 1, hours: { from: (h + 1) % 24, to: (h + 2) % 24 } }, offer_type: 'percentage', discount_value: 10, remaining_quantity: 9, distribution_rule: 'VIP_SCAN' },
                { id: 'welcome', title: 'Welcome 20%', mechanic: 'promotion', rules: { per_person_limit: 1, first_visit_only: true }, offer_type: 'percentage', discount_value: 20, remaining_quantity: 9, distribution_rule: 'VIP_SCAN' },
            ],
        });
        mockRpc.mockImplementation((fn) => {
            if (fn === 'scan_gader_pass') return Promise.resolve({ data: { success: true, points_awarded: 5, customer }, error: null });
            return Promise.resolve({ data: { success: true }, error: null });
        });
        openManual();
        fireEvent.change(screen.getByLabelText('Pass or coupon code'), { target: { value: 'K7M2QX' } });
        fireEvent.click(screen.getByText('Verify Code'));
        fireEvent.click(await screen.findByText('Give walk-in offer'));

        expect(await screen.findByTestId('walk-in-quiet')).toBeDisabled();
        expect(screen.getByTestId('walk-in-closed-quiet')).toHaveTextContent('Libya time');
        expect(screen.getByTestId('walk-in-welcome')).toBeEnabled();
        expect(screen.getByTestId('walk-in-welcome')).toHaveTextContent('First visit only');
        fireEvent.click(screen.getByTestId('walk-in-quiet'));
        expect(mockRpc).not.toHaveBeenCalledWith('apply_walk_in_offer', expect.anything());
    });

    it('asks for basket confirmation before redeeming a Buy X get Y coupon', async () => {
        mockRpc
            .mockResolvedValueOnce({ data: { success: false, error_code: 'basket_confirmation_required', error: 'Confirm the basket first: the customer buys 2 × coffee.' }, error: null })
            .mockResolvedValueOnce({ data: { success: true, coupon_details: { title: 'Coffee deal' } }, error: null });
        openManual();
        fireEvent.change(screen.getByLabelText('Pass or coupon code'), { target: { value: 'TAG-CAF-123456' } });
        fireEvent.click(screen.getByText('Verify Code'));

        await waitFor(() => expect(screen.getByTestId('basket-check')).toHaveTextContent('buys 2 × coffee'));
        fireEvent.click(screen.getByText('Basket confirmed, redeem'));
        await waitFor(() => expect(screen.getByText('Coupon redeemed.')).toBeInTheDocument());
        expect(mockRpc).toHaveBeenLastCalledWith('redeem_coupon', { p_serial_code: 'TAG-CAF-123456', p_merchant_id: 'biz-1', p_basket_confirmed: true });
    });

    it('refuses the old unsigned pass format', async () => {
        openManual();
        fireEvent.change(screen.getByLabelText('Pass or coupon code'), { target: { value: '1b4e28ba-2fa1-11d2-883f-0016d3cca427' } });
        fireEvent.click(screen.getByText('Verify Code'));
        await waitFor(() => expect(screen.getByText(/old Gader Pass/)).toBeInTheDocument());
        expect(mockRpc).not.toHaveBeenCalled();
    });

    it('shows server errors from the scan', async () => {
        mockRpc.mockResolvedValue({ data: { success: false, error: 'This Gader Pass was already used. Ask the customer to refresh it.' }, error: null });
        openManual();
        fireEvent.change(screen.getByLabelText('Pass or coupon code'), { target: { value: 'K7M2QX' } });
        fireEvent.click(screen.getByText('Verify Code'));
        await waitFor(() => expect(screen.getByText(/already used/)).toBeInTheDocument());
    });
});
