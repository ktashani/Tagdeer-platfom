'use client';

import { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
    Trophy,
    ShieldCheck,
    Clock,
    Users,
    Ticket,
    Sparkles,
    CheckCircle2,
    MonitorPlay,
    ArrowLeft,
    ArrowRight,
    Copy,
    Check,
} from 'lucide-react';
import { useTagdeer } from '@/context/TagdeerContext';
import {
    describeChanceRules,
    describeEntryMode,
    describeMinTier,
    formatCountdown,
    mapDrawRpcError,
    resolveDrawImageUrl,
} from '@/lib/verifiedDraws';

/**
 * Public Verified Draw Detail, Live Counter/Stream Presentation (?live=1),
 * and Provable-Fairness Proof Page (/draws/[id]).
 */
export default function DrawDetailPage() {
    const params = useParams();
    const searchParams = useSearchParams();
    const drawId = params?.id;
    const isLiveDisplay = searchParams?.get('live') === '1';

    const { supabase, user, lang, isRTL, setShowLoginModal, showToast } = useTagdeer();
    const ar = lang === 'ar' || isRTL;

    const [draw, setDraw] = useState(null);
    const [loading, setLoading] = useState(true);
    const [joining, setJoining] = useState(false);
    const [nowMs, setNowMs] = useState(() => Date.now());
    const [copiedCode, setCopiedCode] = useState(false);
    const [revealStep, setRevealStep] = useState(isLiveDisplay ? 0 : 999);

    const loadDraw = async () => {
        if (!supabase || !drawId) return;
        const { data, error } = await supabase.rpc('get_draw_details', { p_draw_id: drawId });
        if (!error && data) setDraw(data);
        setLoading(false);
    };

    useEffect(() => {
        loadDraw();
    }, [supabase, drawId, user?.id]);

    // Auto-refresh live participant/winner count every 15s while active or in live display mode
    useEffect(() => {
        if (!supabase || !drawId) return;
        const tick = setInterval(() => {
            setNowMs(Date.now());
            if (isLiveDisplay || draw?.status === 'active') {
                loadDraw();
            }
        }, 15000);
        return () => clearInterval(tick);
    }, [supabase, drawId, isLiveDisplay, draw?.status]);

    // Dramatic step-by-step winner reveal when opened in ?live=1 after draw completed
    useEffect(() => {
        if (!isLiveDisplay || draw?.status !== 'drawn') return;
        const count = (draw.winners || []).filter((w) => w.status !== 'redrawn').length;
        if (revealStep >= count) return;
        const t = setTimeout(() => setRevealStep((s) => s + 1), 1600);
        return () => clearTimeout(t);
    }, [isLiveDisplay, draw?.status, draw?.winners, revealStep]);

    const handleJoin = async () => {
        if (!user) {
            setShowLoginModal?.(true);
            return;
        }
        if (!supabase || !draw) return;
        setJoining(true);
        try {
            const { data, error } = await supabase.rpc('join_draw', { p_draw_id: draw.id });
            if (error) {
                showToast?.(mapDrawRpcError(error.message, ar ? 'ar' : 'en'), 'error');
                return;
            }
            showToast?.(
                ar
                    ? `تم تسجيلك في السحب! تذكرتك: ${data?.ticket_code || ''}`
                    : `Joined! Ticket: ${data?.ticket_code || ''}`
            );
            await loadDraw();
        } finally {
            setJoining(false);
        }
    };

    const copyText = async (text) => {
        try {
            await navigator.clipboard.writeText(text);
            setCopiedCode(true);
            setTimeout(() => setCopiedCode(false), 2000);
        } catch {
            // ignore
        }
    };

    const BackArrow = ar ? ArrowRight : ArrowLeft;

    if (loading) {
        return (
            <main className="max-w-3xl mx-auto px-4 py-12">
                <div className="h-64 rounded-3xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
            </main>
        );
    }

    if (!draw) {
        return (
            <main className="max-w-3xl mx-auto px-4 py-16 text-center" dir={ar ? 'rtl' : 'ltr'}>
                <p className="text-lg font-bold text-slate-800 dark:text-white">
                    {ar ? 'هذا السحب غير موجود أو تم إلغاؤه.' : 'This draw was not found or was cancelled.'}
                </p>
                <Link href="/draws" className="mt-4 inline-flex items-center gap-1 text-emerald-700 font-bold hover:underline">
                    <BackArrow className="w-4 h-4" aria-hidden="true" />
                    {ar ? 'العودة إلى السحوبات' : 'Back to draws'}
                </Link>
            </main>
        );
    }

    const title = ar ? draw.title_ar : (draw.title_en || draw.title_ar);
    const prize = ar ? draw.prize_title_ar : (draw.prize_title_en || draw.prize_title_ar);
    const isDrawn = draw.status === 'drawn';
    const isScanOnly = draw.entry_mode === 'walk_in_scan';
    const hasEntered = Number(draw.my_entries || 0) > 0;
    const activeWinners = (draw.winners || []).filter((w) => w.status !== 'redrawn');

    return (
        <main
            className={`${isLiveDisplay ? 'max-w-4xl py-8' : 'max-w-3xl py-8 pb-24'} mx-auto px-4 sm:px-6`}
            dir={ar ? 'rtl' : 'ltr'}
        >
            {!isLiveDisplay && (
                <div className="mb-4 flex items-center justify-between">
                    <Link href="/draws" className="text-sm font-bold text-slate-600 dark:text-slate-300 inline-flex items-center gap-1 hover:text-emerald-700">
                        <BackArrow className="w-4 h-4" aria-hidden="true" />
                        {ar ? 'كل السحوبات' : 'All draws'}
                    </Link>
                    <Link
                        href={`/draws/${draw.id}?live=1`}
                        className="text-xs font-bold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40"
                    >
                        <MonitorPlay className="w-3.5 h-3.5" aria-hidden="true" />
                        {ar ? 'وضع العرض المباشر للشاشة' : 'Counter / Live Display'}
                    </Link>
                </div>
            )}

            <section className="rounded-3xl overflow-hidden bg-gradient-to-br from-slate-900 via-emerald-950 to-slate-900 text-white shadow-xl border border-emerald-700/40">
                {resolveDrawImageUrl(draw.image_url) && (
                    <div className="relative h-56 sm:h-72 w-full overflow-hidden">
                        <img
                            src={resolveDrawImageUrl(draw.image_url)}
                            alt={prize || title}
                            className="w-full h-full object-cover"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/20 to-transparent" />
                    </div>
                )}
                <div className="p-6 sm:p-8">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold bg-emerald-500/20 border border-emerald-400/30 text-emerald-200 px-3 py-1 rounded-full">
                        <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
                        {draw.scope === 'platform'
                            ? (ar ? 'سحب تقدير العام الموثّق' : 'Tagdeer Official Draw')
                            : (draw.business_name || (ar ? 'سحب نشاط موثّق' : 'Verified Business Draw'))}
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs font-bold bg-white/10 px-3 py-1 rounded-full">
                        <Clock className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                        {isDrawn
                            ? (ar ? 'تم السحب التلقائي ✓' : 'Drawn automatically ✓')
                            : formatCountdown(draw.ends_at, ar ? 'ar' : 'en', nowMs)}
                    </span>
                </div>

                <h1 className={`${isLiveDisplay ? 'text-3xl sm:text-4xl' : 'text-2xl sm:text-3xl'} font-extrabold leading-tight`}>
                    {title}
                </h1>
                <p className="mt-2 text-lg sm:text-xl font-bold text-emerald-300 flex items-center gap-2">
                    <Sparkles className="w-5 h-5 shrink-0" aria-hidden="true" />
                    <span>{prize}</span>
                </p>
                {draw.prize_description && (
                    <p className="mt-2 text-sm text-slate-300 leading-relaxed">{draw.prize_description}</p>
                )}

                <div className="grid grid-cols-3 gap-3 mt-6">
                    <div className="rounded-2xl bg-white/10 p-3 text-center">
                        <Users className="w-5 h-5 text-emerald-300 mx-auto mb-1" aria-hidden="true" />
                        <div className="text-2xl font-black">{draw.participants || 0}</div>
                        <div className="text-xs text-slate-300">{ar ? 'مشارك موثّق' : 'Verified entries'}</div>
                    </div>
                    <div className="rounded-2xl bg-white/10 p-3 text-center">
                        <Ticket className="w-5 h-5 text-emerald-300 mx-auto mb-1" aria-hidden="true" />
                        <div className="text-2xl font-black">{draw.tickets || 0}</div>
                        <div className="text-xs text-slate-300">{ar ? 'إجمالي الفرص' : 'Total chances'}</div>
                    </div>
                    <div className="rounded-2xl bg-white/10 p-3 text-center">
                        <Trophy className="w-5 h-5 text-amber-300 mx-auto mb-1" aria-hidden="true" />
                        <div className="text-2xl font-black">{draw.winner_count || 1}</div>
                        <div className="text-xs text-slate-300">{ar ? 'عدد الفائزين' : 'Winners'}</div>
                    </div>
                </div>

                {!isDrawn && !isScanOnly && !isLiveDisplay && (
                    <div className="mt-6">
                        {hasEntered ? (
                            <div className="rounded-2xl bg-emerald-500/20 border border-emerald-400/40 p-4 flex flex-wrap items-center justify-between gap-2">
                                <span className="font-bold text-emerald-200 inline-flex items-center gap-2">
                                    <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
                                    {ar ? 'أنت مسجّل في هذا السحب' : 'You are entered in this draw'}
                                </span>
                                <span dir="ltr" className="font-mono font-bold text-sm bg-slate-900/80 px-3 py-1 rounded-lg">
                                    {draw.my_ticket_code} · {draw.my_weight || 1}×
                                </span>
                            </div>
                        ) : (
                            <button
                                type="button"
                                onClick={handleJoin}
                                disabled={joining}
                                className="w-full h-12 rounded-2xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-extrabold text-base transition-colors"
                            >
                                {joining
                                    ? (ar ? 'جاري التسجيل...' : 'Joining...')
                                    : user
                                        ? (ar ? 'اشترك مجاناً في السحب الآن' : 'Join Draw Free Now')
                                        : (ar ? 'سجّل الدخول للاشتراك مجاناً' : 'Sign in to Join Free')}
                            </button>
                        )}
                    </div>
                )}

                {draw.my_win && (
                    <div className="mt-6 rounded-2xl bg-emerald-500/25 border-2 border-emerald-400 p-4">
                        <p className="text-lg font-extrabold text-emerald-200">
                            {ar ? `مبروك! فزت بالمركز #${draw.my_win.rank} 🎉` : `Congratulations! You won Rank #${draw.my_win.rank} 🎉`}
                        </p>
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                            <span className="text-xs text-emerald-100">{ar ? 'كود الاستلام الخاص بك:' : 'Your private claim code:'}</span>
                            <span dir="ltr" className="font-mono font-extrabold text-base bg-slate-950 px-3 py-1 rounded-lg border border-emerald-400">
                                {draw.my_win.claim_code}
                            </span>
                            <button
                                type="button"
                                onClick={() => copyText(draw.my_win.claim_code)}
                                className="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-bold inline-flex items-center gap-1"
                            >
                                {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                                {copiedCode ? (ar ? 'نُسخ' : 'Copied') : (ar ? 'نسخ' : 'Copy')}
                            </button>
                        </div>
                    </div>
                )}
                </div>
            </section>

            {/* Winners & Provable Fairness Section */}
            {isDrawn && (
                <section className="mt-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                        <h2 className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                            <Trophy className="w-5 h-5 text-amber-500" aria-hidden="true" />
                            {ar ? 'الفائزون في السحب الموثّق' : 'Verified Draw Winners'}
                        </h2>
                        {isLiveDisplay && (
                            <button
                                type="button"
                                onClick={() => setRevealStep(0)}
                                className="text-xs font-bold px-3 py-1.5 rounded-lg bg-emerald-600 text-white"
                            >
                                {ar ? 'إعادة عرض السحب' : 'Replay Reveal'}
                            </button>
                        )}
                    </div>

                    {activeWinners.length === 0 ? (
                        <p className="text-sm text-slate-500">
                            {ar ? 'لم يكن هناك مشاركون مؤهلون عند وقت السحب.' : 'No eligible participants were entered when the draw ran.'}
                        </p>
                    ) : (
                        <div className="space-y-3">
                            {activeWinners.map((w, idx) => {
                                const visible = !isLiveDisplay || idx < revealStep;
                                return (
                                    <div
                                        key={w.id || w.rank}
                                        className={`rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3 transition-all duration-500 ${
                                            visible
                                                ? 'opacity-100 translate-y-0 border-emerald-200 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/30'
                                                : 'opacity-20 translate-y-2 border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40'
                                        }`}
                                    >
                                        <div className="flex items-center gap-3">
                                            <span className="w-9 h-9 rounded-full bg-emerald-600 text-white font-black flex items-center justify-center">
                                                #{w.rank}
                                            </span>
                                            <div>
                                                <p className="font-extrabold text-slate-900 dark:text-white">
                                                    {visible ? w.masked_name : '••••••••'}
                                                </p>
                                                <p dir="ltr" className="text-xs font-mono text-slate-500">
                                                    {visible ? `${w.ticket_code}${w.member_code ? ` · ${w.member_code}` : ''}` : 'TG-DRW-••••••'}
                                                </p>
                                            </div>
                                        </div>
                                        <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300">
                                            {w.status === 'claimed'
                                                ? (ar ? 'تم الاستلام ✓' : 'Claimed ✓')
                                                : w.status === 'expired'
                                                    ? (ar ? 'انتهت مهلة الاستلام' : 'Claim expired')
                                                    : (ar ? 'بانتظار الاستلام' : 'Pending claim')}
                                        </span>
                                    </div>
                                );
                            })}
                        </div>
                    )}

                    {/* Cryptographic Fairness Proof */}
                    {draw.audit_hash && (
                        <div className="mt-5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 p-4 text-xs text-slate-600 dark:text-slate-300 space-y-1.5">
                            <p className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                                <ShieldCheck className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                                {ar ? 'شهادة نزاهة السحب (القاضي العادل)' : 'Provable Fairness Audit Certificate'}
                            </p>
                            <p>
                                {ar ? 'البصمة التشفيرية (Audit Hash):' : 'Audit Hash:'}{' '}
                                <code dir="ltr" className="font-mono break-all text-[11px]">{draw.audit_hash}</code>
                            </p>
                            {draw.draw_seed && (
                                <p>
                                    {ar ? 'بذرة العشوائية (Seed):' : 'Draw Seed:'}{' '}
                                    <code dir="ltr" className="font-mono break-all text-[11px]">{draw.draw_seed}</code>
                                </p>
                            )}
                        </div>
                    )}
                </section>
            )}

            {/* Clear Rules Card */}
            <section className="mt-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-2 text-sm text-slate-700 dark:text-slate-300">
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white mb-2">
                    {ar ? 'قواعد وشروط السحب' : 'Draw Rules'}
                </h2>
                <p>• {describeEntryMode(draw.entry_mode, ar ? 'ar' : 'en')}</p>
                <p>• {describeChanceRules(draw, ar ? 'ar' : 'en')}</p>
                <p>• {ar ? 'المستوى المطلوب:' : 'Minimum tier:'} {describeMinTier(draw.min_tier, ar ? 'ar' : 'en')}</p>
                <p>• {ar ? `مهلة استلام الجائزة: ${draw.claim_deadline_days} يوم من تاريخ السحب.` : `Prize claim deadline: ${draw.claim_deadline_days} days after draw.`}</p>
                <p className="text-xs text-slate-500 pt-1">
                    {ar
                        ? 'يُجرى السحب تلقائياً بواسطة نظام تقدير عند انتهاء الوقت مع استبعاد الحسابات الموقوفة تلقائياً، ويصل إشعار فوري للفائزين.'
                        : 'Winners are selected automatically by Tagdeer at deadline with suspended accounts excluded automatically, and winners receive instant notifications.'}
                </p>
                {draw.business_slug && (
                    <div className="pt-2">
                        <Link href={`/b/${draw.business_slug}`} className="text-emerald-700 dark:text-emerald-400 font-bold hover:underline">
                            {ar ? `زيارة صفحة ${draw.business_name}` : `Visit ${draw.business_name} page`}
                        </Link>
                    </div>
                )}
            </section>
        </main>
    );
}
