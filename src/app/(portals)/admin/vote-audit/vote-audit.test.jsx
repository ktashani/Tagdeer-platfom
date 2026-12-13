import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockRpc = vi.fn();
const mockToast = vi.fn();
const mockUpsert = vi.fn();
let mockSwitchValue = true;
let mockRole = 'admin';

const CASES = [
    {
        id: 'case-1',
        profile_id: 'aaaaaaaa-0000-0000-0000-000000000001',
        status: 'open',
        risk_score: 95,
        signal_types: ['coupon_then_vote', 'repeat_votes', 'shared_device'],
        signal_count: 4,
        meets_auto_ban_rule: true,
        opened_at: '2026-12-13T10:00:00Z',
        decision_note: null,
        profiles: { full_name: 'Sock Account', status: 'Active' },
    },
    {
        id: 'case-2',
        profile_id: 'aaaaaaaa-0000-0000-0000-000000000002',
        status: 'confirmed',
        risk_score: 90,
        signal_types: ['shared_device', 'repeat_votes', 'vote_burst'],
        signal_count: 3,
        meets_auto_ban_rule: true,
        decided_automatically: true,
        opened_at: '2026-12-13T09:00:00Z',
        decision_note: 'Auto-confirmed',
        profiles: { full_name: 'Auto Account', status: 'Banned' },
    },
];

const SIGNALS = [
    { id: 's1', profile_id: CASES[0].profile_id, signal_type: 'shared_device', evidence: { accounts: 3 } },
    { id: 's2', profile_id: CASES[0].profile_id, signal_type: 'repeat_votes', evidence: { votes: 3 } },
];

const casesQuery = (status) => ({
    order: () => ({
        limit: () => Promise.resolve({ data: CASES.filter((c) => c.status === status), error: null }),
    }),
});

const mockSupabase = {
    rpc: (...args) => mockRpc(...args),
    from: (table) => {
        if (table === 'platform_config') {
            return {
                select: () => ({
                    eq: () => ({ maybeSingle: () => Promise.resolve({ data: { value: mockSwitchValue }, error: null }) }),
                }),
                upsert: (...args) => mockUpsert(...args),
            };
        }
        return {
            select: () =>
                table === 'vote_audit_cases'
                    ? { eq: (_col, status) => casesQuery(status) }
                    : { in: () => Promise.resolve({ data: SIGNALS, error: null }) },
        };
    },
};
const mockContext = { showToast: (...args) => mockToast(...args), supabase: mockSupabase };

vi.mock('@/context/TagdeerContext', () => ({
    useTagdeer: () => mockContext,
}));

vi.mock('@/components/admin/AdminGuard', () => ({
    useAdminRole: () => ({ role: mockRole }),
}));

import VoteAuditPage, { isSwitchOn } from './page';

describe('Admin vote audit page', () => {
    beforeEach(() => {
        mockRpc.mockReset();
        mockToast.mockReset();
        mockUpsert.mockReset();
        mockSwitchValue = true;
        mockRole = 'admin';
        vi.spyOn(window, 'confirm').mockReturnValue(true);
    });

    it('lists open cases with their signals and confirms fraud with a note', async () => {
        mockRpc.mockResolvedValue({ data: { success: true }, error: null });
        render(<VoteAuditPage />);

        expect(await screen.findByText('Sock Account')).toBeInTheDocument();
        expect(screen.getByText('Risk 95')).toBeInTheDocument();
        expect(screen.getByText('Meets auto-ban rule')).toBeInTheDocument();
        expect(screen.getByText(/Shared device/)).toBeInTheDocument();
        expect(screen.getByText(/Repeated Tagdeer on one business/)).toBeInTheDocument();

        fireEvent.change(screen.getByPlaceholderText('Note (optional)'), { target: { value: 'same phone' } });
        fireEvent.click(screen.getByRole('button', { name: /Confirm fraud/i }));

        await waitFor(() => {
            expect(mockRpc).toHaveBeenCalledWith('admin_confirm_vote_fraud', {
                p_case_id: 'case-1',
                p_note: 'same phone',
            });
        });
        expect(mockToast).toHaveBeenCalledWith('Decision saved', 'success');
    });

    it('shows a server refusal as an error and runs the audit on demand', async () => {
        mockRpc.mockImplementation((fn) =>
            Promise.resolve(
                fn === 'run_vote_audit'
                    ? { data: { cases_opened: 2, new_signals: 5, auto_confirmed: 1 }, error: null }
                    : { data: { success: false, error: 'Only open cases can be dismissed' }, error: null }
            )
        );
        render(<VoteAuditPage />);
        await screen.findByText('Sock Account');

        fireEvent.click(screen.getByRole('button', { name: /Dismiss/i }));
        await waitFor(() => expect(mockToast).toHaveBeenCalledWith('Only open cases can be dismissed', 'error'));

        fireEvent.click(screen.getByRole('button', { name: /Run audit now/i }));
        await waitFor(() => expect(mockRpc).toHaveBeenCalledWith('run_vote_audit', { p_window_days: 30 }));
        await waitFor(() => expect(mockToast).toHaveBeenCalledWith('Audit done: 2 new cases, 5 new signals, 1 confirmed automatically', 'success'));
    });

    it('hides decision buttons from support agents and shows an empty state per tab', async () => {
        mockRole = 'support_agent';
        render(<VoteAuditPage />);
        await screen.findByText('Sock Account');
        expect(screen.queryByRole('button', { name: /Confirm fraud/i })).not.toBeInTheDocument();
        expect(screen.getByText(/Only admin and super admin can decide cases/)).toBeInTheDocument();

        expect(screen.queryByRole('button', { name: /Turn off/i })).not.toBeInTheDocument();

        fireEvent.click(screen.getByRole('tab', { name: 'Dismissed' }));
        expect(await screen.findByText('No dismissed cases.')).toBeInTheDocument();
    });

    it('marks automatic decisions and lets a decider turn auto-confirm off', async () => {
        mockUpsert.mockResolvedValue({ error: null });
        render(<VoteAuditPage />);
        await screen.findByText('Sock Account');

        fireEvent.click(screen.getByRole('tab', { name: 'Confirmed' }));
        expect(await screen.findByText('Auto Account')).toBeInTheDocument();
        expect(screen.getByText('Automatic')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /Reverse/i })).toBeInTheDocument();

        fireEvent.click(await screen.findByRole('button', { name: /Turn off/i }));
        await waitFor(() =>
            expect(mockUpsert).toHaveBeenCalledWith({ key: 'vote_audit_auto_confirm', value: false }, { onConflict: 'key' })
        );
        expect(await screen.findByRole('button', { name: /Turn on/i })).toBeInTheDocument();
        expect(mockToast).toHaveBeenCalledWith('Auto-confirm is off', 'success');
    });

    it('reads the auto-confirm switch the way the database does', () => {
        expect(isSwitchOn(undefined)).toBe(true);
        expect(isSwitchOn(true)).toBe(true);
        expect(isSwitchOn('on')).toBe(true);
        expect(isSwitchOn(false)).toBe(false);
        expect(isSwitchOn('false')).toBe(false);
    });
});
