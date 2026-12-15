'use client';

import React, { useCallback, useState } from 'react';
import { Download } from 'lucide-react';
import { useTagdeer } from '@/context/TagdeerContext';
import { useInstallApp } from '@/hooks/useInstallApp';
import IosInstallGuide from './IosInstallGuide';

const VARIANT_CLASSES = {
    // Public site header (white background)
    light: 'border border-emerald-600 text-emerald-700 bg-white hover:bg-emerald-50',
    // Merchant portal top bar (dark background)
    dark: 'border border-emerald-500/40 text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/20',
};

const SIZE_CLASSES = {
    regular: 'px-3 py-1.5 text-sm gap-1.5',
    compact: 'min-h-[44px] min-w-[44px] px-3 text-sm gap-1',
};

/**
 * Always-available "Install the app" button.
 * - Chrome / Edge on Android and desktop: opens the browser's install dialog (one tap + confirm).
 * - iPhone / iPad: opens a short Share → Add to Home Screen guide.
 * - `labelClassName` lets a crowded bar show the icon only on narrow phones (text stays for screen readers).
 * - Hidden when the app is already installed or running from the Home Screen,
 *   and when the browser offers no way to install (e.g. Firefox desktop).
 */
export default function InstallAppButton({ app = 'public', variant = 'light', size = 'regular', labelClassName, className = '' }) {
    const { t } = useTagdeer();
    const { mode, install } = useInstallApp();
    const [guideOpen, setGuideOpen] = useState(false);
    const [busy, setBusy] = useState(false);
    const closeGuide = useCallback(() => setGuideOpen(false), []);

    if (mode !== 'native' && mode !== 'ios') {
        return null;
    }

    const handleClick = async () => {
        if (mode === 'ios') {
            setGuideOpen(true);
            return;
        }
        if (busy) return;
        setBusy(true);
        try {
            await install();
        } finally {
            setBusy(false);
        }
    };

    const label = size === 'compact' ? t('pwa_install_short') : t('pwa_install_cta');
    const fullLabel =
        app === 'merchant'
            ? t('pwa_install_title_merchant')
            : app === 'admin'
                ? t('pwa_install_title_admin')
                : t('pwa_install_title_public');

    return (
        <>
            <button
                type="button"
                onClick={handleClick}
                disabled={busy}
                title={fullLabel}
                data-install-app-button={mode}
                className={`inline-flex items-center justify-center rounded-xl font-bold whitespace-nowrap transition-colors disabled:opacity-60 ${VARIANT_CLASSES[variant] || VARIANT_CLASSES.light} ${SIZE_CLASSES[size] || SIZE_CLASSES.regular} ${className}`}
            >
                <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className={labelClassName}>{label}</span>
            </button>
            <IosInstallGuide open={guideOpen} onClose={closeGuide} />
        </>
    );
}
