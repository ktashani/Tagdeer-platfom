// Paths inside the merchant portal.
// On merchant.tagdeer.app the middleware maps /dashboard to /merchant/dashboard.
// On the main site (and in local or preview builds without the subdomain) the
// portal is served under /merchant/*, so a bare /dashboard would be a 404.

export function merchantBase(pathname = globalThis.location?.pathname || '') {
    return /^\/merchant(\/|$)/.test(pathname) ? '/merchant' : '';
}

/** The dashboard, carrying a free-plan offer token (PL-3) when there is one. */
export function merchantDashboardPath(offerToken, pathname) {
    const path = `${merchantBase(pathname)}/dashboard`;
    return offerToken ? `${path}?offer=${encodeURIComponent(offerToken)}` : path;
}

/**
 * Where "Start my claim" sends someone from the public claim page.
 * On the live site that is the merchant subdomain, where the portal belongs;
 * anywhere else (staging, previews, local) the portal's /merchant/* paths.
 */
export function merchantClaimStartUrl(host, businessId) {
    const id = encodeURIComponent(businessId || '');
    const bare = String(host || '').toLowerCase().split(':')[0];
    if (bare === 'tagdeer.app' || bare === 'www.tagdeer.app') {
        return `https://merchant.tagdeer.app/login?claim=${id}`;
    }
    return `/merchant/login?claim=${id}`;
}

/**
 * Where "Continue" sends someone from a claim link's public page (/claim/invite/<token>).
 * Same rule as merchantClaimStartUrl: the live site uses the merchant subdomain.
 */
export function merchantInviteStartUrl(host, token) {
    const safe = encodeURIComponent(token || '');
    const bare = String(host || '').toLowerCase().split(':')[0];
    if (bare === 'tagdeer.app' || bare === 'www.tagdeer.app') {
        return `https://merchant.tagdeer.app/login?invite=${safe}`;
    }
    return `/merchant/login?invite=${safe}`;
}

// Link previews (WhatsApp, Telegram, Facebook and the like) and crawlers fetch a
// link before a person opens it, so they must not count as an open.
const PREVIEW_AGENT_RE = /bot|crawl|spider|preview|whatsapp|telegram|facebookexternalhit|facebot|slack|discord|skype|embedly|vkshare|pinterest|linkedin|quora|outbrain|google-inspectiontool|headless/i;

export function isLinkPreviewAgent(userAgent) {
    return !userAgent || PREVIEW_AGENT_RE.test(String(userAgent));
}
