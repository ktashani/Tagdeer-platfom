/**
 * Helpers for keeping Staging / Preview deployments strictly invisible to search engines
 * and optionally locked behind HTTP Basic Auth when STAGING_ACCESS_PASSWORD is set in Vercel Preview env.
 */

export const NOINDEX_HEADER_VALUE = 'noindex, nofollow, noarchive, nosnippet';

export function isNonProductionHost(hostname = '') {
    const host = String(hostname || '').toLowerCase().split(':')[0];
    if (!host) return false;
    return (
        host === 'staging.tagdeer.app' ||
        host.endsWith('.staging.tagdeer.app') ||
        host.endsWith('.vercel.app')
    );
}

function timingSafeEqual(a, b) {
    if (typeof a !== 'string' || typeof b !== 'string') return false;
    if (a.length !== b.length) return false;
    let mismatch = 0;
    for (let i = 0; i < a.length; i++) {
        mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
    }
    return mismatch === 0;
}

/**
 * Validates HTTP Basic Authorization header against configured staging credentials.
 * Works cleanly in Next.js Edge Middleware (uses Web-standard atob).
 */
export function checkStagingBasicAuth(authHeader, expectedPassword, expectedUser = 'tagdeer') {
    if (!expectedPassword) return true;
    if (!authHeader || typeof authHeader !== 'string' || !authHeader.startsWith('Basic ')) {
        return false;
    }

    try {
        const encoded = authHeader.slice(6).trim();
        const decoded = atob(encoded);
        const sepIdx = decoded.indexOf(':');
        if (sepIdx === -1) return false;

        const user = decoded.slice(0, sepIdx);
        const pass = decoded.slice(sepIdx + 1);

        const userOk = expectedUser ? timingSafeEqual(user, expectedUser) : true;
        const passOk = timingSafeEqual(pass, expectedPassword);
        return userOk && passOk;
    } catch {
        return false;
    }
}
