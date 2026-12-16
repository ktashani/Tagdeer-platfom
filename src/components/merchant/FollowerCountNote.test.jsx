import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockRpc = vi.fn();
const mockSupabase = { rpc: (...args) => mockRpc(...args) };

vi.mock('@/context/TagdeerContext', () => ({
    useTagdeer: () => ({ supabase: mockSupabase }),
}));
vi.mock('next/link', () => ({
    default: ({ href, children, ...rest }) => <a href={href} {...rest}>{children}</a>,
}));

import FollowerCountNote from './FollowerCountNote';

describe('FollowerCountNote', () => {
    beforeEach(() => mockRpc.mockReset());

    it('shows the follower count only', async () => {
        mockRpc.mockResolvedValue({ data: { following: false, notify: false, follower_count: 7 }, error: null });
        render(<FollowerCountNote businessId="b1" lang="en" />);
        expect(await screen.findByText('7 followers')).toBeTruthy();
        expect(mockRpc).toHaveBeenCalledWith('business_follow_state', { p_business_id: 'b1' });
    });

    it('says one follower in Arabic', async () => {
        mockRpc.mockResolvedValue({ data: { follower_count: 1 }, error: null });
        render(<FollowerCountNote businessId="b1" lang="ar" />);
        expect(await screen.findByText('1 متابع')).toBeTruthy();
    });

    it('shows nothing when the count cannot be read', async () => {
        mockRpc.mockResolvedValue({ data: null, error: { message: 'x' } });
        const { container } = render(<FollowerCountNote businessId="b1" />);
        await waitFor(() => expect(mockRpc).toHaveBeenCalled());
        expect(container.innerHTML).toBe('');
    });
});
