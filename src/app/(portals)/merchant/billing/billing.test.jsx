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

    it('reads unified payment_gateways key and renders active Libyan payment method details', async () => {
        render(<MerchantBilling />);

        await waitFor(() => {
            expect(screen.getByText('Billing & Payments')).toBeInTheDocument();
        });

        expect(configKeysQueried).toContain('payment_gateways');
        expect(configKeysQueried).not.toContain('payment_gateway_config');

        expect(screen.getByText('BCD Libya')).toBeInTheDocument();
        expect(screen.getByText('1122-3344')).toBeInTheDocument();
        expect(screen.getByRole('link', { name: /Receipt/i })).toHaveAttribute(
            'href',
            'https://r2.dev/receipt-1.png'
        );
    });

    it('opens inline UpgradeRequestForm when clicking Upgrade Plan', async () => {
        render(<MerchantBilling />);

        await waitFor(() => {
            expect(screen.getByRole('button', { name: /Upgrade Plan/i })).toBeInTheDocument();
        });

        fireEvent.click(screen.getByRole('button', { name: /Upgrade Plan/i }));

        await waitFor(() => {
            expect(screen.getByText('Select Plan & Payment Method')).toBeInTheDocument();
        });
    });
});
