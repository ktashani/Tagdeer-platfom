'use client';

import { useEffect, useState } from 'react';

// platform_config keys read by the G1 Gader ledger trigger (gader_ledger_capture).
export const GADER_PAUSED_KEY = 'gader_earning_paused';
export const GADER_DAILY_CAP_KEY = 'gader_daily_earn_cap';
export const GADER_WEEKLY_CAP_KEY = 'gader_weekly_earn_cap';
export const DEFAULT_DAILY_CAP = 150;
export const DEFAULT_WEEKLY_CAP = 600;

export function readSwitch(value) {
    if (value === undefined || value === null) return false;
    return ['true', '1', 'on', 'yes'].includes(String(value).trim().toLowerCase());
}

export function readCap(value, fallback) {
    const n = Number(value);
    return value === null || value === undefined || value === '' || Number.isNaN(n) || n < 0 ? fallback : n;
}

/**
 * Stop switch and earning caps for Gader (G1). Caps limit Gader earned from
 * Tagdeer, helpful votes, coupon redemptions, walk-in scans and new listings
 * per rolling 24 hours and 7 days. The switch stops that earning entirely.
 * Admin adjustments and fraud clawbacks are never capped or stopped.
 */
export default function GaderEarningControls({ supabase, canEdit, toast }) {
    const [paused, setPaused] = useState(false);
    const [dailyCap, setDailyCap] = useState(String(DEFAULT_DAILY_CAP));
    const [weeklyCap, setWeeklyCap] = useState(String(DEFAULT_WEEKLY_CAP));
    const [isSaving, setIsSaving] = useState(false);

    useEffect(() => {
        if (!supabase) return;
        let cancelled = false;
        const read = (key) =>
            supabase.from('platform_config').select('value').eq('key', key).maybeSingle();
        (async () => {
            const [p, d, w] = await Promise.all([
                read(GADER_PAUSED_KEY),
                read(GADER_DAILY_CAP_KEY),
                read(GADER_WEEKLY_CAP_KEY),
            ]);
            if (cancelled) return;
            setPaused(readSwitch(p?.data?.value));
            setDailyCap(String(readCap(d?.data?.value, DEFAULT_DAILY_CAP)));
            setWeeklyCap(String(readCap(w?.data?.value, DEFAULT_WEEKLY_CAP)));
        })();
        return () => { cancelled = true; };
    }, [supabase]);

    const save = async (rows, successMsg) => {
        if (!supabase || !canEdit) return false;
        setIsSaving(true);
        try {
            const { error } = await supabase.from('platform_config').upsert(rows, { onConflict: 'key' });
            if (error) throw error;
            toast?.(successMsg, 'success');
            return true;
        } catch (err) {
            toast?.(err.message || 'Could not save Gader settings', 'error');
            return false;
        } finally {
            setIsSaving(false);
        }
    };

    const togglePause = async () => {
        const next = !paused;
        if (next && typeof window !== 'undefined' && !window.confirm('Stop all Gader earning for everyone until you turn it back on?')) {
            return;
        }
        if (await save([{ key: GADER_PAUSED_KEY, value: next }], next ? 'Gader earning stopped' : 'Gader earning resumed')) {
            setPaused(next);
        }
    };

    const saveCaps = async () => {
        const d = Number(dailyCap);
        const w = Number(weeklyCap);
        if (!Number.isFinite(d) || !Number.isFinite(w) || d < 0 || w < 0) {
            toast?.('Caps must be zero or more', 'error');
            return;
        }
        await save(
            [
                { key: GADER_DAILY_CAP_KEY, value: d },
                { key: GADER_WEEKLY_CAP_KEY, value: w },
            ],
            'Gader caps saved'
        );
    };

    return (
        <section aria-label="Gader earning" className="mb-4 rounded-xl border border-slate-800 bg-slate-900/40 p-4 text-sm">
            <div className="flex flex-wrap items-center gap-3">
                <span className="text-slate-400">
                    Gader earning:{' '}
                    <strong className={paused ? 'text-amber-300' : 'text-emerald-400'}>
                        {paused ? 'Stopped' : 'Running'}
                    </strong>
                </span>
                {canEdit && (
                    <button
                        type="button"
                        onClick={togglePause}
                        disabled={isSaving}
                        className="px-3 py-1 rounded-lg border border-slate-700 hover:bg-slate-800 disabled:opacity-50 text-xs"
                    >
                        {paused ? 'Resume Gader earning' : 'Stop Gader earning'}
                    </button>
                )}
            </div>
            <div className="mt-3 flex flex-wrap items-end gap-3">
                <label className="flex flex-col gap-1 text-xs text-slate-400">
                    Max Gader earned per 24 hours
                    <input
                        type="number"
                        min="0"
                        value={dailyCap}
                        onChange={(e) => setDailyCap(e.target.value)}
                        disabled={!canEdit}
                        className="w-28 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-slate-200"
                    />
                </label>
                <label className="flex flex-col gap-1 text-xs text-slate-400">
                    Max Gader earned per 7 days
                    <input
                        type="number"
                        min="0"
                        value={weeklyCap}
                        onChange={(e) => setWeeklyCap(e.target.value)}
                        disabled={!canEdit}
                        className="w-28 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-slate-200"
                    />
                </label>
                {canEdit && (
                    <button
                        type="button"
                        onClick={saveCaps}
                        disabled={isSaving}
                        className="px-3 py-1 rounded-lg border border-slate-700 hover:bg-slate-800 disabled:opacity-50 text-xs"
                    >
                        Save caps
                    </button>
                )}
            </div>
            <p className="mt-2 text-xs text-slate-500">
                Caps and the stop switch cover Gader from Tagdeer, helpful votes, coupon redemptions, walk-in scans and new listings.
                Admin adjustments and fraud clawbacks are not affected. Every change is kept in the Gader ledger.
            </p>
        </section>
    );
}
