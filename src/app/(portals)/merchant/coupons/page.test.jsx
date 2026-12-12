import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { createQueryMock } from '@/test-utils/supabaseQueryMock';

let queryMock;
const showToast = vi.fn();

const campaignRow = (over) => ({
    id: 'c1', business_id: 'biz-1', title: 'Coffee', target_tier: 'ALL', offer_type: 'free_item', discount_value: null,
    item_name: 'Coffee', distribution_rule: 'VIP_SCAN', initial_quantity: 10, claimed_count: 0, status: 'active',
    validity_days: 14, expiry_date: '2027-01-31T00:00:00Z', created_at: '2026-12-01T00:00:00Z', ...over,
});

// Stable references: the page refetches whenever user/supabase/business change identity.
const stableCtx = {
    user: { id: 'owner-1' },
    businesses: [],
    supabase: { from: (...a) => queryMock.from(...a), rpc: vi.fn() },
    showToast,
    lang: 'en',
};
const stableBusiness = {
    activeBusiness: { id: 'biz-1', name: 'Cafe' },
    myBusinesses: [{ id: 'biz-1', name: 'Cafe' }],
    selectedBusinessId: 'biz-1',
    setSelectedBusinessId: vi.fn(),
};

vi.mock('@/context/TagdeerContext', () => ({
    useTagdeer: () => stableCtx,
}));

vi.mock('@/context/providers/ActiveBusinessProvider', () => ({
    useActiveBusiness: () => stableBusiness,
}));

vi.mock('@/components/merchant/LoyaltyCouponsPlaybook', () => ({
    default: ({ poolCount, walkInCount }) => <div data-testid="playbook">{`pool:${poolCount} walk:${walkInCount}`}</div>,
}));

import CouponCommandCenter from './page';

describe('Coupon command center', () => {
    beforeEach(() => {
        showToast.mockReset();
    });

    it('mounts, counts active campaigns per channel and shows coupon validity', async () => {
        const rows = [
            campaignRow({ id: 'c1', distribution_rule: 'VIP_SCAN' }),
            campaignRow({ id: 'c2', distribution_rule: 'PUBLIC_POOL', title: 'Pool' }),
            campaignRow({ id: 'c3', distribution_rule: 'RESOLUTION_ONLY', title: 'Sorry' }),
        ];
        queryMock = createQueryMock({ merchant_coupons: rows, subscriptions: { tier: 'Pro' } });
        render(<CouponCommandCenter />);

        await waitFor(() => expect(screen.getByTestId('playbook')).toHaveTextContent('pool:1 walk:1'));
        expect(screen.getAllByText(/Coupons valid 14 days/).length).toBeGreaterThan(0);
    });

    it('archives (not deletes) a campaign that already issued coupons', async () => {
        queryMock = createQueryMock({ merchant_coupons: [campaignRow({ claimed_count: 3 })], subscriptions: null });
        render(<CouponCommandCenter />);

        await waitFor(() => screen.getByText('Archive'));
        expect(screen.queryByText('Del')).not.toBeInTheDocument();
        fireEvent.click(screen.getByText('Archive'));

        await waitFor(() => expect(queryMock.calls('merchant_coupons')).toContainEqual(['update', { status: 'archived' }]));
        expect(queryMock.calls('merchant_coupons').some(c => c[0] === 'delete')).toBe(false);
    });

    it('still allows deleting a campaign that never issued a coupon', async () => {
        queryMock = createQueryMock({ merchant_coupons: [campaignRow({ claimed_count: 0 })], subscriptions: null });
        render(<CouponCommandCenter />);

        await waitFor(() => screen.getByText('Del'));
        fireEvent.click(screen.getByText('Del'));
        await waitFor(() => expect(queryMock.calls('merchant_coupons').some(c => c[0] === 'delete')).toBe(true));
    });
});
