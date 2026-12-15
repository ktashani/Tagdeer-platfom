'use client'

import { useState, useEffect, useMemo } from 'react'
import { BarChart3, Activity, Users, Download, Zap, Loader2, PieChart } from 'lucide-react'
import {
    ResponsiveContainer,
    BarChart,
    Bar,
    AreaChart,
    Area,
    XAxis,
    YAxis,
    Tooltip,
    CartesianGrid,
} from 'recharts'
import { useTagdeer } from '@/context/TagdeerContext'

function getRangeCutoff(range) {
    const now = new Date()
    if (range === '6m') {
        const d = new Date(now)
        d.setMonth(d.getMonth() - 5)
        d.setDate(1)
        d.setHours(0, 0, 0, 0)
        return d
    }
    if (range === 'ytd') {
        return new Date(now.getFullYear(), 0, 1)
    }
    return null
}

function monthKey(dateStr) {
    const d = new Date(dateStr)
    if (Number.isNaN(d.getTime())) return null
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

function formatMonthLabel(key) {
    const [year, month] = key.split('-')
    const d = new Date(Number(year), Number(month) - 1, 1)
    return d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' })
}

export default function ReportsPage() {
    const { supabase } = useTagdeer()
    const [timeRange, setTimeRange] = useState('6m')
    const [metrics, setMetrics] = useState({
        gaderIndex: 0,
        totalLogs: 0,
        totalDisputes: 0,
        totalRedemptions: 0,
        totalUsers: 0,
    })
    const [rawProfiles, setRawProfiles] = useState([])
    const [rawLogs, setRawLogs] = useState([])
    const [isLoading, setIsLoading] = useState(true)
    const [errorMsg, setErrorMsg] = useState(null)

    useEffect(() => {
        if (!supabase) return

        const fetchMetrics = async () => {
            setIsLoading(true)
            setErrorMsg(null)
            try {
                const [
                    usersRes,
                    logsRes,
                    threadsRes,
                    redemptionsRes,
                    businessesRes,
                    profileDatesRes,
                    logTimelineRes,
                ] = await Promise.all([
                    supabase.from('profiles').select('*', { count: 'exact', head: true }),
                    supabase.from('logs').select('*', { count: 'exact', head: true }),
                    supabase.from('resolution_threads').select('*', { count: 'exact', head: true }),
                    supabase
                        .from('user_coupons')
                        .select('*', { count: 'exact', head: true })
                        .eq('status', 'REDEEMED'),
                    supabase.from('businesses').select('display_score, shadow_score'),
                    supabase.from('profiles').select('created_at').order('created_at', { ascending: true }).limit(5000),
                    supabase
                        .from('logs')
                        .select('created_at, interaction_type, is_flagged')
                        .order('created_at', { ascending: true })
                        .limit(5000),
                ])

                const firstErr =
                    usersRes.error ||
                    logsRes.error ||
                    threadsRes.error ||
                    redemptionsRes.error ||
                    businessesRes.error
                if (firstErr) throw firstErr

                // Platform-wide average Gader Index across registered businesses
                const bizRows = businessesRes.data || []
                let avgGaderIndex = 0
                if (bizRows.length > 0) {
                    const totalScore = bizRows.reduce(
                        (acc, b) => acc + Number(b.display_score ?? b.shadow_score ?? 50),
                        0
                    )
                    avgGaderIndex = Math.round(totalScore / bizRows.length)
                }

                setMetrics({
                    totalUsers: usersRes.count || 0,
                    totalLogs: logsRes.count || 0,
                    totalDisputes: threadsRes.count || 0,
                    totalRedemptions: redemptionsRes.count || 0,
                    gaderIndex: avgGaderIndex,
                })
                setRawProfiles(profileDatesRes.data || [])
                setRawLogs(logTimelineRes.data || [])
            } catch (err) {
                console.error('Error fetching report metrics', err)
                setErrorMsg(err.message || 'Failed to load analytics')
            } finally {
                setIsLoading(false)
            }
        }

        fetchMetrics()
    }, [supabase])

    const monthlySeries = useMemo(() => {
        const cutoff = getRangeCutoff(timeRange)
        const buckets = new Map()

        // Seed last 6 months when range === '6m' so chart always has clean axes
        if (timeRange === '6m') {
            const now = new Date()
            for (let i = 5; i >= 0; i--) {
                const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
                const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
                buckets.set(k, { key: k, month: formatMonthLabel(k), signups: 0, logs: 0, recommends: 0, complains: 0 })
            }
        }

        rawProfiles.forEach((p) => {
            if (!p.created_at) return
            if (cutoff && new Date(p.created_at) < cutoff) return
            const k = monthKey(p.created_at)
            if (!k) return
            if (!buckets.has(k)) {
                buckets.set(k, { key: k, month: formatMonthLabel(k), signups: 0, logs: 0, recommends: 0, complains: 0 })
            }
            buckets.get(k).signups += 1
        })

        rawLogs.forEach((l) => {
            if (!l.created_at || l.is_flagged) return
            if (cutoff && new Date(l.created_at) < cutoff) return
            const k = monthKey(l.created_at)
            if (!k) return
            if (!buckets.has(k)) {
                buckets.set(k, { key: k, month: formatMonthLabel(k), signups: 0, logs: 0, recommends: 0, complains: 0 })
            }
            const entry = buckets.get(k)
            entry.logs += 1
            if (l.interaction_type === 'recommend') entry.recommends += 1
            else if (l.interaction_type === 'complain') entry.complains += 1
        })

        return Array.from(buckets.values())
            .sort((a, b) => a.key.localeCompare(b.key))
            .map((row) => ({
                ...row,
                migdarRatio:
                    row.recommends + row.complains > 0
                        ? Math.round((row.recommends / (row.recommends + row.complains)) * 100)
                        : 0,
            }))
    }, [rawProfiles, rawLogs, timeRange])

    const handleExportCsv = () => {
        const header = ['Month', 'New Signups', 'Tagdeer Logs', 'Recommends', 'Complains', 'Migdar Positive %']
        const rows = monthlySeries.map((r) => [
            r.month,
            r.signups,
            r.logs,
            r.recommends,
            r.complains,
            r.migdarRatio,
        ])
        const csv = [header, ...rows].map((r) => r.join(',')).join('\n')
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = `tagdeer-analytics-${timeRange}.csv`
        a.click()
        URL.revokeObjectURL(url)
    }

    return (
        <div className="animate-in fade-in duration-500 min-h-[calc(100vh-8rem)] flex flex-col">
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8 shrink-0">
                <div>
                    <h1 className="text-3xl font-bold text-white tracking-tight">Platform Analytics</h1>
                    <p className="text-slate-400 mt-1">
                        Live growth, Tagdeer volume, and Gader Index performance across Libya.
                    </p>
                </div>

                <div className="flex gap-4">
                    <button
                        onClick={handleExportCsv}
                        disabled={isLoading}
                        className="bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-white px-4 py-2 rounded-lg transition-colors border border-slate-700 flex items-center gap-2 text-sm font-semibold"
                    >
                        <Download className="w-4 h-4" /> Export Raw CSV
                    </button>
                </div>
            </div>

            {errorMsg && (
                <div className="mb-6 bg-red-950/60 border border-red-800 text-red-200 px-4 py-3 rounded-xl text-sm">
                    Failed to load analytics: {errorMsg}
                </div>
            )}

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 flex-1 min-h-0 overflow-y-auto pb-8">
                {/* 1. Growth Metrics (Signups vs Tagdeer Volume) */}
                <div className="bg-slate-800/30 border border-slate-700/50 rounded-2xl p-6 flex flex-col min-h-[350px]">
                    <div className="flex justify-between items-center mb-6">
                        <div>
                            <h3 className="font-bold text-white text-lg flex items-center gap-2">
                                <Users className="w-5 h-5 text-emerald-500" /> Community Growth &amp; Tagdeer Activity
                            </h3>
                            <p className="text-sm text-slate-400">Monthly new profiles vs. verified Tagdeer logs.</p>
                        </div>
                        <select
                            aria-label="Timeframe"
                            value={timeRange}
                            onChange={(e) => setTimeRange(e.target.value)}
                            className="bg-slate-900 border border-slate-700 text-sm text-slate-300 rounded-lg px-3 py-1.5 outline-none focus:border-emerald-500"
                        >
                            <option value="6m">Last 6 Months</option>
                            <option value="ytd">Year to Date</option>
                            <option value="all">All Time</option>
                        </select>
                    </div>

                    <div className="flex-1 border border-slate-700/50 bg-slate-900/50 rounded-xl p-4 min-h-[220px]">
                        {isLoading ? (
                            <div className="h-full flex items-center justify-center">
                                <Loader2 className="w-8 h-8 animate-spin text-emerald-500" />
                            </div>
                        ) : (
                            <ResponsiveContainer width="100%" height={220}>
                                <BarChart data={monthlySeries} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                                    <XAxis dataKey="month" stroke="#94a3b8" fontSize={12} />
                                    <YAxis allowDecimals={false} stroke="#94a3b8" fontSize={12} />
                                    <Tooltip
                                        contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', color: '#f8fafc' }}
                                    />
                                    <Bar dataKey="signups" name="New Signups" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                                    <Bar dataKey="logs" name="Tagdeer Logs" fill="#10b981" radius={[4, 4, 0, 0]} />
                                </BarChart>
                            </ResponsiveContainer>
                        )}
                    </div>
                    <div className="flex justify-center gap-6 mt-4 text-xs font-medium text-slate-400">
                        <div className="flex items-center gap-2"><div className="w-3 h-3 bg-emerald-500 rounded-sm"></div> New Signups</div>
                        <div className="flex items-center gap-2"><div className="w-3 h-3 bg-emerald-500 rounded-sm"></div> Tagdeer Logs</div>
                    </div>
                </div>

                {/* 2. Platform Gader Index & Migdar Trends */}
                <div className="bg-slate-800/30 border border-slate-700/50 rounded-2xl p-6 flex flex-col min-h-[350px]">
                    <div className="flex justify-between items-center mb-6">
                        <div>
                            <h3 className="font-bold text-white text-lg flex items-center gap-2">
                                <Activity className="w-5 h-5 text-emerald-400" /> Platform Gader Index
                            </h3>
                            <p className="text-sm text-slate-400">Average Gader Index across all registered businesses.</p>
                        </div>
                    </div>

                    <div className="flex items-start gap-6 mb-6">
                        <div className="bg-slate-900 border border-emerald-500/30 p-4 rounded-xl flex-1 border-l-4 border-l-emerald-500">
                            <div className="text-xs text-slate-400 mb-1">Average Gader Index</div>
                            <div className="text-4xl font-black text-white">
                                {isLoading ? (
                                    <Loader2 className="w-8 h-8 animate-spin text-emerald-500" />
                                ) : (
                                    `${metrics.gaderIndex}`
                                )}
                                {!isLoading && <span className="text-xl text-emerald-500">/100</span>}
                            </div>
                        </div>
                        <div className="bg-slate-900 border border-slate-700 p-4 rounded-xl flex-1 justify-center flex flex-col">
                            <div className="text-xs text-slate-400 mb-1">Total Registered Users</div>
                            <div className="text-xl font-bold text-white">
                                {isLoading ? (
                                    <Loader2 className="w-5 h-5 animate-spin text-slate-400" />
                                ) : (
                                    metrics.totalUsers.toLocaleString()
                                )}
                            </div>
                        </div>
                    </div>

                    <div className="flex-1 border border-slate-700/50 bg-slate-900/50 rounded-xl p-4 min-h-[160px]">
                        {isLoading ? (
                            <div className="h-full flex items-center justify-center">
                                <Loader2 className="w-8 h-8 animate-spin text-emerald-400" />
                            </div>
                        ) : (
                            <ResponsiveContainer width="100%" height={160}>
                                <AreaChart data={monthlySeries} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                                    <XAxis dataKey="month" stroke="#94a3b8" fontSize={12} />
                                    <YAxis domain={[0, 100]} stroke="#94a3b8" fontSize={12} />
                                    <Tooltip
                                        contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', color: '#f8fafc' }}
                                    />
                                    <Area
                                        type="monotone"
                                        dataKey="migdarRatio"
                                        name="Positive Migdar %"
                                        stroke="#10b981"
                                        fill="#10b981"
                                        fillOpacity={0.2}
                                    />
                                </AreaChart>
                            </ResponsiveContainer>
                        )}
                    </div>
                </div>

                {/* 3. Core Interactions */}
                <div className="xl:col-span-2 bg-slate-800/30 border border-slate-700/50 rounded-2xl p-6">
                    <div className="flex justify-between items-center mb-6">
                        <div>
                            <h3 className="font-bold text-white text-lg flex items-center gap-2">
                                <Zap className="w-5 h-5 text-amber-500" /> Core Interactions
                            </h3>
                            <p className="text-sm text-slate-400">
                                Total Tagdeer logs submitted, resolution threads opened, and coupons redeemed.
                            </p>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        <div className="bg-slate-900 border border-slate-700 p-6 rounded-xl flex items-center justify-between">
                            <div>
                                <div className="text-sm text-slate-400 mb-2">Total Tagdeer Logs</div>
                                <div className="text-3xl font-bold text-white">
                                    {isLoading ? (
                                        <Loader2 className="w-6 h-6 animate-spin text-slate-400" />
                                    ) : (
                                        metrics.totalLogs.toLocaleString()
                                    )}
                                </div>
                            </div>
                            <div className="w-16 h-16 bg-emerald-500/10 rounded-full flex items-center justify-center">
                                <BarChart3 className="w-8 h-8 text-emerald-600" />
                            </div>
                        </div>

                        <div className="bg-slate-900 border border-slate-700 p-6 rounded-xl flex items-center justify-between">
                            <div>
                                <div className="text-sm text-slate-400 mb-2">Resolution Threads</div>
                                <div className="text-3xl font-bold text-white">
                                    {isLoading ? (
                                        <Loader2 className="w-6 h-6 animate-spin text-slate-400" />
                                    ) : (
                                        metrics.totalDisputes.toLocaleString()
                                    )}
                                </div>
                            </div>
                            <div className="w-16 h-16 bg-red-500/10 rounded-full flex items-center justify-center">
                                <Activity className="w-8 h-8 text-red-500" />
                            </div>
                        </div>

                        <div className="bg-slate-900 border border-slate-700 p-6 rounded-xl flex items-center justify-between">
                            <div>
                                <div className="text-sm text-slate-400 mb-2">Coupons Redeemed</div>
                                <div className="text-3xl font-bold text-white">
                                    {isLoading ? (
                                        <Loader2 className="w-6 h-6 animate-spin text-slate-400" />
                                    ) : (
                                        metrics.totalRedemptions.toLocaleString()
                                    )}
                                </div>
                            </div>
                            <div className="w-16 h-16 bg-amber-500/10 rounded-full flex items-center justify-center">
                                <PieChart className="w-8 h-8 text-amber-500" />
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    )
}
