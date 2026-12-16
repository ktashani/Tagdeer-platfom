"use client";

import { useEffect, useState } from 'react';
import { Bell, BellOff, Heart } from 'lucide-react';
import { useTagdeer } from '@/context/TagdeerContext';

// Below this the count reads as a weakness, so it stays hidden.
export const MIN_SHOWN_FOLLOWERS = 10;

export function followerCountText(count, isAr) {
    const n = Number(count) || 0;
    if (n < MIN_SHOWN_FOLLOWERS) return '';
    return isAr ? `${n} متابع` : `${n} followers`;
}

/**
 * F1: follow a business from its public page. Followers with the bell on
 * hear when the business publishes a counter offer (walk-in promotion,
 * Buy X get Y, stamp card). Following earns no Gader. Visitors are asked to
 * sign in first.
 */
export default function FollowButton({ businessId, isRTL = true }) {
    const isAr = isRTL;
    const { supabase, user, setShowLoginModal, showToast } = useTagdeer();
    const [state, setState] = useState({ following: false, notify: false, follower_count: 0 });
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        if (!supabase || !businessId) return;
        let cancelled = false;
        (async () => {
            const { data, error } = await supabase.rpc('business_follow_state', { p_business_id: businessId });
            if (!cancelled && !error && data) setState(data);
        })();
        return () => { cancelled = true; };
    }, [supabase, businessId, user?.id]);

    const call = async (fn, args, okText) => {
        if (!user) {
            setShowLoginModal?.(true);
            return;
        }
        setBusy(true);
        try {
            const { data, error } = await supabase.rpc(fn, { p_business_id: businessId, ...args });
            if (error || !data?.success) {
                showToast?.(data?.error || (isAr ? 'تعذّر الحفظ. حاول مرة أخرى.' : 'Could not save. Try again.'));
                return;
            }
            setState({ following: data.following, notify: data.notify, follower_count: data.follower_count });
            if (okText) showToast?.(okText);
        } finally {
            setBusy(false);
        }
    };

    const countText = followerCountText(state.follower_count, isAr);

    if (!state.following) {
        return (
            <div className="flex items-center gap-2" data-testid="follow-button">
                <button
                    type="button"
                    disabled={busy}
                    onClick={() => call('follow_business', {}, isAr ? 'ستصلك عروضهم الجديدة.' : 'You will hear about their new offers.')}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold px-4 py-2 disabled:opacity-60"
                >
                    <Heart className="w-4 h-4" aria-hidden="true" />
                    {isAr ? 'متابعة' : 'Follow'}
                </button>
                {countText && <span className="text-xs text-slate-500" data-testid="follower-count">{countText}</span>}
            </div>
        );
    }

    return (
        <div className="flex items-center gap-2" data-testid="follow-button">
            <button
                type="button"
                disabled={busy}
                aria-pressed="true"
                onClick={() => call('unfollow_business', {}, null)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-600 text-emerald-700 dark:text-emerald-400 text-sm font-bold px-4 py-2 disabled:opacity-60"
            >
                <Heart className="w-4 h-4 fill-current" aria-hidden="true" />
                {isAr ? 'تتابعه' : 'Following'}
            </button>
            <button
                type="button"
                disabled={busy}
                data-testid="follow-bell"
                aria-pressed={state.notify ? 'true' : 'false'}
                aria-label={state.notify
                    ? (isAr ? 'إيقاف تنبيهات العروض' : 'Turn off offer alerts')
                    : (isAr ? 'تشغيل تنبيهات العروض' : 'Turn on offer alerts')}
                onClick={() => call('set_follow_notify', { p_notify: !state.notify },
                    state.notify
                        ? (isAr ? 'لن تصلك تنبيهات عروضهم.' : 'Offer alerts are off.')
                        : (isAr ? 'ستصلك تنبيهات عروضهم.' : 'Offer alerts are on.'))}
                className="inline-flex items-center justify-center w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 disabled:opacity-60"
            >
                {state.notify ? <Bell className="w-4 h-4" aria-hidden="true" /> : <BellOff className="w-4 h-4" aria-hidden="true" />}
            </button>
            {countText && <span className="text-xs text-slate-500" data-testid="follower-count">{countText}</span>}
        </div>
    );
}
