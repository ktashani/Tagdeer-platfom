import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';

const mockRpc = vi.fn().mockResolvedValue({ data: { success: true }, error: null });

vi.mock('@/context/TagdeerContext', () => ({
    useTagdeer: () => ({
        showToast: vi.fn(),
        supabase: {
            rpc: mockRpc,
            from: (table) => ({
                select: () => ({
                    order: () => ({
                        limit: () =>
                            Promise.resolve({
                                data:
                                    table === 'business_reports'
                                        ? [
                                              {
                                                  id: 'rep-99',
                                                  business_id: 'biz-99',
                                                  business_name_snapshot: 'Private Person Entry',
                                                  business_slug_snapshot: 'private-person-entry',
                                                  reason: 'person_based',
                                                  details: 'This is an individual, not a business.',
                                                  reporter_contact: null,
                                                  status: 'pending',
                                                  created_at: '2026-12-06T12:00:00Z',
                                              },
                                          ]
                                        : [],
                                error: null,
                            }),
                    }),
                }),
            }),
        },
    }),
}));

vi.mock('@/components/admin/FlaggedContentQueue', () => ({
    default: () => <div data-testid="judge-queue">Flagged Content Queue Mounted</div>,
}));

import DisputesPage from './page';

describe('Admin Disputes & Judge Court page', () => {
    it('mounts FlaggedContentQueue by default, handles Listing Reports takedown, and switches to Resolution Threads', async () => {
        render(<DisputesPage />);

        expect(screen.getByText(/The Judge & Resolution Court/i)).toBeInTheDocument();
        expect(screen.getByTestId('judge-queue')).toBeInTheDocument();

        // Switch to Listing Reports tab and verify person-based report & Delete action
        fireEvent.click(screen.getByRole('button', { name: /Listing Reports/i }));
        expect(await screen.findByText('Private Person Entry')).toBeInTheDocument();
        expect(screen.getByText('Person-Based Record')).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: /^Delete$/i }));
        await waitFor(() => {
            expect(mockRpc).toHaveBeenCalledWith('admin_resolve_business_report', {
                p_report_id: 'rep-99',
                p_action: 'delete_listing',
                p_note: null,
            });
        });

        // Switch to Resolution Threads tab
        fireEvent.click(screen.getByRole('button', { name: /Resolution Threads/i }));
        expect(await screen.findByText(/No resolution threads found/i)).toBeInTheDocument();
    });
});
