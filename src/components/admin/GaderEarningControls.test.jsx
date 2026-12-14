import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import GaderEarningControls, {
    readSwitch,
    readCap,
    GADER_PAUSED_KEY,
    GADER_DAILY_CAP_KEY,
    GADER_WEEKLY_CAP_KEY,
} from './GaderEarningControls';

let config;
const mockUpsert = vi.fn();
const mockToast = vi.fn();

const supabase = {
    from: () => ({
        select: () => ({
            eq: (_col, key) => ({
                maybeSingle: () => Promise.resolve({ data: key in config ? { value: config[key] } : null, error: null }),
            }),
        }),
        upsert: (...args) => mockUpsert(...args),
    }),
};

describe('GaderEarningControls', () => {
    beforeEach(() => {
        config = { [GADER_PAUSED_KEY]: false, [GADER_DAILY_CAP_KEY]: 150, [GADER_WEEKLY_CAP_KEY]: 600 };
        mockUpsert.mockReset();
        mockUpsert.mockResolvedValue({ error: null });
        mockToast.mockReset();
        vi.spyOn(window, 'confirm').mockReturnValue(true);
    });

    it('reads switch and cap values safely', () => {
        expect(readSwitch(true)).toBe(true);
        expect(readSwitch('false')).toBe(false);
        expect(readSwitch(null)).toBe(false);
        expect(readCap(25, 150)).toBe(25);
        expect(readCap(null, 150)).toBe(150);
        expect(readCap('abc', 600)).toBe(600);
        expect(readCap(-1, 600)).toBe(600);
    });

    it('shows the current state and stops Gader earning after a confirm', async () => {
        render(<GaderEarningControls supabase={supabase} canEdit toast={mockToast} />);
        expect(await screen.findByText('Running')).toBeInTheDocument();
        await waitFor(() => expect(screen.getByLabelText('Max Gader earned per 24 hours')).toHaveValue(150));

        fireEvent.click(screen.getByRole('button', { name: 'Stop Gader earning' }));
        await waitFor(() =>
            expect(mockUpsert).toHaveBeenCalledWith([{ key: GADER_PAUSED_KEY, value: true }], { onConflict: 'key' })
        );
        expect(await screen.findByText('Stopped')).toBeInTheDocument();
        expect(mockToast).toHaveBeenCalledWith('Gader earning stopped', 'success');
    });

    it('saves new caps and refuses negative ones', async () => {
        render(<GaderEarningControls supabase={supabase} canEdit toast={mockToast} />);
        await waitFor(() => expect(screen.getByLabelText('Max Gader earned per 7 days')).toHaveValue(600));

        fireEvent.change(screen.getByLabelText('Max Gader earned per 24 hours'), { target: { value: '-5' } });
        fireEvent.click(screen.getByRole('button', { name: 'Save caps' }));
        expect(mockToast).toHaveBeenCalledWith('Caps must be zero or more', 'error');
        expect(mockUpsert).not.toHaveBeenCalled();

        fireEvent.change(screen.getByLabelText('Max Gader earned per 24 hours'), { target: { value: '100' } });
        fireEvent.change(screen.getByLabelText('Max Gader earned per 7 days'), { target: { value: '400' } });
        fireEvent.click(screen.getByRole('button', { name: 'Save caps' }));
        await waitFor(() =>
            expect(mockUpsert).toHaveBeenCalledWith(
                [
                    { key: GADER_DAILY_CAP_KEY, value: 100 },
                    { key: GADER_WEEKLY_CAP_KEY, value: 400 },
                ],
                { onConflict: 'key' }
            )
        );
    });

    it('is read-only for staff who cannot decide', async () => {
        config[GADER_PAUSED_KEY] = true;
        render(<GaderEarningControls supabase={supabase} canEdit={false} toast={mockToast} />);
        expect(await screen.findByText('Stopped')).toBeInTheDocument();
        expect(screen.queryByRole('button')).toBeNull();
        expect(screen.getByLabelText('Max Gader earned per 24 hours')).toBeDisabled();
    });
});
