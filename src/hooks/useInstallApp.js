'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import {
    subscribeInstall,
    getInstallSnapshot,
    getServerInstallSnapshot,
    promptInstall,
} from '@/lib/installPrompt';
import { isStandaloneMode, isIosBrowserNeedsInstall } from '@/lib/pushClient';

/**
 * Tells a component how this device can install Tagdeer.
 *
 * mode:
 *  - 'native'      Chrome / Edge (Android, desktop) offered an install prompt: one tap installs.
 *  - 'ios'         iPhone / iPad browser tab: no site can install itself, show the Share → Add to Home Screen guide.
 *  - 'installed'   already running as the installed app, or just installed.
 *  - 'unavailable' nothing to offer (e.g. Firefox desktop, or the browser has not offered a prompt).
 *
 * Starts as 'unavailable' on the server and first client render, so the markup matches during hydration.
 */
export function useInstallApp() {
    const { deferredPrompt, installed } = useSyncExternalStore(
        subscribeInstall,
        getInstallSnapshot,
        getServerInstallSnapshot
    );
    const [env, setEnv] = useState({ ready: false, standalone: false, ios: false });

    useEffect(() => {
        if (typeof window === 'undefined') return undefined;
        const update = () => {
            setEnv({
                ready: true,
                standalone: isStandaloneMode(),
                ios: isIosBrowserNeedsInstall(),
            });
        };
        update();

        let mediaQuery = null;
        try {
            mediaQuery = window.matchMedia ? window.matchMedia('(display-mode: standalone)') : null;
            mediaQuery?.addEventListener?.('change', update);
        } catch {
            mediaQuery = null;
        }
        return () => {
            try {
                mediaQuery?.removeEventListener?.('change', update);
            } catch {
                // ignore
            }
        };
    }, []);

    let mode = 'unavailable';
    if (env.ready) {
        if (env.standalone || installed) mode = 'installed';
        else if (deferredPrompt) mode = 'native';
        else if (env.ios) mode = 'ios';
    }

    return { mode, install: promptInstall };
}

export default useInstallApp;
