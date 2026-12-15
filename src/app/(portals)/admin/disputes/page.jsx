'use client';

import { useState, useEffect, useCallback } from 'react';
import {
    ShieldAlert, MessageSquare, Search, RefreshCw, CheckCircle2, Clock,
    Flag, EyeOff, Trash2, XCircle, Loader2
} from 'lucide-react';
import { useTagdeer } from '@/context/TagdeerContext';
import FlaggedContentQueue from '@/components/admin/FlaggedContentQueue';

const REASON_LABELS = {
    person_based: { label: 'Person-Based Record', badge: 'bg-rose-500/20 text-rose-300 border-rose-500/40' },
    fake_or_spam: { label: 'Fake / Spam', badge: 'bg-amber-500/20 text-amber-300 border-amber-500/40' },
    duplicate: { label: 'Duplicate Listing', badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' },
    owner_removal: { label: 'Owner Removal Request', badge: 'bg-purple-500/20 text-purple-300 border-purple-500/40' },
    inappropriate: { label: 'Policy Violation', badge: 'bg-red-500/20 text-red-300 border-red-500/40' },
};

export default function DisputesPage() {
    const { supabase, showToast } = useTagdeer();
    const [activeTab, setActiveTab] = useState('judge'); // 'judge' | 'reports' | 'threads'
    const [threads, setThreads] = useState([]);
    const [isLoadingThreads, setIsLoadingThreads] = useState(true);
    const [reports, setReports] = useState([]);
    const [isLoadingReports, setIsLoadingReports] = useState(true);
    const [resolvingId, setResolvingId] = useState(null);
    const [searchQuery, setSearchQuery] = useState('');

    const fetchThreads = useCallback(async () => {
        if (!supabase) {
            setIsLoadingThreads(false);
            return;
        }
        setIsLoadingThreads(true);
        try {
            const { data, error } = await supabase
                .from('resolution_threads')
                .select('id, log_id, status, created_at, updated_at, business_id, businesses(name, region)')
                .order('created_at', { ascending: false })
                .limit(100);

            if (!error && data) {
                const logIds = [...new Set(data.map((t) => t.log_id).filter(Boolean))];
                let logMap = {};
                if (logIds.length > 0) {
                    const { data: logsData } = await supabase
                        .from('logs')
                        .select('id, interaction_type, reason_text')
                        .in('id', logIds);
                    if (logsData) {
                        logMap = Object.fromEntries(logsData.map((l) => [l.id, l]));
                    }
                }
                setThreads(data.map((t) => ({ ...t, logs: logMap[t.log_id] || null })));
            }
        } catch (err) {
            console.error('[AdminDisputes] failed to load resolution threads:', err);
        } finally {
            setIsLoadingThreads(false);
        }
    }, [supabase]);

    const fetchReports = useCallback(async () => {
        if (!supabase) {
            setIsLoadingReports(false);
            return;
        }
        setIsLoadingReports(true);
        try {
            const { data, error } = await supabase
                .from('business_reports')
                .select('id, business_id, business_name_snapshot, business_slug_snapshot, reason, details, reporter_contact, status, resolution_note, created_at, reviewed_at')
                .order('created_at', { ascending: false })
                .limit(100);

            if (!error && data) {
                setReports(data);
            }
        } catch (err) {
            console.error('[AdminDisputes] failed to load business reports:', err);
        } finally {
            setIsLoadingReports(false);
        }
    }, [supabase]);

    useEffect(() => {
        fetchThreads();
        fetchReports();
    }, [fetchThreads, fetchReports]);

    const handleResolveReport = async (reportId, action) => {
        if (!supabase) return;
        setResolvingId(`${reportId}:${action}`);
        try {
            const { data, error } = await supabase.rpc('admin_resolve_business_report', {
                p_report_id: reportId,
                p_action: action,
                p_note: null,
            });
            if (error) throw error;
            if (!data?.success) throw new Error(data?.error || 'Action failed');

            if (showToast) {
                const msg =
                    action === 'delete_listing'
                        ? 'Listing permanently deleted.'
                        : action === 'remove_listing'
                            ? 'Listing hidden and storefront archived.'
                            : 'Report dismissed.';
                showToast(msg);
            }
            await fetchReports();
        } catch (err) {
            console.error('[AdminDisputes] resolve report failed:', err);
            if (showToast) showToast(err?.message || 'Failed to update report', 'error');
        } finally {
            setResolvingId(null);
        }
    };

    const filteredThreads = threads.filter((t) => {
        if (!searchQuery.trim()) return true;
        const q = searchQuery.toLowerCase();
        return (
            String(t.businesses?.name || '').toLowerCase().includes(q) ||
            String(t.logs?.reason_text || '').toLowerCase().includes(q) ||
            String(t.status || '').toLowerCase().includes(q)
        );
    });

    const pendingReportCount = reports.filter((r) => r.status === 'pending').length;
    const openThreadCount = threads.filter((t) => t.status !== 'resolved').length;

    return (
        <div className="animate-in fade-in duration-500 space-y-6">
            {/* Header */}
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-bold text-white tracking-tight">
                        The Judge &amp; Resolution Court
                    </h1>
                    <p className="text-slate-400 mt-1">
                        Moderate flagged logs, remove reported person-based listings, and oversee resolution threads.
                    </p>
                </div>

                {/* Tab Switcher */}
                <div className="flex flex-wrap bg-slate-800/70 border border-slate-700/60 p-1 rounded-xl gap-1">
                    <button
                        type="button"
                        onClick={() => setActiveTab('judge')}
                        className={`px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-2 transition-colors ${
                            activeTab === 'judge'
                                ? 'bg-red-500/20 text-red-300 border border-red-500/30'
                                : 'text-slate-400 hover:text-white'
                        }`}
                    >
                        <ShieldAlert className="w-4 h-4" />
                        Flagged Content (The Judge)
                    </button>
                    <button
                        type="button"
                        onClick={() => setActiveTab('reports')}
                        className={`px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-2 transition-colors ${
                            activeTab === 'reports'
                                ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                                : 'text-slate-400 hover:text-white'
                        }`}
                    >
                        <Flag className="w-4 h-4" />
                        Listing Reports
                        {pendingReportCount > 0 && (
                            <span className="px-2 py-0.5 rounded-full text-xs bg-rose-500/30 text-rose-200 font-bold">
                                {pendingReportCount}
                            </span>
                        )}
                    </button>
                    <button
                        type="button"
                        onClick={() => setActiveTab('threads')}
                        className={`px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-2 transition-colors ${
                            activeTab === 'threads'
                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                : 'text-slate-400 hover:text-white'
                        }`}
                    >
                        <MessageSquare className="w-4 h-4" />
                        Resolution Threads
                        {openThreadCount > 0 && (
                            <span className="px-2 py-0.5 rounded-full text-xs bg-amber-500/20 text-amber-300">
                                {openThreadCount}
                            </span>
                        )}
                    </button>
                </div>
            </div>

            {/* Tab 1: Flagged Content Queue (The Judge) */}
            {activeTab === 'judge' && <FlaggedContentQueue />}

            {/* Tab 2: Reported Listings (Person-Based Takedowns & Violations) */}
            {activeTab === 'reports' && (
                <div className="bg-slate-800/30 border border-slate-700/50 rounded-2xl overflow-hidden">
                    <div className="p-4 border-b border-slate-700/50 bg-slate-800/50 flex items-center justify-between gap-3">
                        <div>
                            <h2 className="text-sm font-bold text-white">
                                Reported Business Listings (Businesses-Only Enforcement)
                            </h2>
                            <p className="text-xs text-slate-400 mt-0.5">
                                Immediately hide or permanently delete any listing reported as a real person or policy violation.
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={fetchReports}
                            className="inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition-colors"
                        >
                            <RefreshCw className="w-3.5 h-3.5" /> Refresh
                        </button>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm text-slate-300">
                            <thead className="text-xs uppercase bg-slate-800/50 border-b border-slate-700/50 text-slate-400">
                                <tr>
                                    <th className="px-5 py-3.5">Reported Listing</th>
                                    <th className="px-5 py-3.5">Reason &amp; Details</th>
                                    <th className="px-5 py-3.5">Status</th>
                                    <th className="px-5 py-3.5 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-800/80">
                                {isLoadingReports ? (
                                    <tr>
                                        <td colSpan={4} className="px-6 py-10 text-center text-slate-500">
                                            Loading listing reports...
                                        </td>
                                    </tr>
                                ) : reports.length === 0 ? (
                                    <tr>
                                        <td colSpan={4} className="px-6 py-12 text-center text-slate-500">
                                            <CheckCircle2 className="w-8 h-8 text-emerald-500/70 mx-auto mb-2" />
                                            No listing reports found.
                                        </td>
                                    </tr>
                                ) : (
                                    reports.map((rep) => {
                                        const reasonMeta = REASON_LABELS[rep.reason] || {
                                            label: rep.reason,
                                            badge: 'bg-slate-700 text-slate-300 border-slate-600',
                                        };
                                        const isPending = rep.status === 'pending';

                                        return (
                                            <tr key={rep.id} className="hover:bg-slate-800/40 transition-colors">
                                                <td className="px-5 py-4 align-top">
                                                    <div className="font-semibold text-white">
                                                        {rep.business_name_snapshot}
                                                    </div>
                                                    {rep.business_slug_snapshot && (
                                                        <div className="text-xs text-slate-500 mt-0.5">
                                                            /b/{rep.business_slug_snapshot}
                                                        </div>
                                                    )}
                                                    <div className="text-[11px] text-slate-500 mt-1">
                                                        {new Date(rep.created_at).toLocaleDateString('en-GB', {
                                                            day: '2-digit',
                                                            month: 'short',
                                                            year: 'numeric',
                                                        })}
                                                    </div>
                                                </td>
                                                <td className="px-5 py-4 align-top max-w-md space-y-1.5">
                                                    <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold border ${reasonMeta.badge}`}>
                                                        {reasonMeta.label}
                                                    </span>
                                                    {rep.details && (
                                                        <p className="text-xs text-slate-300 leading-relaxed">
                                                            {rep.details}
                                                        </p>
                                                    )}
                                                    {rep.reporter_contact && (
                                                        <p className="text-[11px] text-slate-400">
                                                            Contact: {rep.reporter_contact}
                                                        </p>
                                                    )}
                                                </td>
                                                <td className="px-5 py-4 align-top">
                                                    <span
                                                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold border ${
                                                            rep.status === 'removed'
                                                                ? 'bg-rose-500/10 text-rose-300 border-rose-500/30'
                                                                : rep.status === 'dismissed'
                                                                    ? 'bg-slate-700/50 text-slate-400 border-slate-600'
                                                                    : 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                                                        }`}
                                                    >
                                                        {rep.status}
                                                    </span>
                                                    {rep.resolution_note && (
                                                        <p className="text-[11px] text-slate-500 mt-1 max-w-[180px]">
                                                            {rep.resolution_note}
                                                        </p>
                                                    )}
                                                </td>
                                                <td className="px-5 py-4 align-top text-right">
                                                    {isPending ? (
                                                        <div className="flex flex-wrap justify-end gap-1.5">
                                                            <button
                                                                type="button"
                                                                disabled={Boolean(resolvingId)}
                                                                onClick={() => handleResolveReport(rep.id, 'remove_listing')}
                                                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-500/30 text-xs font-semibold disabled:opacity-50"
                                                            >
                                                                {resolvingId === `${rep.id}:remove_listing` ? (
                                                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                                                ) : (
                                                                    <EyeOff className="w-3.5 h-3.5" />
                                                                )}
                                                                Hide
                                                            </button>
                                                            <button
                                                                type="button"
                                                                disabled={Boolean(resolvingId)}
                                                                onClick={() => handleResolveReport(rep.id, 'delete_listing')}
                                                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold disabled:opacity-50"
                                                            >
                                                                {resolvingId === `${rep.id}:delete_listing` ? (
                                                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                                                ) : (
                                                                    <Trash2 className="w-3.5 h-3.5" />
                                                                )}
                                                                Delete
                                                            </button>
                                                            <button
                                                                type="button"
                                                                disabled={Boolean(resolvingId)}
                                                                onClick={() => handleResolveReport(rep.id, 'dismiss')}
                                                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 text-xs font-semibold disabled:opacity-50"
                                                            >
                                                                <XCircle className="w-3.5 h-3.5" />
                                                                Dismiss
                                                            </button>
                                                        </div>
                                                    ) : (
                                                        <span className="text-xs text-slate-500">Resolved</span>
                                                    )}
                                                </td>
                                            </tr>
                                        );
                                    })
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* Tab 3: Live Resolution Threads */}
            {activeTab === 'threads' && (
                <div className="bg-slate-800/30 border border-slate-700/50 rounded-2xl overflow-hidden">
                    <div className="p-4 border-b border-slate-700/50 bg-slate-800/50 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                        <div className="relative flex-1 max-w-md">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                            <input
                                type="text"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder="Search by business, log text, or status..."
                                className="w-full bg-slate-900 border border-slate-700 rounded-lg pl-9 pr-4 py-2 text-sm text-white placeholder:text-slate-500 outline-none focus:border-emerald-500"
                            />
                        </div>
                        <button
                            type="button"
                            onClick={fetchThreads}
                            className="inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition-colors"
                        >
                            <RefreshCw className="w-3.5 h-3.5" /> Refresh
                        </button>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm text-slate-300">
                            <thead className="text-xs uppercase bg-slate-800/50 border-b border-slate-700/50 text-slate-400">
                                <tr>
                                    <th className="px-6 py-3.5">Business</th>
                                    <th className="px-6 py-3.5">Related Tagdeer Log</th>
                                    <th className="px-6 py-3.5">Status</th>
                                    <th className="px-6 py-3.5">Opened</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-800/80">
                                {isLoadingThreads ? (
                                    <tr>
                                        <td colSpan={4} className="px-6 py-10 text-center text-slate-500">
                                            Loading resolution threads...
                                        </td>
                                    </tr>
                                ) : filteredThreads.length === 0 ? (
                                    <tr>
                                        <td colSpan={4} className="px-6 py-12 text-center text-slate-500">
                                            <CheckCircle2 className="w-8 h-8 text-emerald-500/70 mx-auto mb-2" />
                                            No resolution threads found.
                                        </td>
                                    </tr>
                                ) : (
                                    filteredThreads.map((thread) => {
                                        const isResolved = thread.status === 'resolved';
                                        return (
                                            <tr key={thread.id} className="hover:bg-slate-800/40 transition-colors">
                                                <td className="px-6 py-4">
                                                    <div className="font-semibold text-white">
                                                        {thread.businesses?.name || 'Unknown Business'}
                                                    </div>
                                                    {thread.businesses?.region && (
                                                        <div className="text-xs text-slate-500">{thread.businesses.region}</div>
                                                    )}
                                                </td>
                                                <td className="px-6 py-4 max-w-md">
                                                    <p className="text-slate-300 truncate">
                                                        {thread.logs?.reason_text || '—'}
                                                    </p>
                                                </td>
                                                <td className="px-6 py-4">
                                                    <span
                                                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold border ${
                                                            isResolved
                                                                ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                                                                : 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                                                        }`}
                                                    >
                                                        {isResolved ? (
                                                            <CheckCircle2 className="w-3 h-3" />
                                                        ) : (
                                                            <Clock className="w-3 h-3" />
                                                        )}
                                                        {thread.status || 'open'}
                                                    </span>
                                                </td>
                                                <td className="px-6 py-4 text-xs text-slate-400">
                                                    {new Date(thread.created_at).toLocaleDateString('en-GB', {
                                                        day: '2-digit',
                                                        month: 'short',
                                                        year: 'numeric',
                                                    })}
                                                </td>
                                            </tr>
                                        );
                                    })
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}
        </div>
    );
}
