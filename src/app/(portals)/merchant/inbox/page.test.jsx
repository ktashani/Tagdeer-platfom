import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import { createQueryMock } from '@/test-utils/supabaseQueryMock';

const queryMock = createQueryMock({
    merchant_coupons: [{ id: 'sorry-1', offer_type: 'fixed', discount_value: 5, distribution_rule: 'RESOLUTION_ONLY' }],
});

const stableCtx = {
    user: { id: 'owner-1' },
    businesses: [],
    supabase: { from: (...a) => queryMock.from(...a), rpc: vi.fn() },
    showToast: vi.fn(),
};
const stableBusiness = { activeBusiness: { id: 'biz-1', name: 'Cafe', logs: [] } };

vi.mock('@/context/TagdeerContext', () => ({ useTagdeer: () => stableCtx }));
vi.mock('@/context/providers/ActiveBusinessProvider', () => ({ useActiveBusiness: () => stableBusiness }));

import MerchantInbox from './page';

describe('Merchant inbox', () => {
    it('mounts and only offers apology (RESOLUTION_ONLY) campaigns', async () => {
        render(<MerchantInbox />);
        await waitFor(() => expect(queryMock.calls('merchant_coupons')).toContainEqual(['eq', 'distribution_rule', 'RESOLUTION_ONLY']));
        expect(queryMock.calls('merchant_coupons')).toContainEqual(['eq', 'business_id', 'biz-1']);
    });
});
