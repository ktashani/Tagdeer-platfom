import { describe, it, expect, vi } from 'vitest';
import { getRequestUser, linkVerifiedPhone } from './linkVerifiedPhone';

function fakeAdmin({ owners = [], lookupError = null, updateResult = { data: { id: 'me', phone: '+218911111111', phone_verified: true }, error: null }, user = { id: 'me' } } = {}) {
    const updates: unknown[] = [];
    const admin = {
        auth: {
            getUser: vi.fn(async (token: string) => token === 'good-jwt'
                ? { data: { user }, error: null }
                : { data: { user: null }, error: { message: 'invalid' } }),
        },
        from: vi.fn(() => {
            const chain: Record<string, unknown> = {};
            let mode = 'select';
            chain.select = () => chain;
            chain.eq = () => chain;
            chain.neq = () => chain;
            chain.limit = async () => ({ data: owners, error: lookupError });
            chain.update = (patch: unknown) => { mode = 'update'; updates.push(patch); return chain; };
            chain.single = async () => (mode === 'update' ? updateResult : { data: null, error: null });
            return chain;
        }),
    };
    return { admin, updates };
}

describe('getRequestUser', () => {
    it('returns the signed-in user for a valid JWT', async () => {
        const { admin } = fakeAdmin();
        expect(await getRequestUser(admin, 'Bearer good-jwt')).toEqual({ id: 'me' });
    });

    it('returns null for missing or anon tokens', async () => {
        const { admin } = fakeAdmin();
        expect(await getRequestUser(admin, null)).toBeNull();
        expect(await getRequestUser(admin, 'Bearer anon-key')).toBeNull();
    });
});

describe('linkVerifiedPhone', () => {
    it("verifies the caller's own profile", async () => {
        const { admin, updates } = fakeAdmin();
        const res = await linkVerifiedPhone(admin, 'me', '+218911111111');
        expect(res.status).toBe(200);
        expect(res.body.linked).toBe(true);
        expect(updates).toEqual([{ phone: '+218911111111', phone_verified: true }]);
    });

    it('refuses a phone that belongs to another account', async () => {
        const { admin, updates } = fakeAdmin({ owners: [{ id: 'someone-else' }] });
        const res = await linkVerifiedPhone(admin, 'me', '+218911111111');
        expect(res.status).toBe(409);
        expect(updates).toEqual([]);
    });

    it('maps a unique-phone race to 409', async () => {
        const { admin } = fakeAdmin({ updateResult: { data: null, error: { code: '23505' } } });
        const res = await linkVerifiedPhone(admin, 'me', '+218911111111');
        expect(res.status).toBe(409);
    });

    it('reports database errors', async () => {
        const { admin } = fakeAdmin({ lookupError: { message: 'boom' } });
        expect((await linkVerifiedPhone(admin, 'me', '+218911111111')).status).toBe(500);
    });
});
