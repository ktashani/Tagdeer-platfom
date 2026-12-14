// Google Analytics 4 for Tagdeer's own traffic (site-wide).
// Merchants' own pixels on storefronts (b/[slug]) are separate and keep working.
//
// Rules:
// - Off unless NEXT_PUBLIC_GA_MEASUREMENT_ID is a GA4 id (G-XXXX).
// - Off on staging / preview hosts and on the admin and merchant portals.
// - Never send personal data (names, emails, phones, profile ids, free text).
// - Off for the team's own browsers: automated browsers (navigator.webdriver),
//   browsers opted out with ?no_analytics=1, and browsers that signed in to the
//   admin portal. The opt-out is a cookie shared across *.tagdeer.app.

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

export const NO_ANALYTICS_COOKIE = 'tagdeer_no_analytics';
const NO_ANALYTICS_PARAM = 'no_analytics';
const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

function hasOptOutCookie(cookie = '') {
    return String(cookie || '')
        .split(';')
        .some((part) => part.trim() === `${NO_ANALYTICS_COOKIE}=1`);
}

/**
 * True when this browser belongs to the team or to an automated test run,
 * so its visits stay out of GA.
 */
export function isExcludedBrowser({ cookie = '', webdriver = false } = {}) {
    if (webdriver === true) return true;
    return hasOptOutCookie(cookie);
}

/** Sets or clears the shared opt-out cookie. `domain` may be undefined (exact host). */
export function setAnalyticsOptOut(optOut, { domain } = {}) {
    if (typeof document === 'undefined') return;
    const domainPart = domain ? `; domain=${domain}` : '';
    const value = optOut ? '1' : '0';
    const maxAge = optOut ? ONE_YEAR_SECONDS : 0;
    document.cookie = `${NO_ANALYTICS_COOKIE}=${value}; path=/; max-age=${maxAge}; samesite=lax${domainPart}`;
}

/**
 * Reads ?no_analytics=1 (opt out) or ?no_analytics=0 (opt back in) from a URL query.
 * Returns true, false, or null when the parameter is absent.
 */
export function readOptOutParam(search = '') {
    try {
        const value = new URLSearchParams(search || '').get(NO_ANALYTICS_PARAM);
        if (value === '1') return true;
        if (value === '0') return false;
    } catch {
        // ignore malformed queries
    }
    return null;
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
