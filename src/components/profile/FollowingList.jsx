'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Bell, BellOff, Heart, Store } from 'lucide-react';
import { useTagdeer } from '@/context/TagdeerContext';

/**
 * F1: the places a member follows, at the top of Near me. Each row links to
 * the business page, shows how many counter offers are live there and has a
 * bell switch for offer alerts. Hidden when the member follows nobody.
 */
export default function FollowingList() {
    const { supabase, user, lang, showToast } = useTagdeer() || {};
    const ar = lang === 'ar';
    const [rows, setRows] = useState([]);
    const [busy, setBusy] = useState(null);

    useEffect(() => {
        if (!supabase?.rpc || !user?.id) return;
        let cancelled = false;
        supabase.rpc('get_my_follows').then(({ data, error }) => {
            if (!cancelled && !error && Array.isArray(data)) setRows(data);
        });
        return () => { cancelled = true; };
    }, [supabase, user?.id]);

    if (rows.length === 0) return null;

    const run = async (row, fn, args) => {
        setBusy(row.business_id);
        try {
            const { data, error } = await supabase.rpc(fn, { p_business_id: row.business_id, ...args });
            if (error || !data?.success) {
                showToast?.(data?.error || (ar ? 'تعذّر الحفظ. حاول مرة أخرى.' : 'Could not save. Try again.'));
                return;
            }
            setRows((prev) => (data.following
                ? prev.map((r) => (r.business_id === row.business_id ? { ...r, notify: data.notify } : r))
                : prev.filter((r) => r.business_id !== row.business_id)));
        } finally {
            setBusy(null);
        }
    };

    return (
        <section className="mb-6" data-testid="following-list" dir={ar ? 'rtl' : 'ltr'} aria-label={ar ? 'أماكن تتابعها' : 'Places you follow'}>
            <h3 className="text-sm font-bold text-slate-700 dark:text-slate-200 mb-2 flex items-center gap-1.5">
                <Heart className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                {ar ? 'أماكن تتابعها' : 'Places you follow'}
            </h3>
            <ul className="space-y-2">
                {rows.map((r) => {
                    const live = Number(r.live_offers) || 0;
                    const name = r.slug
                        ? <Link href={`/b/${r.slug}`} className="font-bold text-slate-900 dark:text-white hover:text-emerald-700">{r.name}</Link>
                        : <span className="font-bold text-slate-900 dark:text-white">{r.name}</span>;
                    return (
                        <li key={r.business_id} data-testid={`follow-row-${r.business_id}`}
                            className="flex items-center gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
                            {r.logo_url
                                ? <img src={r.logo_url} alt="" className="w-9 h-9 rounded-lg object-cover shrink-0" />
                                : <span className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0"><Store className="w-4 h-4 text-slate-500" aria-hidden="true" /></span>}
                            <div className="min-w-0 flex-1">
                                {name}
                                <p className="text-xs text-slate-500">
                                    {live > 0
                                        ? (ar ? `${live} ${live === 1 ? 'عرض متاح الآن' : 'عروض متاحة الآن'}` : `${live} ${live === 1 ? 'offer' : 'offers'} on now`)
                                        : (ar ? 'لا عروض الآن' : 'No offers right now')}
                                </p>
                            </div>
                            <button
                                type="button"
                                disabled={busy === r.business_id}
                                data-testid={`follow-bell-${r.business_id}`}
                                aria-pressed={r.notify ? 'true' : 'false'}
                                aria-label={r.notify ? (ar ? 'إيقاف تنبيهات العروض' : 'Turn off offer alerts') : (ar ? 'تشغيل تنبيهات العروض' : 'Turn on offer alerts')}
                                onClick={() => run(r, 'set_follow_notify', { p_notify: !r.notify })}
                                className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600"
                            >
                                {r.notify ? <Bell className="w-4 h-4" aria-hidden="true" /> : <BellOff className="w-4 h-4" aria-hidden="true" />}
                            </button>
                            <button
                                type="button"
                                disabled={busy === r.business_id}
                                data-testid={`unfollow-${r.business_id}`}
                                onClick={() => run(r, 'unfollow_business', {})}
                                className="text-xs font-semibold text-slate-500 hover:text-red-600 px-2"
                            >
                                {ar ? 'إلغاء المتابعة' : 'Unfollow'}
                            </button>
                        </li>
                    );
                })}
            </ul>
        </section>
    );
}
