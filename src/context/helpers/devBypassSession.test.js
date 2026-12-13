import { describe, it, expect } from 'vitest';
import { isDevBypassEnv, readDevBypassUser, DEV_BYPASS_STORAGE_KEY } from './devBypassSession';

const store = (value) => ({ getItem: (k) => (k === DEV_BYPASS_STORAGE_KEY ? value : null) });

describe('devBypassSession', () => {
    it('detects dev environments', () => {
        expect(isDevBypassEnv('development', 'tagdeer.app')).toBe(true);
        expect(isDevBypassEnv('production', 'localhost')).toBe(true);
        expect(isDevBypassEnv('production', 'tagdeer.app')).toBe(false);
    });

    it('restores a stored dev-bypass user in dev', () => {
        const user = { id: 'mock-e2e-uuid', phone: '+218999999999', isDevBypass: true };
        expect(readDevBypassUser(store(JSON.stringify(user)), true)).toEqual(user);
    });

    it('never restores outside dev', () => {
        const user = { id: 'mock-e2e-uuid', isDevBypass: true };
        expect(readDevBypassUser(store(JSON.stringify(user)), false)).toBeNull();
    });

    it('never restores a real account from storage', () => {
        const real = { id: 'b5c1', phone: '+218910000000', isDevBypass: false };
        expect(readDevBypassUser(store(JSON.stringify(real)), true)).toBeNull();
        expect(readDevBypassUser(store(JSON.stringify({ id: 'x' })), true)).toBeNull();
    });

    it('ignores missing or corrupt storage', () => {
        expect(readDevBypassUser(store(null), true)).toBeNull();
        expect(readDevBypassUser(store('{not json'), true)).toBeNull();
        expect(readDevBypassUser(null, true)).toBeNull();
    });
});
