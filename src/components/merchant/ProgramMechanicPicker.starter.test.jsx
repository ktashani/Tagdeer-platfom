import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import ProgramMechanicPicker from './ProgramMechanicPicker';

describe('ProgramMechanicPicker starter stamps', () => {
    it('lets the merchant pick 0 to 2 free starter stamps for a stamp card', () => {
        const onChange = vi.fn();
        render(
            <ProgramMechanicPicker
                mechanic="stamp_card"
                rules={{ stamps_required: 10, card_validity_days: 90, starter_stamps: 1 }}
                distributionRule="VIP_SCAN"
                merchantTier="Pro"
                lang="en"
                onChange={onChange}
            />,
        );
        const select = screen.getByTestId('starter-stamps');
        expect(select).toHaveValue('1');
        expect(screen.getAllByRole('option', { hidden: true }).map((o) => o.textContent)).toEqual(expect.arrayContaining(['None', '1 stamp', '2 stamps']));
        fireEvent.change(select, { target: { value: '2' } });
        expect(onChange).toHaveBeenLastCalledWith({ rules: { stamps_required: 10, card_validity_days: 90, starter_stamps: 2 } });
    });

    it('does not show starter stamps for other programs', () => {
        render(<ProgramMechanicPicker mechanic="promotion" rules={{ per_person_limit: 1 }} distributionRule="VIP_SCAN" merchantTier="Pro" lang="en" onChange={() => {}} />);
        expect(screen.queryByTestId('starter-stamps')).not.toBeInTheDocument();
    });
});
