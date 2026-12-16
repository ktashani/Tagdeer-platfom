import { describe, it, expect } from 'vitest';
import {
    isOfferToken, saveOfferIntent, readOfferIntent, clearOfferIntent,
    offerLink, offerStartUrl, offerSummary, offerMessage, offerResultMessage,
    offerResultIsGood, funnelRate, offerBillingNote,
} from './planOffers';

const TOKEN = 'a'.repeat(40);

function memoryStorage() {
    const m = new Map();
    return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) };
}

describe('plan offers', () => {
    it('accepts only 40-character hex tokens', () => {
        expect(isOfferToken(TOKEN)).toBe(true);
        expect(isOfferToken('abc')).toBe(false);
        expect(isOfferToken(null)).toBe(false);
    });

    it('keeps the token across sign-in for a week', () => {
        const s = memoryStorage();
        expect(saveOfferIntent('bad', s)).toBe(false);
        expect(saveOfferIntent(TOKEN, s)).toBe(true);
        expect(readOfferIntent(s)).toBe(TOKEN);
        expect(readOfferIntent(s, Date.now() + 8 * 24 * 60 * 60 * 1000)).toBe(null);
        clearOfferIntent(s);
        expect(readOfferIntent(s)).toBe(null);
    });

    it('builds the public link from the admin host', () => {
        expect(offerLink('admin.tagdeer.app', TOKEN)).toBe(`https://tagdeer.app/offer/${TOKEN}`);
        expect(offerLink('localhost:3000', TOKEN)).toBe(`http://localhost:3000/offer/${TOKEN}`);
    });

    it('sends the live site to the merchant subdomain', () => {
        expect(offerStartUrl('tagdeer.app', TOKEN)).toBe(`https://merchant.tagdeer.app/login?offer=${TOKEN}`);
        expect(offerStartUrl('staging.example.app', TOKEN)).toBe(`/merchant/login?offer=${TOKEN}`);
    });

    it('describes the offer with the shop-facing plan name', () => {
        expect(offerSummary({ tier: 'Pro', months: 3 }, 'en')).toBe('Pro free for 3 months');
        expect(offerSummary({ tier: 'Enterprise', months: 1 }, 'en')).toContain('Business');
        expect(offerSummary({ tier: 'Pro', months: 2 }, 'ar')).toContain('شهرين');
        expect(offerMessage({ tier: 'Pro', months: 3, link: 'L' }, 'en')).toContain('nothing is charged');
    });

    it('explains every result', () => {
        expect(offerResultMessage('phone_used', 'en')).toMatch(/phone/);
        expect(offerResultMessage('nonsense', 'en')).toMatch(/not valid/);
        expect(offerResultIsGood('started')).toBe(true);
        expect(offerResultIsGood('full')).toBe(false);
    });

    it('works out funnel rates', () => {
        expect(funnelRate(1, 4)).toBe(25);
        expect(funnelRate(1, 0)).toBe(null);
    });
});

describe('offerBillingNote', () => {
    it('shows the end date while the free plan runs', () => {
        const note = offerBillingNote({ status: 'started', ends_at: '2027-03-01T10:00:00Z' }, 'Pro', 'en');
        expect(note).toContain('Free Pro until 1 March 2027');
        expect(note).toContain('Nothing is charged and nothing is deleted');
    });
    it('says the free plan ended', () => {
        const note = offerBillingNote({ status: 'ended', ends_at: '2027-03-01T10:00:00Z', ended_at: '2027-03-01T11:00:00Z' }, 'Enterprise', 'en');
        expect(note).toContain('Your free Business ended on 1 March 2027');
    });
    it('shows nothing for reserved or void rows', () => {
        expect(offerBillingNote({ status: 'reserved', ends_at: null }, 'Pro', 'en')).toBeNull();
        expect(offerBillingNote({ status: 'void', ends_at: '2027-03-01T10:00:00Z' }, 'Pro', 'en')).toBeNull();
        expect(offerBillingNote(null, 'Pro', 'en')).toBeNull();
    });
});
