import { urlBase64ToUint8Array } from './pushRouting';

/**
 * Returns true when the app is running as an installed standalone PWA.
 */
export function isStandaloneMode() {
    if (typeof window === 'undefined') return false;
    try {
        if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) {
            return true;
        }
    } catch {
        // Ignore matchMedia errors in test environments
    }
    return window.navigator?.standalone === true;
}

/**
 * Detects iPhone / iPad / iPod (including iPadOS 13+ reporting MacIntel with touch points).
 */
export function isIosDevice() {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
    const ua = navigator.userAgent || '';
    if (/iPad|iPhone|iPod/i.test(ua)) return true;
    return navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1;
}

/**
 * On iOS/iPadOS (16.4+), Web Push only works inside an installed Home Screen app.
 * Returns true when running in Safari/browser tab on iOS (not installed yet).
 */
export function isIosBrowserNeedsInstall() {
    return isIosDevice() && !isStandaloneMode();
}

export function getVapidPublicKey() {
    return (process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || '').trim();
}

export function isPushSupported() {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
    return (
        'serviceWorker' in navigator &&
        'PushManager' in window &&
        'Notification' in window
    );
}

async function getServiceWorkerRegistration() {
    if (!('serviceWorker' in navigator)) return null;
    return (
        (await navigator.serviceWorker.getRegistration('/')) ||
        (await navigator.serviceWorker.getRegistration()) ||
        null
    );
}

/**
 * Resolves the UI state for the PushToggle component:
 *  - 'needs_install': iPhone/iPad browser tab (must Add to Home Screen first)
 *  - 'unsupported': browser lacks Push API or VAPID public key not configured
 *  - 'blocked': Notification.permission === 'denied'
 *  - 'on': active browser PushSubscription exists
 *  - 'off': supported and ready to opt in on tap
 */
export async function detectPushState() {
    if (isIosBrowserNeedsInstall()) {
        return { state: 'needs_install', subscription: null };
    }
    if (!isPushSupported() || !getVapidPublicKey()) {
        return { state: 'unsupported', subscription: null };
    }
    if (window.Notification.permission === 'denied') {
        return { state: 'blocked', subscription: null };
    }

    try {
        const reg = await getServiceWorkerRegistration();
        const sub = reg?.pushManager ? await reg.pushManager.getSubscription() : null;
        if (sub && window.Notification.permission === 'granted') {
            return { state: 'on', subscription: sub };
        }
        return { state: 'off', subscription: null };
    } catch {
        return { state: 'off', subscription: null };
    }
}

/**
 * Subscribes the current browser to Web Push and saves it to Supabase via
 * `save_push_subscription`. MUST only be called from a direct user tap/click.
 */
export async function subscribeCurrentDevice({ supabase, app = 'public', profileId }) {
    if (isIosBrowserNeedsInstall()) {
        return { ok: false, reason: 'needs_install' };
    }
    if (!isPushSupported()) {
        return { ok: false, reason: 'unsupported' };
    }

    const vapidKey = getVapidPublicKey();
    if (!vapidKey) {
        return { ok: false, reason: 'missing_vapid_key' };
    }

    const permission = await window.Notification.requestPermission();
    if (permission === 'denied') {
        return { ok: false, reason: 'blocked' };
    }
    if (permission !== 'granted') {
        return { ok: false, reason: 'dismissed' };
    }

    let registration = await getServiceWorkerRegistration();
    if (!registration) {
        registration = await navigator.serviceWorker.register('/sw.js', {
            scope: '/',
            updateViaCache: 'none',
        });
    }
    if (navigator.serviceWorker.ready) {
        registration = await navigator.serviceWorker.ready;
    }

    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
        subscription = await registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(vapidKey),
        });
    }

    const jsonSub = subscription.toJSON();
    const endpoint = jsonSub?.endpoint || subscription.endpoint;
    const p256dh = jsonSub?.keys?.p256dh;
    const auth = jsonSub?.keys?.auth;

    if (!endpoint || !p256dh || !auth) {
        return { ok: false, reason: 'invalid_subscription' };
    }

    if (supabase) {
        const { error } = await supabase.rpc('save_push_subscription', {
            p_endpoint: endpoint,
            p_p256dh: p256dh,
            p_auth: auth,
            p_app: app === 'merchant' ? 'merchant' : 'public',
            p_user_agent: (navigator.userAgent || '').slice(0, 500) || null,
        });
        if (error) {
            return { ok: false, reason: 'db_error', error };
        }

        if (profileId) {
            // Note: Supabase PostgREST builders are custom thenables without `.catch()`,
            // so wrap `await` in try/catch instead of chaining `.catch()`.
            try {
                await supabase
                    .from('push_preferences')
                    .upsert(
                        { profile_id: profileId, enabled: true, updated_at: new Date().toISOString() },
                        { onConflict: 'profile_id' }
                    );
            } catch {
                // Non-fatal: absent row defaults to enabled=true
            }
        }
    }

    return { ok: true, subscription };
}

/**
 * Unsubscribes the current browser and deletes its row from push_subscriptions.
 */
export async function unsubscribeCurrentDevice({ supabase }) {
    if (!isPushSupported()) {
        return { ok: true };
    }

    try {
        const reg = await getServiceWorkerRegistration();
        const sub = reg?.pushManager ? await reg.pushManager.getSubscription() : null;
        if (!sub) return { ok: true };

        if (supabase && sub.endpoint) {
            try {
                await supabase
                    .from('push_subscriptions')
                    .delete()
                    .eq('endpoint', sub.endpoint);
            } catch {
                // Continue with browser unsubscribe even if DB cleanup fails
            }
        }

        await sub.unsubscribe().catch(() => {});
        return { ok: true };
    } catch (err) {
        return { ok: false, error: err };
    }
}

/**
 * Called right before supabase.auth.signOut() so a shared phone stops receiving
 * push alerts for the previous account. Bounded by a short timeout so sign-out
 * is never delayed or blocked.
 */
export async function cleanupDevicePushOnLogout(supabase) {
    if (typeof window === 'undefined' || !isPushSupported()) return;
    try {
        await Promise.race([
            unsubscribeCurrentDevice({ supabase }),
            new Promise((resolve) => setTimeout(resolve, 1500)),
        ]);
        if (typeof navigator !== 'undefined' && typeof navigator.clearAppBadge === 'function') {
            await navigator.clearAppBadge().catch(() => {});
        }
    } catch {
        // Never block sign-out on push cleanup
    }
}
