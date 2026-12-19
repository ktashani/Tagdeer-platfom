'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
    Trophy,
    Sparkles,
    Users,
    Ticket,
    Copy,
    Tv,
    XCircle,
    RefreshCw,
    CheckCircle2,
    Loader2,
    ShieldCheck,
    Lock,
    Scan,
    HeartHandshake,
    SlidersHorizontal,
} from 'lucide-react';
import { useTagdeer } from '@/context/TagdeerContext';
import { useActiveBusiness } from '@/context/providers/ActiveBusinessProvider';
import {
    DEFAULT_TIER_WEIGHTS,
    MIN_TIER_OPTIONS,
    describeEntryMode,
    describeChanceRules,
    formatCountdown,
    mapDrawRpcError,
    resolveDrawImageUrl,
} from '@/lib/verifiedDraws';
import DrawImageField from '@/components/draws/DrawImageField';

function defaultEndDateTime(days = 7) {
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

/**
 * Merchant Verified Draws Portal (Owner Decision D-25).
 * Pro: 1 active draw · Business/Enterprise: 3 active draws · Free: upgrade prompt.
 * Merchants choose entry mode (follow_opt_in or walk_in_scan — never voting on their own business),
 * configure chances (equal or custom Gader tier multipliers), share live counter displays,
 * and verify winner claim codes at the till.
 */
export default function MerchantDrawsPage() {
    const pathname = usePathname();
    const basePath = pathname?.startsWith('/merchant') ? '/merchant' : '';
    const { supabase, user, showToast } = useTagdeer();
    const { activeBusiness } = useActiveBusiness();

    const [loading, setLoading] = useState(true);
    const [planLimit, setPlanLimit] = useState(0);
    const [activeCount, setActiveCount] = useState(0);
    const [draws, setDraws] = useState([]);
    const [creating, setCreating] = useState(false);
    const [busyId, setBusyId] = useState(null);
    const [claimCode, setClaimCode] = useState('');
    const [verifyingClaim, setVerifyingClaim] = useState(false);

    const [form, setForm] = useState({
        titleAr: '',
        titleEn: '',
        prizeTitleAr: '',
        prizeTitleEn: '',
        prizeDescription: '',
        imageUrl: '',
        entryMode: 'follow_opt_in',
        chanceMode: 'equal',
        tierWeights: { ...DEFAULT_TIER_WEIGHTS },
        minTier: 'ALL',
        winnerCount: 1,
        maxEntriesPerPerson: 10,
        claimDeadlineDays: 7,
        endsAt: defaultEndDateTime(7),
    });

    const toast = useCallback((msg, kind) => {
        if (showToast) showToast(msg, kind);
    }, [showToast]);

    const loadDraws = useCallback(async () => {
        if (!supabase || !activeBusiness?.id) {
            setLoading(false);
            return;
        }
        setLoading(true);
        try {
            const { data, error } = await supabase.rpc('merchant_list_draws', {
                p_business_id: activeBusiness.id,
            });
            if (error) {
                toast(mapDrawRpcError(error.message, 'en'), 'error');
                return;
            }
            setPlanLimit(Number(data?.plan_limit ?? 0));
            setActiveCount(Number(data?.active_count ?? 0));
            setDraws(Array.isArray(data?.draws) ? data.draws : []);
        } finally {
            setLoading(false);
        }
    }, [supabase, activeBusiness?.id, toast]);

    useEffect(() => {
        loadDraws();
    }, [loadDraws]);

    const field = (key, val) => setForm((f) => ({ ...f, [key]: val }));
    const weightField = (tier, val) => {
        const clamped = Math.max(1, Math.min(10, parseInt(val, 10) || 1));
        setForm((f) => ({ ...f, tierWeights: { ...f.tierWeights, [tier]: clamped } }));
    };

    const handleCreate = async (e) => {
        e.preventDefault();
        if (!supabase || !activeBusiness?.id) return;
        const parsedEnd = new Date(form.endsAt);
        if (Number.isNaN(parsedEnd.getTime())) {
            toast('Please select a valid end date and time.', 'error');
            return;
        }
        setCreating(true);
        try {
            const { error } = await supabase.rpc('create_business_draw', {
                p_business_id: activeBusiness.id,
                p_title_ar: form.titleAr.trim(),
                p_prize_title_ar: form.prizeTitleAr.trim(),
                p_ends_at: parsedEnd.toISOString(),
                p_entry_mode: form.entryMode,
                p_chance_mode: form.chanceMode,
                p_tier_weights: form.chanceMode === 'tier_weighted' ? form.tierWeights : null,
                p_min_tier: form.minTier,
                p_winner_count: Number(form.winnerCount) || 1,
                p_max_entries_per_person: form.entryMode === 'walk_in_scan' ? (Number(form.maxEntriesPerPerson) || 10) : 1,
                p_claim_deadline_days: Number(form.claimDeadlineDays) || 7,
                p_title_en: form.titleEn.trim() || null,
                p_prize_title_en: form.prizeTitleEn.trim() || null,
                p_prize_description: form.prizeDescription.trim() || null,
                p_image_url: form.imageUrl.trim() || null,
            });
            if (error) {
                toast(mapDrawRpcError(error.message, 'en'), 'error');
                return;
            }
            toast('Verified draw launched! Followers have been notified and the system will run the draw automatically at end time.');
            setForm((f) => ({
                ...f,
                titleAr: '',
                titleEn: '',
                prizeTitleAr: '',
                prizeTitleEn: '',
                prizeDescription: '',
                imageUrl: '',
                endsAt: defaultEndDateTime(7),
            }));
            await loadDraws();
        } finally {
            setCreating(false);
        }
    };

    const handleCancel = async (draw) => {
        if (!supabase) return;
        if (!window.confirm(`Cancel "${draw.title_ar}"?`)) return;
        setBusyId(draw.id);
        try {
            const { error } = await supabase.rpc('cancel_business_draw', { p_draw_id: draw.id });
            if (error) {
                toast(mapDrawRpcError(error.message, 'en'), 'error');
                return;
            }
            toast('Draw cancelled.');
            await loadDraws();
        } finally {
            setBusyId(null);
        }
    };

    const handleVerifyClaim = async (e) => {
        e.preventDefault();
        if (!supabase || !activeBusiness?.id || !claimCode.trim()) return;
        setVerifyingClaim(true);
        try {
            const { data, error } = await supabase.rpc('verify_draw_winner_claim', {
                p_claim_code: claimCode.trim(),
                p_business_id: activeBusiness.id,
            });
            if (error) {
                toast(mapDrawRpcError(error.message, 'en'), 'error');
                return;
            }
            if (!data?.success) {
                const errMap = {
                    claim_code_not_found: 'Claim code not found.',
                    wrong_business: 'This claim code belongs to a different business.',
                    already_claimed: 'This prize was already claimed.',
                    claim_expired: 'This claim window has expired. You can redraw a new winner below.',
                    unauthorized: 'You are not authorized to verify this claim.',
                };
                toast(errMap[data?.error] || 'Could not verify claim code.', 'error');
                return;
            }
            toast(`Verified! Hand over "${data.prize_title_ar}" to ${data.masked_name} (${data.member_code || ''}).`);
            setClaimCode('');
            await loadDraws();
        } finally {
            setVerifyingClaim(false);
        }
    };

    const handleRedraw = async (winnerId) => {
        if (!supabase) return;
        if (!window.confirm('Draw a new verified winner for this expired unclaimed prize?')) return;
        setBusyId(winnerId);
        try {
            const { data, error } = await supabase.rpc('redraw_expired_winner', { p_winner_id: winnerId });
            if (error) {
                toast(mapDrawRpcError(error.message, 'en'), 'error');
                return;
            }
            if (!data?.success) {
                toast('No remaining eligible participants available for redraw.', 'error');
                return;
            }
            toast(`New winner drawn and notified: ${data.new_masked_name}`);
            await loadDraws();
        } finally {
            setBusyId(null);
        }
    };

    const copyPublicLink = async (drawId) => {
        const origin = typeof window !== 'undefined'
            ? window.location.origin.replace(/^https?:\/\/(merchant|business)\./, 'https://')
            : 'https://tagdeer.app';
        try {
            await navigator.clipboard.writeText(`${origin}/draws/${drawId}`);
            toast('Public draw link copied!');
        } catch {
            toast('Could not copy link', 'error');
        }
    };

    if (!user) {
        return (
            <div className="p-8 max-w-4xl mx-auto text-slate-300 text-center">
                Please sign in to manage Verified Draws.
            </div>
        );
    }

    if (!activeBusiness) {
        return (
            <div className="p-8 max-w-4xl mx-auto text-slate-300 text-center">
                Claim or select an approved business first to run Verified Draws.
            </div>
        );
    }

    const canCreateMore = planLimit > 0 && activeCount < planLimit;

    return (
        <div className="p-4 md:p-8 max-w-5xl mx-auto text-slate-100 space-y-6 pb-24">
            {/* Header */}
            <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                    <div className="flex items-center gap-2.5 mb-1">
                        <Trophy className="w-6 h-6 text-emerald-400" />
                        <h1 className="text-2xl font-extrabold text-white">Verified Draws (Çekiliş)</h1>
                    </div>
                    <p className="text-sm text-slate-400 max-w-2xl">
                        Run provably fair giveaways on your storefront &amp; counter display. Tagdeer verifies every participant,
                        automatically draws winners when the timer ends, notifies them instantly, and publishes a SHA-256 fairness proof.
                    </p>
                </div>
                <div className="rounded-xl bg-[#1A1C23] border border-[#2C2E3E] px-4 py-2.5 text-right">
                    <div className="text-xs text-slate-400">Active draw slots</div>
                    <div className="text-lg font-black text-emerald-400" data-testid="merchant-draw-quota">
                        {activeCount} / {planLimit}
                    </div>
                </div>
            </div>

            {/* Plan Gate (Free tier) */}
            {!loading && planLimit === 0 && (
                <section
                    data-testid="draws-plan-gate"
                    className="rounded-2xl bg-gradient-to-br from-indigo-950/80 to-slate-900 border border-indigo-500/40 p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
                >
                    <div className="flex items-start gap-3">
                        <div className="w-10 h-10 rounded-xl bg-indigo-500/20 text-indigo-300 flex items-center justify-center shrink-0">
                            <Lock className="w-5 h-5" />
                        </div>
                        <div>
                            <h2 className="font-bold text-white">Upgrade to Pro or Business to launch Verified Draws</h2>
                            <p className="text-sm text-slate-300 mt-1">
                                Pro includes 1 active draw at a time, and Business includes up to 3 concurrent draws with full counter live display &amp; custom Gader tier weighting.
                            </p>
                        </div>
                    </div>
                    <Link
                        href={`${basePath}/billing`}
                        className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm whitespace-nowrap"
                    >
                        View Plans
                    </Link>
                </section>
            )}

            {/* Create Form */}
            {!loading && planLimit > 0 && (
                <form
                    onSubmit={handleCreate}
                    data-testid="merchant-draw-form"
                    className="rounded-2xl bg-[#1A1C23] border border-[#2C2E3E] p-5 space-y-4"
                >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <h2 className="font-bold text-white flex items-center gap-2">
                            <Sparkles className="w-4 h-4 text-emerald-400" />
                            Create a Verified Draw for {activeBusiness.name}
                        </h2>
                        <span className="text-xs text-emerald-300/90 bg-emerald-950/60 border border-emerald-800/60 px-2.5 py-1 rounded-full">
                            100% Free Giveaway · Zero Gader Spent · Fair Judge Verified
                        </span>
                    </div>

                    {!canCreateMore && (
                        <div className="rounded-xl bg-amber-950/50 border border-amber-700/50 p-3 text-xs text-amber-200">
                            You are using all {planLimit} active draw slot{planLimit === 1 ? '' : 's'} on your current plan. Wait for an active draw to finish, cancel it, or upgrade in{' '}
                            <Link href={`${basePath}/billing`} className="underline font-bold">Billing</Link>.
                        </div>
                    )}

                    <div className="grid md:grid-cols-2 gap-3">
                        <label className="text-xs text-slate-400">
                            Draw Title (Arabic) *
                            <input
                                dir="rtl"
                                required
                                maxLength={140}
                                value={form.titleAr}
                                onChange={(e) => field('titleAr', e.target.value)}
                                placeholder="سحب نهاية الأسبوع لمتابعينا"
                                className="w-full mt-1 px-3 py-2.5 rounded-xl bg-[#111318] border border-slate-700 text-sm text-white"
                            />
                        </label>
                        <label className="text-xs text-slate-400">
                            Draw Title (English, optional)
                            <input
                                maxLength={140}
                                value={form.titleEn}
                                onChange={(e) => field('titleEn', e.target.value)}
                                placeholder="Weekend Follower Giveaway"
                                className="w-full mt-1 px-3 py-2.5 rounded-xl bg-[#111318] border border-slate-700 text-sm text-white"
                            />
                        </label>
                        <label className="text-xs text-slate-400">
                            Prize (Arabic — product, service, or voucher) *
                            <input
                                dir="rtl"
                                required
                                maxLength={160}
                                value={form.prizeTitleAr}
                                onChange={(e) => field('prizeTitleAr', e.target.value)}
                                placeholder="عشاء فاخر لشخصين أو قسيمة تسوّق بقيمة 200 د.ل"
                                className="w-full mt-1 px-3 py-2.5 rounded-xl bg-[#111318] border border-slate-700 text-sm text-white"
                            />
                        </label>
                        <label className="text-xs text-slate-400">
                            Prize (English, optional)
                            <input
                                maxLength={160}
                                value={form.prizeTitleEn}
                                onChange={(e) => field('prizeTitleEn', e.target.value)}
                                placeholder="Dinner for two or 200 LYD store voucher"
                                className="w-full mt-1 px-3 py-2.5 rounded-xl bg-[#111318] border border-slate-700 text-sm text-white"
                            />
                        </label>
                    </div>

                    <label className="block text-xs text-slate-400">
                        Prize Pickup Details / Terms (optional)
                        <textarea
                            rows={2}
                            maxLength={600}
                            value={form.prizeDescription}
                            onChange={(e) => field('prizeDescription', e.target.value)}
                            placeholder="Show your winner claim code at our branch within the claim window..."
                            className="w-full mt-1 px-3 py-2 rounded-xl bg-[#111318] border border-slate-700 text-sm text-white"
                        />
                    </label>

                    <DrawImageField
                        value={form.imageUrl}
                        onChange={(val) => field('imageUrl', val)}
                        theme="dark"
                    />

                    {/* Entry Mode Selector */}
                    <div>
                        <div className="text-xs font-semibold text-slate-300 mb-2">How Customers Enter</div>
                        <div className="grid sm:grid-cols-2 gap-3">
                            <button
                                type="button"
                                onClick={() => field('entryMode', 'follow_opt_in')}
                                className={`text-left p-3.5 rounded-xl border transition-all ${
                                    form.entryMode === 'follow_opt_in'
                                        ? 'bg-emerald-950/50 border-emerald-500 text-white'
                                        : 'bg-[#111318] border-slate-800 text-slate-400 hover:border-slate-700'
                                }`}
                            >
                                <div className="font-bold text-sm flex items-center gap-2 text-white">
                                    <HeartHandshake className="w-4 h-4 text-emerald-400" />
                                    Online Follow &amp; Enter (Storefront)
                                </div>
                                <p className="text-xs mt-1 text-slate-400">
                                    Verified members tap once on your Tagdeer page to follow your business and enter for free. Great for growing followers fast.
                                </p>
                            </button>
                            <button
                                type="button"
                                onClick={() => field('entryMode', 'walk_in_scan')}
                                className={`text-left p-3.5 rounded-xl border transition-all ${
                                    form.entryMode === 'walk_in_scan'
                                        ? 'bg-emerald-950/50 border-emerald-500 text-white'
                                        : 'bg-[#111318] border-slate-800 text-slate-400 hover:border-slate-700'
                                }`}
                            >
                                <div className="font-bold text-sm flex items-center gap-2 text-white">
                                    <Scan className="w-4 h-4 text-amber-400" />
                                    Counter Visit (Gader Pass Scan)
                                </div>
                                <p className="text-xs mt-1 text-slate-400">
                                    Cashier scans the customer&apos;s Gader Pass at checkout to grant 1 ticket per Libya visit day. Great for driving foot traffic.
                                </p>
                            </button>
                        </div>
                    </div>

                    {/* Merchant-Configurable Chances */}
                    <div className="rounded-xl bg-[#111318] border border-slate-800 p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-bold text-white flex items-center gap-2">
                                <SlidersHorizontal className="w-4 h-4 text-indigo-400" />
                                Configure Winning Chances
                            </span>
                            <div className="flex gap-2">
                                <button
                                    type="button"
                                    onClick={() => field('chanceMode', 'equal')}
                                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                                        form.chanceMode === 'equal' ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-400'
                                    }`}
                                >
                                    Equal (1× all)
                                </button>
                                <button
                                    type="button"
                                    onClick={() => field('chanceMode', 'tier_weighted')}
                                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                                        form.chanceMode === 'tier_weighted' ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-400'
                                    }`}
                                >
                                    Tier-Weighted (Bronze → VIP)
                                </button>
                            </div>
                        </div>

                        {form.chanceMode === 'tier_weighted' && (
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                                {['Bronze', 'Silver', 'Gold', 'VIP'].map((tier) => (
                                    <label key={tier} className="text-xs text-slate-400">
                                        {tier} Chances (1–10×)
                                        <input
                                            type="number"
                                            min={1}
                                            max={10}
                                            value={form.tierWeights[tier]}
                                            onChange={(e) => weightField(tier, e.target.value)}
                                            className="w-full mt-1 px-3 py-2 rounded-lg bg-[#1A1C23] border border-slate-700 text-sm text-white"
                                        />
                                    </label>
                                ))}
                            </div>
                        )}

                        <div className="grid sm:grid-cols-4 gap-3 pt-1">
                            <label className="text-xs text-slate-400">
                                Minimum Tier
                                <select
                                    value={form.minTier}
                                    onChange={(e) => field('minTier', e.target.value)}
                                    className="w-full mt-1 px-3 py-2 rounded-lg bg-[#1A1C23] border border-slate-700 text-sm text-white"
                                >
                                    {MIN_TIER_OPTIONS.map((opt) => (
                                        <option key={opt.id} value={opt.id}>{opt.en}</option>
                                    ))}
                                </select>
                            </label>
                            <label className="text-xs text-slate-400">
                                Winners (1–10)
                                <input
                                    type="number"
                                    min={1}
                                    max={10}
                                    value={form.winnerCount}
                                    onChange={(e) => field('winnerCount', Math.max(1, Math.min(10, parseInt(e.target.value, 10) || 1)))}
                                    className="w-full mt-1 px-3 py-2 rounded-lg bg-[#1A1C23] border border-slate-700 text-sm text-white"
                                />
                            </label>
                            <label className="text-xs text-slate-400">
                                Claim Window (days)
                                <input
                                    type="number"
                                    min={3}
                                    max={60}
                                    value={form.claimDeadlineDays}
                                    onChange={(e) => field('claimDeadlineDays', Math.max(3, Math.min(60, parseInt(e.target.value, 10) || 7)))}
                                    className="w-full mt-1 px-3 py-2 rounded-lg bg-[#1A1C23] border border-slate-700 text-sm text-white"
                                />
                            </label>
                            {form.entryMode === 'walk_in_scan' && (
                                <label className="text-xs text-slate-400">
                                    Max Visits / Person
                                    <input
                                        type="number"
                                        min={1}
                                        max={30}
                                        value={form.maxEntriesPerPerson}
                                        onChange={(e) => field('maxEntriesPerPerson', Math.max(1, Math.min(30, parseInt(e.target.value, 10) || 1)))}
                                        className="w-full mt-1 px-3 py-2 rounded-lg bg-[#1A1C23] border border-slate-700 text-sm text-white"
                                    />
                                </label>
                            )}
                        </div>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                        <label className="text-xs text-slate-400 sm:w-72">
                            Auto-Draw End Time (1h to 60 days from now) *
                            <input
                                type="datetime-local"
                                required
                                value={form.endsAt}
                                onChange={(e) => field('endsAt', e.target.value)}
                                className="w-full mt-1 px-3 py-2.5 rounded-xl bg-[#111318] border border-slate-700 text-sm text-white"
                            />
                        </label>
                        <button
                            type="submit"
                            disabled={!canCreateMore || creating || !form.titleAr.trim() || !form.prizeTitleAr.trim()}
                            className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-bold text-sm flex items-center justify-center gap-2 h-[42px]"
                        >
                            {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trophy className="w-4 h-4" />}
                            Launch Verified Draw
                        </button>
                    </div>
                </form>
            )}

            {/* Winner Claim Verification Box */}
            <form
                onSubmit={handleVerifyClaim}
                className="rounded-2xl bg-[#1A1C23] border border-[#2C2E3E] p-4 flex flex-col sm:flex-row gap-3 items-stretch sm:items-end"
            >
                <label className="flex-1 text-xs text-slate-400">
                    Handing Over a Prize? Verify Winner Claim Code
                    <input
                        dir="ltr"
                        value={claimCode}
                        onChange={(e) => setClaimCode(e.target.value.toUpperCase())}
                        placeholder="WIN-XXXXXX"
                        className="w-full mt-1 px-3 py-2.5 rounded-xl bg-[#111318] border border-slate-700 text-sm font-mono text-white uppercase"
                    />
                </label>
                <button
                    type="submit"
                    disabled={verifyingClaim || !claimCode.trim()}
                    className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white font-bold text-sm flex items-center justify-center gap-2 h-[42px]"
                >
                    {verifyingClaim ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                    Verify &amp; Hand Over
                </button>
            </form>

            {/* Draw History & Live Management */}
            <section className="space-y-4">
                <h2 className="text-lg font-bold text-white">Your Draws ({draws.length})</h2>
                {loading ? (
                    <div className="text-sm text-slate-500">Loading draws…</div>
                ) : draws.length === 0 ? (
                    <div className="rounded-2xl bg-[#1A1C23] border border-[#2C2E3E] p-8 text-center text-sm text-slate-400">
                        No draws yet for {activeBusiness.name}. Launch your first Verified Draw above to build followers and counter visits.
                    </div>
                ) : (
                    draws.map((d) => (
                        <div key={d.id} className="rounded-2xl bg-[#1A1C23] border border-[#2C2E3E] p-5 space-y-3">
                            <div className="flex flex-wrap items-start justify-between gap-3">
                                <div>
                                    <div className="flex flex-wrap items-center gap-2 mb-1">
                                        <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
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
                                    <h3 className="font-bold text-white text-base" dir="rtl">{d.title_ar}</h3>
                                    <p className="text-sm font-semibold text-emerald-400" dir="rtl">{d.prize_title_ar}</p>
                                    {resolveDrawImageUrl(d.image_url) && (
                                        <img
                                            src={resolveDrawImageUrl(d.image_url)}
                                            alt={d.prize_title_ar}
                                            className="mt-2 h-24 w-44 object-cover rounded-xl border border-slate-700"
                                        />
                                    )}
                                </div>

                                <div className="flex flex-wrap gap-2">
                                    <Link
                                        href={`${basePath}/draws/${d.id}/live`}
                                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5"
                                    >
                                        <Tv className="w-3.5 h-3.5" /> Counter / Live Display
                                    </Link>
                                    <button
                                        type="button"
                                        onClick={() => copyPublicLink(d.id)}
                                        className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5"
                                    >
                                        <Copy className="w-3.5 h-3.5" /> Copy Share Link
                                    </button>
                                    {d.status === 'active' && (
                                        <button
                                            type="button"
                                            disabled={busyId === d.id}
                                            onClick={() => handleCancel(d)}
                                            className="px-3 py-1.5 rounded-lg bg-rose-950 hover:bg-rose-900 text-rose-200 text-xs font-semibold flex items-center gap-1.5"
                                        >
                                            <XCircle className="w-3.5 h-3.5" /> Cancel
                                        </button>
                                    )}
                                </div>
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                                <div className="rounded-xl bg-[#111318] border border-slate-800 p-2.5">
                                    <span className="text-slate-400 flex items-center gap-1"><Users className="w-3.5 h-3.5" /> Participants</span>
                                    <strong className="text-base text-white">{d.participants ?? 0}</strong>
                                </div>
                                <div className="rounded-xl bg-[#111318] border border-slate-800 p-2.5">
                                    <span className="text-slate-400 flex items-center gap-1"><Ticket className="w-3.5 h-3.5" /> Total Chances</span>
                                    <strong className="text-base text-white">{d.tickets ?? 0}</strong>
                                </div>
                                <div className="rounded-xl bg-[#111318] border border-slate-800 p-2.5">
                                    <span className="text-slate-400">Winners</span>
                                    <strong className="text-base text-white">{d.winner_count}</strong>
                                </div>
                                <div className="rounded-xl bg-[#111318] border border-slate-800 p-2.5">
                                    <span className="text-slate-400">Auto-draw at</span>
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
                                <div className="rounded-xl bg-[#111318] border border-slate-800 p-3 space-y-2">
                                    <div className="text-xs font-bold text-amber-300">Winners</div>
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
                                                        onClick={() => handleRedraw(w.id)}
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
                    ))
                )}
            </section>
        </div>
    );
}
