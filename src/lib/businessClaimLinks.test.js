import { describe, it, expect } from 'vitest';
import {
    claimHref, saveClaimIntent, readClaimIntent, clearClaimIntent, isBusinessId,
    proofLabel, claimErrorMessage, mapAdminClaims,
} from './businessClaims';

const ID = '3f2b8c1e-5a4d-4e8f-9b7a-1c2d3e4f5a6b';

function memoryStorage() {
    const data = {};
    return {
        getItem: (k) => (k in data ? data[k] : null),
        setItem: (k, v) => { data[k] = String(v); },
        removeItem: (k) => { delete data[k]; },
        data,
    };
}

describe('claimHref', () => {
    it('sends a business with a storefront to its claim page', () => {
        expect(claimHref({ id: ID, storefront: { slug: 'al-amal-bakery' } })).toBe('/claim/al-amal-bakery');
        expect(claimHref({ id: ID, slug: 'شاي-زمان' })).toBe('/claim/' + encodeURIComponent('شاي-زمان'));
    });

    it('falls back to the merchant sign-in with the business id', () => {
        expect(claimHref({ id: ID })).toBe(`/merchant/login?claim=${ID}`);
        expect(claimHref({ id: ID, storefront: { slug: 'draft-shop', status: 'draft' } })).toBe(`/merchant/login?claim=${ID}`);
        expect(claimHref({ id: 'not-an-id' })).toBe('/merchant/login');
        expect(claimHref(null)).toBe('/merchant/login');
    });
});

describe('claim intent', () => {
    it('keeps the business id across the sign-in', () => {
        const s = memoryStorage();
        expect(saveClaimIntent(ID, s)).toBe(true);
        expect(readClaimIntent(s)).toBe(ID);
        clearClaimIntent(s);
        expect(readClaimIntent(s)).toBeNull();
    });

    it('ignores anything that is not a business id', () => {
        const s = memoryStorage();
        expect(saveClaimIntent('javascript:alert(1)', s)).toBe(false);
        s.setItem('tagdeer_claim_business', '{"id":"x","at":1}');
        expect(readClaimIntent(s)).toBeNull();
        s.setItem('tagdeer_claim_business', 'not json');
        expect(readClaimIntent(s)).toBeNull();
        expect(isBusinessId(ID)).toBe(true);
    });

    it('forgets a claim started more than a week ago', () => {
        const s = memoryStorage();
        saveClaimIntent(ID, s);
        const eightDays = Date.now() + 8 * 24 * 60 * 60 * 1000;
        expect(readClaimIntent(s, eightDays)).toBeNull();
    });

    it('works when storage is missing or blocked', () => {
        const blocked = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); }, removeItem() { throw new Error('blocked'); } };
        expect(saveClaimIntent(ID, blocked)).toBe(false);
        expect(readClaimIntent(blocked)).toBeNull();
        expect(() => clearClaimIntent(blocked)).not.toThrow();
        expect(readClaimIntent(null)).toBeNull();
    });
});

describe('proof and phone', () => {
    it('names the proof for the admin', () => {
        expect(proofLabel('shop_front')).toMatch(/Shop-front/);
        expect(proofLabel('licence')).toMatch(/Licence/);
        expect(proofLabel(undefined, 'ar')).toMatch(/الرخصة/);
    });

    it('explains the new database errors', () => {
        expect(claimErrorMessage({ message: 'PHONE_NOT_VERIFIED: x' }, 'en')).toMatch(/WhatsApp/);
        expect(claimErrorMessage({ message: 'PROOF_TYPE: x' }, 'ar')).toMatch(/واجهة/);
    });

    it('shows the admin the code, the proof and whether the phone is verified', () => {
        const [row] = mapAdminClaims(
            [{ id: 'c1', business_id: 'b1', user_id: 'u1', status: 'pending', proof_type: 'shop_front', claim_code: 'K7QX2M' }],
            [{ id: 'u1', full_name: 'Amal', phone_verified: true }],
        );
        expect(row.proofType).toBe('shop_front');
        expect(row.claimCode).toBe('K7QX2M');
        expect(row.phoneVerified).toBe(true);
    });
});
