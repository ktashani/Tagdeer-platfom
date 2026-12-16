import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockRpc = vi.fn();
const mockToast = vi.fn();
const mockSupabase = { rpc: (...args) => mockRpc(...args) };

vi.mock('@/context/TagdeerContext', () => ({
    useTagdeer: () => ({ supabase: mockSupabase, showToast: mockToast }),
}));

import PromotionCodeEditor from './PromotionCodeEditor';

describe('PromotionCodeEditor', () => {
    beforeEach(() => {
        mockRpc.mockReset();
        mockToast.mockReset();
    });

    it('shows the code and how often it was typed', () => {
        render(<PromotionCodeEditor programId="p1" code="SUMMER20" codeUses={4} lang="en" />);
        expect(screen.getByText('SUMMER20')).toBeTruthy();
        expect(screen.getByText(/typed 4 times/)).toBeTruthy();
    });

    it('adds a code and refreshes the list', async () => {
        const onChanged = vi.fn();
        mockRpc.mockResolvedValue({ data: { success: true, code: 'HELLO20' }, error: null });
        render(<PromotionCodeEditor programId="p1" lang="en" businessName="Cafe" onChanged={onChanged} />);
        fireEvent.click(screen.getByText('Add a code'));
        fireEvent.change(screen.getByLabelText('Code'), { target: { value: 'hello 20' } });
        fireEvent.click(screen.getByText('Save'));
        await waitFor(() => expect(onChanged).toHaveBeenCalled());
        expect(mockRpc).toHaveBeenCalledWith('set_promotion_code', { p_program_id: 'p1', p_code: 'HELLO20' });
    });

    it('explains a code that is already used', async () => {
        mockRpc.mockResolvedValue({ data: { success: false, error_code: 'code_taken' }, error: null });
        render(<PromotionCodeEditor programId="p1" code="OLD1" lang="en" />);
        fireEvent.click(screen.getByText('Change'));
        fireEvent.change(screen.getByLabelText('Code'), { target: { value: 'NEWCODE' } });
        fireEvent.click(screen.getByText('Save'));
        await waitFor(() => expect(mockToast).toHaveBeenCalledWith('You already use that code on another promotion.'));
    });

    it('offers no code on a welcome offer or a member-level offer', () => {
        const { container: a } = render(<PromotionCodeEditor programId="p1" firstVisitOnly lang="en" />);
        expect(a.textContent).toBe('');
        const { container: b } = render(<PromotionCodeEditor programId="p2" targetTier="GOLD_ONLY" lang="en" />);
        expect(b.textContent).toBe('');
    });
});
