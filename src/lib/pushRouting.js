/**
 * Canonical mapping from public.notifications.type to target PWA app(s),
 * destination URL, Web Push TTL (seconds), and replacement tag.
 *
 * Confirmed against all SQL triggers & RPCs inserting into public.notifications:
 *  - coupon_granted / coupon_expiring -> customer (public) -> /wallet
 *  - vote_milestone                   -> merchant (v_biz.claimed_by) -> /dashboard
 *  - claim_* / tier_upgrade_*         -> merchant -> /dashboard
 *  - payment_* / subscription_*       -> merchant -> /billing
 *  - campaign_expired                 -> merchant -> /campaigns
 *  - coupon_redeemed                  -> merchant -> /coupons (TTL 1h)
 *  - codes_low_stock                  -> merchant -> /coupons (imported codes running low or out)
 *  - loyalty_offer                    -> customer (public) -> metadata.url (business page) or /wallet?tab=near
 *  - system_announcement              -> both (public -> /notifications, merchant -> /dashboard)
 *  - unknown / future types           -> fallback public -> /notifications
 */

export const DEFAULT_TTL_SECONDS = 86400; // 24 hours
export const SHORT_TTL_SECONDS = 3600; // 1 hour (coupon_redeemed)

export const NOTIFICATION_PUSH_ROUTES = Object.freeze({
    coupon_granted: {
        apps: ['public'],
        urls: { public: '/wallet' },
        ttl: DEFAULT_TTL_SECONDS,
    },
    coupon_expiring: {
        apps: ['public'],
        urls: { public: '/wallet' },
        ttl: DEFAULT_TTL_SECONDS,
    },
    vote_milestone: {
        apps: ['merchant'],
        urls: { merchant: '/dashboard' },
        ttl: DEFAULT_TTL_SECONDS,
    },
    claim_approved: {
        apps: ['merchant'],
        urls: { merchant: '/dashboard' },
        ttl: DEFAULT_TTL_SECONDS,
    },
    claim_rejected: {
        apps: ['merchant'],
        urls: { merchant: '/dashboard' },
        ttl: DEFAULT_TTL_SECONDS,
    },
    tier_upgrade_approved: {
        apps: ['merchant'],
        urls: { merchant: '/dashboard' },
        ttl: DEFAULT_TTL_SECONDS,
    },
    tier_upgrade_rejected: {
        apps: ['merchant'],
        urls: { merchant: '/dashboard' },
        ttl: DEFAULT_TTL_SECONDS,
    },
    payment_received: {
        apps: ['merchant'],
        urls: { merchant: '/billing' },
        ttl: DEFAULT_TTL_SECONDS,
    },
    payment_overdue: {
        apps: ['merchant'],
        urls: { merchant: '/billing' },
        ttl: DEFAULT_TTL_SECONDS,
    },
    subscription_expiring: {
        apps: ['merchant'],
        urls: { merchant: '/billing' },
        ttl: DEFAULT_TTL_SECONDS,
    },
    subscription_expired: {
        apps: ['merchant'],
        urls: { merchant: '/billing' },
        ttl: DEFAULT_TTL_SECONDS,
    },
    campaign_expired: {
        apps: ['merchant'],
        urls: { merchant: '/campaigns' },
        ttl: DEFAULT_TTL_SECONDS,
    },
    coupon_redeemed: {
        apps: ['merchant'],
        urls: { merchant: '/coupons' },
        ttl: SHORT_TTL_SECONDS,
    },
    codes_low_stock: {
        apps: ['merchant'],
        urls: { merchant: '/coupons' },
        ttl: DEFAULT_TTL_SECONDS,
    },
    loyalty_offer: {
        apps: ['public'],
        urls: { public: '/wallet?tab=near' },
        ttl: DEFAULT_TTL_SECONDS,
    },
    draw_won: {
        apps: ['public'],
        urls: { public: '/draws' },
        ttl: DEFAULT_TTL_SECONDS,
    },
    draw_open: {
        apps: ['public'],
        urls: { public: '/draws' },
        ttl: DEFAULT_TTL_SECONDS,
    },
    draw_completed: {
        apps: ['merchant'],
        urls: { merchant: '/draws' },
        ttl: DEFAULT_TTL_SECONDS,
    },
    system_announcement: {
        apps: ['public', 'merchant'],
        urls: { public: '/notifications', merchant: '/dashboard' },
        ttl: DEFAULT_TTL_SECONDS,
    },
});

const FALLBACK_ROUTE = Object.freeze({
    apps: ['public'],
    urls: { public: '/notifications' },
    ttl: DEFAULT_TTL_SECONDS,
});

/**
 * Notification types a user can individually mute in their settings UI.
 */
export const MUTABLE_TYPES_BY_APP = Object.freeze({
    public: [
        { type: 'coupon_granted', labelKey: 'push_type_coupon_granted' },
        { type: 'coupon_expiring', labelKey: 'push_type_coupon_expiring' },
        { type: 'loyalty_offer', labelKey: 'push_type_loyalty_offer' },
        { type: 'system_announcement', labelKey: 'push_type_system_announcement' },
    ],
    merchant: [
        { type: 'coupon_redeemed', labelKey: 'push_type_coupon_redeemed' },
        { type: 'vote_milestone', labelKey: 'push_type_vote_milestone' },
        { type: 'campaign_expired', labelKey: 'push_type_campaign_expired' },
        { type: 'subscription_expiring', labelKey: 'push_type_subscription_expiring' },
        { type: 'system_announcement', labelKey: 'push_type_system_announcement' },
    ],
});

export function buildNotificationTag(type, metadata, notificationId) {
    const safeType = typeof type === 'string' && type.trim() ? type.trim() : 'alert';
    const meta = metadata && typeof metadata === 'object' ? metadata : {};
    const itemId =
        meta.coupon_id ||
        meta.campaign_id ||
        meta.business_id ||
        meta.claim_id ||
        meta.transaction_id ||
        meta.serial_code ||
        notificationId ||
        'general';
    return `${safeType}:${String(itemId)}`;
}

export function sanitizeRelativeUrl(rawUrl) {
    if (typeof rawUrl !== 'string') return null;
    const trimmed = rawUrl.trim();
    if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.length > 300) {
        return null;
    }
    return trimmed;
}

export function resolvePushRoute(notification) {
    const type = typeof notification?.type === 'string' ? notification.type.trim() : '';
    const route = NOTIFICATION_PUSH_ROUTES[type] || FALLBACK_ROUTE;
    const tag = buildNotificationTag(type || 'alert', notification?.metadata, notification?.id);
    const urls = { ...route.urls };
    let apps = [...route.apps];

    // Allow admin-sent system_announcement broadcasts to open a specific safe internal route
    // and optionally restrict push delivery to a single app ('public' or 'merchant').
    // F1: a follower push opens the business page it names.
    if (type === 'loyalty_offer') {
        const customUrl = sanitizeRelativeUrl(notification?.metadata?.url);
        if (customUrl) urls.public = customUrl;
    }

    if (type === 'system_announcement') {
        const targetApp = notification?.metadata?.target_app;
        if (targetApp === 'public' || targetApp === 'merchant') {
            apps = [targetApp];
        }
        const customUrl = sanitizeRelativeUrl(notification?.metadata?.url);
        if (customUrl) {
            for (const app of apps) {
                urls[app] = customUrl;
            }
        }
    }

    return {
        apps,
        urls,
        ttl: route.ttl,
        tag,
    };
}

/**
 * Converts a URL-safe base64 VAPID public key (from NEXT_PUBLIC_VAPID_PUBLIC_KEY)
 * to the Uint8Array required by PushManager.subscribe({ applicationServerKey }).
 */
export function urlBase64ToUint8Array(base64String) {
    const clean = String(base64String || '').trim();
    const padding = '='.repeat((4 - (clean.length % 4)) % 4);
    const base64 = (clean + padding).replace(/-/g, '+').replace(/_/g, '/');
    const raw =
        typeof atob === 'function'
            ? atob(base64)
            : Buffer.from(base64, 'base64').toString('binary');
    const out = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i += 1) {
        out[i] = raw.charCodeAt(i);
    }
    return out;
}

/**
 * Pure helper converting raw base64url VAPID keys (from `npx web-push generate-vapid-keys`)
 * into ECDSA P-256 JWK objects compatible with `@negrel/webpush` / Web Crypto SubtleCrypto.
 * Also accepts already-serialized JWK JSON strings transparently.
 */
export function rawVapidToJwkPair(publicKeyInput, privateKeyInput) {
    const pubStr = String(publicKeyInput || '').trim();
    const privStr = String(privateKeyInput || '').trim();
    if (!pubStr || !privStr) {
        throw new Error('VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY are required');
    }

    if (pubStr.startsWith('{') && privStr.startsWith('{')) {
        return {
            publicKey: JSON.parse(pubStr),
            privateKey: JSON.parse(privStr),
        };
    }

    const pubBytes = urlBase64ToUint8Array(pubStr);
    if (pubBytes.length !== 65 || pubBytes[0] !== 0x04) {
        throw new Error(`Invalid uncompressed P-256 VAPID public key (length ${pubBytes.length})`);
    }

    const toBase64Url = (bytes) => {
        let binary = '';
        for (let i = 0; i < bytes.length; i += 1) {
            binary += String.fromCharCode(bytes[i]);
        }
        const b64 = typeof btoa === 'function' ? btoa(binary) : Buffer.from(bytes).toString('base64');
        return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    };

    const x = toBase64Url(pubBytes.slice(1, 33));
    const y = toBase64Url(pubBytes.slice(33, 65));
    const d = privStr.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

    return {
        publicKey: {
            kty: 'EC',
            crv: 'P-256',
            x,
            y,
            ext: true,
        },
        privateKey: {
            kty: 'EC',
            crv: 'P-256',
            x,
            y,
            d,
            ext: true,
        },
    };
}
