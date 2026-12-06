import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const insertSpy = vi.fn();

vi.mock('@/lib/supabaseClient', () => ({
    supabase: null,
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
                                    { id: 't2', name: 'Growth', name_ar: 'نمو', price: 99, description: 'Growth plan', is_active: true },
                                ],
                                error: null,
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

describe('UpgradeRequestForm (Request-Only Mode)', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('submits a subscription request with no payment method or receipt and confirms team contact', async () => {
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
            expect(screen.getByText('Growth')).toBeInTheDocument();
        });

        fireEvent.click(screen.getByText('Growth'));
        expect(screen.getByText(/No Upfront Payment Required/i)).toBeInTheDocument();

        fireEvent.change(screen.getByLabelText(/Preferred WhatsApp/i), {
            target: { value: '+218 91 555 0000' },
        });
        fireEvent.click(screen.getByRole('button', { name: /Submit Subscription Request/i }));

        await waitFor(() => {
            expect(insertSpy).toHaveBeenCalledTimes(1);
        });

        expect(insertSpy.mock.calls[0][0][0]).toMatchObject({
            owner_id: 'merchant-1',
            business_id: 'biz-123',
            requested_tier: 'Growth',
            amount: 99,
            currency: 'LYD',
            payment_method: 'contact_request',
            payment_gateway: 'contact_sales',
            gateway_reference: '+218 91 555 0000',
            proof_url: null,
            screenshot_url: null,
            status: 'pending',
        });

        expect(await screen.findByText(/Subscription Request Received/i)).toBeInTheDocument();
        expect(onSuccess).toHaveBeenCalled();
    });
});
