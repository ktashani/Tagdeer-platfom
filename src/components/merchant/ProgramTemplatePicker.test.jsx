import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import ProgramTemplatePicker from './ProgramTemplatePicker';

describe('ProgramTemplatePicker', () => {
    it('lists the cafe programs for the Counter tab and applies one', () => {
        const onApply = vi.fn();
        render(<ProgramTemplatePicker category="Cafes" family="counter" merchantTier="Pro" lang="en" onApply={onApply} />);
        expect(screen.getByText('Start from a template for your business')).toBeInTheDocument();
        expect(screen.getByTestId('template-cafe_stamp_card')).toHaveTextContent('8 visits for a free drink');
        fireEvent.click(screen.getByTestId('template-use-cafe_stamp_card'));
        expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ id: 'cafe_stamp_card' }));
    });

    it('shows Pro programs as locked on the Free plan', () => {
        render(<ProgramTemplatePicker category="Cafes" family="counter" merchantTier="Free" lang="ar" />);
        expect(screen.getByTestId('template-locked-cafe_stamp_card')).toHaveTextContent('متاح في باقة Pro');
        expect(screen.queryByTestId('template-use-cafe_stamp_card')).not.toBeInTheDocument();
        expect(screen.getByText('ابدأ من قالب يناسب نشاطك')).toBeInTheDocument();
    });

    it('marks the template that filled the form', () => {
        render(<ProgramTemplatePicker category="Cafes" family="grow" merchantTier="Free" lang="en" appliedId="pool_coupon" onApply={() => {}} />);
        expect(screen.getByTestId('template-use-pool_coupon')).toHaveTextContent('Form filled, change anything you like');
    });
});
