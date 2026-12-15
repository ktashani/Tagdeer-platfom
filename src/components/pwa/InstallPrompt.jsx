'use client';

import React, { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { Download, Share, X, Smartphone } from 'lucide-react';
import { useTagdeer } from '@/context/TagdeerContext';
import { isStandaloneMode, isIosBrowserNeedsInstall } from '@/lib/pushClient';
import IosInstallGuide from './IosInstallGuide';
import {
    subscribeInstall,
    getInstallSnapshot,
    getServerInstallSnapshot,
    promptInstall,
} from '@/lib/installPrompt';

const DISMISS_DURATION_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

function getStorageKeys(app) {
    return {
        dismissedAt: `tagdeer_pwa_install_dismissed_${app}`,
        visits: `tagdeer_pwa_visits_${app}`,
    };
}

function isDismissedRecently(key) {
    try {
        const raw = window.localStorage.getItem(key);
        if (!raw) return false;
        const ts = Number(raw);
        return Number.isFinite(ts) && Date.now() - ts < DISMISS_DURATION_MS;
    } catch {
        return false;
    }
}

/**
 * Non-intrusive PWA install card shared across public and merchant apps.
 * - Hidden when already running in standalone mode or dismissed within 30 days.
 * - Shown on the 2nd+ visit OR after a meaningful action (vote, coupon, or custom trigger).
 * - Shows a native Install CTA when `beforeinstallprompt` fires, or a short
 *   Safari Share → Add to Home Screen guide on iPhone/iPad.
 */
export default function InstallPrompt({ app = 'public', forceEligible = false }) {
    const { t, isRTL } = useTagdeer();
    // The browser's install prompt is shared with the header InstallAppButton.
    const { deferredPrompt, installed } = useSyncExternalStore(
        subscribeInstall,
        getInstallSnapshot,
        getServerInstallSnapshot
    );
    const [isIosGuide, setIsIosGuide] = useState(false);
    const [isEligible, setIsEligible] = useState(forceEligible);
    const [dismissed, setDismissed] = useState(true);
    const [installing, setInstalling] = useState(false);
    const [guideOpen, setGuideOpen] = useState(false);
    const closeGuide = useCallback(() => setGuideOpen(false), []);

    useEffect(() => {
        if (typeof window === 'undefined') return;
        if (isStandaloneMode()) {
            setDismissed(true);
            return;
        }

        const keys = getStorageKeys(app);
        if (isDismissedRecently(keys.dismissedAt)) {
            setDismissed(true);
            return;
        }

        setDismissed(false);

        // Track visits so the prompt shows on the 2nd visit rather than first load
        try {
            const prevVisits = Number(window.localStorage.getItem(keys.visits) || '0');
            const nextVisits = Number.isFinite(prevVisits) ? prevVisits + 1 : 1;
            window.localStorage.setItem(keys.visits, String(nextVisits));
            if (nextVisits >= 2) {
                setIsEligible(true);
            }
        } catch {
            // localStorage unavailable (private mode)
        }

        if (isIosBrowserNeedsInstall()) {
            setIsIosGuide(true);
        }

        const handleMeaningfulAction = () => {
            setIsEligible(true);
        };

        window.addEventListener('trust-ledger-vote', handleMeaningfulAction);
        window.addEventListener('trust-ledger-coupon', handleMeaningfulAction);
        window.addEventListener('tagdeer-pwa-prompt-eligible', handleMeaningfulAction);

        return () => {
            window.removeEventListener('trust-ledger-vote', handleMeaningfulAction);
            window.removeEventListener('trust-ledger-coupon', handleMeaningfulAction);
            window.removeEventListener('tagdeer-pwa-prompt-eligible', handleMeaningfulAction);
        };
    }, [app]);

    const handleDismiss = () => {
        setDismissed(true);
        try {
            window.localStorage.setItem(getStorageKeys(app).dismissedAt, String(Date.now()));
        } catch {
            // Ignore storage errors
        }
    };

    const handleInstallClick = async () => {
        if (!deferredPrompt || installing) return;
        setInstalling(true);
        try {
            const outcome = await promptInstall();
            if (outcome === 'accepted') {
                setDismissed(true);
            } else if (outcome === 'dismissed') {
                handleDismiss();
            }
        } finally {
            setInstalling(false);
        }
    };

    const canShow = !dismissed && !installed && isEligible && (Boolean(deferredPrompt) || isIosGuide);
    if (!canShow) return null;

    const title = isIosGuide
        ? t('pwa_ios_guide_title')
        : app === 'merchant'
            ? t('pwa_install_title_merchant')
            : app === 'admin'
                ? t('pwa_install_title_admin')
                : t('pwa_install_title_public');

    const description = isIosGuide
        ? t('pwa_ios_guide_steps')
        : app === 'merchant'
            ? t('pwa_install_desc_merchant')
            : app === 'admin'
                ? t('pwa_install_desc_admin')
                : t('pwa_install_desc_public');

    return (
        <>
        <IosInstallGuide open={guideOpen} onClose={closeGuide} />
        <div
            role="region"
            data-install-prompt=""
            aria-label={title}
            dir={isRTL ? 'rtl' : 'ltr'}
            className="fixed bottom-4 inset-x-4 sm:inset-x-auto sm:end-4 z-[90] max-w-md bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 rounded-2xl shadow-xl p-4 animate-in fade-in slide-in-from-bottom-4"
        >
            <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                    {isIosGuide ? <Share className="w-5 h-5" /> : <Smartphone className="w-5 h-5" />}
                </div>
                <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                            {title}
                        </h3>
                        <button
                            type="button"
                            onClick={handleDismiss}
                            aria-label="Close"
                            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
                        >
                            <X className="w-4 h-4" />
                        </button>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                        {description}
                    </p>
                    <div className="flex items-center gap-2 mt-3">
                        {isIosGuide && (
                            <button
                                type="button"
                                onClick={() => setGuideOpen(true)}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition-colors"
                            >
                                <Share className="w-3.5 h-3.5" />
                                {t('pwa_ios_guide_how')}
                            </button>
                        )}
                        {!isIosGuide && deferredPrompt && (
                            <button
                                type="button"
                                onClick={handleInstallClick}
                                disabled={installing}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition-colors disabled:opacity-60"
                            >
                                <Download className="w-3.5 h-3.5" />
                                {t('pwa_install_cta')}
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={handleDismiss}
                            className="px-3 py-2 rounded-xl text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                        >
                            {t('pwa_install_dismiss')}
                        </button>
                    </div>
                </div>
            </div>
        </div>
        </>
    );
}
