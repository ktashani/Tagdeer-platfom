import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { createQueryMock } from '@/test-utils/supabaseQueryMock';

let mockPathname = '/merchant/coupons';
const mockPush = vi.fn();
vi.mock('next/navigation', () => ({
    usePathname: () => mockPathname,
    useRouter: () => ({ push: mockPush }),
}));

vi.mock('./PlanOfferClaimer', () => ({
    default: () => null,
}));

let queryMock;
vi.mock('@/context/TagdeerContext', () => ({
    useTagdeer: () => ({
        user: { id: 'm-free', role: 'merchant', status: 'active' },
        loading: false,
        supabase: { from: (...args) => queryMock.from(...args) },
    }),
}));

import MerchantGuard from './MerchantGuard';

describe('MerchantGuard plan alignment (D-08, D-24)', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        queryMock = createQueryMock({ subscriptions: [] });
    });

    it('allows Free merchants to access /merchant/coupons for their 1 starter campaign', async () => {
        mockPathname = '/merchant/coupons';
        render(
            <MerchantGuard>
                <div data-testid="coupons-content">Coupons Studio</div>
            </MerchantGuard>
        );

        await waitFor(() => expect(screen.getByTestId('coupons-content')).toBeInTheDocument());
        expect(screen.queryByText(/Unlock Campaigns & Coupons/i)).not.toBeInTheDocument();
    });

    it('allows Free merchants to access /merchant/inbox to reply to complaints', async () => {
        mockPathname = '/merchant/inbox';
        render(
            <MerchantGuard>
                <div data-testid="inbox-content">Resolution Inbox</div>
            </MerchantGuard>
        );

        await waitFor(() => expect(screen.getByTestId('inbox-content')).toBeInTheDocument());
        expect(screen.queryByText(/Unlock Resolution Inbox/i)).not.toBeInTheDocument();
    });
});
