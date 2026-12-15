'use client';

import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { Activity, RefreshCw, Loader2 } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { useTagdeer } from '@/context/TagdeerContext';
import { useAdminRole } from '@/components/admin/AdminGuard';
import { summarize, formatNumber, formatPercent, TIERS } from '@/lib/loyaltyHealth';

// Who may recompute today's numbers. The database enforces the same rule.
export const LOYALTY_REFRESH_ROLES = ['super_admin', 'admin'];

const RANGES = [
    { days: 7, label: '7 days' },
    { days: 30, label: '30 days' },
    { days: 90, label: '90 days' },
];

function Card({ label, value, hint }) {
    return (
        <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
            <p className="text-xs text-slate-400">{label}</p>
            <p className="text-2xl font-semibold mt-1">{value}</p>
            {hint ? <p className="text-xs text-slate-500 mt-1">{hint}</p> : null}
        </div>
    );
}

function Section({ title, subtitle, children }) {
    return (
        <section className="mb-8">
            <h2 className="text-lg font-semibold">{title}</h2>
            {subtitle ? <p className="text-sm text-slate-400 mb-3">{subtitle}</p> : <div className="mb-3" />}
            {children}
        </section>
    );
}

function formatTime(iso) {
    if (!iso) return 'never';
    try {
        return new Date(iso).toLocaleString('en-GB', { timeZone: 'Africa/Tripoli', dateStyle: 'medium', timeStyle: 'short' });
    } catch {
        return iso;
    }
}

export default function LoyaltyHealthPage() {
    const { supabase, showToast } = useTagdeer();
    const { role } = useAdminRole();
    const canRefresh = LOYALTY_REFRESH_ROLES.includes(role);

    const [days, setDays] = useState(30);
    const [health, setHealth] = useState(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [loadError, setLoadError] = useState(false);
    const latestRequest = useRef(0);

    const toast = useCallback((msg, type) => {
        if (showToast) showToast(msg, type);
    }, [showToast]);

    const load = useCallback(async () => {
        if (!supabase) {
            setIsLoading(false);
            return;
        }
        const requestId = ++latestRequest.current;
        setIsLoading(true);
        try {
            const { data, error } = await supabase.rpc('admin_loyalty_health', { p_days: days });
            if (error) throw error;
            if (data?.error) throw new Error(data.error);
            if (requestId !== latestRequest.current) return;
            setHealth(data);
            setLoadError(false);
        } catch (err) {
            console.error('[LoyaltyHealth] failed to load:', err);
            if (requestId === latestRequest.current) {
                setLoadError(true);
                toast('Could not load loyalty numbers', 'error');
            }
        } finally {
            if (requestId === latestRequest.current) setIsLoading(false);
        }
    }, [supabase, days, toast]);

    useEffect(() => {
        load();
    }, [load]);

    const refreshNow = async () => {
        if (!supabase || !canRefresh) return;
        setIsRefreshing(true);
        try {
            const { data, error } = await supabase.rpc('admin_refresh_loyalty_metrics');
            if (error) throw error;
            if (!data?.success) throw new Error(data?.error || 'failed');
            toast("Today's numbers are updated", 'success');
            await load();
        } catch (err) {
            console.error('[LoyaltyHealth] refresh failed:', err);
            toast('Could not update the numbers', 'error');
        } finally {
            setIsRefreshing(false);
        }
    };

    const s = useMemo(() => summarize(health), [health]);

    return (
        <div className="max-w-6xl mx-auto p-4 md:p-8 text-slate-200">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
                <div>
                    <h1 className="text-2xl font-bold flex items-center gap-2">
                        <Activity className="w-6 h-6 text-emerald-400" /> Loyalty health
                    </h1>
                    <p className="text-sm text-slate-400 mt-1">
                        Nightly numbers by Libya day. Counts only, no member details. Last updated {formatTime(s.lastComputedAt)}.
                    </p>
                </div>
                <div className="flex gap-2">
                    <button
                        type="button"
                        onClick={load}
                        className="px-3 py-2 rounded-lg border border-slate-700 hover:bg-slate-800 text-sm flex items-center gap-2"
                    >
                        <RefreshCw className="w-4 h-4" /> Reload
                    </button>
                    {canRefresh ? (
                        <button
                            type="button"
                            onClick={refreshNow}
                            disabled={isRefreshing}
                            className="px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-sm flex items-center gap-2"
                        >
                            {isRefreshing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Activity className="w-4 h-4" />}
                            Update today
                        </button>
                    ) : null}
                </div>
            </div>

            <div role="tablist" aria-label="Range" className="flex gap-1 mb-6 bg-slate-900/50 p-1 rounded-lg border border-slate-800 w-fit">
                {RANGES.map((r) => (
                    <button
                        key={r.days}
                        type="button"
                        role="tab"
                        aria-selected={days === r.days}
                        onClick={() => setDays(r.days)}
                        className={`px-4 py-1.5 rounded-md text-sm ${days === r.days ? 'bg-emerald-500/10 text-emerald-400' : 'text-slate-400 hover:bg-slate-800'}`}
                    >
                        {r.label}
                    </button>
                ))}
            </div>

            {isLoading && !health ? (
                <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-slate-500" /></div>
            ) : loadError && !health ? (
                <p className="text-center text-slate-500 py-16">The numbers could not be loaded.</p>
            ) : !s.hasData ? (
                <p className="text-center text-slate-500 py-16">
                    No numbers yet. They are filled every night at 00:05 Libya time.
                </p>
            ) : (
                <>
                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 mb-8">
                        <Card label="Ratings given" value={formatNumber(s.top.ratings)} />
                        <Card label="Walk-in scans" value={formatNumber(s.top.walkInScans)} />
                        <Card label="New members" value={formatNumber(s.top.newMembers)} />
                        <Card label="Gader earned" value={formatNumber(s.top.gaderEarned)} />
                        <Card label="Coupons given" value={formatNumber(s.top.couponsIssued)} />
                        <Card
                            label="Coupons used"
                            value={formatNumber(s.top.couponsRedeemed)}
                            hint={`${formatPercent(s.top.couponsIssued ? s.top.couponsRedeemed / s.top.couponsIssued : null)} of given`}
                        />
                    </div>

                    <Section title="Funnel by channel" subtitle="Coupons given, used and expired in this range. Open is as of the last update.">
                        <div className="overflow-x-auto rounded-xl border border-slate-800">
                            <table className="w-full text-sm">
                                <thead className="bg-slate-900/70 text-slate-400">
                                    <tr>
                                        <th className="text-left p-3 font-medium">Channel</th>
                                        <th className="text-right p-3 font-medium">Given</th>
                                        <th className="text-right p-3 font-medium">Used</th>
                                        <th className="text-right p-3 font-medium">Use rate</th>
                                        <th className="text-right p-3 font-medium">Expired</th>
                                        <th className="text-right p-3 font-medium">Open</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {[...s.funnel, ...s.codeSources.map((c) => ({ ...c, expired: null, open: null, sub: true }))].map((l) => (
                                        <tr key={l.id} className="border-t border-slate-800" data-testid={`funnel-${l.id}`}>
                                            <td className={`p-3 ${l.sub ? 'text-slate-400 pl-6' : ''}`}>{l.label}</td>
                                            <td className="p-3 text-right">{formatNumber(l.issued)}</td>
                                            <td className="p-3 text-right">{formatNumber(l.redeemed)}</td>
                                            <td className="p-3 text-right">{formatPercent(l.redemptionRate)}</td>
                                            <td className="p-3 text-right">{l.expired === null ? '' : formatNumber(l.expired)}</td>
                                            <td className="p-3 text-right">{l.open === null ? '' : formatNumber(l.open)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </Section>

                    <Section
                        title="Pacing"
                        subtitle={`Gader earned per day against the caps (default caps ${s.pacing.dailyCap ?? '–'} a day, ${s.pacing.weeklyCap ?? '–'} a week; higher tiers have their own).${s.pacing.paused ? ' Earning is paused.' : ''}`}
                    >
                        <div className="h-56 rounded-xl border border-slate-800 bg-slate-900/50 p-3 mb-3">
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={s.series}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                                    <XAxis dataKey="label" stroke="#64748b" fontSize={11} />
                                    <YAxis stroke="#64748b" fontSize={11} allowDecimals={false} />
                                    <Tooltip contentStyle={{ background: '#0f172a', border: '1px solid #334155' }} />
                                    <Bar dataKey="gaderEarned" name="Gader earned" stackId="g" fill="#059669" />
                                    <Bar dataKey="gaderCappedAway" name="Held back by caps" stackId="g" fill="#d97706" />
                                </BarChart>
                            </ResponsiveContainer>
                        </div>
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                            <Card label="Gader held back by caps" value={formatNumber(s.pacing.gaderCappedAway)} hint={`${s.pacing.capDays} day(s) with a cap hit`} />
                            <Card label="Unspent Gader" value={formatNumber(s.pacing.gaderOutstanding)} hint="All members, now" />
                            <Card label="Open coupons" value={formatNumber(s.pacing.openCoupons)} hint="Not used or expired yet" />
                            <Card label="Open audit cases" value={formatNumber(s.health.openAuditCases)} />
                        </div>
                    </Section>

                    <Section title="Tiers" subtitle="Members per tier now, and pool coupons given in this range against the weekly allowance.">
                        <div className="overflow-x-auto rounded-xl border border-slate-800">
                            <table className="w-full text-sm">
                                <thead className="bg-slate-900/70 text-slate-400">
                                    <tr>
                                        <th className="text-left p-3 font-medium">Tier</th>
                                        <th className="text-right p-3 font-medium">Members</th>
                                        <th className="text-right p-3 font-medium">Pool coupons</th>
                                        <th className="text-right p-3 font-medium">Allowed a week</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {TIERS.map((t) => (
                                        <tr key={t} className="border-t border-slate-800">
                                            <td className="p-3">{t}</td>
                                            <td className="p-3 text-right">{formatNumber(s.pacing.membersByTier[t] || 0)}</td>
                                            <td className="p-3 text-right">{formatNumber(s.pacing.poolByTier[t] || 0)}</td>
                                            <td className="p-3 text-right">{s.pacing.poolPerWeek[t] ?? '–'}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </Section>

                    <Section title="Code stock" subtitle="Imported and Odoo campaigns. Days left at last week's pace.">
                        {s.codeStock.length === 0 ? (
                            <p className="text-sm text-slate-500">No imported or Odoo codes yet.</p>
                        ) : (
                            <div className="overflow-x-auto rounded-xl border border-slate-800">
                                <table className="w-full text-sm">
                                    <thead className="bg-slate-900/70 text-slate-400">
                                        <tr>
                                            <th className="text-left p-3 font-medium">Campaign</th>
                                            <th className="text-right p-3 font-medium">Codes left</th>
                                            <th className="text-right p-3 font-medium">Given last 7 days</th>
                                            <th className="text-right p-3 font-medium">Days left</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {s.codeStock.map((c) => (
                                            <tr key={c.id} className="border-t border-slate-800">
                                                <td className="p-3">{c.title}{c.business ? <span className="text-slate-500"> · {c.business}</span> : null}</td>
                                                <td className="p-3 text-right">{formatNumber(c.available)}</td>
                                                <td className="p-3 text-right">{formatNumber(c.issuedLast7Days)}</td>
                                                <td className={`p-3 text-right ${c.daysLeft !== null && c.daysLeft < 7 ? 'text-amber-400' : ''}`}>
                                                    {c.daysLeft === null ? 'No use yet' : c.daysLeft}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </Section>

                    <Section title="Systems">
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                            <Card label="Odoo sync runs" value={formatNumber(s.health.odooRunsOk + s.health.odooRunsFailed)} hint={`${s.health.odooRunsFailed} failed`} />
                            <Card label="Push subscriptions" value={formatNumber(s.health.pushSubscriptions)} hint={`${s.health.pushFailing} with failed sends`} />
                            <Card
                                label="Gader taken back"
                                value={formatNumber(Object.values(s.health.gaderRemoved).reduce((a, b) => a + b, 0))}
                                hint="Fraud reversals, removals, adjustments"
                            />
                        </div>
                    </Section>
                </>
            )}
        </div>
    );
}
