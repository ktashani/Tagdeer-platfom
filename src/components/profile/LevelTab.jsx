'use client';

import React, { useEffect, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { useTagdeer } from '@/context/TagdeerContext';
import { usePlatformConfig } from '@/hooks/usePlatformConfig';
import { getBarrierProgress } from '@/lib/couponEngine';
import {
    DEFAULT_TIER_SETTINGS, gaderBar, gaderLeftText, normalizeTierName, tierLabel, tierRows, tierSettingsFromConfig,
} from '@/lib/rewardsHub';
import { TierGateHint } from './TierGateHint';

const CONFIG_KEYS = [
    'vip_thresholds', 'pool_coupons_per_week_by_tier', 'pool_early_access',
    'gader_earn_caps_by_tier', 'gader_daily_earn_cap', 'gader_weekly_earn_cap',
];

function Bar({ testId, title, bar, doneText, lang }) {
    return (
        <div data-testid={testId} className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-baseline justify-between gap-3 mb-2">
                <p className="font-bold text-slate-800 text-sm">{title}</p>
                <p className="text-xs font-semibold text-slate-500">
                    {bar.done ? doneText : gaderLeftText(bar, lang)}
                </p>
            </div>
            <div
                className="h-2.5 rounded-full bg-slate-100 overflow-hidden"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={bar.pct}
                aria-label={title}
            >
                <div className="h-full rounded-full bg-emerald-600 transition-all" style={{ width: `${bar.pct}%` }} />
            </div>
        </div>
    );
}

/**
 * Rewards hub, My level: the member's two Migdar bars (next coupon on top,
 * next level below) and the level table with their row marked. Every number
 * comes from the admin's Tier rules, so it changes when they change.
 */
export default function LevelTab() {
    const { supabase, user, lang } = useTagdeer() || {};
    const ar = lang === 'ar';
    const { minGaderForRewards } = usePlatformConfig();
    const [status, setStatus] = useState(null);
    const [settings, setSettings] = useState(DEFAULT_TIER_SETTINGS);

    useEffect(() => {
        if (!supabase?.rpc || !user?.id) return;
        let cancelled = false;
        supabase.rpc('member_tier_status').then(({ data, error }) => {
            if (!cancelled && !error && data && !data.error) setStatus(data);
        });
        return () => { cancelled = true; };
    }, [supabase, user?.id, user?.gader]);

    useEffect(() => {
        if (!supabase?.from) return;
        let cancelled = false;
        supabase.from('platform_config').select('key, value').in('key', CONFIG_KEYS).then(({ data, error }) => {
            if (!cancelled && !error && Array.isArray(data)) setSettings(tierSettingsFromConfig(data));
        });
        return () => { cancelled = true; };
    }, [supabase]);

    const gader = status?.gader ?? user?.gader_points ?? user?.gader ?? 0;
    const myTier = normalizeTierName(status?.tier || user?.vipTier);
    const coupon = getBarrierProgress({ ...user, gader }, minGaderForRewards);
    const couponBar = gaderBar(gader, coupon.required);
    const nextTier = status?.next_tier || null;
    const tierBar = nextTier ? gaderBar(gader, status?.next_tier_gader) : null;
    const rows = tierRows(settings);
    const fmt = (n) => Number(n).toLocaleString(ar ? 'ar-LY' : 'en-US');

    return (
        <section data-testid="level-tab" dir={ar ? 'rtl' : 'ltr'} className="space-y-4">
            <div>
                <h2 className="text-xl font-black text-slate-900 dark:text-white">{ar ? 'مستواي' : 'My level'}</h2>
                <p className="text-sm text-slate-500 mt-1" data-testid="level-summary">
                    {ar
                        ? `مستواك ${tierLabel(myTier, 'ar')}، ولديك ${fmt(gader)} قَدْر.`
                        : `You're ${myTier}, with ${fmt(gader)} Gader.`}
                </p>
            </div>

            <Bar
                testId="level-coupon-bar"
                title={ar ? `الكوبونات تُفتح عند ${fmt(coupon.required)} قَدْر` : `Coupons open at ${fmt(coupon.required)} Gader`}
                bar={couponBar}
                doneText={coupon.meetsPhone
                    ? (ar ? 'مفتوحة' : 'Open')
                    : (ar ? 'وثّق هاتفك لفتحها' : 'Verify your phone to open them')}
                lang={lang}
            />

            {tierBar ? (
                <div>
                    <Bar
                        testId="level-tier-bar"
                        title={ar ? `المستوى التالي: ${tierLabel(nextTier, 'ar')}` : `Next level: ${nextTier}`}
                        bar={tierBar}
                        doneText={ar ? 'لديك ما يكفي من القَدْر' : 'You have enough Gader'}
                        lang={lang}
                    />
                    <TierGateHint status={status} lang={lang} />
                </div>
            ) : status && (
                <p data-testid="level-top" className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-semibold text-emerald-800">
                    {ar ? 'وصلت إلى أعلى مستوى.' : "You've reached the top level."}
                </p>
            )}

            <div className="rounded-2xl border border-slate-200 bg-white overflow-x-auto">
                <table className="w-full text-sm" data-testid="level-table">
                    <thead className="bg-slate-50 text-slate-500 text-xs">
                        <tr>
                            <th scope="col" className="p-3 text-start">{ar ? 'المستوى' : 'Level'}</th>
                            <th scope="col" className="p-3 text-start">{ar ? 'القَدْر' : 'Gader'}</th>
                            <th scope="col" className="p-3 text-start">{ar ? 'كوبونات أسبوعياً' : 'Coupons a week'}</th>
                            <th scope="col" className="p-3 text-start">{ar ? 'اطلاع مبكر' : 'First look'}</th>
                            <th scope="col" className="p-3 text-start">{ar ? 'حد القَدْر الأسبوعي' : 'Weekly Gader limit'}</th>
                        </tr>
                    </thead>
                    <tbody>
                        {rows.map((r) => {
                            const mine = r.tier === myTier;
                            return (
                                <tr
                                    key={r.tier}
                                    data-testid={`level-row-${r.tier}`}
                                    aria-current={mine ? 'true' : undefined}
                                    className={`border-t border-slate-100 ${mine ? 'bg-emerald-50 font-bold text-emerald-900' : 'text-slate-700'}`}
                                >
                                    <th scope="row" className="p-3 text-start">
                                        {tierLabel(r.tier, lang)}
                                        {mine && <span className="ms-2 text-[11px] font-bold text-emerald-700">{ar ? '(أنت)' : '(you)'}</span>}
                                    </th>
                                    <td className="p-3">{fmt(r.gader)}</td>
                                    <td className="p-3">{fmt(r.poolPerWeek)}</td>
                                    <td className="p-3">
                                        {r.earlyAccess
                                            ? <CheckCircle2 className="w-4 h-4 text-emerald-600" aria-label={ar ? 'نعم' : 'Yes'} />
                                            : <span aria-label={ar ? 'لا' : 'No'}>–</span>}
                                    </td>
                                    <td className="p-3">{fmt(r.weeklyCap)}</td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
            <p className="text-xs text-slate-500">
                {ar
                    ? `الاطلاع المبكر: ترى كوبونات الصندوق الجديدة قبل غيرك بـ ${fmt(settings.earlyAccess.hours)} ساعة. القَدْر تقدير وليس نقوداً، ولا يُشترى أو يُحوَّل.`
                    : `First look: you see new pool coupons ${fmt(settings.earlyAccess.hours)} hours before others. Gader is recognition, not money; it can't be bought or moved.`}
            </p>
        </section>
    );
}
