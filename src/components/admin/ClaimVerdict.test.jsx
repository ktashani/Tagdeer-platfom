import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import ClaimVerdict from './ClaimVerdict';

describe('ClaimVerdict (claim review step A)', () => {
    it('offers approve, ask for document and reject on a claim under review', () => {
        render(<ClaimVerdict request={{ id: 'c1', status: 'pending' }} isSaving={false} onDecide={vi.fn()} />);
        expect(screen.getByRole('button', { name: /Approve/ })).toBeEnabled();
        expect(screen.getByRole('button', { name: /Ask for document/ })).toBeDisabled();
        expect(screen.getByRole('button', { name: /Reject/ })).toBeDisabled();
    });

    it('needs a note before asking for a document or rejecting, and sends it', () => {
        const onDecide = vi.fn();
        render(<ClaimVerdict request={{ id: 'c1', status: 'pending' }} isSaving={false} onDecide={onDecide} />);
        fireEvent.change(screen.getByLabelText(/Note to the owner/), { target: { value: 'The licence photo is blurry.' } });
        fireEvent.click(screen.getByRole('button', { name: /Reject/ }));
        expect(onDecide).toHaveBeenCalledWith('rejected', 'The licence photo is blurry.');
        fireEvent.click(screen.getByRole('button', { name: /Ask for document/ }));
        expect(onDecide).toHaveBeenCalledWith('missing_docs', 'The licence photo is blurry.');
    });

    it('approves without a note', () => {
        const onDecide = vi.fn();
        render(<ClaimVerdict request={{ id: 'c1', status: 'missing_docs' }} isSaving={false} onDecide={onDecide} />);
        expect(screen.queryByRole('button', { name: /Ask for document/ })).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: /Approve/ }));
        expect(onDecide).toHaveBeenCalledWith('approved', '');
    });

    it('shows nothing for a decided claim', () => {
        const { container } = render(<ClaimVerdict request={{ id: 'c1', status: 'approved' }} isSaving={false} onDecide={vi.fn()} />);
        expect(container).toBeEmptyDOMElement();
    });
});
