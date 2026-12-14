'use client';

import React, { useEffect, useState } from 'react';
import { BellRing, X } from 'lucide-react';
import { useTagdeer } from '@/context/TagdeerContext';
import { detectPushState } from '@/lib/pushClient';
import PushToggle from './PushToggle';

const DISMISSED_KEY = 'tagdeer_first_coupon_push_prompt_done';

/**
 * One-time contextual prompt shown after a customer receives a coupon
 * ("Want to know before your coupons expire?"). Hidden once dismissed,
 * already subscribed, blocked, or unsupported.
 */
export default function FirstCouponPushCard({ className = '' }) {
    const { user, t, isRTL } = useTagdeer();
    const [visible, setVisible] = useState(false);

    useEffect(() => {
        if (typeof window === 'undefined' || !user?.id) return;
        try {
            if (window.localStorage.getItem(DISMISSED_KEY) === '1') {
                return;
            }
        } catch {
            // Ignore private storage errors
        }

        let active = true;
        detectPushState().then(({ state }) => {
            if (!active) return;
            // Show only when actionable (off or needs_install on iOS Safari)
            if (state === 'off' || state === 'needs_install') {
                setVisible(true);
            }
        });

        return () => {
            active = false;
        };
    }, [user?.id]);

    const markDone = () => {
        setVisible(false);
        try {
            window.localStorage.setItem(DISMISSED_KEY, '1');
        } catch {
            // Ignore storage errors
        }
    };

    if (!visible) return null;

    return (
        <div
            dir={isRTL ? 'rtl' : 'ltr'}
            data-testid="first-coupon-push-card"
            className={`p-4 rounded-2xl bg-emerald-50/90 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 ${className}`}
        >
            <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                    <BellRing className="w-4 h-4" />
                </div>
                <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                            {t('first_coupon_push_title')}
                        </p>
                        <button
                            type="button"
                            onClick={markDone}
                            aria-label={t('first_coupon_push_dismiss')}
                            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 shrink-0"
                        >
                            <X className="w-4 h-4" />
                        </button>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 mb-3 leading-relaxed">
                        {t('first_coupon_push_desc')}
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                        <PushToggle app="public" compact={true} showTypeMutes={false} onSubscribed={markDone} />
                        <button
                            type="button"
                            onClick={markDone}
                            className="px-3 py-2 text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                        >
                            {t('first_coupon_push_dismiss')}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
