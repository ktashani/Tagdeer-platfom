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

        await waitFor(() => screen.getByText('Give walk-in coupon'));
        fireEvent.click(screen.getByText('Give walk-in coupon'));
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
        await waitFor(() => expect(screen.getByText('Give walk-in coupon').closest('button')).toBeDisabled());
    });

    it('redeems TAG- coupon serials', async () => {
        mockRpc.mockResolvedValue({ data: { success: true, coupon_details: { title: 'Coffee' } }, error: null });
        openManual();
        fireEvent.change(screen.getByLabelText('Pass or coupon code'), { target: { value: 'TAG-CAF-123456' } });
        fireEvent.click(screen.getByText('Verify Code'));
        await waitFor(() => expect(screen.getByText('Coupon redeemed.')).toBeInTheDocument());
        expect(mockRpc).toHaveBeenCalledWith('redeem_coupon', { p_serial_code: 'TAG-CAF-123456', p_merchant_id: 'biz-1' });
        expect(screen.queryByText('Give walk-in coupon')).not.toBeInTheDocument();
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
