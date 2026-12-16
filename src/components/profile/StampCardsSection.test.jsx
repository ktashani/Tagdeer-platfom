import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import StampCardsSection from './StampCardsSection';

const inDays = (n) => new Date(Date.now() + n * 86400000 + 3600000).toISOString();

const cards = [
    { id: 'c1', business_name: 'Cafe Tagdeer', offer_type: 'free_item', item_name: 'Free coffee', stamps_count: 3, stamps_required: 8, status: 'active', expires_at: inDays(10) },
    { id: 'c2', business_name: 'bakery', offer_type: 'percentage', discount_value: 20, stamps_count: 4, stamps_required: 6, status: 'active', expires_at: inDays(2) },
    { id: 'c3', business_name: 'Barber', offer_type: 'fixed', discount_value: 10, stamps_count: 5, stamps_required: 5, status: 'completed', expires_at: inDays(5) },
];

const supabaseWith = (data) => ({ rpc: vi.fn().mockResolvedValue({ data, error: null }) });

describe('StampCardsSection (swipe wallet)', () => {
    it('shows nothing when the member has no cards', async () => {
        const supabase = supabaseWith([]);
        render(<StampCardsSection supabase={supabase} userId="u1" lang="en" />);
        await waitFor(() => expect(supabase.rpc).toHaveBeenCalledWith('get_my_stamp_cards'));
        expect(screen.queryByTestId('stamp-cards')).not.toBeInTheDocument();
    });

    it('lays the cards out to swipe, with the business initial, stamps and days left', async () => {
        render(<StampCardsSection supabase={supabaseWith(cards)} userId="u1" lang="en" />);
        await waitFor(() => expect(screen.getByTestId('stamp-cards')).toBeInTheDocument());
        expect(screen.getAllByRole('listitem')).toHaveLength(3);
        expect(screen.getByTestId('stamp-card-c2')).toHaveTextContent('B');
        expect(screen.getByTestId('stamp-card-c1')).toHaveTextContent('5 more visits to go');
        expect(screen.getByTestId('stamp-card-days-c1')).toHaveTextContent('Ends in 10 days');
        expect(screen.getByTestId('stamp-card-days-c2')).toHaveTextContent('Ends in 2 days');
        expect(screen.queryByTestId('stamp-card-days-c3')).not.toBeInTheDocument();
        expect(screen.getByTestId('stamp-card-c3')).toHaveTextContent('Card full!');
        expect(screen.getAllByRole('progressbar')[0]).toHaveAttribute('aria-valuenow', '3');
    });

    it('moves between cards with the dots and says which card is showing', async () => {
        render(<StampCardsSection supabase={supabaseWith(cards)} userId="u1" lang="en" />);
        await waitFor(() => expect(screen.getByTestId('stamp-cards-count')).toHaveTextContent('1 of 3'));
        const tabs = screen.getAllByRole('tab');
        expect(tabs[0]).toHaveAttribute('aria-selected', 'true');
        fireEvent.click(tabs[2]);
        expect(screen.getByTestId('stamp-cards-count')).toHaveTextContent('3 of 3');
        expect(tabs[2]).toHaveAttribute('aria-selected', 'true');
    });

    it('shows the business logo, saved cards and starter stamps, and removes a saved card', async () => {
        const saved = {
            id: 'saved-p9', program_id: 'p9', business_name: 'Juice Bar', business_logo_url: 'https://example.test/logo.png',
            offer_type: 'free_item', item_name: 'Juice', stamps_count: 1, stamps_required: 6, starter_stamps: 1,
            status: 'saved', expires_at: null,
        };
        const supabase = {
            rpc: vi.fn((fn) => Promise.resolve(fn === 'get_my_stamp_cards'
                ? { data: [cards[0], saved], error: null }
                : { data: { success: true }, error: null })),
        };
        render(<StampCardsSection supabase={supabase} userId="u1" lang="en" />);
        await waitFor(() => expect(screen.getByTestId('stamp-card-saved-p9')).toBeInTheDocument());
        expect(screen.getByTestId('stamp-card-logo-saved-p9')).toHaveAttribute('src', 'https://example.test/logo.png');
        expect(screen.getByTestId('stamp-card-saved-p9')).toHaveTextContent('Your first visit starts this card');
        expect(screen.getByTestId('stamp-card-starter-saved-p9')).toHaveTextContent('Includes 1 free starter stamp');
        expect(screen.queryByTestId('stamp-card-days-saved-p9')).not.toBeInTheDocument();
        expect(screen.queryByTestId('stamp-card-remove-c1')).not.toBeInTheDocument();

        fireEvent.click(screen.getByTestId('stamp-card-remove-saved-p9'));
        await waitFor(() => expect(screen.queryByTestId('stamp-card-saved-p9')).not.toBeInTheDocument());
        expect(supabase.rpc).toHaveBeenCalledWith('remove_saved_stamp_card', { p_program_id: 'p9' });
    });

    it('speaks Arabic', async () => {
        render(<StampCardsSection supabase={supabaseWith([cards[1]])} userId="u1" lang="ar" />);
        await waitFor(() => expect(screen.getByText('بطاقات الأختام')).toBeInTheDocument());
        expect(screen.getByTestId('stamp-card-days-c2')).toHaveTextContent('تنتهي بعد يومين');
        expect(screen.queryByRole('tab')).not.toBeInTheDocument();
    });
});
