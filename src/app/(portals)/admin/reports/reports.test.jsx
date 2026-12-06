import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const tablesQueried = [];

function createMockSupabase() {
  return {
    from: vi.fn((table) => {
      tablesQueried.push(table);
      return {
        select: (cols, opts) => {
          if (opts?.head) {
            if (table === 'profiles') return Promise.resolve({ count: 120, error: null });
            if (table === 'logs') return Promise.resolve({ count: 450, error: null });
            if (table === 'resolution_threads') return Promise.resolve({ count: 14, error: null });
            if (table === 'user_coupons') {
              return {
                eq: () => Promise.resolve({ count: 32, error: null }),
              };
            }
          }
          if (table === 'businesses') {
            return Promise.resolve({
              data: [{ display_score: 80, shadow_score: 80 }, { display_score: 90, shadow_score: 90 }],
              error: null,
            });
          }
          if (table === 'profiles') {
            return {
              order: () => ({
                limit: () =>
                  Promise.resolve({
                    data: [{ created_at: '2026-11-15T10:00:00Z' }, { created_at: '2026-12-01T10:00:00Z' }],
                    error: null,
                  }),
              }),
            };
          }
          if (table === 'logs') {
            return {
              order: () => ({
                limit: () =>
                  Promise.resolve({
                    data: [
                      { created_at: '2026-12-01T10:00:00Z', interaction_type: 'recommend', is_flagged: false },
                      { created_at: '2026-12-02T10:00:00Z', interaction_type: 'complain', is_flagged: false },
                    ],
                    error: null,
                  }),
              }),
            };
          }
          return Promise.resolve({ data: [], error: null });
        },
      };
    }),
  };
}

let mockSupabase;

vi.mock('@/context/TagdeerContext', () => ({
  useTagdeer: () => ({ supabase: mockSupabase }),
}));

vi.mock('recharts', () => ({
  ResponsiveContainer: ({ children }) => <div data-testid="recharts-responsive">{children}</div>,
  BarChart: ({ children }) => <div data-testid="recharts-bar">{children}</div>,
  AreaChart: ({ children }) => <div data-testid="recharts-area">{children}</div>,
  Bar: () => null,
  Area: () => null,
  XAxis: () => null,
  YAxis: () => null,
  Tooltip: () => null,
  CartesianGrid: () => null,
}));

import ReportsPage from './page';

describe('Admin ReportsPage', () => {
  beforeEach(() => {
    tablesQueried.length = 0;
    mockSupabase = createMockSupabase();
  });

  it('queries live tables (resolution_threads, user_coupons, businesses) and renders metrics', async () => {
    render(<ReportsPage />);

    await waitFor(() => {
      expect(screen.getByText('85')).toBeInTheDocument();
    });

    expect(screen.getByText('120')).toBeInTheDocument();
    expect(screen.getByText('450')).toBeInTheDocument();
    expect(screen.getByText('14')).toBeInTheDocument();
    expect(screen.getByText('32')).toBeInTheDocument();

    expect(tablesQueried).toContain('resolution_threads');
    expect(tablesQueried).toContain('user_coupons');
    expect(tablesQueried).toContain('businesses');
    expect(tablesQueried).not.toContain('disputes');
    expect(tablesQueried).not.toContain('coupon_redemptions');
  });

  it('changes timeframe selection cleanly', async () => {
    render(<ReportsPage />);

    await waitFor(() => {
      expect(screen.getByText('85')).toBeInTheDocument();
    });

    const select = screen.getByLabelText('Timeframe');
    fireEvent.change(select, { target: { value: 'ytd' } });
    expect(select.value).toBe('ytd');
  });
});
