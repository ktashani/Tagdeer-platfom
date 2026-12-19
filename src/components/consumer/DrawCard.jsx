'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { Trophy, Clock, Users, Ticket, ShieldCheck, CheckCircle2, Sparkles, QrCode, ArrowLeft, ArrowRight } from 'lucide-react';
import { useTagdeer } from '@/context/TagdeerContext';
import {
    describeChanceRules,
    describeEntryMode,
    describeMinTier,
    formatCountdown,
    mapDrawRpcError,
} from '@/lib/verifiedDraws';

/**
 * Reusable card for a Verified Draw (platform or business scope).
 * Shows prize, countdown, live participant/ticket counters, rules, 1-tap join,
 * and winner proof once drawn automatically by the system.
 */
export default function DrawCard({ draw, onJoined, compact = false }) {
    const { supabase, user, lang, isRTL, setShowLoginModal, showToast } = useTagdeer();
    const ar = lang === 'ar' || isRTL;
    const [joining, setJoining] = useState(false);
    const [localDraw, setLocalDraw] = useState(draw);
    const [nowMs, setNowMs] = useState(() => Date.now());

    useEffect(() => {
        setLocalDraw(draw);
    }, [draw]);

    useEffect(() => {
        if (localDraw?.status !== 'active') return;
        const timer = setInterval(() => setNowMs(Date.now()), 30000);
        return () => clearInterval(timer);
    }, [localDraw?.status]);

    if (!localDraw) return null;

    const isPlatform = localDraw.scope === 'platform';
    const isDrawn = localDraw.status === 'drawn';
    const isScanOnly = localDraw.entry_mode === 'walk_in_scan';
    const hasEntered = Number(localDraw.my_entries || 0) > 0;
    const title = ar ? localDraw.title_ar : (localDraw.title_en || localDraw.title_ar);
    const prize = ar ? localDraw.prize_title_ar : (localDraw.prize_title_en || localDraw.prize_title_ar);
    const DirArrow = ar ? ArrowLeft : ArrowRight;

    const handleJoin = async () => {
        if (!user) {
            setShowLoginModal?.(true);
            return;
        }
        if (!supabase) return;
        setJoining(true);
        try {
            const { data, error } = await supabase.rpc('join_draw', { p_draw_id: localDraw.id });
            if (error) {
                showToast?.(mapDrawRpcError(error.message, ar ? 'ar' : 'en'), 'error');
                return;
            }
            const updated = {
                ...localDraw,
                my_entries: Math.max(1, Number(localDraw.my_entries || 0) + (data?.already_entered ? 0 : 1)),
                my_weight: data?.weight || localDraw.my_weight || 1,
                my_ticket_code: data?.ticket_code || localDraw.my_ticket_code,
                participants: data?.participants ?? localDraw.participants,
                tickets: data?.tickets ?? localDraw.tickets,
            };
            setLocalDraw(updated);
            showToast?.(
                ar
                    ? `تم تسجيلك في السحب بنجاح! رقم تذكرتك: ${data?.ticket_code || ''}`
                    : `You're in the draw! Ticket: ${data?.ticket_code || ''}`
            );
            onJoined?.(updated);
        } catch (err) {
            showToast?.(mapDrawRpcError(err?.message, ar ? 'ar' : 'en'), 'error');
        } finally {
            setJoining(false);
        }
    };

    return (
        <article
            data-testid={`draw-card-${localDraw.id}`}
            className={`rounded-2xl border p-5 transition-shadow ${
                isPlatform
                    ? 'border-emerald-300 dark:border-emerald-800 bg-gradient-to-br from-emerald-50 via-white to-teal-50/70 dark:from-emerald-950/50 dark:via-slate-900 dark:to-teal-950/30 shadow-sm'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm'
            }`}
        >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <span
                    className={`inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full ${
                        isPlatform
                            ? 'bg-emerald-600 text-white'
                            : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                    }`}
                >
                    <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
                    {isPlatform
                        ? (ar ? 'سحب تقدير العام الموثّق' : 'Tagdeer Official Draw')
                        : (localDraw.business_name || (ar ? 'سحب موثّق' : 'Verified Draw'))}
                </span>

                <span
                    className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full ${
                        isDrawn
                            ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                            : 'bg-amber-100 text-amber-900 dark:bg-amber-900/30 dark:text-amber-300'
                    }`}
                >
                    <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                    {isDrawn
                        ? (ar ? 'تم السحب التلقائي ✓' : 'Drawn ✓')
                        : formatCountdown(localDraw.ends_at, ar ? 'ar' : 'en', nowMs)}
                </span>
            </div>

            <h3 className="text-lg font-extrabold text-slate-900 dark:text-white leading-snug">{title}</h3>
            <p className="mt-1 text-base font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{prize}</span>
            </p>

            {!compact && localDraw.prize_description && (
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    {localDraw.prize_description}
                </p>
            )}

            <div className="mt-3 flex flex-wrap gap-3 text-xs text-slate-600 dark:text-slate-400">
                <span className="inline-flex items-center gap-1">
                    <Users className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                    {ar ? `${localDraw.participants || 0} مشارك` : `${localDraw.participants || 0} participants`}
                </span>
                <span className="inline-flex items-center gap-1">
                    <Ticket className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                    {ar ? `${localDraw.winner_count || 1} فائز` : `${localDraw.winner_count || 1} winner(s)`}
                </span>
                {localDraw.min_tier && localDraw.min_tier !== 'ALL' && (
                    <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                        <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                        {describeMinTier(localDraw.min_tier, ar ? 'ar' : 'en')}
                    </span>
                )}
            </div>

            <div className="mt-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 px-3 py-2 text-xs text-slate-600 dark:text-slate-300 space-y-1">
                <p>{describeEntryMode(localDraw.entry_mode, ar ? 'ar' : 'en')}</p>
                <p className="text-emerald-700 dark:text-emerald-400 font-medium">
                    {describeChanceRules(localDraw, ar ? 'ar' : 'en')}
                </p>
            </div>

            {localDraw.my_win && (
                <div className="mt-3 rounded-xl border-2 border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 p-3 text-sm">
                    <p className="font-extrabold text-emerald-800 dark:text-emerald-300">
                        {ar ? `مبروك! أنت الفائز رقم #${localDraw.my_win.rank} 🎉` : `Congratulations! You won (#${localDraw.my_win.rank}) 🎉`}
                    </p>
                    <p className="mt-1 text-xs text-slate-700 dark:text-slate-300">
                        {ar ? 'كود الاستلام:' : 'Claim code:'}{' '}
                        <span dir="ltr" className="font-mono font-bold px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-emerald-300">
                            {localDraw.my_win.claim_code}
                        </span>
                    </p>
                </div>
            )}

            <div className="mt-4 flex flex-wrap items-center gap-2">
                {!isDrawn && !isScanOnly && (
                    hasEntered ? (
                        <div className="flex-1 min-w-[180px] rounded-xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-900 dark:text-emerald-200 px-3 py-2.5 text-sm font-bold flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5">
                                <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                                {ar ? 'أنت مشترك' : 'Entered'}
                            </span>
                            {localDraw.my_ticket_code && (
                                <span dir="ltr" className="font-mono text-xs bg-white/80 dark:bg-slate-900/70 px-2 py-0.5 rounded">
                                    {localDraw.my_ticket_code} ({localDraw.my_weight || 1}×)
                                </span>
                            )}
                        </div>
                    ) : (
                        <button
                            type="button"
                            onClick={handleJoin}
                            disabled={joining}
                            data-testid={`join-draw-${localDraw.id}`}
                            className="flex-1 min-w-[180px] h-11 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-bold transition-colors"
                        >
                            {joining
                                ? (ar ? 'جاري التسجيل...' : 'Joining...')
                                : user
                                    ? (ar ? 'اشترك مجاناً في السحب' : 'Join Draw for Free')
                                    : (ar ? 'سجّل الدخول للاشتراك مجاناً' : 'Sign in to Join Free')}
                        </button>
                    )
                )}

                {!isDrawn && isScanOnly && (
                    <div className="flex-1 min-w-[180px] rounded-xl border border-dashed border-emerald-400 bg-emerald-50/70 dark:bg-emerald-950/30 px-3 py-2 text-xs font-semibold text-emerald-900 dark:text-emerald-200 flex items-center gap-2">
                        <QrCode className="w-4 h-4 shrink-0 text-emerald-700" aria-hidden="true" />
                        <span>
                            {hasEntered
                                ? (ar
                                    ? `لديك ${localDraw.my_entries} تذكرة (${localDraw.my_weight || 1}×) — امسح بطاقة القَدْر عند زيارتك القادمة`
                                    : `${localDraw.my_entries} ticket(s) (${localDraw.my_weight || 1}×) — scan Gader Pass on your next visit`)
                                : (ar
                                    ? 'امسح بطاقة القَدْر عند الكاشير للحصول على تذكرة السحب'
                                    : 'Scan your Gader Pass at the counter to earn a draw ticket')}
                        </span>
                    </div>
                )}

                <Link
                    href={`/draws/${localDraw.id}`}
                    className="h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center gap-1"
                >
                    {isDrawn
                        ? (ar ? 'النتيجة وإثبات النزاهة' : 'Winners & Proof')
                        : (ar ? 'التفاصيل والشروط' : 'Details & Rules')}
                    <DirArrow className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
            </div>
        </article>
    );
}
