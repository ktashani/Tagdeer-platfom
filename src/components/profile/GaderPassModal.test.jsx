import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const mockRpc = vi.fn();

vi.mock('@/lib/supabaseClient', () => ({
    supabase: { rpc: (...args) => mockRpc(...args) },
}));

vi.mock('@/lib/fingerprint', () => ({
    getSignalFingerprint: () => 'sig-test',
}));

vi.mock('react-qr-code', () => ({
    default: ({ value }) => <div data-testid="qr" data-value={value} />,
}));

import { GaderPassModal, getGaderTierName } from './GaderPassModal';

describe('GaderPassModal', () => {
    beforeEach(() => {
        mockRpc.mockReset();
    });

    it('mounts and shows a server-issued, single-use pass', async () => {
        mockRpc.mockResolvedValue({
            data: { success: true, token: 'tok_ABCDEFGHIJKLMNOPQRSTUVWXYZ012', short_code: 'K7M2QX', expires_at: new Date().toISOString() },
            error: null,
        });

        render(<GaderPassModal user={{ id: 'u1', gader: 1200 }} lang="en" onClose={() => {}} />);

        await waitFor(() => expect(screen.getByTestId('qr')).toBeInTheDocument());
        expect(mockRpc).toHaveBeenCalledWith('issue_gader_pass_token', { p_device_fingerprint: 'sig-test' });
        expect(screen.getByTestId('qr').getAttribute('data-value')).toBe('https://tagdeer.app/verify-user/p-tok_ABCDEFGHIJKLMNOPQRSTUVWXYZ012');
        expect(screen.getByTestId('gader-pass-code')).toHaveTextContent('K7M2QX');
        // Never puts the raw user id in the QR any more
        expect(screen.getByTestId('qr').getAttribute('data-value')).not.toContain('u1');
        expect(screen.getByText('Silver')).toBeInTheDocument();
    });

    it('shows the error and retries', async () => {
        mockRpc
            .mockResolvedValueOnce({ data: { success: false, error: 'Too many pass refreshes. Try again later.' }, error: null })
            .mockResolvedValueOnce({ data: { success: true, token: 'tok_retry_ABCDEFGHIJKLMNOPQRSTU', short_code: 'ABCDEF' }, error: null });

        render(<GaderPassModal user={{ id: 'u1', gader: 0 }} lang="en" onClose={() => {}} />);

        await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Too many pass refreshes'));
        fireEvent.click(screen.getByText('Try again'));
        await waitFor(() => expect(screen.getByTestId('gader-pass-code')).toHaveTextContent('ABCDEF'));
        expect(mockRpc).toHaveBeenCalledTimes(2);
    });

    it('closes from the close button', async () => {
        mockRpc.mockResolvedValue({ data: { success: true, token: 't'.repeat(32), short_code: 'ABCDEF' }, error: null });
        const onClose = vi.fn();
        render(<GaderPassModal user={{ id: 'u1' }} lang="en" onClose={onClose} />);
        fireEvent.click(screen.getByLabelText('Close'));
        expect(onClose).toHaveBeenCalled();
    });
});

describe('getGaderTierName', () => {
    it('follows the Gader tier thresholds', () => {
        expect(getGaderTierName(0).name).toBe('Bronze');
        expect(getGaderTierName(999).name).toBe('Bronze');
        expect(getGaderTierName(1000).name).toBe('Silver');
        expect(getGaderTierName(5000).name).toBe('Gold');
        expect(getGaderTierName(20000).name).toBe('VIP');
    });
});
