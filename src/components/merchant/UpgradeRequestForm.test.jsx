import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const insertSpy = vi.fn();
const presignSpy = vi.fn();

vi.mock('@/lib/supabaseClient', () => ({
    supabase: null,
}));

vi.mock('@/app/actions/storage', () => ({
    getPresignedUploadUrl: (...args) => presignSpy(...args),
}));

import UpgradeRequestForm from './UpgradeRequestForm';

function createMockSupabase() {
    return {
        auth: {
            getUser: vi.fn(() => Promise.resolve({ data: { user: { id: 'merchant-1' } } })),
        },
        from: vi.fn((table) => {
            if (table === 'subscription_tiers') {
                return {
                    select: () => ({
                        order: () =>
                            Promise.resolve({
                                data: [
                                    { id: 't1', name: 'Free', price: 0, is_active: true },
                                    { id: 't2', name: 'Pro', name_ar: 'احترافي', price: 124, description: 'Pro plan', is_active: true },
                                ],
                                error: null,
                            }),
                    }),
                };
            }
            if (table === 'platform_config') {
                return {
                    select: () => ({
                        eq: () => ({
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
                                                    bank_name: 'Bank of Commerce & Development',
                                                    account_number: 'LY-001-9988',
                                                    instructions: 'Upload transfer slip.',
                                                },
                                            },
                                            {
                                                id: 'crypto_usdt',
                                                name: 'Crypto (USDT-TRC20)',
                                                name_ar: 'USDT',
                                                type: 'crypto',
                                                currency: 'USDT',
                                                isActive: true,
                                                config: {
                                                    network: 'TRC-20',
                                                    wallet_address: 'TWallet123',
                                                    exchange_rate_lyd_per_usdt: 6.2,
                                                },
                                            },
                                        ],
                                    },
                                    error: null,
                                }),
                        }),
                    }),
                };
            }
            if (table === 'transactions') {
                return {
                    insert: (rows) => {
                        insertSpy(rows);
                        return Promise.resolve({ error: null });
                    },
                };
            }
            return { select: () => Promise.resolve({ data: [], error: null }) };
        }),
    };
}

describe('UpgradeRequestForm', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        presignSpy.mockResolvedValue({
            uploadUrl: 'https://r2.upload/signed',
            objectKey: 'payment-receipts/abc.png',
            success: true,
        });
        global.fetch = vi.fn(() => Promise.resolve({ ok: true, status: 200 }));
    });

    it('loads live gateways, computes USDT conversion, and submits transaction with proof URLs', async () => {
        const mockSupabase = createMockSupabase();
        const onSuccess = vi.fn();

        render(
            <UpgradeRequestForm
                currentTier="Free"
                businessId="biz-123"
                lang="en"
                defaultOpen={true}
                supabaseClient={mockSupabase}
                onSuccess={onSuccess}
            />
        );

        await waitFor(() => {
            expect(screen.getByText('Pro')).toBeInTheDocument();
        });

        fireEvent.click(screen.getByText('Pro'));

        // Live bank details from platform_config should render (not hardcoded placeholder)
        expect(screen.getByText('Bank of Commerce & Development')).toBeInTheDocument();
        expect(screen.getByText('LY-001-9988')).toBeInTheDocument();

        // Switch to USDT gateway and verify converted amount (124 / 6.2 = 20 USDT)
        fireEvent.click(screen.getByText('Crypto (USDT-TRC20)'));
        expect(screen.getByText('20 USDT')).toBeInTheDocument();

        // Enter receipt URL and submit
        fireEvent.change(screen.getByPlaceholderText('https://...'), {
            target: { value: 'https://r2.dev/payment-receipts/abc.png' },
        });
        fireEvent.click(screen.getByRole('button', { name: /Submit Upgrade Request/i }));

        await waitFor(() => {
            expect(insertSpy).toHaveBeenCalledTimes(1);
            expect(onSuccess).toHaveBeenCalledTimes(1);
        });

        const inserted = insertSpy.mock.calls[0][0][0];
        expect(inserted.business_id).toBe('biz-123');
        expect(inserted.payment_gateway).toBe('crypto_usdt');
        expect(inserted.amount).toBe(20);
        expect(inserted.currency).toBe('USDT');
        expect(inserted.proof_url).toBe('https://r2.dev/payment-receipts/abc.png');
        expect(inserted.screenshot_url).toBe('https://r2.dev/payment-receipts/abc.png');
    });
});
