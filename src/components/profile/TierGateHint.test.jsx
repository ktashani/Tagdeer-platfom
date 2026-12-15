import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { TierGateHint, describeMissing, tierHeading } from './TierGateHint';

vi.mock('@/context/TagdeerContext', () => ({ useTagdeer: () => ({ supabase: null, user: null }) }));

describe('TierGateHint', () => {
    it('describes each missing requirement', () => {
        expect(describeMissing({ kind: 'gader', need: 1000, have: 600 }, 'en')).toBe('Earn 400 more Gader');
        expect(describeMissing({ kind: 'phone_verified' }, 'en')).toBe('Verify your phone number');
        expect(describeMissing({ kind: 'account_days', need: 14, have: 13 }, 'en')).toBe('Your account turns 14 days old (1 day to go)');
        expect(describeMissing({ kind: 'businesses', need: 5, have: 2 }, 'en')).toBe('Rate 3 more different places (2 of 5)');
        expect(describeMissing({ kind: 'other' }, 'en')).toBeNull();
        expect(tierHeading('Silver', 'ar')).toBe('للوصول إلى فضي:');
    });

    it('lists what is left from a given status', () => {
        render(
            <TierGateHint
                lang="en"
                status={{
                    tier: 'Bronze', next_tier: 'Silver', gader: 1200,
                    missing: [{ kind: 'account_days', need: 14, have: 3 }, { kind: 'businesses', need: 5, have: 4 }],
                }}
            />
        );
        expect(screen.getByText('To reach Silver:')).toBeInTheDocument();
        expect(screen.getByText(/You have enough Gader/)).toBeInTheDocument();
        expect(screen.getByText(/11 days to go/)).toBeInTheDocument();
        expect(screen.getByText(/Rate 1 more different place/)).toBeInTheDocument();
    });
});
