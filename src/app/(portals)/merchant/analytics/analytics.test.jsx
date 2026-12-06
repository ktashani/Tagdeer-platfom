import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const fromSpy = vi.fn();
const selectSpy = vi.fn();

const mockLogs = [
  {
    id: 1,
    interaction_type: 'recommend',
    reason_text: 'Excellent espresso',
    created_at: '2026-12-01T10:00:00Z',
    profile_id: 'user-1',
    weight: 2.0,
    is_flagged: false,
  },
  {
    id: 2,
    interaction_type: 'complain',
    reason_text: 'Slow service',
    created_at: '2026-12-02T10:00:00Z',
    profile_id: null,
    weight: 0.25,
    is_flagged: false,
  },
];

const mockCoupons = [
  { id: 'c1', status: 'REDEEMED', created_at: '2026-12-01T11:00:00Z' },
  { id: 'c2', status: 'ACTIVE', created_at: '2026-12-02T11:00:00Z' },
];

function createMockSupabase() {
  return {
    auth: {
      getSession: vi.fn(() => Promise.resolve({ data: { session: { user: { id: 'merchant-1' } } } })),
    },
    from: vi.fn((table) => {
      fromSpy(table);
      return {
        select: (cols) => {
          selectSpy(table, cols);
          if (table === 'logs') {
            return {
              eq: () => ({
                gte: () => ({
                  order: () => Promise.resolve({ data: mockLogs, error: null }),
                }),
              }),
            };
          }
          if (table === 'user_coupons') {
            return {
              eq: () => ({
                gte: () => Promise.resolve({ data: mockCoupons, error: null }),
              }),
            };
          }
          return {
            eq: () => ({
              limit: () => ({
                maybeSingle: () =>
                  Promise.resolve({ data: { id: 'biz-1', name: 'Koffee Haus' }, error: null }),
              }),
            }),
          };
        },
      };
    }),
  };
}

let mockSupabase;

vi.mock('@/context/TagdeerContext', () => ({
  useTagdeer: () => ({ supabase: mockSupabase }),
}));

vi.mock('@/context/providers/ActiveBusinessProvider', () => ({
  useActiveBusiness: () => ({
    activeBusiness: { id: 'biz-1', name: 'Koffee Haus', display_score: 88 },
  }),
}));

vi.mock('@/lib/supabaseClient', () => ({
  get supabase() {
    return mockSupabase;
  },
}));

vi.mock('recharts', () => ({
  ResponsiveContainer: ({ children }) => <div data-testid="chart-container">{children}</div>,
  BarChart: ({ children }) => <div data-testid="bar-chart">{children}</div>,
  Bar: () => null,
  XAxis: () => null,
  YAxis: () => null,
  Tooltip: () => null,
  CartesianGrid: () => null,
}));

import AnalyticsPage from './page';

describe('Merchant AnalyticsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSupabase = createMockSupabase();
  });

  it('queries canonical log columns and merchant_coupons join and computes weighted Gader Index', async () => {
    render(<AnalyticsPage />);

    await waitFor(() => {
      expect(screen.getByText(/تحليلات Koffee Haus/)).toBeInTheDocument();
    });

    // Weighted Gader Index: 2.0 / (2.0 + 0.25) = 88.89 -> 89%
    expect(screen.getByText('89%')).toBeInTheDocument();
    expect(screen.getByText('Excellent espresso')).toBeInTheDocument();
    expect(screen.getByText(/نسبة الاستخدام: 50%/)).toBeInTheDocument();

    expect(selectSpy).toHaveBeenCalledWith(
      'logs',
      expect.stringContaining('interaction_type')
    );
    expect(selectSpy).toHaveBeenCalledWith(
      'user_coupons',
      expect.stringContaining('merchant_coupons!inner(business_id)')
    );
  });

  it('refetches analytics when switching period filter', async () => {
    render(<AnalyticsPage />);

    await waitFor(() => {
      expect(screen.getByText('89%')).toBeInTheDocument();
    });

    const initialCalls = fromSpy.mock.calls.length;
    fireEvent.click(screen.getByRole('button', { name: '7 أيام' }));

    await waitFor(() => {
      expect(fromSpy.mock.calls.length).toBeGreaterThan(initialCalls);
    });
  });
});
