import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import TierRulesControls, { toForm, buildRows, TIER_KEYS, DEFAULT_TIER_RULES } from './TierRulesControls';

let config;
const mockUpsert = vi.fn();
const mockToast = vi.fn();

const supabase = {
    from: () => ({
        select: () => ({
            eq: (_col, key) => ({
                maybeSingle: () => Promise.resolve({ data: key in config ? { value: config[key] } : null, error: null }),
            }),
        }),
        upsert: (...args) => mockUpsert(...args),
    }),
};

const valueOf = (rows, key) => rows.find((r) => r.key === key).value;

describe('TierRulesControls helpers', () => {
    it('falls back to the defaults when nothing is stored', () => {
        const form = toForm({});
        expect(form['VIP.gader']).toBe('30000');
        expect(form['Silver.businesses']).toBe('5');
        expect(form['Gold.daily']).toBe('120');
        expect(form['Bronze.pool']).toBe('1');
        expect(form.earlyMinTier).toBe('Gold');
        expect(form.minRewardGader).toBe('500');
        expect(form.commentGader).toBe('5');
        expect(form.commentWeight).toBe('1.25');
        expect(form.commentMinChars).toBe('30');
    });

    it('keeps keys it does not edit when building rows', () => {
        const stored = { ...DEFAULT_TIER_RULES, thresholds: { ...DEFAULT_TIER_RULES.thresholds, guest: 0 } };
        const form = { ...toForm(stored), 'VIP.gader': '40000', 'Silver.vote': '6' };
        const { rows, error } = buildRows(form, stored);
        expect(error).toBeUndefined();
        expect(valueOf(rows, TIER_KEYS.thresholds)).toMatchObject({ guest: 0, vip: 40000 });
        expect(valueOf(rows, TIER_KEYS.voteGader)).toMatchObject({ Guest: 10, Silver: 6 });
        expect(valueOf(rows, TIER_KEYS.gates).silver.phone_verified).toBe(true);
        expect(rows).toHaveLength(9);
        expect(valueOf(rows, TIER_KEYS.commentBonus)).toEqual({ gader: 5, weight: 1.25, min_chars: 30 });
        expect(valueOf(rows, TIER_KEYS.minRewardGader)).toBe(500);
    });

    it('rejects negative values and tiers out of order', () => {
        expect(buildRows({ ...toForm({}), 'Gold.daily': '-1' }).error).toMatch(/zero or more/);
        expect(buildRows({ ...toForm({}), 'Gold.gader': '900' }).error).toMatch(/more Gader/);
        expect(buildRows({ ...toForm({}), commentWeight: '0.5' }).error).toMatch(/between 1 and 3/);
        expect(buildRows({ ...toForm({}), commentGader: '500' }).error).toMatch(/100 at most/);
    });
});

describe('TierRulesControls', () => {
    beforeEach(() => {
        config = { [TIER_KEYS.thresholds]: { guest: 0, bronze: 20, silver: 1000, gold: 5000, vip: 30000 } };
        mockUpsert.mockReset();
        mockUpsert.mockResolvedValue({ error: null });
        mockToast.mockReset();
    });

    it('saves edited values to platform_config', async () => {
        render(<TierRulesControls supabase={supabase} canEdit toast={mockToast} />);
        const vip = await screen.findByLabelText('VIP Gader needed');
        await waitFor(() => expect(vip).toHaveValue(30000));
        fireEvent.change(vip, { target: { value: '35000' } });
        fireEvent.change(screen.getByLabelText('Silver Pool coupons a week'), { target: { value: '3' } });
        fireEvent.change(screen.getByLabelText('Gader needed for pool coupons'), { target: { value: '650' } });
        fireEvent.change(screen.getByLabelText('Extra Gader for a real comment'), { target: { value: '8' } });
        fireEvent.change(screen.getByLabelText('Score weight for a real comment'), { target: { value: '1.5' } });
        fireEvent.click(screen.getByText('Save tier rules'));
        await waitFor(() => expect(mockUpsert).toHaveBeenCalled());
        const [rows, opts] = mockUpsert.mock.calls[0];
        expect(opts).toEqual({ onConflict: 'key' });
        expect(valueOf(rows, TIER_KEYS.thresholds).vip).toBe(35000);
        expect(valueOf(rows, TIER_KEYS.poolPerWeek).Silver).toBe(3);
        expect(valueOf(rows, TIER_KEYS.minRewardGader)).toBe(650);
        expect(valueOf(rows, TIER_KEYS.commentBonus)).toEqual({ gader: 8, weight: 1.5, min_chars: 30 });
        expect(mockToast).toHaveBeenCalledWith('Tier rules saved', 'success');
    });

    it('is read-only without edit rights', async () => {
        render(<TierRulesControls supabase={supabase} canEdit={false} toast={mockToast} />);
        expect(await screen.findByLabelText('VIP Gader needed')).toBeDisabled();
        expect(screen.queryByText('Save tier rules')).toBeNull();
    });
});
