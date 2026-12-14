'use client';

import React, { useEffect, useRef } from 'react';
import { Share, PlusSquare, CheckCircle2, X } from 'lucide-react';
import { useTagdeer } from '@/context/TagdeerContext';

/**
 * Short step-by-step sheet for iPhone and iPad, where no website can install
 * itself: Share → Add to Home Screen → Add. Arabic-first, RTL-aware.
 * Sits above the mobile bottom tab bar (z-index) and respects the iPhone safe area.
 */
export default function IosInstallGuide({ open, onClose }) {
    const { t, isRTL } = useTagdeer();
    const closeRef = useRef(null);

    useEffect(() => {
        if (!open) return undefined;
        closeRef.current?.focus();
        const onKey = (event) => {
            if (event.key === 'Escape') onClose?.();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [open, onClose]);

    if (!open) return null;

    const steps = [
        { icon: Share, text: t('pwa_ios_step_share') },
        { icon: PlusSquare, text: t('pwa_ios_step_add') },
        { icon: CheckCircle2, text: t('pwa_ios_step_confirm') },
    ];

    return (
        <div
            className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center bg-slate-900/50 p-0 sm:p-4"
            onClick={onClose}
            data-ios-install-guide=""
        >
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="ios-install-guide-title"
                dir={isRTL ? 'rtl' : 'ltr'}
                onClick={(event) => event.stopPropagation()}
                className="w-full sm:max-w-sm bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] text-start animate-in fade-in slide-in-from-bottom-4"
            >
                <div className="flex items-start justify-between gap-3">
                    <h2 id="ios-install-guide-title" className="text-base font-bold text-slate-900 leading-snug">
                        {t('pwa_ios_guide_title')}
                    </h2>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label={t('pwa_ios_guide_close')}
                        className="p-1.5 -m-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors shrink-0"
                    >
                        <X className="w-5 h-5" aria-hidden="true" />
                    </button>
                </div>

                <ol className="mt-4 space-y-3 list-none p-0 m-0">
                    {steps.map(({ icon: Icon, text }, index) => (
                        <li key={index} className="flex items-start gap-3">
                            <span className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0 font-bold text-sm">
                                <Icon className="w-5 h-5" aria-hidden="true" />
                            </span>
                            <p className="text-sm text-slate-700 leading-relaxed pt-1.5">
                                <span className="font-bold text-slate-900">{index + 1}. </span>
                                {text}
                            </p>
                        </li>
                    ))}
                </ol>

                <p className="mt-4 text-xs text-slate-500 leading-relaxed">{t('pwa_ios_guide_note')}</p>

                <button
                    ref={closeRef}
                    type="button"
                    onClick={onClose}
                    className="mt-4 w-full min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold transition-colors"
                >
                    {t('pwa_ios_guide_close')}
                </button>
            </div>
        </div>
    );
}
