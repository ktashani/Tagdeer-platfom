import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const selectSpy = vi.fn();
const updateSpy = vi.fn();
const deleteSpy = vi.fn();

const mockFlaggedRows = [
  {
    id: 101,
    interaction_type: 'complain',
    reason_text: 'Prohibited spam content',
    flag_reason: 'content_filter: spam',
    is_flagged: true,
    created_at: '2026-05-20T12:00:00Z',
    business: { id: 'biz-1', name: 'Koffee Haus' },
  },
];

vi.mock('@/lib/supabaseClient', () => ({
  supabase: {
    from: vi.fn(() => ({
      select: (cols) => {
        selectSpy(cols);
        return {
          eq: () => ({
            order: () => ({
              limit: () => Promise.resolve({ data: mockFlaggedRows, error: null }),
            }),
          }),
        };
      },
      update: (payload) => {
        updateSpy(payload);
        return {
          eq: () => Promise.resolve({ error: null }),
        };
      },
      delete: () => {
        deleteSpy();
        return {
          eq: () => Promise.resolve({ error: null }),
        };
      },
    })),
  },
}));

import FlaggedContentQueue from './FlaggedContentQueue';

describe('FlaggedContentQueue', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('queries interaction_type and reason_text and renders flagged logs', async () => {
    render(<FlaggedContentQueue />);

    await waitFor(() => {
      expect(screen.getByText('Prohibited spam content')).toBeInTheDocument();
    });

    expect(screen.getByText('Koffee Haus')).toBeInTheDocument();
    expect(selectSpy).toHaveBeenCalledWith(expect.stringContaining('interaction_type'));
    expect(selectSpy).toHaveBeenCalledWith(expect.stringContaining('reason_text'));
  });

  it('clears a flagged log when Clear is clicked', async () => {
    render(<FlaggedContentQueue />);

    await waitFor(() => {
      expect(screen.getByText('Prohibited spam content')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Clear/i }));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith({ is_flagged: false, flag_reason: null });
      expect(screen.queryByText('Prohibited spam content')).not.toBeInTheDocument();
    });
  });

  it('deletes a flagged log when Delete is clicked', async () => {
    render(<FlaggedContentQueue />);

    await waitFor(() => {
      expect(screen.getByText('Prohibited spam content')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Delete/i }));

    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledTimes(1);
      expect(screen.queryByText('Prohibited spam content')).not.toBeInTheDocument();
    });
  });
});
