import { describe, it, expect } from 'vitest';
import {
    isInviteToken, saveInviteIntent, readInviteIntent, clearInviteIntent,
    claimInviteLink, claimInviteMessage, inviteStatus, inviteFunnel, claimErrorMessage,
} from './businessClaims';
import { merchantInviteStartUrl, isLinkPreviewAgent } from './merchantPaths';

const TOKEN = 'a'.repeat(20) + '0123456789abcdef0123';

function memoryStorage() {
    const data = {};
    return {
        getItem: (k) => (k in data ? data[k] : null),
        setItem: (k, v) => { data[k] = String(v); },
        removeItem: (k) => { delete data[k]; },
    };
}

describe('claim link tokens', () => {
    it('accepts only 40 lower-case hex characters', () => {
        expect(isInviteToken(TOKEN)).toBe(true);
        expect(isInviteToken(TOKEN.toUpperCase())).toBe(false);
        expect(isInviteToken(TOKEN.slice(1))).toBe(false);
        expect(isInviteToken(`${TOKEN}0`)).toBe(false);
        expect(isInviteToken(null)).toBe(false);
    });

    it('remembers a link through sign-in for a week', () => {
        const s = memoryStorage();
        expect(saveInviteIntent(TOKEN, s)).toBe(true);
        expect(readInviteIntent(s)).toBe(TOKEN);
        expect(readInviteIntent(s, Date.now() + 8 * 24 * 60 * 60 * 1000)).toBeNull();
        clearInviteIntent(s);
        expect(readInviteIntent(s)).toBeNull();
    });

    it('ignores a bad token', () => {
        const s = memoryStorage();
        expect(saveInviteIntent('../../evil', s)).toBe(false);
        expect(readInviteIntent(s)).toBeNull();
    });
});

describe('claim link address and message', () => {
    it('points at the public site, not the admin portal', () => {
        expect(claimInviteLink('admin.tagdeer.app', TOKEN)).toBe(`https://tagdeer.app/claim/invite/${TOKEN}`);
        expect(claimInviteLink('admin.staging.tagdeer.app', TOKEN)).toBe(`https://staging.tagdeer.app/claim/invite/${TOKEN}`);
        expect(claimInviteLink('localhost:3000', TOKEN)).toBe(`http://localhost:3000/claim/invite/${TOKEN}`);
    });

    it('writes a WhatsApp message that fits the kind of link', () => {
        const link = 'https://tagdeer.app/claim/invite/x';
        const inPerson = claimInviteMessage({ businessName: 'Al Nour', link, mode: 'in_person', lang: 'en' });
        const remote = claimInviteMessage({ businessName: 'Al Nour', link, mode: 'remote', lang: 'en' });
        expect(inPerson).toContain('Al Nour');
        expect(inPerson).toContain(link);
        expect(remote).toContain('photo');
        expect(claimInviteMessage({ businessName: 'النور', link, mode: 'remote' })).toContain('النور');
    });

    it('sends the owner to the merchant sign-in with the link', () => {
        expect(merchantInviteStartUrl('tagdeer.app', TOKEN)).toBe(`https://merchant.tagdeer.app/login?invite=${TOKEN}`);
        expect(merchantInviteStartUrl('staging.tagdeer.app', TOKEN)).toBe(`/merchant/login?invite=${TOKEN}`);
    });
});

describe('claim link state', () => {
    const now = Date.parse('2026-12-16T12:00:00Z');
    const future = '2027-01-01T00:00:00Z';

    it('reads each state from the row', () => {
        expect(inviteStatus({ expires_at: future }, now)).toBe('sent');
        expect(inviteStatus({ expires_at: future, first_opened_at: future }, now)).toBe('opened');
        expect(inviteStatus({ expires_at: future, used_at: future }, now)).toBe('used');
        expect(inviteStatus({ expires_at: future, cancelled_at: future }, now)).toBe('cancelled');
        expect(inviteStatus({ expires_at: '2026-12-01T00:00:00Z' }, now)).toBe('expired');
        expect(inviteStatus({ expires_at: future, business_claimed: true }, now)).toBe('claimed');
    });

    it('counts links made, opened, used and still open', () => {
        const rows = [
            { expires_at: future },
            { expires_at: future, first_opened_at: future },
            { expires_at: future, first_opened_at: future, used_at: future },
            { expires_at: future, cancelled_at: future },
        ];
        expect(inviteFunnel(rows, now)).toEqual({ made: 4, opened: 2, used: 1, open: 2 });
    });

    it('explains a link that can no longer be used', () => {
        expect(claimErrorMessage({ message: 'INVITE_EXPIRED: x' }, 'en')).toMatch(/expired/i);
        expect(claimErrorMessage({ message: 'INVITE_USED: x' }, 'en')).toMatch(/used/i);
    });
});

describe('link previews', () => {
    it('does not count a chat app preview as an open', () => {
        expect(isLinkPreviewAgent('WhatsApp/2.23.20.0 A')).toBe(true);
        expect(isLinkPreviewAgent('TelegramBot (like TwitterBot)')).toBe(true);
        expect(isLinkPreviewAgent('facebookexternalhit/1.1')).toBe(true);
        expect(isLinkPreviewAgent('')).toBe(true);
        expect(isLinkPreviewAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1')).toBe(false);
    });
});
