import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const configKeysQueried = [];

function createMockSupabase() {
    return {
        auth: {
            getUser: vi.fn(() => Promise.resolve({ data: { user: { id: 'merchant-1' } } })),
        },
        from: vi.fn((table) => {
            if (table === 'subscriptions') {
                return {
                    select: () => ({
                        eq: () => ({
                            in: () => ({
                                maybeSingle: () =>
                                    Promise.resolve({
                                        data: {
                                            tier: 'Pro',
                                            status: 'Active',
                                            expires_at: '2027-01-01T00:00:00Z',
                                            quotas: { max_locations: 3, max_shields: 1, max_storefronts: 1 },
                                        },
                                        error: null,
                                    }),
                            }),
                        }),
                    }),
                };
            }
            if (table === 'transactions') {
                return {
                    select: () => ({
                        eq: () => ({
                            order: () => ({
                                limit: () =>
                                    Promise.resolve({
                                        data: [
                                            {
                                                id: 'txn-1',
                                                requested_tier: 'Pro',
                                                upgrade_from_tier: 'Free',
                                                amount: 120,
                                                currency: 'LYD',
                                                payment_method: 'manual',
                                                payment_gateway: 'manual_bank',
                                                proof_url: 'https://r2.dev/receipt-1.png',
                                                status: 'completed',
                                                created_at: '2026-12-01T10:00:00Z',
                                                duration: '1_month',
                                            },
                                        ],
                                        error: null,
                                    }),
                            }),
                        }),
                    }),
                };
            }
            if (table === 'platform_config') {
                return {
                    select: () => ({
                        eq: (_col, key) => {
                            configKeysQueried.push(key);
                            return {
                                maybeSingle: () =>
                                    Promise.resolve({
                                        data: {
                                            value: [
                                                {
                                                    id: 'manual_bank',
                                                    name: 'Bank Transfer',
                                                    name_ar: 'تحويل بنكي',
                                                    type: 'manual',
                                                    currency: 'LYD',
                                                    isActive: true,
                                                    config: {
                                                        bank_name: 'BCD Libya',
                                                        account_number: '1122-3344',
                                                        instructions: 'Send receipt after transfer.',
                                                    },
                                                },
                                            ],
                                        },
                                        error: null,
                                    }),
                            };
                        },
                    }),
                };
            }
            if (table === 'offer_redemptions') {
                const row = { status: 'started', tier: 'Pro', ends_at: '2027-03-01T10:00:00Z', ended_at: null };
                const chain = {
                    select: () => chain, eq: () => chain, in: () => chain, order: () => chain, limit: () => chain,
                    maybeSingle: () => Promise.resolve({ data: row, error: null }),
                };
                return chain;
            }
            if (table === 'subscription_tiers') {
                return {
                    select: () => ({
                        order: () => Promise.resolve({ data: [], error: null }),
                    }),
                };
            }
            // Count queries (businesses, feature_allocations)
            return {
                select: () => ({
                    eq: () => ({
                        eq: () => ({
                            eq: () => Promise.resolve({ count: 1, error: null }),
                        }),
                        then: (res) => Promise.resolve({ count: 1, error: null }).then(res),
                    }),
                }),
            };
        }),
    };
}

let mockSupabase;
const stableUser = { id: 'merchant-1', role: 'merchant' };
const stableShowToast = vi.fn();

vi.mock('@/context/TagdeerContext', () => ({
    useTagdeer: () => ({
        user: stableUser,
        supabase: mockSupabase,
        showToast: stableShowToast,
        lang: 'en',
    }),
}));

vi.mock('@/context/providers/ActiveBusinessProvider', () => ({
    useActiveBusiness: () => ({
        activeBusiness: { id: 'biz-1', name: 'Koffee Haus' },
    }),
}));

vi.mock('@/lib/supabaseClient', () => ({
    supabase: null,
}));

vi.mock('@/app/actions/storage', () => ({
    getPresignedUploadUrl: vi.fn(),
}));

import MerchantBilling from './page';

describe('MerchantBilling Page', () => {
    beforeEach(() => {
        configKeysQueried.length = 0;
        mockSupabase = createMockSupabase();
    });

    it('renders request-only subscription flow without requiring payment methods', async () => {
        render(<MerchantBilling />);

        await waitFor(() => {
            expect(screen.getByText('Subscriptions & Plan Requests')).toBeInTheDocument();
        });

        expect(screen.getByText('How Subscription Activation Works')).toBeInTheDocument();
        expect(screen.getByText('2. Our Team Contacts You')).toBeInTheDocument();
        expect(screen.getByRole('link', { name: /Receipt/i })).toHaveAttribute(
            'href',
            'https://r2.dev/receipt-1.png'
        );
    });

    it('shows when a free plan from an offer ends', async () => {
        render(<MerchantBilling />);

        const note = await screen.findByTestId('offer-billing-note');
        expect(note).toHaveTextContent('Free Pro until 1 March 2027');
        expect(note).toHaveTextContent('Nothing is charged and nothing is deleted');
    });

    it('opens inline UpgradeRequestForm when clicking Request Upgrade', async () => {
        render(<MerchantBilling />);

        await waitFor(() => {
            expect(screen.getByRole('button', { name: /Request Upgrade/i })).toBeInTheDocument();
        });

        fireEvent.click(screen.getByRole('button', { name: /Request Upgrade/i }));

        await waitFor(() => {
            expect(screen.getByText('Select Your Desired Plan')).toBeInTheDocument();
        });
    });
});
