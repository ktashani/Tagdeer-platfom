/**
 * Cryptographically signed Admin Session Token (HMAC-SHA256 via Web Crypto API).
 *
 * Works identically in:
 * - Next.js Edge Middleware (`src/middleware.js`)
 * - Next.js Node.js Server Actions (`src/actions/adminAuth.js`)
 * - Next.js Node.js Route Handlers (`src/lib/adminAuth.js`, `/api/admin/*`)
 *
 * Token format: `v1.<uuid>.<expiresAtUnixSeconds>.<base64urlSignature>`
 * Raw unsigned UUIDs and legacy `'true'` values are strictly rejected.
 */

const TOKEN_VERSION = 'v1';
const DEFAULT_TTL_SECONDS = 60 * 60 * 24; // 24 hours
const MAX_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days hard ceiling
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const KEY_PURPOSE_PREFIX = 'tagdeer-admin-session-hmac-v1:';

function getSigningSecret() {
    const raw = process.env.ADMIN_SESSION_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!raw || typeof raw !== 'string' || raw.trim().length < 16) {
        return null;
    }
    return `${KEY_PURPOSE_PREFIX}${raw.trim()}`;
}

function bytesToBase64Url(bytes) {
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
        binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(str) {
    if (!str || typeof str !== 'string' || !/^[A-Za-z0-9_-]+$/.test(str)) {
        return null;
    }
    const base64 = str.replace(/-/g, '+').replace(/_/g, '/');
    const pad = base64.length % 4 === 0 ? '' : '='.repeat(4 - (base64.length % 4));
    try {
        const binary = atob(base64 + pad);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
            bytes[i] = binary.charCodeAt(i);
        }
        return bytes;
    } catch {
        return null;
    }
}

function constantTimeEqual(a, b) {
    if (!a || !b || a.length !== b.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i++) {
        diff |= a[i] ^ b[i];
    }
    return diff === 0;
}

async function computeHmacBytes(payload, secret) {
    const encoder = new TextEncoder();
    const key = await globalThis.crypto.subtle.importKey(
        'raw',
        encoder.encode(secret),
        { name: 'HMAC', hash: 'SHA-256' },
        false,
        ['sign']
    );
    const sigBuffer = await globalThis.crypto.subtle.sign('HMAC', key, encoder.encode(payload));
    return new Uint8Array(sigBuffer);
}

/**
 * Signs an admin profile UUID into an expiring HMAC-SHA256 session token.
 *
 * @param {string} userId - Admin profile UUID
 * @param {{ ttlSeconds?: number, nowSeconds?: number }} [options]
 * @returns {Promise<string>} Signed cookie value
 */
export async function signAdminSessionToken(userId, options = {}) {
    if (!userId || !UUID_REGEX.test(userId)) {
        throw new Error('Invalid admin userId format');
    }

    const secret = getSigningSecret();
    if (!secret) {
        throw new Error('Missing server signing secret (ADMIN_SESSION_SECRET or SUPABASE_SERVICE_ROLE_KEY)');
    }

    const nowSec = typeof options.nowSeconds === 'number'
        ? Math.floor(options.nowSeconds)
        : Math.floor(Date.now() / 1000);
    const ttl = Math.min(
        Math.max(1, Math.floor(options.ttlSeconds ?? DEFAULT_TTL_SECONDS)),
        MAX_TTL_SECONDS
    );
    const expSec = nowSec + ttl;

    const payload = `${TOKEN_VERSION}.${userId}.${expSec}`;
    const sigBytes = await computeHmacBytes(payload, secret);
    const sigB64 = bytesToBase64Url(sigBytes);

    return `${payload}.${sigB64}`;
}

/**
 * Verifies an admin_auth cookie value's format, expiration, and HMAC-SHA256 signature.
 *
 * Rejects unsigned raw UUIDs, legacy `'true'` values, tampered payloads, and expired tokens.
 *
 * @param {string | null | undefined} token
 * @param {{ nowSeconds?: number }} [options]
 * @returns {Promise<{ userId: string, exp: number } | null>}
 */
export async function verifyAdminSessionToken(token, options = {}) {
    if (!token || typeof token !== 'string') return null;

    const parts = token.split('.');
    if (parts.length !== 4) return null;

    const [version, userId, expStr, sigB64] = parts;
    if (version !== TOKEN_VERSION) return null;
    if (!UUID_REGEX.test(userId)) return null;
    if (!/^\d+$/.test(expStr)) return null;

    const exp = Number(expStr);
    const nowSec = typeof options.nowSeconds === 'number'
        ? Math.floor(options.nowSeconds)
        : Math.floor(Date.now() / 1000);

    if (!Number.isSafeInteger(exp) || exp <= nowSec) {
        return null;
    }

    const secret = getSigningSecret();
    if (!secret) return null;

    const providedSig = base64UrlToBytes(sigB64);
    if (!providedSig || providedSig.length !== 32) return null;

    try {
        const payload = `${version}.${userId}.${expStr}`;
        const expectedSig = await computeHmacBytes(payload, secret);
        if (!constantTimeEqual(providedSig, expectedSig)) {
            return null;
        }
        return { userId, exp };
    } catch {
        return null;
    }
}
