import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';

// Any chain of supabase query calls ends in an empty answer.
function emptyQuery() {
    const result = { data: null, count: 0, error: null };
    const chain = new Proxy(function () {}, {
        get(_target, prop) {
            if (prop === 'then') return (resolve) => resolve(result);
            return () => chain;
        },
    });
    return chain;
}

const mockSupabase = {
    from: vi.fn(() => emptyQuery()),
    rpc: vi.fn(() => Promise.resolve({ data: null, error: null })),
    auth: { getSession: vi.fn(() => Promise.resolve({ data: { session: null } })) },
};
const stableUser = { id: 'merchant-1', role: 'merchant' };
const stableToast = vi.fn();
const t = (key, fallback) => fallback || key;

vi.mock('next/navigation', () => ({
    useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
    useSearchParams: () => new URLSearchParams('offer=a94a4c53574640f58ca9dac588643fa9f42391ce'),
}));

vi.mock('@/context/TagdeerContext', () => ({
    useTagdeer: () => ({
        supabase: mockSupabase, user: stableUser, showToast: stableToast, t,
        lang: 'ar', isRTL: true, loading: false, businesses: [], categories: [], regions: [],
    }),
}));

vi.mock('@/app/actions/storage', () => ({ getPresignedUploadUrl: vi.fn() }));
vi.mock('@/components/Auth/PhoneVerifyPrompt', () => ({ PhoneVerifyPrompt: () => null }));
vi.mock('@/components/merchant/ClaimInvitePanel', () => ({ default: () => <div>claim link panel</div> }));

import MerchantOnboarding from './page';

describe('Merchant onboarding', () => {
    it('opens from a free-plan offer link before the plan check has answered', () => {
        // Dec 17: the first render crashed because the location-limit screen
        // read the plan check's result before it existed.
        render(<MerchantOnboarding />);
        expect(screen.getByText('merchant_onboarding')).toBeTruthy();
    });
});
