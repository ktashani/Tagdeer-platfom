// Google Analytics 4 for Tagdeer's own traffic (site-wide).
// Merchants' own pixels on storefronts (b/[slug]) are separate and keep working.
//
// Rules:
// - Off unless NEXT_PUBLIC_GA_MEASUREMENT_ID is a GA4 id (G-XXXX).
// - Off on staging / preview hosts and on the admin and merchant portals.
// - Never send personal data (names, emails, phones, profile ids, free text).

const GA_ID_PATTERN = /^G-[A-Z0-9]{4,20}$/;

export function getMeasurementId(raw = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID) {
    const id = typeof raw === 'string' ? raw.trim().toUpperCase() : '';
    return GA_ID_PATTERN.test(id) ? id : null;
}

const PORTAL_PATH = /^\/(admin|merchant)(\/|$)/;

export function isTrackedLocation({ hostname = '', pathname = '/' } = {}) {
    const host = String(hostname).toLowerCase();
    if (!host) return false;
    if (host === 'localhost' || host.startsWith('127.') || host.endsWith('.vercel.app')) return false;
    if (host.startsWith('staging.') || host.startsWith('admin.') || host.startsWith('merchant.')) return false;
    if (PORTAL_PATH.test(pathname || '/')) return false;
    return true;
}

// Only short, non-personal values go to GA.
const ALLOWED_PARAM = /^[a-z][a-z0-9_]{0,39}$/;
const BLOCKED_PARAM = /(email|phone|name|user_id|profile|fingerprint|text|reason|token|serial)/;

export function sanitizeParams(params = {}) {
    const clean = {};
    for (const [key, value] of Object.entries(params || {})) {
        if (!ALLOWED_PARAM.test(key) || BLOCKED_PARAM.test(key)) continue;
        if (typeof value === 'number' && Number.isFinite(value)) clean[key] = value;
        else if (typeof value === 'boolean') clean[key] = value;
        else if (typeof value === 'string' && value.length <= 100) clean[key] = value;
    }
    return clean;
}

/**
 * Send a GA4 event to Tagdeer's property only (send_to), never to a merchant's tag.
 * Safe to call anywhere: does nothing when GA isn't loaded.
 */
export function trackEvent(name, params = {}) {
    if (typeof window === 'undefined' || typeof window.gtag !== 'function') return false;
    const id = getMeasurementId();
    if (!id || !ALLOWED_PARAM.test(name)) return false;
    try {
        window.gtag('event', name, { ...sanitizeParams(params), send_to: id });
        return true;
    } catch {
        return false;
    }
}

// Event names used across the app (GA4 recommended names where one exists).
export const ANALYTICS_EVENTS = {
    TAGDEER_GIVEN: 'tagdeer_given',
    LOGIN: 'login',
    COUPON_RECEIVED: 'coupon_received',
    SHARE: 'share',
};
