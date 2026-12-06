import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';

vi.mock('@/context/TagdeerContext', () => ({
    useTagdeer: () => ({
        supabase: {
            from: () => ({
                select: () => ({
                    order: () => ({
                        limit: () => Promise.resolve({ data: [], error: null }),
                    }),
                }),
            }),
        },
    }),
}));

vi.mock('@/components/admin/FlaggedContentQueue', () => ({
    default: () => <div data-testid="judge-queue">Flagged Content Queue Mounted</div>,
}));

import DisputesPage from './page';

describe('Admin Disputes & Judge Court page', () => {
    it('mounts FlaggedContentQueue ("The Judge") by default and switches cleanly to Resolution Threads', async () => {
        render(<DisputesPage />);

        expect(screen.getByText(/The Judge & Resolution Court/i)).toBeInTheDocument();
        expect(screen.getByTestId('judge-queue')).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: /Resolution Threads/i }));
        expect(await screen.findByText(/No resolution threads found/i)).toBeInTheDocument();
    });
});
