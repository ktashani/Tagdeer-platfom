import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import ProgramMechanicPicker from './ProgramMechanicPicker';

function renderPicker(props = {}) {
    const onChange = vi.fn();
    render(
        <ProgramMechanicPicker
            mechanic="promotion"
            rules={{ per_person_limit: 1 }}
            distributionRule="VIP_SCAN"
            merchantTier="Pro"
            lang="en"
            onChange={onChange}
            {...props}
        />,
    );
    return onChange;
}

describe('ProgramMechanicPicker welcome and quiet-hours rules', () => {
    it('offers the welcome and quiet-hours rules on walk-in promotions', () => {
        const onChange = renderPicker();
        expect(screen.getByTestId('timing-rules')).toBeInTheDocument();

        fireEvent.click(screen.getByTestId('first-visit-only'));
        expect(onChange).toHaveBeenLastCalledWith({ rules: { per_person_limit: 1, first_visit_only: true } });

        fireEvent.click(screen.getByTestId('hours-enabled'));
        expect(onChange).toHaveBeenLastCalledWith({
            rules: { per_person_limit: 1, hours_enabled: true, hours_from: 14, hours_to: 17 },
        });
    });

    it('lets the merchant pick the hours once quiet hours are on', () => {
        const onChange = renderPicker({ rules: { per_person_limit: 1, hours_enabled: true, hours_from: 14, hours_to: 17 } });
        fireEvent.change(screen.getByLabelText('Until'), { target: { value: '18' } });
        expect(onChange).toHaveBeenLastCalledWith({
            rules: { per_person_limit: 1, hours_enabled: true, hours_from: 14, hours_to: 18 },
        });
    });

    it('hides the rules for pool promotions', () => {
        renderPicker({ distributionRule: 'PUBLIC_POOL' });
        expect(screen.queryByTestId('timing-rules')).not.toBeInTheDocument();
    });

    it('hides the rules for stamp cards', () => {
        renderPicker({ mechanic: 'stamp_card', rules: { stamps_required: 10, card_validity_days: 90 } });
        expect(screen.queryByTestId('timing-rules')).not.toBeInTheDocument();
    });

    it('speaks Arabic', () => {
        renderPicker({ lang: 'ar' });
        expect(screen.getByText('عرض ترحيبي: لأول زيارة فقط')).toBeInTheDocument();
    });
});
