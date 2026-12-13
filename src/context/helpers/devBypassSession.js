// Dev / E2E only: the WhatsApp "DEV BYPASS" login creates a mock user that has
// no Supabase session. Supabase then reports INITIAL_SESSION with no session on
// every page load, which used to wipe that mock user, so the E2E tests could
// never reach a protected page. In development (or on localhost) we restore the
// stored mock user instead. Real users never have isDevBypass: true.

export const DEV_BYPASS_STORAGE_KEY = 'tagdeer-user';

export function isDevBypassEnv(nodeEnv = process.env.NODE_ENV, hostname) {
    const host = hostname ?? (typeof window !== 'undefined' ? window.location.hostname : '');
    return nodeEnv === 'development' || host === 'localhost' || host === '127.0.0.1';
}

/** Returns the stored dev-bypass user, or null. Never returns a real account. */
export function readDevBypassUser(storage, devEnv) {
    if (!devEnv || !storage) return null;
    try {
        const raw = storage.getItem(DEV_BYPASS_STORAGE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        return parsed && parsed.isDevBypass === true ? parsed : null;
    } catch {
        return null;
    }
}
