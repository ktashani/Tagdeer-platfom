import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';

const mockRpc = vi.fn().mockResolvedValue({ data: { success: true, report_id: 'rep-1' }, error: null });

vi.mock('@/context/TagdeerContext', () => ({
    useTagdeer: () => ({
        supabase: { rpc: mockRpc },
    }),
}));

import ReportListingButton from './ReportListingButton';

describe('ReportListingButton', () => {
    it('opens modal with person_based pre-selected and submits report via submit_business_report RPC', async () => {
        render(<ReportListingButton businessId="biz-123" businessName="Test Person Record" isRTL={false} />);

        fireEvent.click(screen.getByRole('button', { name: /Report person-based/i }));
        expect(screen.getByRole('dialog')).toBeInTheDocument();

        const personRadio = screen.getByDisplayValue('person_based');
        expect(personRadio).toBeChecked();

        fireEvent.change(screen.getByLabelText(/Additional details/i), {
            target: { value: 'This is a private individual, not a business.' },
        });
        fireEvent.click(screen.getByRole('button', { name: /Submit Report/i }));

        await waitFor(() => {
            expect(mockRpc).toHaveBeenCalledWith('submit_business_report', {
                p_business_id: 'biz-123',
                p_reason: 'person_based',
                p_details: 'This is a private individual, not a business.',
                p_reporter_contact: null,
            });
        });

        expect(await screen.findByText(/Report Received/i)).toBeInTheDocument();
    });
});
