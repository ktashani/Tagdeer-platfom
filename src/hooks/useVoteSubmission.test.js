import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useVoteSubmission } from './useVoteSubmission';

vi.mock('@/lib/fingerprint', () => ({
    getDeviceFingerprint: () => 'fp-test-123',
}));

vi.mock('@/lib/contentFilter', () => ({
    containsBadWords: () => false,
}));

describe('useVoteSubmission', () => {
    let showToast;
    let setShowLimitModal;
    let setBusinesses;
    let setAnonInteractions;
    let setUser;

    beforeEach(() => {
        showToast = vi.fn();
        setShowLimitModal = vi.fn();
        setBusinesses = vi.fn();
        setAnonInteractions = vi.fn();
        setUser = vi.fn();
        localStorage.clear();
    });

    it('opens limit modal on server anonymous_daily_limit error', async () => {
        const supabase = {
            rpc: vi.fn().mockResolvedValue({ data: { error: 'anonymous_daily_limit' }, error: null }),
        };

        const { result } = renderHook(() =>
            useVoteSubmission({
                user: null,
                supabase,
                lang: 'ar',
                anonInteractions: 5,
                setAnonInteractions,
                setUser,
                showToast,
                setShowLimitModal,
                setBusinesses,
            })
        );

        let outcome;
        await act(async () => {
            outcome = await result.current.submitVote('biz-1', 'recommend', 'Great!');
        });

        expect(outcome).toBe(false);
        expect(setShowLimitModal).toHaveBeenCalledWith(true);
        expect(showToast).not.toHaveBeenCalled();
    });

    it('returns phone_verification_required when Trust Shield rejects logged-in unverified user', async () => {
        const supabase = {
            rpc: vi.fn().mockResolvedValue({ data: { error: 'shield_requires_verification' }, error: null }),
        };

        const { result } = renderHook(() =>
            useVoteSubmission({
                user: { id: 'u-1', role: 'user', phone_verified: true },
                supabase,
                lang: 'en',
                anonInteractions: 0,
                setAnonInteractions,
                setUser,
                showToast,
                setShowLimitModal,
                setBusinesses,
            })
        );

        let outcome;
        await act(async () => {
            outcome = await result.current.submitVote('biz-1', 'complain', 'Issue', false);
        });

        expect(outcome).toEqual({ error: 'phone_verification_required' });
    });

    it('optimistically increments recommends counter and appends log on success', async () => {
        const supabase = {
            rpc: vi.fn().mockResolvedValue({
                data: {
                    log_id: 99,
                    weight: 0.25,
                    created_at: '2026-12-06T12:00:00.000Z',
                    reason_text: 'Excellent coffee',
                    profile_id: null,
                    fingerprint: 'fp-test-123',
                },
                error: null,
            }),
        };

        const { result } = renderHook(() =>
            useVoteSubmission({
                user: null,
                supabase,
                lang: 'en',
                anonInteractions: 0,
                setAnonInteractions,
                setUser,
                showToast,
                setShowLimitModal,
                setBusinesses,
            })
        );

        await act(async () => {
            await result.current.submitVote('biz-1', 'recommend', 'Excellent coffee', true);
        });

        expect(setBusinesses).toHaveBeenCalledTimes(1);
        const updater = setBusinesses.mock.calls[0][0];
        const nextState = updater([{ id: 'biz-1', recommends: 4, complains: 1, logs: [] }]);
        expect(nextState[0].recommends).toBe(5);
        expect(nextState[0].complains).toBe(1);
        expect(nextState[0].logs).toHaveLength(1);
        expect(nextState[0].logs[0].id).toBe(99);
    });

    it('sends the receipt photo key with a praise vote at a shop that asks for one (PL-2)', async () => {
        const supabase = {
            rpc: vi.fn().mockResolvedValue({ data: { error: 'shield_requires_receipt' }, error: null }),
        };
        const { result } = renderHook(() =>
            useVoteSubmission({
                user: { id: 'u-1', role: 'user', phone_verified: true, tos_accepted_at: '2026-01-01' },
                supabase, lang: 'en', anonInteractions: 0,
                setAnonInteractions, setUser, showToast, setShowLimitModal, setBusinesses,
            })
        );
        const key = 'review_receipts/0f0e0d0c-0b0a-0908-0706-050403020100.jpg';
        await act(async () => {
            await result.current.submitVote('biz-1', 'recommend', '', true, key);
        });
        const call = supabase.rpc.mock.calls.find((c) => c[0] === 'submit_vote');
        expect(call[1].p_interaction_type).toBe('recommend');
        expect(call[1].p_receipt_url).toBe(key);
    });
});
