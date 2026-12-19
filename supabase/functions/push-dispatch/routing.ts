export type PushApp = 'public' | 'merchant';

export interface NotificationRow {
    id: string;
    profile_id: string;
    type: string;
    title: string;
    message: string | null;
    metadata: Record<string, unknown> | null;
    pushed_at: string | null;
}

export interface ResolvedPushRoute {
    apps: PushApp[];
    urls: Partial<Record<PushApp, string>>;
    ttl: number;
    tag: string;
}

const DEFAULT_TTL_SECONDS = 86400; // 24 hours
const SHORT_TTL_SECONDS = 3600; // 1 hour

const ROUTES: Record<string, { apps: PushApp[]; urls: Partial<Record<PushApp, string>>; ttl: number }> = {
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
};

const FALLBACK_ROUTE = {
    apps: ['public'] as PushApp[],
    urls: { public: '/notifications' } as Partial<Record<PushApp, string>>,
    ttl: DEFAULT_TTL_SECONDS,
};

export function buildNotificationTag(
    type: string,
    metadata: Record<string, unknown> | null | undefined,
    notificationId: string,
): string {
    const safeType = type.trim() || 'alert';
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

function sanitizeRelativeUrl(rawUrl: unknown): string | null {
    if (typeof rawUrl !== 'string') return null;
    const trimmed = rawUrl.trim();
    if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.length > 300) {
        return null;
    }
    return trimmed;
}

export function resolvePushRoute(notification: NotificationRow): ResolvedPushRoute {
    const type = (notification.type || '').trim();
    const route = ROUTES[type] || FALLBACK_ROUTE;
    const urls: Partial<Record<PushApp, string>> = { ...route.urls };
    let apps: PushApp[] = [...route.apps];

    // F1: a follower push opens the business page it names.
    if (type === 'loyalty_offer') {
        const customUrl = sanitizeRelativeUrl(notification.metadata?.url);
        if (customUrl) urls.public = customUrl;
    }

    if (type === 'system_announcement') {
        const targetApp = notification.metadata?.target_app;
        if (targetApp === 'public' || targetApp === 'merchant') {
            apps = [targetApp];
        }
        const customUrl = sanitizeRelativeUrl(notification.metadata?.url);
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
        tag: buildNotificationTag(type || 'alert', notification.metadata, notification.id),
    };
}
