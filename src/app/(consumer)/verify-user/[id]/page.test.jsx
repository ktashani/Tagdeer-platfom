import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { createQueryMock } from '@/test-utils/supabaseQueryMock';

const mockRpc = vi.fn();
let queryMock;
let routeId = 'p-tok_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123';
let viewer = { id: 'owner-1', role: 'merchant' };

vi.mock('next/navigation', () => ({
    useParams: () => ({ id: routeId }),
}));

vi.mock('next/link', () => ({
    default: ({ children, href }) => <a href={href}>{children}</a>,
}));

vi.mock('@/lib/supabaseClient', () => ({
    supabase: {
        rpc: (...args) => mockRpc(...args),
        from: (...args) => queryMock.from(...args),
    },
}));

vi.mock('@/context/TagdeerContext', () => ({
    useTagdeer: () => ({ lang: 'en', t: (k) => k, user: viewer, loading: false }),
}));

vi.mock('sonner', () => ({
    toast: { success: vi.fn(), error: vi.fn(), message: vi.fn() },
}));

import VerifyUserPage from './page';

const customer = { id: 'cust-1', member_id: 'M-1001', full_name: 'Salma', avatar_url: null, gader_points: 1200, vip_tier: 'Silver', phone_verified: true };

describe('verify-user page — business-facing Gader Pass preview', () => {
    beforeEach(() => {
        mockRpc.mockReset();
        routeId = 'p-tok_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123';
        viewer = { id: 'owner-1', role: 'merchant' };
        queryMock = createQueryMock({
            businesses: [{ id: 'biz-1', name: 'Cafe' }],
            business_team_members: [],
            merchant_coupons: [{ id: 'camp-walk', offer_type: 'free_item', item_name: 'Free Coffee', remaining_quantity: 3, businesses: { name: 'Cafe' } }],
        });
    });

    it('scans the live pass for the staff business and shows the preview', async () => {
        mockRpc.mockResolvedValue({ data: { success: true, points_awarded: 15, customer }, error: null });
        render(<VerifyUserPage />);

        await waitFor(() => expect(screen.getByText('Salma')).toBeInTheDocument());
        expect(mockRpc).toHaveBeenCalledWith('scan_gader_pass', { p_pass: routeId, p_business_id: 'biz-1' });
        expect(screen.getByTestId('scan-outcome')).toHaveTextContent('+15 Gader');
        expect(screen.getByText('1,200')).toBeInTheDocument();
        expect(screen.getByText('M-1001')).toBeInTheDocument();
    });

    it('Grant Recognition lists walk-in campaigns only and grants the coupon', async () => {
        mockRpc.mockImplementation((fn) => {
            if (fn === 'scan_gader_pass') return Promise.resolve({ data: { success: true, points_awarded: 0, points_skipped_reason: 'same_business_7_days', customer }, error: null });
            if (fn === 'grant_direct_coupon') return Promise.resolve({ data: { success: true, user_name: 'Salma', campaign_name: 'Free Coffee', business_name: 'Cafe', serial: 'TAG-CAF-1' }, error: null });
            return Promise.resolve({ data: null, error: null });
        });
        render(<VerifyUserPage />);

        await waitFor(() => screen.getByText('Grant Recognition'));
        expect(screen.getByText('Grant Recognition').closest('button')).not.toBeDisabled();
        fireEvent.click(screen.getByText('Grant Recognition'));
        await waitFor(() => screen.getByText('Free Coffee'));

        const couponFilters = queryMock.calls('merchant_coupons');
        expect(couponFilters).toContainEqual(['eq', 'distribution_rule', 'VIP_SCAN']);
        expect(couponFilters).toContainEqual(['eq', 'business_id', 'biz-1']);

        fireEvent.click(screen.getByText('Free Coffee'));
        await waitFor(() => expect(screen.getByText('Coupon Sent!')).toBeInTheDocument());
        expect(mockRpc).toHaveBeenCalledWith('grant_direct_coupon', { p_campaign_id: 'camp-walk', p_target_user_id: 'cust-1', p_merchant_id: 'owner-1' });
    });

    it('asks which business when the viewer staffs several', async () => {
        queryMock = createQueryMock({
            businesses: [{ id: 'biz-1', name: 'Cafe' }],
            business_team_members: [{ business_id: 'biz-2', businesses: { id: 'biz-2', name: 'Bakery' } }],
        });
        mockRpc.mockResolvedValue({ data: { success: true, points_awarded: 5, customer }, error: null });
        render(<VerifyUserPage />);

        await waitFor(() => screen.getByText('Which business is this visit for?'));
        expect(mockRpc).not.toHaveBeenCalled();
        fireEvent.click(screen.getByText('Bakery'));
        await waitFor(() => expect(mockRpc).toHaveBeenCalledWith('scan_gader_pass', { p_pass: routeId, p_business_id: 'biz-2' }));
    });

    it('does not open a live pass for someone who is not business staff', async () => {
        viewer = { id: 'someone', role: 'user' };
        queryMock = createQueryMock({ businesses: [], business_team_members: [] });
        render(<VerifyUserPage />);

        await waitFor(() => expect(screen.getByTestId('pass-staff-only')).toBeInTheDocument());
        expect(mockRpc).not.toHaveBeenCalled();
    });

    it('shows the server error for a used or expired pass', async () => {
        mockRpc.mockResolvedValue({ data: { success: false, error: 'This Gader Pass has expired. Ask the customer to refresh it.' }, error: null });
        render(<VerifyUserPage />);
        await waitFor(() => expect(screen.getByTestId('verify-error')).toHaveTextContent('has expired'));
    });

    it('legacy profile links show the public card with granting disabled', async () => {
        routeId = '1b4e28ba-2fa1-11d2-883f-0016d3cca427';
        mockRpc.mockResolvedValue({ data: [{ id: routeId, full_name: 'Salma', gader_points: 50 }], error: null });
        render(<VerifyUserPage />);

        await waitFor(() => screen.getByText('Salma'));
        expect(mockRpc).toHaveBeenCalledWith('get_public_gader_card', { p_lookup: routeId });
        expect(screen.getByText('Grant Recognition').closest('button')).toBeDisabled();
        expect(screen.getByText(/scan the customer's live Gader Pass/)).toBeInTheDocument();
    });

    it('old unsigned t= links are refused', async () => {
        routeId = 't=' + btoa(JSON.stringify({ id: 'cust-1', exp: Date.now() + 60000 }));
        render(<VerifyUserPage />);
        await waitFor(() => expect(screen.getByTestId('verify-error')).toHaveTextContent(/old Gader Pass/));
        expect(mockRpc).not.toHaveBeenCalled();
    });
});
