'use client';

import { useEffect } from 'react';
import { useTagdeer } from '@/context/TagdeerContext';
import { releaseForeignDeviceSubscription } from '@/lib/pushClient';

function isAdminContext() {
    if (typeof window === 'undefined') return true;
    const host = window.location.hostname || '';
    const pathname = window.location.pathname || '';
    return host.startsWith('admin.') || pathname.startsWith('/admin');
}

/**
 * Registers the shared service worker (/sw.js) for public, merchant, and admin
 * PWAs (so all three subdomains are installable and get offline fallback), and
 * syncs browser-initiated push subscription renewals for public & merchant apps.
 */
export default function ServiceWorkerRegister({ app = 'public' }) {
    const { supabase, user } = useTagdeer();

    useEffect(() => {
        if (typeof window === 'undefined') return;
        if (!('serviceWorker' in navigator)) return;

        let cancelled = false;

        const register = async () => {
            try {
                await navigator.serviceWorker.register('/sw.js', {
                    scope: '/',
                    updateViaCache: 'none',
                });
            } catch (err) {
                if (!cancelled) {
                    console.warn('[PWA] Service worker registration failed:', err?.message || err);
                }
            }
        };

        register();

        return () => {
            cancelled = true;
        };
    }, [app]);

    useEffect(() => {
        if (typeof window === 'undefined') return;
        if (app === 'admin' || isAdminContext()) return;
        if (!('serviceWorker' in navigator) || !supabase || !user?.id) return;

        const handleSwMessage = async (event) => {
            const msg = event.data;
            if (!msg || msg.type !== 'TAGDEER_PUSH_SUBSCRIPTION_CHANGED') return;

            const sub = msg.subscription;
            if (!sub?.endpoint || !sub?.p256dh || !sub?.auth) return;

            try {
                await supabase.rpc('save_push_subscription', {
                    p_endpoint: sub.endpoint,
                    p_p256dh: sub.p256dh,
                    p_auth: sub.auth,
                    p_app: msg.app === 'merchant' ? 'merchant' : app,
                    p_user_agent: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 500) : null,
                });

                if (msg.oldEndpoint && msg.oldEndpoint !== sub.endpoint) {
                    await supabase
                        .from('push_subscriptions')
                        .delete()
                        .eq('endpoint', msg.oldEndpoint);
                }
            } catch (err) {
                console.warn('[PWA] Failed to sync renewed push subscription:', err?.message || err);
            }
        };

        navigator.serviceWorker.addEventListener('message', handleSwMessage);
        return () => {
            navigator.serviceWorker.removeEventListener('message', handleSwMessage);
        };
    }, [app, supabase, user?.id]);

    // A phone keeps one push subscription for the whole site, whoever is signed
    // in. When a different account signs in and the database says that
    // subscription isn't theirs, stop it in the browser so the previous
    // account's alerts stop arriving here. This account can then turn
    // notifications on for itself from Profile.
    useEffect(() => {
        if (typeof window === 'undefined') return;
        if (app === 'admin' || isAdminContext()) return;
        if (!supabase || !user?.id) return;
        releaseForeignDeviceSubscription(supabase);
    }, [app, supabase, user?.id]);

    return null;
}
