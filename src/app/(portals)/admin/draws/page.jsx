'use client';

import { useState, useEffect, useCallback } from 'react';
import {
    Trophy,
    Sparkles,
    Users,
    Ticket,
    Copy,
    Tv,
    XCircle,
    Play,
    RefreshCw,
    CheckCircle2,
    Loader2,
    ShieldCheck,
} from 'lucide-react';
import { useTagdeer } from '@/context/TagdeerContext';
import {
    DEFAULT_TIER_WEIGHTS,
    MIN_TIER_OPTIONS,
    describeEntryMode,
    describeChanceRules,
    formatCountdown,
    resolveDrawImageUrl,
} from '@/lib/verifiedDraws';
import DrawImageField from '@/components/draws/DrawImageField';

const ADMIN_HEADERS = { 'Content-Type': 'application/json', 'X-Requested-With': 'TagdeerAdmin' };

function defaultEndDateTime(days = 14) {
    const dt = new Date(Date.now() + days * 24 * 3600 * 1000);
    dt.setMinutes(0, 0, 0);
    const pad = (n) => String(n).padStart(2, '0');
    return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
}

function fmtDate(value) {
    if (!value) return '';
    return new Date(value).toLocaleString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Africa/Tripoli',
    });
}

export default function AdminDrawsPage() {
    const { showToast } = useTagdeer();
    const [draws, setDraws] = useState([]);
    const [loading, setLoading] = useState(true);
    const [denied, setDenied] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [busyId, setBusyId] = useState(null);
    const [scopeFilter, setScopeFilter] = useState('all');
    const [claimInput, setClaimInput] = useState('');
    const [claiming, setClaiming] = useState(false);

    const [form, setForm] = useState({
        titleAr: '',
        titleEn: '',
        prizeTitleAr: '',
        prizeTitleEn: '',
        prizeDescription: '',
        imageUrl: '',
        entryMode: 'free_opt_in',
        chanceMode: 'tier_weighted',
        tierWeights: { ...DEFAULT_TIER_WEIGHTS },
        minTier: 'ALL',
        winnerCount: 3,
        maxEntriesPerPerson: 15,
        claimDeadlineDays: 14,
        endsAt: defaultEndDateTime(14),
    });

    const toast = useCallback((msg, kind) => {
        if (showToast) showToast(msg, kind);
    }, [showToast]);

    const load = useCallback(async () => {
        try {
            const res = await fetch('/api/admin/draws');
            const json = await res.json().catch(() => ({}));
            if (res.status === 403) setDenied(true);
            else if (res.ok) setDraws(json.draws || []);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    const field = (k, v) => setForm((f) => ({ ...f, [k]: v }));
    const weightField = (tier, v) => {
        const clamped = Math.max(1, Math.min(10, parseInt(v, 10) || 1));
        setForm((f) => ({ ...f, tierWeights: { ...f.tierWeights, [tier]: clamped } }));
    };

    const handleCreate = async (e) => {
        e.preventDefault();
        setSubmitting(true);
        try {
            const res = await fetch('/api/admin/draws', {
                method: 'POST',
                headers: ADMIN_HEADERS,
                body: JSON.stringify(form),
            });
            const json = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(json.error || 'Could not create draw');
            toast('Tagdeer Platform Draw launched! It is now live on Home and /draws.');
            setForm((f) => ({
                ...f,
                titleAr: '',
                titleEn: '',
                prizeTitleAr: '',
                prizeTitleEn: '',
                prizeDescription: '',
                imageUrl: '',
                endsAt: defaultEndDateTime(14),
            }));
            load();
        } catch (err) {
            toast(err.message, 'error');
        } finally {
            setSubmitting(false);
        }
    };

    const runAction = async (payload, successMsg, confirmMsg) => {
        if (confirmMsg && !window.confirm(confirmMsg)) return;
        setBusyId(payload.drawId || payload.winnerId || 'action');
        try {
            const res = await fetch('/api/admin/draws', {
                method: 'PATCH',
                headers: ADMIN_HEADERS,
                body: JSON.stringify(payload),
            });
            const json = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(json.error || 'Action failed');
            toast(successMsg);
            load();
        } catch (err) {
            toast(err.message, 'error');
        } finally {
            setBusyId(null);
        }
    };

    const handleVerifyClaim = async (e) => {
        e.preventDefault();
        if (!claimInput.trim()) return;
        setClaiming(true);
        try {
            const res = await fetch('/api/admin/draws', {
                method: 'PATCH',
                headers: ADMIN_HEADERS,
                body: JSON.stringify({ action: 'claim', claimCode: claimInput.trim() }),
            });
            const json = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(json.error || 'Invalid or expired claim code');
            toast(`Verified claim for ${json.result?.masked_name || 'winner'} (${json.result?.prize_title_ar || ''})`);
            setClaimInput('');
            load();
        } catch (err) {
            toast(err.message, 'error');
        } finally {
            setClaiming(false);
        }
    };

    const copyLink = async (drawId, live = false) => {
        const origin = typeof window !== 'undefined' ? window.location.origin.replace(/^https?:\/\/admin\./, 'https://') : 'https://tagdeer.app';
        const url = `${origin}/draws/${drawId}${live ? '?live=1' : ''}`;
        try {
            await navigator.clipboard.writeText(url);
            toast(live ? 'Live screen link copied' : 'Public draw link copied');
        } catch {
            toast('Could not copy link', 'error');
        }
    };

    if (denied) {
        return (
            <div className="p-8 max-w-3xl mx-auto text-slate-300">
                Only admins can create or manage Tagdeer Verified Draws.
            </div>
        );
    }

    const filteredDraws = draws.filter((d) => scopeFilter === 'all' || d.scope === scopeFilter);

    return (
        <div className="p-4 md:p-8 max-w-6xl mx-auto text-slate-100 space-y-8">
            <div>
                <div className="flex items-center gap-3 mb-2">
                    <Trophy className="w-6 h-6 text-emerald-400" />
                    <h1 className="text-2xl font-bold">Verified Draws (Çekiliş)</h1>
                </div>
                <p className="text-sm text-slate-400">
                    Launch Tagdeer-wide giveaways to attract verified subscribers in bulk, and audit merchant draws.
                    100% free promotional draws — zero Gader deducted, provably fair weighted draw automatically executed by the system every 10 minutes once the end time passes, with instant winner push notifications.
                </p>
            </div>

            {/* Create Platform Draw */}
            <form onSubmit={handleCreate} className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                    <h2 className="font-bold flex items-center gap-2 text-emerald-300">
                        <Sparkles className="w-4 h-4" />
                        Launch New Tagdeer Platform Draw
                    </h2>
                    <span className="text-xs text-slate-400">Appears automatically on Home &amp; /draws</span>
                </div>

                <div className="grid md:grid-cols-2 gap-3">
                    <label className="text-xs text-slate-400">
                        Draw Title (Arabic) *
                        <input
                            dir="rtl"
                            required
                            maxLength={140}
                            value={form.titleAr}
                            onChange={(e) => field('titleAr', e.target.value)}
                            placeholder="سحب تقدير الشهري للأعضاء الموثّقين"
                            className="w-full mt-1 px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-slate-100"
                        />
                    </label>
                    <label className="text-xs text-slate-400">
                        Draw Title (English, optional)
                        <input
                            maxLength={140}
                            value={form.titleEn}
                            onChange={(e) => field('titleEn', e.target.value)}
                            placeholder="Tagdeer Monthly Verified Member Draw"
                            className="w-full mt-1 px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-slate-100"
                        />
                    </label>
                    <label className="text-xs text-slate-400">
                        Prize Title (Arabic — non-cash product/voucher) *
                        <input
                            dir="rtl"
                            required
                            maxLength={160}
                            value={form.prizeTitleAr}
                            onChange={(e) => field('prizeTitleAr', e.target.value)}
                            placeholder="قسائم تسوّق وهدايا قيّمة لـ 3 فائزين"
                            className="w-full mt-1 px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-slate-100"
                        />
                    </label>
                    <label className="text-xs text-slate-400">
                        Prize Title (English, optional)
                        <input
                            maxLength={160}
                            value={form.prizeTitleEn}
                            onChange={(e) => field('prizeTitleEn', e.target.value)}
                            placeholder="Shopping vouchers & gifts for 3 winners"
                            className="w-full mt-1 px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-slate-100"
                        />
                    </label>
                </div>

                <label className="block text-xs text-slate-400">
                    Prize Details &amp; Delivery Terms (optional)
                    <textarea
                        rows={2}
                        maxLength={600}
                        value={form.prizeDescription}
                        onChange={(e) => field('prizeDescription', e.target.value)}
                        placeholder="Delivery details across Tripoli, Benghazi, Misrata..."
                        className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-slate-100"
                    />
                </label>

                <DrawImageField
                    value={form.imageUrl}
                    onChange={(val) => field('imageUrl', val)}
                    theme="dark"
                />

                <div className="grid md:grid-cols-4 gap-3">
                    <label className="text-xs text-slate-400">
                        Entry Mode
                        <select
                            value={form.entryMode}
                            onChange={(e) => field('entryMode', e.target.value)}
                            className="w-full mt-1 px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-slate-100"
                        >
                            <option value="free_opt_in">Free 1-Tap Subscriber Opt-in</option>
                            <option value="community_votes">Auto-Ticket on Honest Tagdeer (Any Shop)</option>
                        </select>
                    </label>
                    <label className="text-xs text-slate-400">
                        Chance Weighting
                        <select
                            value={form.chanceMode}
                            onChange={(e) => field('chanceMode', e.target.value)}
                            className="w-full mt-1 px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-slate-100"
                        >
                            <option value="tier_weighted">Tier-Weighted (Custom Gader Multipliers)</option>
                            <option value="equal">Equal Chances (1× everyone)</option>
                        </select>
                    </label>
                    <label className="text-xs text-slate-400">
                        Minimum Gader Tier
                        <select
                            value={form.minTier}
                            onChange={(e) => field('minTier', e.target.value)}
                            className="w-full mt-1 px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-slate-100"
                        >
                            {MIN_TIER_OPTIONS.map((opt) => (
                                <option key={opt.id} value={opt.id}>{opt.en}</option>
                            ))}
                        </select>
                    </label>
                    <label className="text-xs text-slate-400">
                        Auto-Draw End Time (Local) *
                        <input
                            type="datetime-local"
                            required
                            value={form.endsAt}
                            onChange={(e) => field('endsAt', e.target.value)}
                            className="w-full mt-1 px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-slate-100"
                        />
                    </label>
                </div>

                {form.chanceMode === 'tier_weighted' && (
                    <div className="rounded-xl bg-slate-950 border border-slate-800 p-3">
                        <div className="text-xs font-semibold text-emerald-300 mb-2">
                            Configurable Chances by Gader Tier (1× to 10× — zero Gader deducted)
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                            {['Bronze', 'Silver', 'Gold', 'VIP'].map((tier) => (
                                <label key={tier} className="text-xs text-slate-400">
                                    {tier} Multiplier
                                    <input
                                        type="number"
                                        min={1}
                                        max={10}
                                        value={form.tierWeights[tier]}
                                        onChange={(e) => weightField(tier, e.target.value)}
                                        className="w-full mt-1 px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm text-slate-100"
                                    />
                                </label>
                            ))}
                        </div>
                    </div>
                )}

                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 items-end">
                    <label className="text-xs text-slate-400">
                        Winners (1–20)
                        <input
                            type="number"
                            min={1}
                            max={20}
                            value={form.winnerCount}
                            onChange={(e) => field('winnerCount', Math.max(1, Math.min(20, parseInt(e.target.value, 10) || 1)))}
                            className="w-full mt-1 px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-slate-100"
                        />
                    </label>
                    {form.entryMode === 'community_votes' && (
                        <label className="text-xs text-slate-400">
                            Max Daily Tickets / User (1–30)
                            <input
                                type="number"
                                min={1}
                                max={30}
                                value={form.maxEntriesPerPerson}
                                onChange={(e) => field('maxEntriesPerPerson', Math.max(1, Math.min(30, parseInt(e.target.value, 10) || 1)))}
                                className="w-full mt-1 px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-slate-100"
                            />
                        </label>
                    )}
                    <label className="text-xs text-slate-400">
                        Claim Window (days)
                        <input
                            type="number"
                            min={3}
                            max={60}
                            value={form.claimDeadlineDays}
                            onChange={(e) => field('claimDeadlineDays', Math.max(3, Math.min(60, parseInt(e.target.value, 10) || 7)))}
                            className="w-full mt-1 px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-slate-100"
                        />
                    </label>
                    <button
                        type="submit"
                        disabled={submitting || !form.titleAr.trim() || !form.prizeTitleAr.trim()}
                        className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 font-bold text-sm flex items-center justify-center gap-2 h-[42px]"
                    >
                        {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trophy className="w-4 h-4" />}
                        Launch Draw
                    </button>
                </div>
            </form>

            {/* Verify Winner Claim Code */}
            <form onSubmit={handleVerifyClaim} className="rounded-2xl bg-slate-900 border border-slate-800 p-4 flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
                <label className="flex-1 text-xs text-slate-400">
                    Verify Winner Claim Code (Platform or Merchant Override)
                    <input
                        dir="ltr"
                        value={claimInput}
                        onChange={(e) => setClaimInput(e.target.value.toUpperCase())}
                        placeholder="WIN-XXXXXX"
                        className="w-full mt-1 px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm font-mono text-slate-100 uppercase"
                    />
                </label>
                <button
                    type="submit"
                    disabled={claiming || !claimInput.trim()}
                    className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 font-bold text-sm flex items-center justify-center gap-2 h-[42px]"
                >
                    {claiming ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                    Verify &amp; Mark Claimed
                </button>
            </form>

            {/* Draw List */}
            <div>
                <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                    <h2 className="font-bold text-lg">All Draws ({filteredDraws.length})</h2>
                    <div className="flex gap-2">
                        {[
                            { id: 'all', label: 'All' },
                            { id: 'platform', label: 'Tagdeer Platform' },
                            { id: 'business', label: 'Businesses' },
                        ].map((tab) => (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => setScopeFilter(tab.id)}
                                className={`px-3 py-1.5 rounded-full text-xs font-semibold ${
                                    scopeFilter === tab.id ? 'bg-emerald-600 text-white' : 'bg-slate-900 text-slate-400 border border-slate-800'
                                }`}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </div>
                </div>

                {loading ? (
                    <div className="text-sm text-slate-500">Loading draws…</div>
                ) : filteredDraws.length === 0 ? (
                    <div className="text-sm text-slate-500">No draws created yet.</div>
                ) : (
                    <div className="space-y-4">
                        {filteredDraws.map((d) => (
                            <div key={d.id} className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3">
                                <div className="flex flex-wrap items-start justify-between gap-3">
                                    <div>
                                        <div className="flex flex-wrap items-center gap-2 mb-1">
                                            <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                                                d.scope === 'platform' ? 'bg-emerald-900/70 text-emerald-300' : 'bg-indigo-900/70 text-indigo-300'
                                            }`}>
                                                {d.scope === 'platform' ? 'Tagdeer Platform' : (d.business_name || 'Business')}
                                            </span>
                                            <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                                                d.status === 'active'
                                                    ? 'bg-emerald-950 text-emerald-300 border border-emerald-700'
                                                    : d.status === 'drawn'
                                                        ? 'bg-amber-950 text-amber-300 border border-amber-700'
                                                        : 'bg-slate-800 text-slate-400'
                                            }`}>
                                                {d.status}
                                            </span>
                                            <span className="text-xs text-slate-400">
                                                {d.status === 'active' ? formatCountdown(d.ends_at, 'en') : `Ended ${fmtDate(d.drawn_at || d.ends_at)}`}
                                            </span>
                                        </div>
                                        <h3 className="font-bold text-base text-white" dir="rtl">{d.title_ar}</h3>
                                        <p className="text-sm text-emerald-400 font-semibold" dir="rtl">{d.prize_title_ar}</p>
                                        {resolveDrawImageUrl(d.image_url) && (
                                            <img
                                                src={resolveDrawImageUrl(d.image_url)}
                                                alt={d.prize_title_ar}
                                                className="mt-2 h-24 w-44 object-cover rounded-xl border border-slate-700"
                                            />
                                        )}
                                    </div>

                                    <div className="flex flex-wrap gap-2">
                                        <button
                                            type="button"
                                            onClick={() => copyLink(d.id, false)}
                                            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold flex items-center gap-1.5"
                                        >
                                            <Copy className="w-3.5 h-3.5" /> Link
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => copyLink(d.id, true)}
                                            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold flex items-center gap-1.5"
                                        >
                                            <Tv className="w-3.5 h-3.5" /> Live Screen
                                        </button>
                                        {d.status === 'active' && (
                                            <>
                                                <button
                                                    type="button"
                                                    disabled={busyId === d.id}
                                                    onClick={() => runAction(
                                                        { action: 'execute', drawId: d.id },
                                                        'Draw executed and winners notified!',
                                                        'Run the provably fair draw right now and notify winners?'
                                                    )}
                                                    className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-xs font-bold flex items-center gap-1.5"
                                                >
                                                    <Play className="w-3.5 h-3.5" /> Run Now
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={busyId === d.id}
                                                    onClick={() => runAction(
                                                        { action: 'cancel', drawId: d.id },
                                                        'Draw cancelled.',
                                                        `Cancel "${d.title_ar}"?`
                                                    )}
                                                    className="px-3 py-1.5 rounded-lg bg-rose-900/60 hover:bg-rose-800 text-rose-200 text-xs font-semibold flex items-center gap-1.5"
                                                >
                                                    <XCircle className="w-3.5 h-3.5" /> Cancel
                                                </button>
                                            </>
                                        )}
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                                    <div className="rounded-xl bg-slate-950 border border-slate-800 p-2.5">
                                        <span className="text-slate-400 flex items-center gap-1"><Users className="w-3.5 h-3.5" /> Participants</span>
                                        <strong className="text-base text-white">{d.participants ?? 0}</strong>
                                    </div>
                                    <div className="rounded-xl bg-slate-950 border border-slate-800 p-2.5">
                                        <span className="text-slate-400 flex items-center gap-1"><Ticket className="w-3.5 h-3.5" /> Weighted Tickets</span>
                                        <strong className="text-base text-white">{d.tickets ?? 0}</strong>
                                    </div>
                                    <div className="rounded-xl bg-slate-950 border border-slate-800 p-2.5">
                                        <span className="text-slate-400">Winners</span>
                                        <strong className="text-base text-white">{d.winner_count}</strong>
                                    </div>
                                    <div className="rounded-xl bg-slate-950 border border-slate-800 p-2.5">
                                        <span className="text-slate-400">Ends</span>
                                        <strong className="text-xs text-slate-200 block mt-0.5">{fmtDate(d.ends_at)}</strong>
                                    </div>
                                </div>

                                <div className="text-xs text-slate-400 space-y-0.5">
                                    <div>Entry: {describeEntryMode(d.entry_mode, 'en')}</div>
                                    <div>Chances: {describeChanceRules(d, 'en')}</div>
                                    {d.audit_hash && (
                                        <div className="flex items-center gap-1.5 font-mono text-[11px] text-emerald-400">
                                            <ShieldCheck className="w-3.5 h-3.5" /> Audit SHA-256: {d.audit_hash.slice(0, 24)}…
                                        </div>
                                    )}
                                </div>

                                {Array.isArray(d.winners) && d.winners.length > 0 && (
                                    <div className="rounded-xl bg-slate-950 border border-slate-800 p-3 space-y-2">
                                        <div className="text-xs font-bold text-amber-300">Winners ({d.winners.length})</div>
                                        {d.winners.map((w) => (
                                            <div key={w.id} className="flex flex-wrap items-center justify-between gap-2 text-xs border-b border-slate-800/80 last:border-0 pb-2 last:pb-0">
                                                <div>
                                                    <span className="font-bold text-white">#{w.rank} {w.masked_name}</span>
                                                    {w.member_code && <span className="text-slate-400 ml-2 font-mono">{w.member_code}</span>}
                                                    <span className="text-slate-400 ml-2 font-mono">Ticket: {w.ticket_code}</span>
                                                    <span className="text-amber-300 ml-2 font-mono font-bold">Claim: {w.claim_code}</span>
                                                </div>
                                                <div className="flex items-center gap-2">
                                                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                                                        w.status === 'claimed'
                                                            ? 'bg-emerald-900 text-emerald-300'
                                                            : w.status === 'expired'
                                                                ? 'bg-rose-900 text-rose-200'
                                                                : 'bg-slate-800 text-slate-300'
                                                    }`}>
                                                        {w.status}
                                                    </span>
                                                    {w.status === 'expired' && (
                                                        <button
                                                            type="button"
                                                            disabled={busyId === w.id}
                                                            onClick={() => runAction(
                                                                { action: 'redraw', winnerId: w.id },
                                                                'Replacement winner drawn and notified!',
                                                                'Draw a new verified winner for this expired prize?'
                                                            )}
                                                            className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-semibold flex items-center gap-1"
                                                        >
                                                            <RefreshCw className="w-3 h-3" /> Redraw
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}
