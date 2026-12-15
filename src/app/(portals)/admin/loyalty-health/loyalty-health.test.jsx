import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockRpc = vi.fn();
const mockToast = vi.fn();
let mockRole = 'admin';

const mockContext = { showToast: (...args) => mockToast(...args), supabase: { rpc: (...args) => mockRpc(...args) } };

vi.mock('@/context/TagdeerContext', () => ({
    useTagdeer: () => mockContext,
}));

vi.mock('@/components/admin/AdminGuard', () => ({
    useAdminRole: () => ({ role: mockRole }),
}));

// Charts need a real layout engine; the numbers are what is tested here.
vi.mock('recharts', () => {
    const Stub = ({ children }) => <div>{children}</div>;
    return { ResponsiveContainer: Stub, BarChart: Stub, Bar: () => null, XAxis: () => null, YAxis: () => null, Tooltip: () => null, CartesianGrid: () => null };
});

import LoyaltyHealthPage from './page';

const HEALTH = {
    today: '2026-12-15',
    from: '2026-11-15',
    last_computed_at: '2026-12-15T10:00:00Z',
    rows: [
        { day: '2026-12-14', metric: 'coupons_issued', dim: 'pool', value: 10 },
        { day: '2026-12-14', metric: 'coupons_redeemed', dim: 'pool', value: 4 },
        { day: '2026-12-14', metric: 'gader_earned', dim: 'vote', value: 120 },
        { day: '2026-12-14', metric: 'codes_available', dim: 'prog-1', value: 6 },
        { day: '2026-12-14', metric: 'codes_issued_7d', dim: 'prog-1', value: 14 },
    ],
    programs: [{ id: 'prog-1', title: 'Imported 10%', business: 'Cafe A', channel: 'pool' }],
    settings: { gader_daily_earn_cap: 80, gader_weekly_earn_cap: 300 },
};

describe('Admin loyalty health page (P7a)', () => {
    beforeEach(() => {
        mockRpc.mockReset();
        mockToast.mockReset();
        mockRole = 'admin';
    });

    it('loads 30 days and shows the funnel, pacing and code stock', async () => {
        mockRpc.mockResolvedValue({ data: HEALTH, error: null });
        render(<LoyaltyHealthPage />);

        const pool = await screen.findByTestId('funnel-pool');
        expect(pool).toHaveTextContent('Pool (Grow)');
        expect(pool).toHaveTextContent('10');
        expect(pool).toHaveTextContent('40%');
        expect(mockRpc).toHaveBeenCalledWith('admin_loyalty_health', { p_days: 30 });
        expect(screen.getByText(/default caps 80 a day, 300 a week/)).toBeInTheDocument();
        expect(screen.getByText('Imported 10%')).toBeInTheDocument();
        expect(screen.getByText('3')).toBeInTheDocument(); // 6 codes at 2 a day
    });

    it('switches range and recomputes today for an admin', async () => {
        mockRpc.mockImplementation((fn) =>
            Promise.resolve(fn === 'admin_refresh_loyalty_metrics' ? { data: { success: true }, error: null } : { data: HEALTH, error: null }),
        );
        render(<LoyaltyHealthPage />);
        await screen.findByTestId('funnel-pool');

        fireEvent.click(screen.getByRole('tab', { name: '7 days' }));
        await waitFor(() => expect(mockRpc).toHaveBeenCalledWith('admin_loyalty_health', { p_days: 7 }));

        fireEvent.click(screen.getByRole('button', { name: /Update today/ }));
        await waitFor(() => expect(mockRpc).toHaveBeenCalledWith('admin_refresh_loyalty_metrics'));
        await waitFor(() => expect(mockToast).toHaveBeenCalledWith("Today's numbers are updated", 'success'));
    });

    it('hides the update button from support staff', async () => {
        mockRole = 'support_agent';
        mockRpc.mockResolvedValue({ data: HEALTH, error: null });
        render(<LoyaltyHealthPage />);
        await screen.findByTestId('funnel-pool');
        expect(screen.queryByRole('button', { name: /Update today/ })).not.toBeInTheDocument();
    });

    it('says when there are no numbers yet', async () => {
        mockRpc.mockResolvedValue({ data: { ...HEALTH, rows: [] }, error: null });
        render(<LoyaltyHealthPage />);
        expect(await screen.findByText(/No numbers yet/)).toBeInTheDocument();
    });

    it('tells the admin when loading fails', async () => {
        mockRpc.mockResolvedValue({ data: { error: 'unauthorized' }, error: null });
        render(<LoyaltyHealthPage />);
        expect(await screen.findByText('The numbers could not be loaded.')).toBeInTheDocument();
        expect(mockToast).toHaveBeenCalledWith('Could not load loyalty numbers', 'error');
    });
});
