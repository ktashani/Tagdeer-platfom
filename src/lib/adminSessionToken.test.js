import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { signAdminSessionToken, verifyAdminSessionToken } from './adminSessionToken';

describe('adminSessionToken (HMAC-SHA256 Admin Cookie Signing)', () => {
    const VALID_UUID = '11111111-2222-3333-4444-555555555555';
    const OTHER_UUID = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
    const ORIGINAL_ADMIN_SECRET = process.env.ADMIN_SESSION_SECRET;
    const ORIGINAL_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

    beforeEach(() => {
        process.env.ADMIN_SESSION_SECRET = 'test-super-secret-signing-key-32bytes-minimum';
        delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    });

    afterEach(() => {
        if (ORIGINAL_ADMIN_SECRET === undefined) delete process.env.ADMIN_SESSION_SECRET;
        else process.env.ADMIN_SESSION_SECRET = ORIGINAL_ADMIN_SECRET;

        if (ORIGINAL_SERVICE_KEY === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
        else process.env.SUPABASE_SERVICE_ROLE_KEY = ORIGINAL_SERVICE_KEY;
    });

    it('signs and verifies a valid admin UUID token', async () => {
        const now = 1800000000;
        const token = await signAdminSessionToken(VALID_UUID, { ttlSeconds: 3600, nowSeconds: now });

        expect(token.startsWith(`v1.${VALID_UUID}.${now + 3600}.`)).toBe(true);

        const result = await verifyAdminSessionToken(token, { nowSeconds: now + 100 });
        expect(result).toEqual({ userId: VALID_UUID, exp: now + 3600 });
    });

    it('rejects raw unsigned UUIDs (forged cookie attack)', async () => {
        const result = await verifyAdminSessionToken(VALID_UUID);
        expect(result).toBeNull();
    });

    it('rejects legacy "true" cookie and arbitrary strings', async () => {
        expect(await verifyAdminSessionToken('true')).toBeNull();
        expect(await verifyAdminSessionToken('')).toBeNull();
        expect(await verifyAdminSessionToken(null)).toBeNull();
        expect(await verifyAdminSessionToken('v1.not-a-uuid.9999999999.abc')).toBeNull();
    });

    it('rejects tokens whose userId has been tampered with', async () => {
        const now = 1800000000;
        const token = await signAdminSessionToken(VALID_UUID, { ttlSeconds: 3600, nowSeconds: now });
        const tampered = token.replace(VALID_UUID, OTHER_UUID);

        expect(await verifyAdminSessionToken(tampered, { nowSeconds: now + 10 })).toBeNull();
    });

    it('rejects tokens whose expiry has been tampered with', async () => {
        const now = 1800000000;
        const token = await signAdminSessionToken(VALID_UUID, { ttlSeconds: 3600, nowSeconds: now });
        const parts = token.split('.');
        parts[2] = String(now + 999999);

        expect(await verifyAdminSessionToken(parts.join('.'), { nowSeconds: now + 10 })).toBeNull();
    });

    it('rejects expired tokens even with a valid signature', async () => {
        const now = 1800000000;
        const token = await signAdminSessionToken(VALID_UUID, { ttlSeconds: 60, nowSeconds: now });

        expect(await verifyAdminSessionToken(token, { nowSeconds: now + 61 })).toBeNull();
    });

    it('rejects tokens signed with a different secret', async () => {
        const now = 1800000000;
        const token = await signAdminSessionToken(VALID_UUID, { ttlSeconds: 3600, nowSeconds: now });

        process.env.ADMIN_SESSION_SECRET = 'completely-different-secret-key-for-verification';
        expect(await verifyAdminSessionToken(token, { nowSeconds: now + 10 })).toBeNull();
    });

    it('fails closed when no signing secret is configured', async () => {
        delete process.env.ADMIN_SESSION_SECRET;
        delete process.env.SUPABASE_SERVICE_ROLE_KEY;

        await expect(signAdminSessionToken(VALID_UUID)).rejects.toThrow(/Missing server signing secret/);
        expect(await verifyAdminSessionToken(`v1.${VALID_UUID}.9999999999.AAAA`)).toBeNull();
    });
});
