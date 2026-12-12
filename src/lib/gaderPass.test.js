import { describe, it, expect } from 'vitest';
import { parseScanInput, describeSkippedGader, campaignLabel, clampValidityDays } from './gaderPass';

const TOKEN = 'Abc_def-GHIjklMNOpqrSTUvwxYZ012345';

describe('parseScanInput', () => {
    it('reads a live pass QR URL', () => {
        expect(parseScanInput(`https://tagdeer.app/verify-user/p-${TOKEN}`)).toEqual({ kind: 'pass', pass: TOKEN });
    });

    it('reads a raw token and a p- token', () => {
        expect(parseScanInput(TOKEN)).toEqual({ kind: 'pass', pass: TOKEN });
        expect(parseScanInput(`p-${TOKEN}`)).toEqual({ kind: 'pass', pass: TOKEN });
    });

    it('reads a 6-character short code, case-insensitively', () => {
        expect(parseScanInput('k7m2qx')).toEqual({ kind: 'pass', pass: 'K7M2QX' });
        expect(parseScanInput(' K7M2QX ')).toEqual({ kind: 'pass', pass: 'K7M2QX' });
    });

    it('reads coupon serials and redeem links', () => {
        expect(parseScanInput('TAG-CAF-123456')).toEqual({ kind: 'coupon', serial: 'TAG-CAF-123456' });
        expect(parseScanInput('tag-caf-123456')).toEqual({ kind: 'coupon', serial: 'TAG-CAF-123456' });
        expect(parseScanInput('https://tagdeer.app/redeem/TAG-CAF-123456?x=1')).toEqual({ kind: 'coupon', serial: 'TAG-CAF-123456' });
    });

    it('rejects the old unsigned pass formats', () => {
        const legacyToken = btoa(JSON.stringify({ id: 'x', exp: Date.now() + 60000 }));
        expect(parseScanInput(`https://tagdeer.app/verify-user/t=${legacyToken}`).kind).toBe('legacy');
        expect(parseScanInput('https://tagdeer.app/verify-user/1b4e28ba-2fa1-11d2-883f-0016d3cca427').kind).toBe('legacy');
        expect(parseScanInput('1b4e28ba-2fa1-11d2-883f-0016d3cca427').kind).toBe('legacy');
        expect(parseScanInput('VIP-12345').kind).toBe('legacy');
    });

    it('rejects junk', () => {
        expect(parseScanInput('').kind).toBe('invalid');
        expect(parseScanInput('hello world').kind).toBe('invalid');
        expect(parseScanInput('ABC10O').kind).toBe('invalid'); // 0/O/1 are not in the short-code alphabet
    });
});

describe('describeSkippedGader', () => {
    it('explains each anti-farm reason in both languages', () => {
        expect(describeSkippedGader('same_business_7_days')).toMatch(/7 days/);
        expect(describeSkippedGader('device_account_limit', true)).toMatch(/الجهاز/);
        expect(describeSkippedGader('unknown')).toMatch(/no Gader/);
    });
});

describe('campaignLabel', () => {
    it('labels each offer type', () => {
        expect(campaignLabel({ offer_type: 'percentage', discount_value: 10 })).toBe('10% Off');
        expect(campaignLabel({ offer_type: 'fixed', discount_value: 5 })).toBe('5 LYD Off');
        expect(campaignLabel({ offer_type: 'free_item', item_name: 'Coffee' })).toBe('Coffee');
    });
});

describe('clampValidityDays', () => {
    it('keeps wallet validity between 3 and 90 days, 14 by default', () => {
        expect(clampValidityDays('')).toBe(14);
        expect(clampValidityDays('1')).toBe(3);
        expect(clampValidityDays('200')).toBe(90);
        expect(clampValidityDays('30')).toBe(30);
    });
});
