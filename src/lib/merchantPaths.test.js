import { describe, it, expect } from 'vitest';
import { merchantBase, merchantDashboardPath, merchantClaimStartUrl } from './merchantPaths';

describe('merchant portal paths', () => {
    it('stays short on the merchant subdomain', () => {
        expect(merchantBase('/login')).toBe('');
        expect(merchantDashboardPath(null, '/login')).toBe('/dashboard');
    });

    it('keeps the /merchant prefix on the main site', () => {
        expect(merchantBase('/merchant/login')).toBe('/merchant');
        expect(merchantBase('/merchantile')).toBe('');
        expect(merchantDashboardPath('spring', '/merchant/login')).toBe('/merchant/dashboard?trial_campaign=spring');
    });
});

describe('merchantClaimStartUrl', () => {
    const id = '3f2b8c1e-5a4d-4e8f-9b7a-1c2d3e4f5a6b';
    it('uses the merchant subdomain on the live site', () => {
        expect(merchantClaimStartUrl('tagdeer.app', id)).toBe(`https://merchant.tagdeer.app/login?claim=${id}`);
        expect(merchantClaimStartUrl('www.tagdeer.app', id)).toBe(`https://merchant.tagdeer.app/login?claim=${id}`);
    });
    it('stays on the same site elsewhere', () => {
        expect(merchantClaimStartUrl('staging.tagdeer.app', id)).toBe(`/merchant/login?claim=${id}`);
        expect(merchantClaimStartUrl('localhost:3000', id)).toBe(`/merchant/login?claim=${id}`);
        expect(merchantClaimStartUrl(undefined, id)).toBe(`/merchant/login?claim=${id}`);
    });
});
