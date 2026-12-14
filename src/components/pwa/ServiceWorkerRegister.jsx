'use client';

import { useEffect } from 'react';
import { useTagdeer } from '@/context/TagdeerContext';

function isAdminContext() {
    if (typeof window === 'undefined') return true;
    const host = window.location.hostname || '';
    const pathname = window.location.pathname || '';
    return host.startsWith('admin.') || pathname.startsWith('/admin');
}

/**
 * Registers the shared service worker (/sw.js) for public and merchant apps,
 * and syncs any browser-initiated push subscription renewals back to Supabase.
 * Skipped on the admin portal until admin PWA is in scope.
 */
export default function ServiceWorkerRegister({ app = 'public' }) {
    const { supabase, user } = useTagdeer();

    useEffect(() => {
        if (typeof window === 'undefined') return;
        if (app === 'admin' || isAdminContext()) return;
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

    return null;
}
