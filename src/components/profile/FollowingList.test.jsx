import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockRpc = vi.fn();
const mockToast = vi.fn();
const mockSupabase = { rpc: (...args) => mockRpc(...args) };

vi.mock('@/context/TagdeerContext', () => ({
    useTagdeer: () => ({ supabase: mockSupabase, user: { id: 'u1' }, lang: 'en', showToast: mockToast }),
}));

vi.mock('next/link', () => ({
    default: ({ href, children, ...rest }) => <a href={href} {...rest}>{children}</a>,
}));

import FollowingList from './FollowingList';

const rows = [
    { business_id: 'b1', name: 'Cafe One', slug: 'cafe-one', notify: true, live_offers: 2 },
    { business_id: 'b2', name: 'Shop Two', slug: null, notify: false, live_offers: 0 },
];

describe('FollowingList', () => {
    beforeEach(() => {
        mockRpc.mockReset();
        mockToast.mockReset();
    });

    it('shows nothing when the member follows nobody', async () => {
        mockRpc.mockResolvedValue({ data: [], error: null });
        const { container } = render(<FollowingList />);
        await waitFor(() => expect(mockRpc).toHaveBeenCalledWith('get_my_follows'));
        expect(container.innerHTML).toBe('');
    });

    it('lists followed places with their live offers', async () => {
        mockRpc.mockResolvedValue({ data: rows, error: null });
        render(<FollowingList />);
        expect(await screen.findByText('Cafe One')).toBeTruthy();
        expect(screen.getByText('Cafe One').getAttribute('href')).toBe('/b/cafe-one');
        expect(screen.getByText('2 offers on now')).toBeTruthy();
        expect(screen.getByText('No offers right now')).toBeTruthy();
    });

    it('turns a bell on and unfollows', async () => {
        mockRpc.mockImplementation((fn, args) => {
            if (fn === 'get_my_follows') return Promise.resolve({ data: rows, error: null });
            if (fn === 'set_follow_notify') return Promise.resolve({ data: { success: true, following: true, notify: args.p_notify }, error: null });
            return Promise.resolve({ data: { success: true, following: false, notify: false }, error: null });
        });
        render(<FollowingList />);
        await screen.findByText('Shop Two');
        fireEvent.click(screen.getByTestId('follow-bell-b2'));
        await waitFor(() => expect(screen.getByTestId('follow-bell-b2').getAttribute('aria-pressed')).toBe('true'));
        fireEvent.click(screen.getByTestId('unfollow-b1'));
        await waitFor(() => expect(screen.queryByText('Cafe One')).toBeNull());
    });
});
