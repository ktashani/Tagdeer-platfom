import { createClient } from '@supabase/supabase-js';

// Error codes raised by the claim-link functions that the admin can act on.
export const KNOWN_ERRORS = [
    'NOT_ADMIN', 'BAD_MODE', 'BAD_DAYS', 'RATE_LIMIT', 'BUSINESS_NOT_FOUND',
    'ALREADY_CLAIMED', 'INVITE_NOT_FOUND', 'INVITE_USED',
];

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function serviceClient() {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) return null;
    return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

export function knownError(error) {
    const code = KNOWN_ERRORS.find((c) => error?.message?.startsWith(c));
    return code ? { code, message: error.message.replace(/^[A-Z_]+:\s*/, '') } : null;
}
