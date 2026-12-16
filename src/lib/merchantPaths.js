// Paths inside the merchant portal.
// On merchant.tagdeer.app the middleware maps /dashboard to /merchant/dashboard.
// On the main site (and in local or preview builds without the subdomain) the
// portal is served under /merchant/*, so a bare /dashboard would be a 404.

export function merchantBase(pathname = globalThis.location?.pathname || '') {
    return /^\/merchant(\/|$)/.test(pathname) ? '/merchant' : '';
}

export function merchantDashboardPath(trialCampaign, pathname) {
    const path = `${merchantBase(pathname)}/dashboard`;
    return trialCampaign ? `${path}?trial_campaign=${encodeURIComponent(trialCampaign)}` : path;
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
