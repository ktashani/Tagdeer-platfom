import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockReplace = vi.fn();
let mockQuery = '';
let mockLang = 'en';

vi.mock('next/navigation', () => ({
    useSearchParams: () => new URLSearchParams(mockQuery),
    useRouter: () => ({ replace: mockReplace }),
    usePathname: () => '/wallet',
}));

vi.mock('@/context/TagdeerContext', () => ({
    useTagdeer: () => ({ lang: mockLang }),
}));

vi.mock('./WalletTab', () => ({ WalletTab: () => <div data-testid="wallet-tab" /> }));
vi.mock('./NearMeOffers', () => ({ default: () => <div data-testid="near-me-offers" /> }));
vi.mock('./FollowingList', () => ({ default: () => <div data-testid="following-list" /> }));
vi.mock('./LevelTab', () => ({ default: () => <div data-testid="level-tab" /> }));

import RewardsHub from './RewardsHub';

describe('RewardsHub', () => {
    beforeEach(() => {
        mockReplace.mockReset();
        mockQuery = '';
        mockLang = 'en';
    });

    it('opens on My coupons, the existing wallet', () => {
        render(<RewardsHub />);
        expect(screen.getByTestId('wallet-tab')).toBeInTheDocument();
        expect(screen.getByTestId('hub-tab-coupons')).toHaveAttribute('aria-selected', 'true');
    });

    it('switches tabs and keeps the tab in the address', () => {
        render(<RewardsHub />);
        fireEvent.click(screen.getByTestId('hub-tab-near'));
        expect(screen.getByTestId('near-me-offers')).toBeInTheDocument();
        expect(mockReplace).toHaveBeenLastCalledWith('/wallet?tab=near', { scroll: false });
        fireEvent.click(screen.getByTestId('hub-tab-level'));
        expect(screen.getByTestId('level-tab')).toBeInTheDocument();
        fireEvent.click(screen.getByTestId('hub-tab-coupons'));
        expect(mockReplace).toHaveBeenLastCalledWith('/wallet', { scroll: false });
    });

    it('opens the tab named in the address, with Arabic labels', () => {
        mockQuery = 'tab=level';
        mockLang = 'ar';
        render(<RewardsHub />);
        expect(screen.getByTestId('level-tab')).toBeInTheDocument();
        expect(screen.getByTestId('hub-tab-near')).toHaveTextContent('قريب مني');
        expect(screen.getByTestId('hub-tab-coupons')).toHaveTextContent('كوبوناتي');
    });
});
