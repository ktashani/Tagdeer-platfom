import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { LogHistory } from './LogHistory';

vi.mock('@/lib/supabaseClient', () => ({
    supabase: {
        from: vi.fn(() => ({
            delete: vi.fn(() => ({
                eq: vi.fn(() => Promise.resolve({ error: null })),
            })),
        })),
    },
}));

vi.mock('./WalletTab', () => ({
    WalletTab: () => <div data-testid="wallet-tab">Wallet</div>,
}));

describe('LogHistory Component', () => {
    const baseProps = {
        user: { id: 'user-1' },
        displayLogs: [
            {
                id: 1,
                business: 'Koffee Haus',
                date: '2026-05-20T10:00:00Z',
                type: 'recommend',
                text: 'Great service',
                weight: 1.5,
            },
        ],
        historyLogs: [],
        setHistoryLogs: vi.fn(),
        isLoadingLogs: false,
        isRTL: false,
        t: (key) => key,
        lang: 'en',
        setActiveTab: vi.fn(),
        setToastMessage: vi.fn(),
        currentPage: 1,
        setCurrentPage: vi.fn(),
        totalLogsCount: 1,
        setTotalLogsCount: vi.fn(),
        PAGE_SIZE: 5,
        searchQuery: '',
        setSearchQuery: vi.fn(),
        filterType: 'all',
        setFilterType: vi.fn(),
    };

    it('renders log entries with impact weight', () => {
        render(<LogHistory {...baseProps} />);
        expect(screen.getByText('Koffee Haus')).toBeInTheDocument();
        expect(screen.getByText('Great service')).toBeInTheDocument();
        expect(screen.getByText(/1\.5x Impact/i)).toBeInTheDocument();
    });

    it('uses DB-aligned interaction_type values ("all", "recommend", "complain") when clicking filters', () => {
        const setFilterType = vi.fn();
        render(<LogHistory {...baseProps} setFilterType={setFilterType} />);

        fireEvent.click(screen.getByRole('button', { name: /Complained/i }));
        expect(setFilterType).toHaveBeenCalledWith('complain');

        fireEvent.click(screen.getByRole('button', { name: /Recommended/i }));
        expect(setFilterType).toHaveBeenCalledWith('recommend');

        fireEvent.click(screen.getByRole('button', { name: /^All$/i }));
        expect(setFilterType).toHaveBeenCalledWith('all');
    });

    it('updates searchQuery on input change', () => {
        const setSearchQuery = vi.fn();
        render(<LogHistory {...baseProps} setSearchQuery={setSearchQuery} />);

        const input = screen.getByPlaceholderText('Search evaluations...');
        fireEvent.change(input, { target: { value: 'Koffee' } });
        expect(setSearchQuery).toHaveBeenCalledWith('Koffee');
    });
});
