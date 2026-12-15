'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { ShieldAlert, RefreshCw, Loader2, CheckCircle2, XCircle, Undo2, Play } from 'lucide-react';
import { useTagdeer } from '@/context/TagdeerContext';
import { useAdminRole } from '@/components/admin/AdminGuard';
import GaderEarningControls from '@/components/admin/GaderEarningControls';
import TierRulesControls from '@/components/admin/TierRulesControls';

// Who may decide a case (D-03). The database enforces the same rule.
export const VOTE_AUDIT_DECIDER_ROLES = ['super_admin', 'admin'];

// platform_config key for the D-03 auto-confirm switch (read by run_vote_audit).
export const AUTO_CONFIRM_KEY = 'vote_audit_auto_confirm';

export function isSwitchOn(value) {
    if (value === undefined || value === null) return true;
    return ['true', '1', 'on', 'yes'].includes(String(value).trim().toLowerCase());
}

export const SIGNAL_LABELS = {
    shared_device: 'Shared device',
    shared_ip: 'Shared network (IP)',
    coupon_then_vote: 'Tagdeer after a coupon from the same business',
    repeat_votes: 'Repeated Tagdeer on one business',
    vote_burst: 'Burst of Tagdeer in one hour',
};

const STATUS_TABS = [
    { id: 'open', label: 'Open' },
    { id: 'confirmed', label: 'Confirmed' },
    { id: 'dismissed', label: 'Dismissed' },
    { id: 'reversed', label: 'Reversed' },
];

function riskBadge(score) {
    if (score >= 80) return 'bg-rose-500/20 text-rose-300 border-rose-500/40';
    if (score >= 60) return 'bg-amber-500/20 text-amber-300 border-amber-500/40';
    return 'bg-slate-700/40 text-slate-300 border-slate-600';
}

function describeSignal(signal) {
    const e = signal.evidence || {};
    if (signal.signal_type === 'shared_device' || signal.signal_type === 'shared_ip') {
        return e.accounts ? `${e.accounts} accounts` : '';
    }
    if (signal.signal_type === 'coupon_then_vote') {
        return e.hours_after_coupon != null ? `${e.hours_after_coupon} h after coupon` : '';
    }
    if (signal.signal_type === 'repeat_votes') return e.votes ? `${e.votes} on one business` : '';
    if (signal.signal_type === 'vote_burst') return e.votes_in_hour ? `${e.votes_in_hour} in an hour` : '';
    return '';
}

export default function VoteAuditPage() {
    const { supabase, showToast } = useTagdeer();
    const { role } = useAdminRole();
    const canDecide = VOTE_AUDIT_DECIDER_ROLES.includes(role);

    const [status, setStatus] = useState('open');
    const [cases, setCases] = useState([]);
    const [signalsByProfile, setSignalsByProfile] = useState({});
    const [isLoading, setIsLoading] = useState(true);
    const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
    const [busyId, setBusyId] = useState(null);
    const [isRunning, setIsRunning] = useState(false);
    const [notes, setNotes] = useState({});
    const latestRequest = useRef(0);
    const [autoConfirm, setAutoConfirm] = useState(true);
    const [isSavingSwitch, setIsSavingSwitch] = useState(false);

    const toast = useCallback((msg, type) => {
        if (showToast) showToast(msg, type);
    }, [showToast]);

    const fetchCases = useCallback(async () => {
        if (!supabase) {
            setIsLoading(false);
            return;
        }
        const requestId = ++latestRequest.current;
        setIsLoading(true);
        try {
            const { data, error } = await supabase
                .from('vote_audit_cases')
                .select('*, profiles!vote_audit_cases_profile_id_fkey(full_name, status)')
                .eq('status', status)
                .order('risk_score', { ascending: false })
                .limit(100);
            if (error) throw error;
            const rows = data || [];
            const profileIds = [...new Set(rows.map((c) => c.profile_id))];
            let grouped = {};
            if (profileIds.length > 0) {
                const { data: signals } = await supabase
                    .from('vote_audit_signals')
                    .select('id, profile_id, signal_type, evidence, detected_at')
                    .in('profile_id', profileIds);
                for (const s of signals || []) {
                    (grouped[s.profile_id] ||= []).push(s);
                }
            }
            if (requestId !== latestRequest.current) return;
            setCases(rows);
            setHasLoadedOnce(true);
            setSignalsByProfile(grouped);
        } catch (err) {
            console.error('[VoteAudit] failed to load cases:', err);
            if (requestId === latestRequest.current) toast('Could not load vote audit cases', 'error');
        } finally {
            if (requestId === latestRequest.current) setIsLoading(false);
        }
    }, [supabase, status, toast]);

    useEffect(() => {
        fetchCases();
    }, [fetchCases]);

    useEffect(() => {
        if (!supabase) return;
        let cancelled = false;
        (async () => {
            const { data } = await supabase
                .from('platform_config')
                .select('value')
                .eq('key', AUTO_CONFIRM_KEY)
                .maybeSingle();
            if (!cancelled) setAutoConfirm(isSwitchOn(data?.value));
        })();
        return () => { cancelled = true; };
    }, [supabase]);

    const toggleAutoConfirm = async () => {
        if (!supabase || !canDecide) return;
        const next = !autoConfirm;
        setIsSavingSwitch(true);
        try {
            const { error } = await supabase
                .from('platform_config')
                .upsert({ key: AUTO_CONFIRM_KEY, value: next }, { onConflict: 'key' });
            if (error) throw error;
            setAutoConfirm(next);
            toast(next ? 'Auto-confirm is on' : 'Auto-confirm is off', 'success');
        } catch (err) {
            toast(err.message || 'Could not change auto-confirm', 'error');
        } finally {
            setIsSavingSwitch(false);
        }
    };

    const decide = async (caseRow, fn, confirmText) => {
        if (!supabase) return;
        if (confirmText && typeof window !== 'undefined' && !window.confirm(confirmText)) return;
        setBusyId(caseRow.id);
        try {
            const { data, error } = await supabase.rpc(fn, {
                p_case_id: caseRow.id,
                p_note: notes[caseRow.id]?.trim() || null,
            });
            if (error) throw error;
            if (data && data.success === false) throw new Error(data.error || 'Action failed');
            toast('Decision saved', 'success');
            await fetchCases();
        } catch (err) {
            toast(err.message || 'Action failed', 'error');
        } finally {
            setBusyId(null);
        }
    };

    const runAudit = async () => {
        if (!supabase) return;
        setIsRunning(true);
        try {
            const { data, error } = await supabase.rpc('run_vote_audit', { p_window_days: 30 });
            if (error) throw error;
            toast(`Audit done: ${data?.cases_opened ?? 0} new cases, ${data?.new_signals ?? 0} new signals, ${data?.auto_confirmed ?? 0} confirmed automatically`, 'success');
            await fetchCases();
        } catch (err) {
            toast(err.message || 'Audit failed', 'error');
        } finally {
            setIsRunning(false);
        }
    };

    return (
        <div className="max-w-6xl mx-auto p-4 md:p-8 text-slate-200">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
                <div>
                    <h1 className="text-2xl font-bold flex items-center gap-2">
                        <ShieldAlert className="w-6 h-6 text-rose-400" /> Vote audit
                    </h1>
                    <p className="text-sm text-slate-400 mt-1">
                        Accounts whose Tagdeer look coordinated. Confirming sets their Tagdeer to weight 0,
                        voids all their coupons, takes back the Gader they earned from Tagdeer and pool
                        coupons, and suspends the account. Reversing restores everything.
                    </p>
                </div>
                <div className="flex gap-2">
                    <button
                        onClick={fetchCases}
                        className="px-3 py-2 rounded-lg border border-slate-700 hover:bg-slate-800 text-sm flex items-center gap-2"
                    >
                        <RefreshCw className="w-4 h-4" /> Refresh
                    </button>
                    <button
                        onClick={runAudit}
                        disabled={isRunning}
                        className="px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-sm flex items-center gap-2"
                    >
                        {isRunning ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                        Run audit now
                    </button>
                </div>
            </div>

            <div role="tablist" className="flex gap-1 mb-4 bg-slate-900/50 p-1 rounded-lg border border-slate-800 w-fit">
                {STATUS_TABS.map((tab) => (
                    <button
                        key={tab.id}
                        role="tab"
                        aria-selected={status === tab.id}
                        onClick={() => setStatus(tab.id)}
                        className={`px-4 py-1.5 rounded-md text-sm ${status === tab.id ? 'bg-emerald-500/10 text-emerald-400' : 'text-slate-400 hover:bg-slate-800'}`}
                    >
                        {tab.label}
                    </button>
                ))}
            </div>

            <div className="flex flex-wrap items-center gap-3 mb-4 text-sm">
                <span className="text-slate-400">
                    Auto-confirm (3+ signals incl. a shared device or network):{' '}
                    <strong className={autoConfirm ? 'text-emerald-400' : 'text-slate-300'}>{autoConfirm ? 'On' : 'Off'}</strong>
                </span>
                {canDecide && (
                    <button
                        onClick={toggleAutoConfirm}
                        disabled={isSavingSwitch}
                        className="px-3 py-1 rounded-lg border border-slate-700 hover:bg-slate-800 disabled:opacity-50 text-xs"
                    >
                        {autoConfirm ? 'Turn off' : 'Turn on'}
                    </button>
                )}
            </div>

            <GaderEarningControls supabase={supabase} canEdit={canDecide} toast={toast} />
            <TierRulesControls supabase={supabase} canEdit={canDecide} toast={toast} />

            {!canDecide && (
                <p className="text-xs text-amber-300 mb-4">Only admin and super admin can decide cases. You can view them.</p>
            )}

            {isLoading && !hasLoadedOnce ? (
                <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-slate-500" /></div>
            ) : cases.length === 0 ? (
                <p className="text-center text-slate-500 py-16">No {status} cases.</p>
            ) : (
                <ul className="space-y-3">
                    {cases.map((c) => {
                        const signals = signalsByProfile[c.profile_id] || [];
                        const busy = busyId === c.id;
                        return (
                            <li key={c.id} className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div>
                                        <p className="font-semibold">{c.profiles?.full_name || 'Unnamed account'}</p>
                                        <p className="text-xs text-slate-500">
                                            Account {c.profile_id.slice(0, 8)} · status {c.profiles?.status || '—'} · opened {new Date(c.opened_at).toLocaleString()}
                                        </p>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        {c.decided_automatically && (
                                            <span className="text-xs px-2 py-0.5 rounded border border-sky-500/40 bg-sky-500/10 text-sky-300">
                                                Automatic
                                            </span>
                                        )}
                                        {c.meets_auto_ban_rule && (
                                            <span className="text-xs px-2 py-0.5 rounded border border-rose-500/40 bg-rose-500/10 text-rose-300">
                                                Meets auto-ban rule
                                            </span>
                                        )}
                                        <span className={`text-xs px-2 py-0.5 rounded border ${riskBadge(c.risk_score)}`}>
                                            Risk {c.risk_score}
                                        </span>
                                    </div>
                                </div>

                                <ul className="mt-3 flex flex-wrap gap-2">
                                    {(signals.length ? signals : (c.signal_types || []).map((t) => ({ id: t, signal_type: t }))).map((s) => (
                                        <li key={s.id} className="text-xs px-2 py-1 rounded bg-slate-800 text-slate-300">
                                            {SIGNAL_LABELS[s.signal_type] || s.signal_type}
                                            {describeSignal(s) && <span className="text-slate-500"> · {describeSignal(s)}</span>}
                                        </li>
                                    ))}
                                </ul>

                                {c.decision_note && (
                                    <p className="mt-2 text-xs text-slate-400">Note: {c.decision_note}</p>
                                )}

                                {canDecide && (c.status === 'open' || c.status === 'confirmed') && (
                                    <div className="mt-3 flex flex-col md:flex-row gap-2">
                                        <input
                                            aria-label={`Note for ${c.profile_id}`}
                                            placeholder="Note (optional)"
                                            value={notes[c.id] || ''}
                                            onChange={(e) => setNotes((n) => ({ ...n, [c.id]: e.target.value }))}
                                            className="flex-1 px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-sm"
                                        />
                                        {c.status === 'open' && (
                                            <>
                                                <button
                                                    disabled={busy}
                                                    onClick={() => decide(c, 'admin_confirm_vote_fraud', 'Confirm fraud? This zeroes the account\'s Tagdeer, voids all its coupons, takes back its earned Gader and suspends it.')}
                                                    className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-sm flex items-center gap-1"
                                                >
                                                    <CheckCircle2 className="w-4 h-4" /> Confirm fraud
                                                </button>
                                                <button
                                                    disabled={busy}
                                                    onClick={() => decide(c, 'admin_dismiss_vote_case')}
                                                    className="px-3 py-1.5 rounded-lg border border-slate-700 hover:bg-slate-800 disabled:opacity-50 text-sm flex items-center gap-1"
                                                >
                                                    <XCircle className="w-4 h-4" /> Dismiss
                                                </button>
                                            </>
                                        )}
                                        {c.status === 'confirmed' && (
                                            <button
                                                disabled={busy}
                                                onClick={() => decide(c, 'admin_reverse_vote_fraud', 'Reverse this decision? Tagdeer weights, coupons, Gader and account status are restored.')}
                                                className="px-3 py-1.5 rounded-lg border border-amber-500/40 text-amber-300 hover:bg-amber-500/10 disabled:opacity-50 text-sm flex items-center gap-1"
                                            >
                                                <Undo2 className="w-4 h-4" /> Reverse
                                            </button>
                                        )}
                                    </div>
                                )}
                            </li>
                        );
                    })}
                </ul>
            )}
        </div>
    );
}
