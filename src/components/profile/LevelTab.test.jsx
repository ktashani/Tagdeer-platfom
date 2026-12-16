import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockRpc = vi.fn();
const mockIn = vi.fn();
let mockUser = { id: 'u1', gader: 600, phone_verified: true, vipTier: 'Bronze' };
let mockLang = 'en';

vi.mock('@/context/TagdeerContext', () => ({
    useTagdeer: () => ({
        supabase: {
            rpc: mockRpc,
            from: () => ({ select: () => ({ in: mockIn }) }),
        },
        user: mockUser,
        lang: mockLang,
    }),
}));

vi.mock('@/hooks/usePlatformConfig', () => ({
    usePlatformConfig: () => ({ minGaderForRewards: 500 }),
}));

import LevelTab from './LevelTab';

const bronzeStatus = {
    tier: 'Bronze', next_tier: 'Silver', gader: 600, next_tier_gader: 1000,
    missing: [{ kind: 'gader', need: 1000, have: 600 }, { kind: 'businesses', need: 5, have: 2 }],
};

describe('LevelTab', () => {
    beforeEach(() => {
        mockRpc.mockReset();
        mockIn.mockReset();
        mockUser = { id: 'u1', gader: 600, phone_verified: true, vipTier: 'Bronze' };
        mockLang = 'en';
        mockRpc.mockResolvedValue({ data: bronzeStatus, error: null });
        mockIn.mockResolvedValue({
            data: [
                { key: 'vip_thresholds', value: { bronze: 20, silver: 1000, gold: 5000, vip: 30000 } },
                { key: 'pool_coupons_per_week_by_tier', value: { Bronze: 1, Silver: 2, Gold: 3, VIP: 4 } },
                { key: 'gader_weekly_earn_cap', value: 300 },
            ],
            error: null,
        });
    });

    it('shows the coupon bar on top and the next level below', async () => {
        render(<LevelTab />);
        await waitFor(() => expect(mockRpc).toHaveBeenCalledWith('member_tier_status'));
        expect(screen.getByTestId('level-coupon-bar')).toHaveTextContent('Coupons open at 500 Gader');
        expect(screen.getByTestId('level-coupon-bar')).toHaveTextContent('Open');
        const tierBar = await screen.findByTestId('level-tier-bar');
        expect(tierBar).toHaveTextContent('Next level: Silver');
        expect(tierBar).toHaveTextContent('400 Gader to go');
        expect(screen.getByRole('progressbar', { name: 'Next level: Silver' })).toHaveAttribute('aria-valuenow', '60');
        expect(screen.getByTestId('tier-gate-hint')).toHaveTextContent('Rate 3 more different places (2 of 5)');
        const bars = screen.getAllByRole('progressbar');
        expect(bars[0]).toHaveAccessibleName('Coupons open at 500 Gader');
    });

    it("marks the member's row in the level table with live Tier rules", async () => {
        render(<LevelTab />);
        await waitFor(() => expect(mockIn).toHaveBeenCalled());
        const row = await screen.findByTestId('level-row-Bronze');
        await waitFor(() => expect(row).toHaveAttribute('aria-current', 'true'));
        expect(row).toHaveTextContent('(you)');
        expect(screen.getByTestId('level-row-Silver')).toHaveTextContent('1,000');
        expect(screen.getByTestId('level-row-Silver')).not.toHaveAttribute('aria-current');
        expect(screen.getByTestId('level-row-Bronze')).toHaveTextContent('300');
    });

    it('asks for a verified phone when the Gader is there but the phone is not', async () => {
        mockUser = { ...mockUser, phone_verified: false };
        render(<LevelTab />);
        expect(await screen.findByTestId('level-coupon-bar')).toHaveTextContent('Verify your phone to open them');
    });

    it('says so at the top level, in Arabic', async () => {
        mockLang = 'ar';
        mockRpc.mockResolvedValue({ data: { tier: 'VIP', next_tier: null, gader: 31000, missing: [] }, error: null });
        render(<LevelTab />);
        expect(await screen.findByTestId('level-top')).toHaveTextContent('وصلت إلى أعلى مستوى.');
        expect(screen.queryByTestId('level-tier-bar')).not.toBeInTheDocument();
        expect(screen.getByTestId('level-summary')).toHaveTextContent('مستواك VIP');
    });
});
