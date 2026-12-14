import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import AdminNotificationsPage from './page';

describe('AdminNotificationsPage', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        global.fetch = vi.fn(async (url, opts) => {
            if (String(url).includes('/api/admin/notifications/preview')) {
                return {
                    ok: true,
                    json: async () => ({
                        matchedUsers: 12,
                        pushReachableUsers: 12,
                        pushDevices: 14,
                        publicDevices: 10,
                        merchantDevices: 4,
                    }),
                };
            }
            if (String(url).includes('/api/admin/notifications/send')) {
                return {
                    ok: true,
                    json: async () => ({
                        ok: true,
                        broadcastId: 'bc-1',
                        matchedUsers: 12,
                        pushReachableUsers: 12,
                        pushDevices: 14,
                    }),
                };
            }
            return {
                ok: true,
                json: async () => ({
                    stats: {
                        totalSubscribedUsers: 12,
                        publicDevices: 10,
                        merchantDevices: 4,
                        broadcastsSent: 1,
                    },
                    options: {
                        cities: ['Tripoli', 'Benghazi'],
                        merchantCategories: ['Cafes'],
                        merchantRegions: ['Tripoli'],
                    },
                    history: [],
                }),
            };
        });
    });

    it('loads stats, previews filtered audience, and sends broadcast after confirmation', async () => {
        render(<AdminNotificationsPage />);

        expect(await screen.findByText(/Push Broadcasts & User Targeting/i)).toBeInTheDocument();

        await waitFor(() => {
            expect(screen.getByTestId('broadcast-audience-preview')).toHaveTextContent('14');
        });

        fireEvent.change(screen.getByLabelText(/Notification Title/i), {
            target: { value: 'عرض خاص في طرابلس' },
        });
        fireEvent.change(screen.getByLabelText(/Message Body/i), {
            target: { value: 'اكتشف أفضل مقاهي طرابلس اليوم' },
        });

        fireEvent.click(screen.getByRole('button', { name: /Review & Send to 12 Users/i }));
        fireEvent.click(await screen.findByRole('button', { name: /Confirm & Push Now/i }));

        await waitFor(() => {
            expect(global.fetch).toHaveBeenCalledWith(
                '/api/admin/notifications/send',
                expect.objectContaining({ method: 'POST' })
            );
            expect(screen.getByText(/Broadcast sent to 12 user\(s\)/i)).toBeInTheDocument();
        });
    });
});
