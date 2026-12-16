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

vi.mock('@/hooks/usePlatformConfig', () => ({
    usePlatformConfig: () => ({ minGaderForRewards: 500 }),
}));

vi.mock('@/context/providers/ActiveBusinessProvider', () => ({
    useActiveBusiness: () => stableBusiness,
}));

vi.mock('next/navigation', () => ({
    usePathname: () => '/merchant/coupons',
}));

vi.mock('@/components/merchant/LoyaltyCouponsPlaybook', () => ({
    default: ({ poolCount, walkInCount }) => <div data-testid="playbook">{`pool:${poolCount} walk:${walkInCount}`}</div>,
}));

import CouponCommandCenter from './page';

// merchant_coupons honours `.in('distribution_rule', [...])`, like the database does.
const byChannel = (rows) => (calls) => {
    const filter = calls.find(c => c[0] === 'in' && c[1] === 'distribution_rule');
    return filter ? rows.filter(r => filter[2].includes(r.distribution_rule)) : rows;
};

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
        queryMock = createQueryMock({ merchant_coupons: byChannel(rows), subscriptions: { tier: 'Pro' } });
        render(<CouponCommandCenter />);

        await waitFor(() => expect(screen.getByTestId('playbook')).toHaveTextContent('pool:1 walk:1'));
        expect(screen.getAllByText(/Coupons valid 14 days/).length).toBeGreaterThan(0);
    });

    it('opens on the Grow tab with pool campaigns only, and switches to Counter & disputes', async () => {
        const rows = [
            campaignRow({ id: 'c1', distribution_rule: 'VIP_SCAN', title: 'Walk-in coffee' }),
            campaignRow({ id: 'c2', distribution_rule: 'PUBLIC_POOL', title: 'Pool promo' }),
            campaignRow({ id: 'c3', distribution_rule: 'RESOLUTION_ONLY', title: 'Sorry gift' }),
        ];
        queryMock = createQueryMock({
            merchant_coupons: byChannel(rows),
            subscriptions: { tier: 'Pro' },
            redemption_events: [{ program_id: 'c2', gader_awarded: 15 }, { program_id: 'c2', gader_awarded: 15 }],
        });
        render(<CouponCommandCenter />);

        await waitFor(() => screen.getByText('Pool promo'));
        expect(screen.queryByText('Walk-in coffee')).not.toBeInTheDocument();
        expect(screen.getByRole('tab', { name: /Grow/ })).toHaveAttribute('aria-selected', 'true');
        expect(queryMock.calls('merchant_coupons')).toContainEqual(['in', 'distribution_rule', ['PUBLIC_POOL']]);
        await waitFor(() => expect(screen.getByTestId('tab-count-counter')).toHaveTextContent('2'));
        expect(screen.getByTestId('tab-count-grow')).toHaveTextContent('1');
        await waitFor(() => expect(screen.getByTestId('redeemed-c2')).toHaveTextContent('2'));
        expect(screen.getByTestId('grow-summary')).toHaveTextContent('30 Gader');

        fireEvent.click(screen.getByRole('tab', { name: /Counter & disputes/ }));
        await waitFor(() => screen.getByText('Walk-in coffee'));
        expect(screen.getByText('Sorry gift')).toBeInTheDocument();
        expect(screen.queryByText('Pool promo')).not.toBeInTheDocument();
        expect(queryMock.calls('merchant_coupons')).toContainEqual(['in', 'distribution_rule', ['VIP_SCAN', 'RESOLUTION_ONLY']]);
        expect(screen.getByText(/Resolution inbox/).closest('a')).toHaveAttribute('href', '/merchant/inbox');
    });

    it('offers only the current tab\'s channels when creating, and saves within that family', async () => {
        const rpc = vi.fn().mockResolvedValue({ data: { success: true }, error: null });
        stableCtx.supabase.rpc = rpc;
        queryMock = createQueryMock({ merchant_coupons: byChannel([]), subscriptions: { tier: 'Pro' } });
        render(<CouponCommandCenter />);

        await waitFor(() => screen.getByRole('tab', { name: /Counter & disputes/ }));
        fireEvent.click(screen.getByRole('tab', { name: /Counter & disputes/ }));
        fireEvent.click(screen.getByRole('button', { name: /Create Campaign/ }));

        await waitFor(() => screen.getByTestId('channel-option-VIP_SCAN'));
        expect(screen.getByTestId('channel-option-RESOLUTION_ONLY')).toBeInTheDocument();
        expect(screen.queryByTestId('channel-option-PUBLIC_POOL')).not.toBeInTheDocument();

        fireEvent.click(screen.getByText('Launch Campaign'));
        await waitFor(() => expect(rpc).toHaveBeenCalledWith('enforce_subscription_campaign_limits', expect.objectContaining({ p_distribution_rule: 'VIP_SCAN' })));
        await waitFor(() => {
            const insert = queryMock.calls('merchant_coupons').find(c => c[0] === 'insert');
            expect(insert?.[1]?.[0]?.distribution_rule).toBe('VIP_SCAN');
        });
    });

    it('fills the form from a category template and shows the cost before launch', async () => {
        const rpc = vi.fn().mockResolvedValue({ data: { success: true }, error: null });
        stableCtx.supabase.rpc = rpc;
        queryMock = createQueryMock({ merchant_coupons: byChannel([]), subscriptions: { tier: 'Pro' } });
        render(<CouponCommandCenter />);

        fireEvent.click(await screen.findByRole('tab', { name: /Counter & disputes/ }));
        fireEvent.click(screen.getByRole('button', { name: /Create Campaign/ }));
        // A business with no known category gets the general set; the Counter tab hides the pool coupon.
        expect(await screen.findByTestId('template-welcome_offer')).toBeInTheDocument();
        expect(screen.queryByTestId('template-pool_coupon')).not.toBeInTheDocument();

        fireEvent.click(screen.getByTestId('template-use-apology_coupon'));
        expect(screen.getByDisplayValue('Apology coupon')).toBeInTheDocument();
        expect(screen.getByTestId('campaign-cost-line')).toHaveTextContent('10 coupons at 20% off.');

        fireEvent.click(screen.getByText('Launch Campaign'));
        await waitFor(() => {
            const insert = queryMock.calls('merchant_coupons').find(c => c[0] === 'insert');
            expect(insert?.[1]?.[0]).toMatchObject({
                title: 'Apology coupon', distribution_rule: 'RESOLUTION_ONLY', mechanic: 'coupon',
                offer_type: 'percentage', discount_value: 20, initial_quantity: 10,
            });
        });
    });

    it('creates a walk-in stamp card on Pro and shows mechanic details on its card', async () => {
        const rpc = vi.fn().mockResolvedValue({ data: { success: true }, error: null });
        stableCtx.supabase.rpc = rpc;
        const rows = [campaignRow({ id: 's1', title: 'Coffee card', mechanic: 'stamp_card', rules: { stamps_required: 8, card_validity_days: 60 } })];
        queryMock = createQueryMock({ merchant_coupons: byChannel(rows), subscriptions: { tier: 'Pro' } });
        render(<CouponCommandCenter />);

        fireEvent.click(await screen.findByRole('tab', { name: /Counter & disputes/ }));
        await waitFor(() => expect(screen.getByTestId('mechanic-s1')).toHaveTextContent('8 stamps, card lasts 60 days'));

        fireEvent.click(screen.getByRole('button', { name: /Create Campaign/ }));
        fireEvent.click(await screen.findByTestId('mechanic-option-stamp_card'));
        fireEvent.change(screen.getByLabelText('Stamps to fill the card'), { target: { value: '6' } });
        fireEvent.click(screen.getByText('Launch Campaign'));

        await waitFor(() => expect(rpc).toHaveBeenCalledWith('enforce_subscription_campaign_limits', expect.objectContaining({ p_mechanic: 'stamp_card', p_distribution_rule: 'VIP_SCAN' })));
        await waitFor(() => {
            const insert = queryMock.calls('merchant_coupons').find(c => c[0] === 'insert');
            expect(insert?.[1]?.[0]).toMatchObject({ mechanic: 'stamp_card', rules: { stamps_required: 6, card_validity_days: 90 } });
        });
    });

    it('creates a walk-in gift voucher on the Free plan, valid 60 days', async () => {
        const rpc = vi.fn().mockResolvedValue({ data: { success: true }, error: null });
        stableCtx.supabase.rpc = rpc;
        queryMock = createQueryMock({ merchant_coupons: byChannel([]), subscriptions: null });
        render(<CouponCommandCenter />);

        fireEvent.click(await screen.findByRole('tab', { name: /Counter & disputes/ }));
        fireEvent.click(screen.getByRole('button', { name: /Create Campaign/ }));
        await screen.findByTestId('mechanic-option-coupon');
        expect(screen.queryByTestId('gift-voucher-toggle')).not.toBeInTheDocument();

        fireEvent.click(screen.getByText('Fixed Amount'));
        fireEvent.change(screen.getByPlaceholderText('e.g. 15'), { target: { value: '50' } });
        fireEvent.click(screen.getByTestId('gift-voucher-toggle'));
        expect(screen.getByText('Gift voucher value (LYD)')).toBeInTheDocument();
        expect(screen.getByLabelText(/valid/i, { selector: '#validity-days' })).toHaveValue(60);

        fireEvent.click(screen.getByText('Launch Campaign'));
        await waitFor(() => {
            const insert = queryMock.calls('merchant_coupons').find(c => c[0] === 'insert');
            expect(insert?.[1]?.[0]).toMatchObject({
                mechanic: 'coupon', offer_type: 'fixed', discount_value: 50,
                rules: { gift_voucher: true }, validity_days: 60, distribution_rule: 'VIP_SCAN',
            });
        });
    });

    it('locks Pro mechanics on the Free plan and keeps pool programs to pool mechanics', async () => {
        queryMock = createQueryMock({ merchant_coupons: byChannel([]), subscriptions: null });
        render(<CouponCommandCenter />);

        fireEvent.click(await screen.findByRole('button', { name: /Create Campaign/ }));
        await screen.findByTestId('mechanic-option-coupon');
        expect(screen.getByTestId('mechanic-option-promotion')).toBeDisabled();
        expect(screen.getByTestId('mechanic-option-buy_x_get_y')).toBeDisabled();
        expect(screen.queryByTestId('mechanic-option-stamp_card')).not.toBeInTheDocument();
        expect(screen.queryByTestId('mechanic-option-tier_perk')).not.toBeInTheDocument();
    });

    it('lets an edited campaign change channel only within its family', async () => {
        queryMock = createQueryMock({ merchant_coupons: byChannel([campaignRow({ id: 'c1', distribution_rule: 'VIP_SCAN' })]), subscriptions: null });
        render(<CouponCommandCenter />);

        fireEvent.click(await screen.findByRole('tab', { name: /Counter & disputes/ }));
        fireEvent.click(await screen.findByText('Edit'));
        const select = await screen.findByTestId('edit-channel');
        const values = [...select.querySelectorAll('option')].map(o => o.value);
        expect(values).toEqual(['VIP_SCAN', 'RESOLUTION_ONLY']);
    });

    it('archives (not deletes) a campaign that already issued coupons', async () => {
        queryMock = createQueryMock({ merchant_coupons: byChannel([campaignRow({ claimed_count: 3 })]), subscriptions: null });
        render(<CouponCommandCenter />);
        fireEvent.click(await screen.findByRole('tab', { name: /Counter & disputes/ }));

        await waitFor(() => screen.getByText('Archive'));
        expect(screen.queryByText('Del')).not.toBeInTheDocument();
        fireEvent.click(screen.getByText('Archive'));

        await waitFor(() => expect(queryMock.calls('merchant_coupons')).toContainEqual(['update', { status: 'archived' }]));
        expect(queryMock.calls('merchant_coupons').some(c => c[0] === 'delete')).toBe(false);
    });

    it('still allows deleting a campaign that never issued a coupon', async () => {
        queryMock = createQueryMock({ merchant_coupons: byChannel([campaignRow({ claimed_count: 0, distribution_rule: 'PUBLIC_POOL' })]), subscriptions: null });
        render(<CouponCommandCenter />);

        await waitFor(() => screen.getByText('Del'));
        fireEvent.click(screen.getByText('Del'));
        await waitFor(() => expect(queryMock.calls('merchant_coupons').some(c => c[0] === 'delete')).toBe(true));
    });
});
