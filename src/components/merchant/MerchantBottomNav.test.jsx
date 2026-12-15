import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

let mockPathname = '/merchant/dashboard';
const mockPush = vi.fn();
vi.mock('next/navigation', () => ({
    usePathname: () => mockPathname,
    useRouter: () => ({ push: mockPush }),
}));

const mockShowToast = vi.fn();
const mockLogout = vi.fn();
vi.mock('@/context/TagdeerContext', () => ({
    useTagdeer: () => ({
        user: { id: 'm-1', full_name: 'Demo Merchant' },
        supabase: null,
        logout: mockLogout,
        showToast: mockShowToast,
    }),
}));

let mockActiveBusiness = { id: 'biz-1', name: 'Cafe Tripoli' };
let mockClaimStatuses = { 'biz-1': 'approved' };
vi.mock('@/context/providers/ActiveBusinessProvider', () => ({
    useActiveBusiness: () => ({
        activeBusiness: mockActiveBusiness,
        claimStatuses: mockClaimStatuses,
    }),
}));

import MerchantBottomNav from './MerchantBottomNav';

describe('MerchantBottomNav (W2)', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockPathname = '/merchant/dashboard';
        mockActiveBusiness = { id: 'biz-1', name: 'Cafe Tripoli' };
        mockClaimStatuses = { 'biz-1': 'approved' };
    });

    it('renders the 4 primary merchant tabs + More and opens Merchant Tools sheet', () => {
        render(<MerchantBottomNav />);

        const nav = screen.getByRole('navigation', { name: 'Merchant mobile navigation' });
        expect(nav).toHaveAttribute('data-bottom-tabbar', '');
        expect(screen.getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page');
        expect(screen.getByRole('link', { name: 'Inbox' })).toHaveAttribute('href', '/merchant/inbox');
        expect(screen.getByRole('link', { name: 'Coupons' })).toHaveAttribute('href', '/merchant/coupons');
        expect(screen.getByRole('link', { name: 'Analytics' })).toHaveAttribute('href', '/merchant/analytics');

        fireEvent.click(screen.getByRole('button', { name: 'More' }));

        const sheet = screen.getByRole('dialog', { name: 'Merchant tools and settings' });
        expect(sheet).toBeInTheDocument();
        expect(screen.getByRole('link', { name: /Verify Coupon/i })).toHaveAttribute('href', '/merchant/verify');
        expect(screen.getByRole('link', { name: /Billing & Plan/i })).toHaveAttribute('href', '/merchant/billing');
        expect(screen.getByRole('link', { name: /Settings & Device Alerts/i })).toHaveAttribute('href', '/merchant/settings');
    });

    it('locks business-dependent tabs while business approval is pending', () => {
        mockClaimStatuses = { 'biz-1': 'pending' };
        render(<MerchantBottomNav />);

        expect(screen.getByRole('link', { name: 'Home' })).toBeInTheDocument();
        const lockedCouponsBtn = screen.getByRole('button', { name: 'Coupons' });
        fireEvent.click(lockedCouponsBtn);
        expect(mockShowToast).toHaveBeenCalledWith(expect.stringContaining('under review'));
    });
});
