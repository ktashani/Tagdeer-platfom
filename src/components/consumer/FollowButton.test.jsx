import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockRpc = vi.fn();
const mockLogin = vi.fn();
const mockToast = vi.fn();
const mockSupabase = { rpc: (...args) => mockRpc(...args) };
let mockUser = { id: 'u1' };

vi.mock('@/context/TagdeerContext', () => ({
    useTagdeer: () => ({
        supabase: mockSupabase,
        user: mockUser,
        setShowLoginModal: mockLogin,
        showToast: mockToast,
    }),
}));

import FollowButton, { followerCountText } from './FollowButton';

function rpcWith(state, after = {}) {
    mockRpc.mockImplementation((fn) => Promise.resolve(fn === 'business_follow_state'
        ? { data: state, error: null }
        : { data: { success: true, ...after }, error: null }));
}

describe('FollowButton', () => {
    beforeEach(() => {
        mockRpc.mockReset();
        mockLogin.mockReset();
        mockToast.mockReset();
        mockUser = { id: 'u1' };
    });

    it('hides small follower counts', () => {
        expect(followerCountText(3, true)).toBe('');
        expect(followerCountText(12, true)).toBe('12 متابع');
        expect(followerCountText(12, false)).toBe('12 followers');
    });

    it('follows a business', async () => {
        rpcWith({ following: false, notify: false, follower_count: 0 },
            { following: true, notify: true, follower_count: 1 });
        render(<FollowButton businessId="b1" isRTL={false} />);
        fireEvent.click(await screen.findByText('Follow'));
        await waitFor(() => expect(mockRpc).toHaveBeenCalledWith('follow_business', { p_business_id: 'b1' }));
        expect(await screen.findByText('Following')).toBeTruthy();
        expect(screen.getByTestId('follow-bell').getAttribute('aria-pressed')).toBe('true');
    });

    it('turns the bell off', async () => {
        rpcWith({ following: true, notify: true, follower_count: 15 },
            { following: true, notify: false, follower_count: 15 });
        render(<FollowButton businessId="b1" isRTL={false} />);
        expect(await screen.findByText('15 followers')).toBeTruthy();
        fireEvent.click(screen.getByTestId('follow-bell'));
        await waitFor(() => expect(mockRpc).toHaveBeenCalledWith('set_follow_notify', { p_business_id: 'b1', p_notify: false }));
        await waitFor(() => expect(screen.getByTestId('follow-bell').getAttribute('aria-pressed')).toBe('false'));
    });

    it('asks a visitor to sign in', async () => {
        mockUser = null;
        rpcWith({ following: false, notify: false, follower_count: 0 });
        render(<FollowButton businessId="b1" isRTL />);
        fireEvent.click(await screen.findByText('متابعة'));
        expect(mockLogin).toHaveBeenCalledWith(true);
        expect(mockRpc).not.toHaveBeenCalledWith('follow_business', expect.anything());
    });

    it('shows the error from the server', async () => {
        mockRpc.mockImplementation((fn) => Promise.resolve(fn === 'business_follow_state'
            ? { data: { following: false, notify: false, follower_count: 0 }, error: null }
            : { data: { success: false, error: 'Staff cannot follow their own business.' }, error: null }));
        render(<FollowButton businessId="b1" isRTL={false} />);
        fireEvent.click(await screen.findByText('Follow'));
        await waitFor(() => expect(mockToast).toHaveBeenCalledWith('Staff cannot follow their own business.'));
    });
});
