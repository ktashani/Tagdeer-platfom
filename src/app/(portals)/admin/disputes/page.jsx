'use client';

import { useState, useEffect, useCallback } from 'react';
import { ShieldAlert, MessageSquare, Search, RefreshCw, CheckCircle2, Clock } from 'lucide-react';
import { useTagdeer } from '@/context/TagdeerContext';
import FlaggedContentQueue from '@/components/admin/FlaggedContentQueue';

export default function DisputesPage() {
    const { supabase } = useTagdeer();
    const [activeTab, setActiveTab] = useState('judge'); // 'judge' | 'threads'
    const [threads, setThreads] = useState([]);
    const [isLoadingThreads, setIsLoadingThreads] = useState(true);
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

    useEffect(() => {
        fetchThreads();
    }, [fetchThreads]);

    const filteredThreads = threads.filter((t) => {
        if (!searchQuery.trim()) return true;
        const q = searchQuery.toLowerCase();
        return (
            String(t.businesses?.name || '').toLowerCase().includes(q) ||
            String(t.logs?.reason_text || '').toLowerCase().includes(q) ||
            String(t.status || '').toLowerCase().includes(q)
        );
    });

    const openThreadCount = threads.filter((t) => t.status !== 'resolved').length;

    return (
        <div className="animate-in fade-in duration-500 space-y-6">
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-bold text-white tracking-tight">
                        The Judge &amp; Resolution Court
                    </h1>
                    <p className="text-slate-400 mt-1">
                        Moderate content flagged by The Judge and oversee merchant-consumer resolution threads.
                    </p>
                </div>

                {/* Tab Switcher */}
                <div className="flex bg-slate-800/70 border border-slate-700/60 p-1 rounded-xl">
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

            {/* Tab 2: Live Resolution Threads */}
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
