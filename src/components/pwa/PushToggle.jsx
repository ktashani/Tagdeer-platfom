'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { Bell, BellOff, BellRing, Share, ShieldAlert, Loader2 } from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import { useTagdeer } from '@/context/TagdeerContext';
import {
    detectPushState,
    subscribeCurrentDevice,
    unsubscribeCurrentDevice,
    isIosDevice,
} from '@/lib/pushClient';
import { MUTABLE_TYPES_BY_APP } from '@/lib/pushRouting';

/**
 * Shared notification opt-in switch and per-type mute panel for both
 * public (customer profile / first coupon card) and merchant (merchant settings) apps.
 */
export default function PushToggle({
    app = 'public',
    compact = false,
    showTypeMutes = true,
    onSubscribed,
}) {
    const { user, setUser, supabase, t, isRTL, showToast } = useTagdeer();
    const [status, setStatus] = useState('loading'); // loading | off | on | blocked | needs_install | unsupported
    const [busy, setBusy] = useState(false);
    const [mutedTypes, setMutedTypes] = useState([]);
    const [savingMute, setSavingMute] = useState(null);
    // The opt-in bonus belongs to the account, not the phone: read it from the
    // profile (refreshed after each toggle), never from the browser's state.
    const [serverAwarded, setServerAwarded] = useState(null);

    const syncProfileGader = useCallback(async () => {
        if (!supabase || !user?.id || typeof setUser !== 'function') return null;
        try {
            const chain = supabase
                .from('profiles')
                ?.select?.('gader_points, vip_tier, push_gader_awarded_amount')
                ?.eq?.('id', user.id);
            if (!chain || typeof chain.maybeSingle !== 'function') return null;
            const { data } = await chain.maybeSingle();
            if (data) {
                setServerAwarded(Number(data.push_gader_awarded_amount) || 0);
                setUser((prev) =>
                    prev
                        ? {
                              ...prev,
                              gader: data.gader_points ?? prev.gader,
                              vipTier: data.vip_tier ?? prev.vipTier,
                              push_gader_awarded_amount: data.push_gader_awarded_amount ?? 0,
                          }
                        : prev
                );
                return data;
            }
        } catch {
            // Non-fatal UI sync
        }
        return null;
    }, [supabase, user?.id, setUser]);

    const refreshState = useCallback(async () => {
        // Passing supabase makes the check per account: a phone that another
        // account turned notifications on for reads as "off" for this one.
        const result = await detectPushState({ supabase });
        setStatus(result.state);
    }, [supabase]);

    useEffect(() => {
        setServerAwarded(null);
    }, [user?.id]);

    // Re-check whenever the signed-in account changes on this phone.
    useEffect(() => {
        refreshState();
    }, [refreshState, user?.id]);

    useEffect(() => {
        if (!supabase || !user?.id || !showTypeMutes || compact) return;
        let active = true;
        (async () => {
            try {
                const chain = supabase
                    .from('push_preferences')
                    ?.select?.('muted_types')
                    ?.eq?.('profile_id', user.id);
                if (!chain || typeof chain.maybeSingle !== 'function') return;
                const { data } = await chain.maybeSingle();
                if (active && Array.isArray(data?.muted_types)) {
                    setMutedTypes(data.muted_types);
                }
            } catch {
                // Ignore if push_preferences table or mock is unavailable
            }
        })();
        return () => {
            active = false;
        };
    }, [supabase, user?.id, showTypeMutes, compact]);

    const handleToggle = async (nextChecked) => {
        if (busy || !user?.id) return;
        setBusy(true);
        try {
            if (nextChecked) {
                const res = await subscribeCurrentDevice({
                    supabase,
                    app,
                    profileId: user.id,
                });
                if (res.ok) {
                    setStatus('on');
                    await syncProfileGader();
                    if (showToast) showToast(t('push_enabled_toast'));
                    if (typeof onSubscribed === 'function') onSubscribed();
                } else if (res.reason === 'blocked') {
                    setStatus('blocked');
                } else if (res.reason === 'needs_install') {
                    setStatus('needs_install');
                } else if (res.reason === 'unsupported' || res.reason === 'missing_vapid_key') {
                    setStatus('unsupported');
                } else if (res.reason !== 'dismissed') {
                    if (showToast) showToast(t('push_error_toast'), 'error');
                }
            } else {
                const res = await unsubscribeCurrentDevice({ supabase });
                if (res.ok) {
                    setStatus('off');
                    await syncProfileGader();
                    if (showToast) showToast(t('push_disabled_toast'));
                } else if (showToast) {
                    showToast(t('push_error_toast'), 'error');
                }
            }
        } catch (err) {
            console.error('[PushToggle] toggle failed:', err);
            await refreshState();
            if (showToast) showToast(t('push_error_toast'), 'error');
        } finally {
            setBusy(false);
        }
    };

    const handleMuteToggle = async (type, allowCategory) => {
        if (!supabase || !user?.id || savingMute) return;
        setSavingMute(type);
        const nextMuted = allowCategory
            ? mutedTypes.filter((item) => item !== type)
            : Array.from(new Set([...mutedTypes, type]));
        const previous = mutedTypes;
        setMutedTypes(nextMuted);

        try {
            const { error } = await supabase.from('push_preferences').upsert(
                {
                    profile_id: user.id,
                    enabled: true,
                    muted_types: nextMuted,
                    updated_at: new Date().toISOString(),
                },
                { onConflict: 'profile_id' }
            );
            if (error) {
                setMutedTypes(previous);
                if (showToast) showToast(t('push_error_toast'), 'error');
            }
        } finally {
            setSavingMute(null);
        }
    };

    const dir = isRTL ? 'rtl' : 'ltr';
    const categories = MUTABLE_TYPES_BY_APP[app] || MUTABLE_TYPES_BY_APP.public;

    if (status === 'loading') {
        return (
            <div dir={dir} className="flex items-center gap-3 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
                <span className="text-sm text-slate-500">{t('push_section_title')}</span>
            </div>
        );
    }

    if (status === 'needs_install') {
        return (
            <div
                dir={dir}
                data-testid="push-state-needs-install"
                className="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800"
            >
                <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
                        <Share className="w-4 h-4" />
                    </div>
                    <div>
                        <p className="text-sm font-bold text-slate-900 dark:text-white">
                            {t('push_status_ios_install_title')}
                        </p>
                        <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                            {t('push_status_ios_install_steps')}
                        </p>
                    </div>
                </div>
            </div>
        );
    }

    if (status === 'blocked') {
        const iosBlocked = isIosDevice();
        return (
            <div
                dir={dir}
                data-testid="push-state-blocked"
                className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800"
            >
                <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-lg bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                        <ShieldAlert className="w-5 h-5" />
                    </div>
                    <div>
                        <p className="text-sm font-bold text-amber-900 dark:text-amber-200">
                            {t('push_status_blocked_title')}
                        </p>
                        <p className="text-xs text-amber-800/90 dark:text-amber-300/90 mt-1 leading-relaxed">
                            {iosBlocked ? t('push_status_blocked_ios_steps') : t('push_status_blocked_steps')}
                        </p>
                    </div>
                </div>
            </div>
        );
    }

    if (status === 'unsupported') {
        return (
            <div
                dir={dir}
                data-testid="push-state-unsupported"
                className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 flex items-center gap-3"
            >
                <BellOff className="w-5 h-5 text-slate-400 shrink-0" />
                <p className="text-xs text-slate-500 dark:text-slate-400">{t('push_status_unsupported')}</p>
            </div>
        );
    }

    const isEnabled = status === 'on';
    const awardedAmount = serverAwarded ?? (Number(user?.push_gader_awarded_amount) || 0);
    const bonusEarned = awardedAmount > 0;

    if (compact) {
        return (
            <div dir={dir} data-testid={`push-state-${status}`} className="flex items-center gap-3">
                <button
                    type="button"
                    onClick={() => handleToggle(!isEnabled)}
                    disabled={busy}
                    className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-colors disabled:opacity-60 ${
                        isEnabled
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200'
                            : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm'
                    }`}
                >
                    {busy ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                    ) : isEnabled ? (
                        <BellRing className="w-4 h-4" />
                    ) : (
                        <Bell className="w-4 h-4" />
                    )}
                    {isEnabled ? t('push_status_on') : t('first_coupon_push_cta')}
                </button>
            </div>
        );
    }

    return (
        <div dir={dir} data-testid={`push-state-${status}`} className="space-y-4">
            <div className="flex items-center justify-between gap-4 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <div className="flex items-center gap-3 min-w-0">
                    <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                            isEnabled
                                ? 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-600 dark:text-emerald-400'
                                : 'bg-slate-200/80 dark:bg-slate-700 text-slate-500'
                        }`}
                    >
                        {busy ? (
                            <Loader2 className="w-5 h-5 animate-spin" />
                        ) : isEnabled ? (
                            <BellRing className="w-5 h-5" />
                        ) : (
                            <Bell className="w-5 h-5" />
                        )}
                    </div>
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-bold text-slate-900 dark:text-white">
                                {t('push_toggle_label')}
                            </p>
                            {app === 'public' && (
                                <span
                                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold ${
                                        bonusEarned
                                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                                            : 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                                    }`}
                                >
                                    {bonusEarned
                                        ? t('push_gader_earned_badge')
                                        : t('push_gader_earn_badge')}
                                </span>
                            )}
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            {isEnabled ? t('push_status_on') : t('push_status_off')}
                        </p>
                        {app === 'public' && (
                            <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">
                                {t('push_gader_note')}
                            </p>
                        )}
                    </div>
                </div>
                <Switch
                    checked={isEnabled}
                    disabled={busy}
                    aria-label={t('push_toggle_label')}
                    onCheckedChange={handleToggle}
                />
            </div>

            {isEnabled && showTypeMutes && categories.length > 0 && (
                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 space-y-3">
                    <p className="text-xs font-bold text-slate-500 uppercase tracking-wide">
                        {t('push_mutes_heading')}
                    </p>
                    <div className="space-y-2.5">
                        {categories.map((cat) => {
                            const allowed = !mutedTypes.includes(cat.type);
                            return (
                                <div key={cat.type} className="flex items-center justify-between gap-3">
                                    <span className="text-sm text-slate-700 dark:text-slate-200">
                                        {t(cat.labelKey)}
                                    </span>
                                    <Switch
                                        checked={allowed}
                                        disabled={savingMute === cat.type}
                                        aria-label={t(cat.labelKey)}
                                        onCheckedChange={(checked) => handleMuteToggle(cat.type, checked)}
                                    />
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}
        </div>
    );
}
