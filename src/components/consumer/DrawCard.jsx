'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import {
    Trophy,
    Clock,
    Users,
    Gift,
    ShieldCheck,
    CheckCircle2,
    Sparkles,
    QrCode,
    ArrowLeft,
    ArrowRight,
    Share2,
    Zap,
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
 * Reusable poster-style card for a Verified Draw (platform or business scope).
 * Displays an optional prize photo (`image_url`) or a rich emerald/amber themed
 * giveaway banner, live countdown, participant/winner/chance pills, 1-tap join,
 * quick share, and winner claim/proof state.
 */
export default function DrawCard({ draw, onJoined, compact = false }) {
    const { supabase, user, lang, isRTL, setShowLoginModal, showToast } = useTagdeer();
    const ar = lang === 'ar' || isRTL;
    const [joining, setJoining] = useState(false);
    const [localDraw, setLocalDraw] = useState(draw);
    const [nowMs, setNowMs] = useState(() => Date.now());
    const [imgFailed, setImgFailed] = useState(false);

    useEffect(() => {
        setLocalDraw(draw);
        setImgFailed(false);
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
    const isWeighted = localDraw.chance_mode === 'tier_weighted';
    const hasEntered = Number(localDraw.my_entries || 0) > 0;
    const title = ar ? localDraw.title_ar : (localDraw.title_en || localDraw.title_ar);
    const prize = ar ? localDraw.prize_title_ar : (localDraw.prize_title_en || localDraw.prize_title_ar);
    const bannerUrl = imgFailed ? null : resolveDrawImageUrl(localDraw.image_url);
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

    const handleShare = async () => {
        const origin = typeof window !== 'undefined' ? window.location.origin : 'https://tagdeer.app';
        const url = `${origin}/draws/${localDraw.id}`;
        try {
            if (typeof navigator !== 'undefined' && navigator.share) {
                await navigator.share({ title, text: prize, url });
                return;
            }
            if (typeof navigator !== 'undefined' && navigator.clipboard) {
                await navigator.clipboard.writeText(url);
                showToast?.(ar ? 'تم نسخ رابط السحب للمشاركة!' : 'Draw link copied!');
            }
        } catch {
            // user cancelled share sheet
        }
    };

    return (
        <article
            data-testid={`draw-card-${localDraw.id}`}
            className={`group rounded-3xl overflow-hidden border transition-all duration-300 hover:-translate-y-0.5 hover:shadow-xl ${
                isPlatform
                    ? 'border-emerald-300/80 dark:border-emerald-700/80 bg-white dark:bg-slate-900 shadow-md shadow-emerald-900/5'
                    : 'border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-md shadow-slate-900/5'
            }`}
        >
            {/* Visual Prize Header: Optional uploaded photo OR bespoke emerald/amber poster */}
            <div className="relative h-40 sm:h-48 w-full overflow-hidden bg-gradient-to-br from-emerald-800 via-teal-800 to-slate-900">
                {bannerUrl ? (
                    <>
                        <img
                            src={bannerUrl}
                            alt={prize || title}
                            onError={() => setImgFailed(true)}
                            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/30 to-slate-950/35" />
                    </>
                ) : (
                    <>
                        <div
                            aria-hidden="true"
                            className="absolute inset-0 opacity-25"
                            style={{
                                backgroundImage:
                                    'radial-gradient(circle at 18% 25%, rgba(251,191,36,0.55) 0%, transparent 45%), radial-gradient(circle at 82% 75%, rgba(16,185,129,0.65) 0%, transparent 48%)',
                            }}
                        />
                        <div
                            aria-hidden="true"
                            className="absolute -right-8 -bottom-10 w-36 h-36 rounded-full border-[18px] border-white/10"
                        />
                        <div
                            aria-hidden="true"
                            className="absolute -left-6 top-6 w-24 h-24 rounded-full border-[10px] border-amber-300/15"
                        />
                        <div className="absolute inset-0 flex items-center justify-center">
                            <div className="relative flex items-center justify-center w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-white/10 backdrop-blur-md border border-white/20 shadow-lg rotate-3 group-hover:rotate-0 transition-transform duration-300">
                                <Gift className="w-9 h-9 sm:w-10 sm:h-10 text-amber-300 drop-shadow" aria-hidden="true" />
                                <Sparkles className="w-4 h-4 text-emerald-200 absolute -top-2 -right-2 animate-pulse" aria-hidden="true" />
                            </div>
                        </div>
                        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-transparent to-transparent" />
                    </>
                )}

                {/* Top Floating Badges */}
                <div className="absolute top-3 inset-x-3 flex flex-wrap items-center justify-between gap-2">
                    <span
                        className={`inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-extrabold px-3 py-1 rounded-full backdrop-blur-md shadow-sm ${
                            isPlatform
                                ? 'bg-amber-400 text-slate-950'
                                : 'bg-white/90 text-emerald-900'
                        }`}
                    >
                        <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
                        {isPlatform
                            ? (ar ? 'سحب تقدير العام الموثّق' : 'Tagdeer Official Draw')
                            : (localDraw.business_name || (ar ? 'سحب موثّق' : 'Verified Draw'))}
                    </span>

                    <span
                        className={`inline-flex items-center gap-1 text-[11px] sm:text-xs font-bold px-2.5 py-1 rounded-full backdrop-blur-md shadow-sm ${
                            isDrawn
                                ? 'bg-slate-950/85 text-emerald-300 border border-emerald-400/40'
                                : 'bg-slate-950/70 text-amber-300 border border-amber-300/35'
                        }`}
                    >
                        <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                        {isDrawn
                            ? (ar ? 'تم السحب التلقائي ✓' : 'Drawn ✓')
                            : formatCountdown(localDraw.ends_at, ar ? 'ar' : 'en', nowMs)}
                    </span>
                </div>

                {/* Bottom Overlay: Title & Prize headline */}
                <div className="absolute bottom-3 inset-x-4 text-white">
                    <h3 className="text-lg sm:text-xl font-black leading-snug drop-shadow line-clamp-1">
                        {title}
                    </h3>
                    <p className="mt-0.5 text-sm sm:text-base font-bold text-amber-300 flex items-center gap-1.5 drop-shadow line-clamp-1">
                        <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>{prize}</span>
                    </p>
                </div>
            </div>

            {/* Card Body */}
            <div className="p-4 sm:p-5 space-y-3.5">
                {!compact && localDraw.prize_description && (
                    <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-2">
                        {localDraw.prize_description}
                    </p>
                )}

                {/* Highlight Stats Strip */}
                <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-100 dark:border-slate-700/60 py-2 px-1">
                        <div className="text-base sm:text-lg font-black text-slate-900 dark:text-white leading-none">
                            {localDraw.participants || 0}
                        </div>
                        <div className="mt-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400 inline-flex items-center gap-1">
                            <Users className="w-3 h-3 text-emerald-600" aria-hidden="true" />
                            {ar ? 'مشارك' : 'Joined'}
                        </div>
                    </div>
                    <div className="rounded-2xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200/70 dark:border-amber-800/40 py-2 px-1">
                        <div className="text-base sm:text-lg font-black text-amber-800 dark:text-amber-300 leading-none">
                            {localDraw.winner_count || 1}
                        </div>
                        <div className="mt-1 text-[11px] font-semibold text-amber-700 dark:text-amber-400 inline-flex items-center gap-1">
                            <Trophy className="w-3 h-3" aria-hidden="true" />
                            {ar ? 'فائز' : 'Winners'}
                        </div>
                    </div>
                    <div className="rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200/70 dark:border-emerald-800/40 py-2 px-1">
                        <div className="text-sm sm:text-base font-black text-emerald-800 dark:text-emerald-300 leading-none">
                            {isWeighted ? (ar ? 'مضاعفة' : 'Tiered') : '1×'}
                        </div>
                        <div className="mt-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1">
                            <Zap className="w-3 h-3" aria-hidden="true" />
                            {ar ? 'الفرص' : 'Odds'}
                        </div>
                    </div>
                </div>

                {/* Compact Rules Box */}
                <div className="rounded-2xl bg-slate-50/90 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 px-3.5 py-2.5 text-xs text-slate-600 dark:text-slate-300 space-y-1">
                    <p className="font-medium">{describeEntryMode(localDraw.entry_mode, ar ? 'ar' : 'en')}</p>
                    <p className="text-emerald-700 dark:text-emerald-400 font-semibold">
                        {describeChanceRules(localDraw, ar ? 'ar' : 'en')}
                    </p>
                    {localDraw.min_tier && localDraw.min_tier !== 'ALL' && (
                        <p className="inline-flex items-center gap-1 font-bold text-indigo-700 dark:text-indigo-300 pt-0.5">
                            <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                            {describeMinTier(localDraw.min_tier, ar ? 'ar' : 'en')}
                        </p>
                    )}
                </div>

                {localDraw.my_win && (
                    <div className="rounded-2xl border-2 border-emerald-500 bg-gradient-to-r from-emerald-50 to-teal-50 dark:from-emerald-950/60 dark:to-teal-950/50 p-3.5 text-sm shadow-sm">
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

                {/* Actions Row */}
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    {!isDrawn && !isScanOnly && (
                        hasEntered ? (
                            <div className="flex-1 min-w-[180px] rounded-xl bg-emerald-100/90 dark:bg-emerald-900/40 border border-emerald-300/60 dark:border-emerald-700/60 text-emerald-900 dark:text-emerald-200 px-3.5 py-2.5 text-sm font-bold flex items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-1.5">
                                    <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                                    {ar ? 'أنت مشترك ✓' : 'Entered'}
                                </span>
                                {localDraw.my_ticket_code && (
                                    <span dir="ltr" className="font-mono text-xs bg-white/90 dark:bg-slate-900/80 px-2 py-0.5 rounded-md border border-emerald-200 dark:border-emerald-800">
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
                                className="flex-1 min-w-[180px] h-11 px-4 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 disabled:opacity-60 text-white text-sm font-extrabold shadow-md shadow-emerald-600/20 inline-flex items-center justify-center gap-2 transition-all active:scale-[0.99]"
                            >
                                <Sparkles className="w-4 h-4 text-amber-300" aria-hidden="true" />
                                {joining
                                    ? (ar ? 'جاري التسجيل...' : 'Joining...')
                                    : user
                                        ? (ar ? 'اشترك مجاناً في السحب' : 'Join Draw for Free')
                                        : (ar ? 'سجّل الدخول للاشتراك مجاناً' : 'Sign in to Join Free')}
                            </button>
                        )
                    )}

                    {!isDrawn && isScanOnly && (
                        <div className="flex-1 min-w-[180px] rounded-xl border border-dashed border-emerald-400 bg-emerald-50/80 dark:bg-emerald-950/30 px-3 py-2 text-xs font-semibold text-emerald-900 dark:text-emerald-200 flex items-center gap-2">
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

                    <button
                        type="button"
                        onClick={handleShare}
                        aria-label={ar ? 'مشاركة السحب' : 'Share draw'}
                        title={ar ? 'مشاركة السحب' : 'Share draw'}
                        className="h-11 w-11 shrink-0 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 inline-flex items-center justify-center transition-colors"
                    >
                        <Share2 className="w-4 h-4" aria-hidden="true" />
                    </button>

                    <Link
                        href={`/draws/${localDraw.id}`}
                        className="h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center gap-1 whitespace-nowrap"
                    >
                        {isDrawn
                            ? (ar ? 'النتيجة وإثبات النزاهة' : 'Winners & Proof')
                            : (ar ? 'التفاصيل والشروط' : 'Details & Rules')}
                        <DirArrow className="w-3.5 h-3.5" aria-hidden="true" />
                    </Link>
                </div>
            </div>
        </article>
    );
}
