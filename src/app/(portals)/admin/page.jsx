'use client';
import Link from 'next/link'
import { useState, useEffect } from 'react'
import { AlertTriangle, AlertCircle, ArrowRight, TrendingUp, Users, DollarSign, Activity, CheckCircle2, Loader2, Send, ShieldAlert, Settings, Building2 } from 'lucide-react'
import { useTagdeer } from '@/context/TagdeerContext'
import { resolveAdminPath } from '@/components/admin/adminNavItems'
import { findPlan } from '@/lib/plans'

export default function AdminDashboard() {
    const {
        supabase, businesses,
        tierPricing = []
    } = useTagdeer()
    const [stats, setStats] = useState({
        mrr: 0,
        vipUsers: 0,
        pendingClaims: 0,
        openDisputes: 0,
        couponsRedeemed: 0,
        systemHealth: null
    })
    const [recentApprovals, setRecentApprovals] = useState([])
    const [isLoading, setIsLoading] = useState(true)

    useEffect(() => {
        if (!supabase) return;

        const loadStats = async () => {
            try {
                const [
                    vipRes,
                    claimsRes,
                    flaggedLogsRes,
                    openThreadsRes,
                    redeemedRes,
                    bizScoresRes,
                    subsRes,
                ] = await Promise.all([
                    supabase
                        .from('profiles')
                        .select('*', { count: 'exact', head: true })
                        .gte('gader_points', 1000),
                    supabase
                        .from('business_claims')
                        .select('*', { count: 'exact', head: true })
                        .eq('status', 'pending'),
                    supabase
                        .from('logs')
                        .select('*', { count: 'exact', head: true })
                        .eq('is_flagged', true),
                    supabase
                        .from('resolution_threads')
                        .select('*', { count: 'exact', head: true })
                        .neq('status', 'resolved'),
                    supabase
                        .from('user_coupons')
                        .select('*', { count: 'exact', head: true })
                        .eq('status', 'REDEEMED'),
                    supabase
                        .from('businesses')
                        .select('display_score, shadow_score'),
                    supabase
                        .from('subscriptions')
                        .select('tier, status')
                        .in('status', ['Active', 'Expiring Soon', 'Grace Period']),
                ]);

                // Monthly revenue estimate: active paid plans at their list price.
                // Receipt checks are free (D-24), so they add nothing here.
                const calculatedMrr = (subsRes?.data || []).reduce((acc, sub) => {
                    const plan = findPlan(tierPricing, sub.tier);
                    return acc + (Number(plan?.price) > 0 ? Number(plan.price) : 0);
                }, 0);
                let topApprovals = [];
                if (businesses) {
                    topApprovals = [...businesses]
                        .filter(b => b.isClaimed)
                        .slice(0, 5);
                }

                const bizRows = bizScoresRes.data || [];
                const avgGaderIndex =
                    bizRows.length > 0
                        ? Math.round(
                              bizRows.reduce(
                                  (sum, b) => sum + Number(b.display_score ?? b.shadow_score ?? 50),
                                  0
                              ) / bizRows.length
                          )
                        : null;

                setStats({
                    mrr: calculatedMrr,
                    vipUsers: vipRes.count || 0,
                    pendingClaims: claimsRes.count || 0,
                    openDisputes: (flaggedLogsRes.count || 0) + (openThreadsRes.count || 0),
                    couponsRedeemed: redeemedRes.count || 0,
                    systemHealth: avgGaderIndex,
                });
                setRecentApprovals(topApprovals);

            } catch (error) {
                console.error("Dashboard Aggregation Error", error)
            } finally {
                setIsLoading(false)
            }
        }
        loadStats()
    }, [supabase, businesses, tierPricing])

    if (isLoading) {
        return <div className="min-h-[60vh] flex items-center justify-center text-slate-400 gap-3"><Loader2 className="w-6 h-6 animate-spin" /> Loading Pulse...</div>
    }

    const isSubdomain = typeof window !== 'undefined' && window.location.hostname.startsWith('admin.')
    const toPath = (href) => resolveAdminPath(href, isSubdomain)

    return (
        <div className="space-y-6 md:space-y-8 animate-in fade-in duration-500">

            {/* Header Section */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <h1 className="text-2xl md:text-3xl font-bold text-white tracking-tight">The Pulse</h1>
                    <p className="text-slate-400 text-sm md:text-base mt-1">High-level view of Tagdeer&apos;s platform health.</p>
                </div>
                <div className="inline-flex items-center space-x-3 bg-slate-800/50 backdrop-blur-sm px-4 py-2 rounded-full border border-slate-700/50 self-start sm:self-auto">
                    <div className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse"></div>
                    <span className="text-xs md:text-sm font-medium text-slate-300">Operations Normal</span>
                </div>
            </div>

            {/* TOP: High-Level Metrics */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-6">
                <div className="bg-slate-800/50 backdrop-blur-sm border border-slate-700 p-4 md:p-6 rounded-2xl hover:bg-slate-800 transition-all group">
                    <div className="flex items-center justify-between mb-2 md:mb-4">
                        <h3 className="text-xs md:text-sm font-medium text-slate-400">Monthly Revenue</h3>
                        <DollarSign className="w-4 h-4 md:w-5 md:h-5 text-emerald-400 opacity-80 group-hover:opacity-100 transition-opacity shrink-0" />
                    </div>
                    <div className="text-2xl md:text-3xl font-bold text-white">{stats.mrr} <span className="text-sm md:text-lg text-slate-500">LYD</span></div>
                </div>

                <div className="bg-slate-800/50 backdrop-blur-sm border border-slate-700 p-4 md:p-6 rounded-2xl hover:bg-slate-800 transition-all group">
                    <div className="flex items-center justify-between mb-2 md:mb-4">
                        <h3 className="text-xs md:text-sm font-medium text-slate-400">VIP Users</h3>
                        <Users className="w-4 h-4 md:w-5 md:h-5 text-purple-400 opacity-80 group-hover:opacity-100 transition-opacity shrink-0" />
                    </div>
                    <div className="text-2xl md:text-3xl font-bold text-white">{stats.vipUsers}</div>
                </div>

                <div className="bg-slate-800/50 backdrop-blur-sm border border-slate-700 p-4 md:p-6 rounded-2xl hover:bg-slate-800 transition-all group">
                    <div className="flex items-center justify-between mb-2 md:mb-4">
                        <h3 className="text-xs md:text-sm font-medium text-slate-400">Coupons Redeemed</h3>
                        <Activity className="w-4 h-4 md:w-5 md:h-5 text-emerald-500 opacity-80 group-hover:opacity-100 transition-opacity shrink-0" />
                    </div>
                    <div className="text-2xl md:text-3xl font-bold text-white">{stats.couponsRedeemed} <span className="text-sm md:text-lg text-slate-500">total</span></div>
                    {stats.couponsRedeemed > 0 && <div className="mt-2 text-xs font-medium text-amber-400 bg-amber-400/10 inline-block px-2 py-0.5 rounded-md">Active usage</div>}
                </div>

                <div className="bg-slate-800/50 backdrop-blur-sm border border-slate-700 p-4 md:p-6 rounded-2xl hover:bg-slate-800 transition-all group">
                    <div className="flex items-center justify-between mb-2 md:mb-4">
                        <h3 className="text-xs md:text-sm font-medium text-slate-400">System Gader Index</h3>
                        <TrendingUp className="w-4 h-4 md:w-5 md:h-5 text-emerald-400 opacity-80 group-hover:opacity-100 transition-opacity shrink-0" />
                    </div>
                    <div className="text-2xl md:text-3xl font-bold text-white">{stats.systemHealth || '—'}<span className="text-sm md:text-lg font-normal text-slate-500">%</span></div>
                    {stats.systemHealth && <div className="mt-2 text-xs font-medium text-emerald-400 bg-emerald-400/10 inline-block px-2 py-0.5 rounded-md">Operational</div>}
                </div>
            </div>

            {/* Quick Mobile Shortcuts */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 md:hidden">
                <Link href={toPath('/admin/notifications')} className="flex items-center gap-2.5 p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 font-semibold text-sm">
                    <Send className="w-4 h-4 shrink-0" /> Broadcasts
                </Link>
                <Link href={toPath('/admin/vote-audit')} className="flex items-center gap-2.5 p-3.5 rounded-xl bg-slate-800/70 border border-slate-700 text-slate-200 font-semibold text-sm">
                    <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" /> Vote Audit
                </Link>
                <Link href={toPath('/admin/financials')} className="flex items-center gap-2.5 p-3.5 rounded-xl bg-slate-800/70 border border-slate-700 text-slate-200 font-semibold text-sm">
                    <DollarSign className="w-4 h-4 text-emerald-400 shrink-0" /> Treasury
                </Link>
                <Link href={toPath('/admin/settings')} className="flex items-center gap-2.5 p-3.5 rounded-xl bg-slate-800/70 border border-slate-700 text-slate-200 font-semibold text-sm">
                    <Settings className="w-4 h-4 text-sky-400 shrink-0" /> Settings
                </Link>
            </div>

            {/* MIDDLE: Operational Tasks (Action Required) */}
            <h2 className="text-lg md:text-xl font-semibold text-white mt-8 md:mt-12 mb-4 border-b border-slate-800 pb-2">Operational Tasks</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
                {/* Pending Claims */}
                <div className="bg-slate-800/30 border border-amber-500/20 rounded-2xl p-5 md:p-6 relative overflow-hidden flex flex-col justify-between">
                    <div className="absolute top-0 right-0 w-32 h-32 bg-amber-500/5 rounded-full blur-3xl -mr-10 -mt-10"></div>
                    <div>
                        <div className="flex items-center gap-3 mb-2">
                            <div className="p-2 bg-amber-500/10 rounded-lg">
                                <AlertTriangle className="w-5 h-5 text-amber-400" />
                            </div>
                            <h3 className="text-base md:text-lg font-medium text-white">Pending Business Claims</h3>
                        </div>
                        <p className="text-slate-400 text-sm mb-4 md:mb-6 sm:pl-12">There are new businesses waiting to be verified before they can access the Merchant Portal.</p>
                        <div className="sm:pl-12">
                            <span className="text-3xl md:text-4xl font-bold text-white">{stats.pendingClaims}</span>
                            <span className="text-slate-500 text-sm ml-2">claims require review</span>
                        </div>
                    </div>
                    <div className="mt-5 md:mt-6 pt-4 md:pt-6 border-t border-slate-700/50 sm:pl-12">
                        <Link href={toPath('/admin/requests')} className="inline-flex items-center justify-center gap-2 bg-slate-800 hover:bg-slate-700 text-white px-4 py-2.5 rounded-xl transition-colors text-sm font-medium border border-slate-700 w-full sm:w-auto">
                            Review Claims
                            <ArrowRight className="w-4 h-4" />
                        </Link>
                    </div>
                </div>

                {/* Open Disputes */}
                <div className="bg-slate-800/30 border border-red-500/20 rounded-2xl p-5 md:p-6 relative overflow-hidden flex flex-col justify-between">
                    <div className="absolute top-0 right-0 w-32 h-32 bg-red-500/5 rounded-full blur-3xl -mr-10 -mt-10"></div>
                    <div>
                        <div className="flex items-center gap-3 mb-2">
                            <div className="p-2 bg-red-500/10 rounded-lg">
                                <AlertCircle className="w-5 h-5 text-red-400" />
                            </div>
                            <h3 className="text-base md:text-lg font-medium text-white">Open Receipt Disputes</h3>
                        </div>
                        <p className="text-slate-400 text-sm mb-4 md:mb-6 sm:pl-12">Urgent unhandled disputes from merchants regarding user-uploaded receipts.</p>
                        <div className="sm:pl-12">
                            <span className="text-3xl md:text-4xl font-bold text-white">{stats.openDisputes}</span>
                            <span className="text-slate-500 text-sm ml-2">disputes are waiting</span>
                        </div>
                    </div>
                    <div className="mt-5 md:mt-6 pt-4 md:pt-6 border-t border-slate-700/50 sm:pl-12">
                        <Link href={toPath('/admin/disputes')} className="inline-flex items-center justify-center gap-2 bg-slate-800 hover:bg-slate-700 text-white px-4 py-2.5 rounded-xl transition-colors text-sm font-medium border border-slate-700 w-full sm:w-auto">
                            Resolve Disputes
                            <ArrowRight className="w-4 h-4" />
                        </Link>
                    </div>
                </div>
            </div>

            {/* BOTTOM: Monitoring Lists */}
            <h2 className="text-lg md:text-xl font-semibold text-white mt-8 md:mt-12 mb-4 border-b border-slate-800 pb-2">Real-Time Registry Log</h2>
            <div className="bg-slate-800/30 border border-slate-700/50 rounded-2xl overflow-hidden">
                <div className="p-4 md:p-6 border-b border-slate-700/50 flex justify-between items-center gap-3">
                    <h3 className="text-base md:text-lg font-medium text-white">Recent Store Approvals</h3>
                    <Link href={toPath('/admin/businesses')} className="text-xs md:text-sm text-emerald-400 hover:text-emerald-300 font-medium transition-colors whitespace-nowrap">View Directory</Link>
                </div>

                {/* Mobile card list */}
                <div className="md:hidden divide-y divide-slate-800">
                    {recentApprovals.map(business => (
                        <Link
                            key={business.id}
                            href={toPath('/admin/businesses')}
                            className="flex items-center justify-between gap-3 p-4 hover:bg-slate-800/50 transition-colors"
                        >
                            <div className="min-w-0">
                                <p className="font-semibold text-white truncate flex items-center gap-1.5">
                                    <Building2 className="w-4 h-4 text-emerald-400 shrink-0" />
                                    {business.name}
                                </p>
                                <p className="text-xs text-slate-400 mt-1 truncate">
                                    {business.category || 'Unknown'} · {business.region || 'Unknown'}
                                </p>
                            </div>
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 shrink-0">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Verified
                            </span>
                        </Link>
                    ))}
                    {recentApprovals.length === 0 && (
                        <div className="px-4 py-8 text-center text-sm text-slate-500">No verified businesses yet.</div>
                    )}
                </div>

                {/* Desktop table */}
                <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left text-sm text-slate-400 min-w-[600px]">
                        <thead className="text-xs uppercase bg-slate-800/50 border-b border-slate-700/50">
                            <tr>
                                <th scope="col" className="px-6 py-4 font-medium text-slate-300">Business Name</th>
                                <th scope="col" className="px-6 py-4 font-medium text-slate-300">Category</th>
                                <th scope="col" className="px-6 py-4 font-medium text-slate-300">Location</th>
                                <th scope="col" className="px-6 py-4 font-medium text-slate-300">Status</th>
                                <th scope="col" className="px-6 py-4 font-medium text-slate-300 text-right">Action</th>
                            </tr>
                        </thead>
                        <tbody>
                            {recentApprovals.map(business => (
                                <tr key={business.id} className="border-b border-slate-700/50 hover:bg-slate-800/50 transition-colors">
                                    <td className="px-6 py-4 font-medium text-white">{business.name}</td>
                                    <td className="px-6 py-4">{business.category || 'Unknown'}</td>
                                    <td className="px-6 py-4">{business.region || 'Unknown'}</td>
                                    <td className="px-6 py-4">
                                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                                            <CheckCircle2 className="w-3.5 h-3.5" />
                                            Verified
                                        </span>
                                    </td>
                                    <td className="px-6 py-4 text-right">
                                        <Link href={toPath('/admin/businesses')} className="text-slate-500 hover:text-slate-300 font-medium">Manage</Link>
                                    </td>
                                </tr>
                            ))}
                            {recentApprovals.length === 0 && (
                                <tr>
                                    <td colSpan="5" className="px-6 py-8 text-center text-slate-500">No verified businesses yet.</td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

        </div>
    )
}
