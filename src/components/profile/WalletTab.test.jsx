import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { WalletTab } from './WalletTab';

const mockPush = vi.fn();
const mockOrder = vi.fn();
const mockRpc = vi.fn();

const mockUser = {
    id: 'user-wallet-1',
    gader: 600,
    phone_verified: true,
    status: 'Active',
};

let currentUserState = { ...mockUser };
let mockMinGader = 500;
let stampCards = [];
let poolStatus = { pool_open: true, min_gader: 500 };

let mockPoolPerWeek = undefined;
let mockScanOnly = true;
vi.mock('@/hooks/usePlatformConfig', () => ({
    usePlatformConfig: () => ({ minGaderForRewards: mockMinGader, poolCouponsPerWeekByTier: mockPoolPerWeek, couponScanOnly: mockScanOnly }),
}));

vi.mock('./GaderPassModal', () => ({
    GaderPassModal: () => <div data-testid="gader-pass-modal" />,
}));

vi.mock('next/navigation', () => ({
    useRouter: () => ({ push: mockPush }),
}));

vi.mock('qrcode.react', () => ({
    QRCodeSVG: ({ value }) => <div data-testid="qr-svg" data-value={value} />,
}));

vi.mock('./PlatformHelp', () => ({
    PlatformHelp: () => <div data-testid="platform-help" />,
}));

const mockSupabase = {
    rpc: (...args) => mockRpc(...args),
    from: () => ({
        select: () => ({
            eq: () => ({
                in: () => ({
                    order: mockOrder,
                }),
            }),
        }),
    }),
};

vi.mock('@/context/TagdeerContext', () => ({
    useTagdeer: () => ({
        user: currentUserState,
        loading: false,
        lang: 'en',
        t: (k) => k,
        isRTL: false,
        supabase: mockSupabase,
    }),
}));

const sampleCoupons = [
    {
        id: 'uc-1',
        serial_code: 'TAG-CAF-111111',
        status: 'ACTIVE',
        source: 'POOL',
        generated_at: new Date().toISOString(),
        valid_until: new Date(Date.now() + 86400000 * 10).toISOString(),
        merchant_coupons: {
            id: 'mc-1',
            title: 'Coffee Welcome',
            offer_type: 'percentage',
            discount_value: 20,
            businesses: { name: 'Cafe One' },
        },
    },
    {
        id: 'uc-2',
        serial_code: 'TAG-RES-222222',
        status: 'REDEEMED',
        source: 'RESOLUTION',
        generated_at: new Date(Date.now() - 86400000 * 5).toISOString(),
        redeemed_at: new Date(Date.now() - 86400000 * 2).toISOString(),
        redemption_metadata: { hot_coupon: true, points_awarded: 15 },
        merchant_coupons: {
            id: 'mc-2',
            title: 'Apology Dessert',
            offer_type: 'free_item',
            item_name: 'Free Tiramisu',
            businesses: { name: 'Bistro Two' },
        },
    },
    {
        id: 'uc-3',
        serial_code: 'TAG-DIR-333333',
        status: 'ACTIVE',
        source: 'DIRECT',
        generated_at: new Date().toISOString(),
        valid_until: new Date(Date.now() + 86400000 * 5).toISOString(),
        merchant_coupons: {
            id: 'mc-3',
            title: 'VIP Grant',
            offer_type: 'fixed',
            discount_value: 15,
            businesses: { name: 'Barber VIP' },
        },
    },
];

describe('WalletTab — Active, Used History & Direct Grants', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        currentUserState = { ...mockUser };
        mockOrder.mockResolvedValue({ data: sampleCoupons, error: null });
        mockMinGader = 500;
        mockPoolPerWeek = undefined;
        mockScanOnly = true;
        stampCards = [];
        poolStatus = { pool_open: true, min_gader: 500 };
        mockRpc.mockImplementation((name) => Promise.resolve(
            name === 'pool_coupon_status' ? { data: poolStatus, error: null } : { data: stampCards, error: null }
        ));
    });

    it('shows stamp cards with a Migdar bar and how many visits are left', async () => {
        stampCards = [
            { id: 'card-1', business_name: 'Cafe Tagdeer', offer_type: 'free_item', item_name: 'Free coffee', stamps_count: 3, stamps_required: 8, status: 'active' },
            { id: 'card-2', business_name: 'Bakery', offer_type: 'percentage', discount_value: 20, stamps_count: 5, stamps_required: 5, status: 'completed' },
        ];
        render(<WalletTab />);

        await waitFor(() => expect(screen.getByTestId('stamp-cards')).toBeInTheDocument());
        expect(mockRpc).toHaveBeenCalledWith('get_my_stamp_cards');
        expect(screen.getByRole('progressbar', { name: 'Cafe Tagdeer Migdar' })).toHaveAttribute('aria-valuenow', '3');
        expect(screen.getByTestId('stamp-card-card-1')).toHaveTextContent('5 more visits to go');
        expect(screen.getByTestId('stamp-card-card-1')).toHaveTextContent('Reward: Free coffee');
        expect(screen.getByTestId('stamp-card-card-2')).toHaveTextContent('Card full!');
    });

    it('hides the stamp card section when there are none', async () => {
        render(<WalletTab />);
        await waitFor(() => expect(screen.getByText('20% Off')).toBeInTheDocument());
        expect(screen.queryByTestId('stamp-cards')).not.toBeInTheDocument();
    });

    it('switches cleanly between Active, Used, and Expired wallet tabs and displays redeemed Hot Coupon bonus', async () => {
        render(<WalletTab />);

        await waitFor(() => {
            expect(screen.getByText('20% Off')).toBeInTheDocument();
        });

        // Switch to Used tab
        fireEvent.click(screen.getByRole('button', { name: /Used \(1\)/i }));
        expect(screen.getByText('Free Tiramisu')).toBeInTheDocument();
        expect(screen.getByText(/\+15 Gader/i)).toBeInTheDocument();
    });

    it('says the pool is empty when there is no coupon to hand out', async () => {
        poolStatus = { pool_open: false, min_gader: 500 };
        render(<WalletTab />);
        await waitFor(() => expect(screen.getByTestId('pool-empty-note')).toBeInTheDocument());
        expect(mockRpc).toHaveBeenCalledWith('pool_coupon_status');
        expect(screen.getByTestId('pool-empty-note')).toHaveTextContent('no coupons in the pool right now');
    });

    it('shows no pool note when the pool has coupons', async () => {
        render(<WalletTab />);
        await waitFor(() => expect(screen.getByText('20% Off')).toBeInTheDocument());
        await waitFor(() => expect(mockRpc).toHaveBeenCalledWith('pool_coupon_status'));
        expect(screen.queryByTestId('pool-empty-note')).not.toBeInTheDocument();
    });

    it('locks the pool below the coupon level from the admin setting', async () => {
        currentUserState = { id: 'user-mid', gader: 250, phone_verified: true, status: 'Active' };
        render(<WalletTab />);
        await waitFor(() => expect(screen.getByText('250 / 500 Gader')).toBeInTheDocument());
        expect(screen.getByText(/1 to 4 a week depending on your tier/)).toBeInTheDocument();
        expect(screen.queryByText(/up to 2 rewards/)).not.toBeInTheDocument();
    });

    it('follows a lower coupon level set by an admin', async () => {
        mockMinGader = 200;
        currentUserState = { id: 'user-mid', gader: 250, phone_verified: true, status: 'Active' };
        render(<WalletTab />);
        await waitFor(() => expect(screen.getByText('20% Off')).toBeInTheDocument());
        expect(screen.queryByText('250 / 200 Gader')).not.toBeInTheDocument();
    });

    it('still surfaces DIRECT coupons when consumer is below the Gader pool lock and opens QR modal on click', async () => {
        currentUserState = { id: 'user-low', gader: 20, phone_verified: true, status: 'Active' };
        render(<WalletTab />);

        await waitFor(() => {
            expect(screen.getByText('Your Direct & Recovery Coupons')).toBeInTheDocument();
            expect(screen.getByText('15 LYD Off')).toBeInTheDocument();
        });

        fireEvent.click(screen.getByText('15 LYD Off'));
        await waitFor(() => {
            expect(screen.getByTestId('coupon-scan-only')).toBeInTheDocument();
        });
        // C: a Tagdeer coupon shows no code to copy; the member shows their Gader Pass.
        expect(screen.queryByText('TAG-DIR-333333')).not.toBeInTheDocument();
        expect(screen.queryByTestId('qr-svg')).not.toBeInTheDocument();
        fireEvent.click(screen.getByTestId('open-gader-pass'));
        expect(screen.getByTestId('gader-pass-modal')).toBeInTheDocument();
    });

    it('shows the code again when an admin turns scan-only off', async () => {
        mockScanOnly = false;
        currentUserState = { id: 'user-low', gader: 20, phone_verified: true, status: 'Active' };
        render(<WalletTab />);
        await waitFor(() => expect(screen.getByText('15 LYD Off')).toBeInTheDocument());
        fireEvent.click(screen.getByText('15 LYD Off'));
        await waitFor(() => expect(screen.getByText('TAG-DIR-333333')).toBeInTheDocument());
    });

    it('shows stamp cards to members below the coupon level too', async () => {
        currentUserState = { id: 'user-low', gader: 20, phone_verified: false, status: 'Active' };
        stampCards = [
            { id: 'card-9', business_name: 'Corner Cafe', offer_type: 'free_item', item_name: 'Free tea', stamps_count: 1, stamps_required: 6, status: 'active' },
        ];
        render(<WalletTab />);
        await waitFor(() => expect(screen.getByTestId('stamp-cards')).toBeInTheDocument());
        expect(screen.getByTestId('stamp-card-card-9')).toHaveTextContent('5 more visits to go');
    });

    it('says how many pool coupons a week the member can get at their tier', async () => {
        mockOrder.mockResolvedValue({ data: [], error: null });
        currentUserState = { ...mockUser, vipTier: 'Gold' };
        mockPoolPerWeek = { Guest: 1, Bronze: 1, Silver: 2, Gold: 3, VIP: 4 };
        render(<WalletTab />);
        await waitFor(() => expect(screen.getByText(/up to 3 a week at your level/)).toBeInTheDocument());
        expect(screen.queryByText(/2 rewards\/week/)).not.toBeInTheDocument();
    });
});
