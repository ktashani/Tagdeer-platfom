import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MilestoneChecklist } from './MilestoneChecklist';

const barrier = { current: 120, required: 500, percentage: 24, meetsBarrier: false, meetsPhone: true };

function makeSupabase(result) {
    return { rpc: vi.fn().mockResolvedValue(result) };
}

describe('MilestoneChecklist', () => {
    beforeEach(() => vi.clearAllMocks());

    it('lists only milestones that pay, with no streaks', () => {
        render(<MilestoneChecklist user={{ id: 'u1' }} lang="en" barrierProgress={barrier} />);
        expect(screen.getByText('Verify Phone Number')).toBeInTheDocument();
        expect(screen.getByText('Rate 30 different places')).toBeInTheDocument();
        expect(screen.queryByText(/streak/i)).not.toBeInTheDocument();
    });

    it('shows the coupon level it is given, never a fixed 200', () => {
        render(<MilestoneChecklist user={{ id: 'u1' }} lang="en" barrierProgress={barrier} />);
        expect(screen.getByText('Collect 500 Gader to unlock rewards')).toBeInTheDocument();
        render(<MilestoneChecklist user={{ id: 'u1' }} lang="en" barrierProgress={{}} />);
        expect(screen.getAllByText('Collect 500 Gader to unlock rewards').length).toBe(2);
    });

    it('claims milestones on the server, marks them done and adds the Gader paid', async () => {
        const supabase = makeSupabase({
            data: {
                milestones: [
                    { key: 'phone_verified', bonus: 25, met: true, paid: true },
                    { key: 'profile_complete', bonus: 10, met: false, paid: false },
                    { key: 'places_5', bonus: 5, met: true, paid: true },
                    { key: 'places_15', bonus: 12, met: false, paid: false },
                    { key: 'places_30', bonus: 15, met: false, paid: false },
                ],
                newly_paid: [{ key: 'places_5', amount: 5 }],
            },
            error: null,
        });
        const setUser = vi.fn();
        render(<MilestoneChecklist user={{ id: 'u1', phone_verified: true }} lang="en" barrierProgress={barrier} supabase={supabase} setUser={setUser} />);

        await waitFor(() => expect(supabase.rpc).toHaveBeenCalledWith('claim_profile_milestones'));
        await waitFor(() => expect(screen.getByText('+12 Gader')).toBeInTheDocument());
        expect(screen.getByText(/2\/6 • \+30 Gader/)).toBeInTheDocument();

        expect(setUser).toHaveBeenCalledTimes(1);
        const update = setUser.mock.calls[0][0];
        expect(update({ id: 'u1', gader: 100 }).gader).toBe(105);
    });

    it('keeps the local view when the server says nothing new and adds no Gader', async () => {
        const supabase = makeSupabase({ data: { error: 'not_signed_in' }, error: null });
        const setUser = vi.fn();
        render(<MilestoneChecklist user={{ id: 'u1', phone_verified: true }} lang="ar" barrierProgress={barrier} supabase={supabase} setUser={setUser} />);
        await waitFor(() => expect(supabase.rpc).toHaveBeenCalled());
        expect(screen.getByText('قيّم 5 أماكن مختلفة')).toBeInTheDocument();
        expect(setUser).not.toHaveBeenCalled();
    });
});
