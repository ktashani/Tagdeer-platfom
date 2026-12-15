import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import ImportedCodesStock from './ImportedCodesStock';
import TillCodesDialog from './TillCodesDialog';
import RejectedCodesList from './RejectedCodesList';

function fileOf(text, name = 'codes.csv') {
    const file = new File([text], name, { type: 'text/csv' });
    if (typeof file.text !== 'function') file.text = () => Promise.resolve(text);
    return file;
}

describe('ImportedCodesStock', () => {
    const campaign = { id: 'mc-1', status: 'active' };

    it('shows the stock and a running-low badge', () => {
        render(<ImportedCodesStock campaign={campaign} stock={{ in_stock: 2, with_customers: 5, used_count: 1, running_low: true }} />);
        expect(screen.getByText('2 left · 5 with customers · 1 used')).toBeInTheDocument();
        expect(screen.getByText('Running low')).toBeInTheDocument();
    });

    it('says out of codes at zero', () => {
        render(<ImportedCodesStock campaign={campaign} stock={{ in_stock: 0, with_customers: 5, used_count: 1, running_low: true }} />);
        expect(screen.getByText('Out of codes')).toBeInTheDocument();
    });

    it('adds codes from a file and reports what happened', async () => {
        const rpc = vi.fn(() => Promise.resolve({ data: { success: true, added: 2, rejected_count: 1, rejected: [{ code: 'A', reason: 'already_imported' }], resumed: true } }));
        const showToast = vi.fn();
        const onChanged = vi.fn();
        render(<ImportedCodesStock campaign={campaign} stock={null} supabase={{ rpc }} showToast={showToast} onChanged={onChanged} />);
        fireEvent.change(screen.getByLabelText('Codes file'), { target: { files: [fileOf('A\nB\nC')] } });
        await waitFor(() => expect(rpc).toHaveBeenCalledWith('add_program_codes', { p_program_id: 'mc-1', p_codes: ['A', 'B', 'C'] }));
        await waitFor(() => expect(showToast).toHaveBeenCalledWith('Added 2 codes, 1 left out. The campaign is running again.'));
        expect(onChanged).toHaveBeenCalled();
        expect(screen.getByTestId('rejected-codes')).toHaveTextContent('Already in one of your campaigns');
    });

    it('offers no top-up on an ended campaign', () => {
        render(<ImportedCodesStock campaign={{ id: 'mc-2', status: 'expired' }} stock={null} />);
        expect(screen.queryByText('Add codes')).not.toBeInTheDocument();
    });
});

describe('TillCodesDialog', () => {
    it('sends the codes and shows the report', async () => {
        const rpc = vi.fn(() => Promise.resolve({ data: { success: true, redeemed: 1, taken_out_of_stock: 2, not_found: 0 } }));
        render(<TillCodesDialog businessId="b-1" supabase={{ rpc }} />);
        fireEvent.click(screen.getByRole('button', { name: /Codes used at your till/ }));
        fireEvent.change(await screen.findByLabelText('Used codes file'), { target: { files: [fileOf('X1\nX2\nX3')] } });
        await waitFor(() => expect(rpc).toHaveBeenCalledWith('mark_codes_used_at_till', { p_business_id: 'b-1', p_codes: ['X1', 'X2', 'X3'] }));
        const report = await screen.findByTestId('till-report');
        expect(report).toHaveTextContent('Marked as used for the customer who held it: 1');
        expect(report).toHaveTextContent('Taken out of stock (not given out yet): 2');
    });
});

describe('RejectedCodesList', () => {
    it('shows nothing when no code was left out', () => {
        const { container } = render(<RejectedCodesList rejected={[]} total={0} />);
        expect(container).toBeEmptyDOMElement();
    });
});
