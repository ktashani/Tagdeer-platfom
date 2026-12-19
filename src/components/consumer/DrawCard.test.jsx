import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const mockRpc = vi.fn();
const mockShowToast = vi.fn();
const mockSetShowLoginModal = vi.fn();
let mockUser = { id: 'u-1', full_name: 'Nour', phone_verified: true };

vi.mock('@/context/TagdeerContext', () => ({
    useTagdeer: () => ({
        supabase: { rpc: (...args) => mockRpc(...args) },
        user: mockUser,
        lang: 'en',
        isRTL: false,
        setShowLoginModal: mockSetShowLoginModal,
        showToast: mockShowToast,
    }),
}));

import DrawCard from './DrawCard';

const sampleDraw = {
    id: '11111111-1111-1111-1111-111111111111',
    scope: 'business',
    business_id: '22222222-2222-2222-2222-222222222222',
    business_name: 'Cafe Tripoli',
    title_ar: 'سحب نهاية الأسبوع',
    title_en: 'Weekend Giveaway',
    prize_title_ar: 'عشاء فاخر لشخصين',
    prize_title_en: 'Dinner for two',
    entry_mode: 'follow_opt_in',
    chance_mode: 'tier_weighted',
    tier_weights: { Bronze: 1, Silver: 2, Gold: 3, VIP: 5 },
    min_tier: 'ALL',
    winner_count: 2,
    status: 'active',
    ends_at: new Date(Date.now() + 48 * 3600 * 1000).toISOString(),
    participants: 14,
    tickets: 28,
    my_entries: 0,
    my_weight: 0,
    my_ticket_code: null,
    my_win: null,
    winners: [],
};

describe('DrawCard (D1+D2)', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockUser = { id: 'u-1', full_name: 'Nour', phone_verified: true };
    });

    it('mounts with draw rules and calls join_draw RPC when user clicks Join', async () => {
        mockRpc.mockResolvedValue({
            data: { success: true, ticket_code: 'TG-DRW-ABC123', weight: 2, participants: 15, tickets: 30 },
            error: null,
        });
        const onJoined = vi.fn();

        render(<DrawCard draw={sampleDraw} onJoined={onJoined} />);

        expect(screen.getByText('Weekend Giveaway')).toBeInTheDocument();
        expect(screen.getByText('Dinner for two')).toBeInTheDocument();
        expect(screen.getByText(/Tier-weighted chances/i)).toBeInTheDocument();

        fireEvent.click(screen.getByTestId(`join-draw-${sampleDraw.id}`));

        await waitFor(() => expect(mockRpc).toHaveBeenCalledWith('join_draw', { p_draw_id: sampleDraw.id }));
        await waitFor(() => expect(screen.getByText(/TG-DRW-ABC123/)).toBeInTheDocument());
        expect(onJoined).toHaveBeenCalled();
    });

    it('opens login modal if guest clicks Join', () => {
        mockUser = null;
        render(<DrawCard draw={sampleDraw} />);

        fireEvent.click(screen.getByTestId(`join-draw-${sampleDraw.id}`));
        expect(mockSetShowLoginModal).toHaveBeenCalledWith(true);
        expect(mockRpc).not.toHaveBeenCalled();
    });

    it('shows scan-at-counter notice for walk_in_scan draws instead of online Join button', () => {
        render(<DrawCard draw={{ ...sampleDraw, entry_mode: 'walk_in_scan' }} />);
        expect(screen.queryByTestId(`join-draw-${sampleDraw.id}`)).not.toBeInTheDocument();
        expect(screen.getByText(/Gader Pass at the counter/i)).toBeInTheDocument();
    });

    it('renders optional draw banner image when image_url is provided', () => {
        render(<DrawCard draw={{ ...sampleDraw, image_url: 'https://cdn.tagdeer.app/dinner.jpg' }} />);
        const img = screen.getByRole('img', { name: 'Dinner for two' });
        expect(img).toHaveAttribute('src', 'https://cdn.tagdeer.app/dinner.jpg');
    });
});
