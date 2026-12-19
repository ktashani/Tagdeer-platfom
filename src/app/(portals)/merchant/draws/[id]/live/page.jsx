'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import { useParams, usePathname } from 'next/navigation';
import Link from 'next/link';
import { QRCodeSVG } from 'qrcode.react';
import confetti from 'canvas-confetti';
import {
    Trophy,
    Sparkles,
    Users,
    Ticket,
    Clock,
    ShieldCheck,
    ArrowLeft,
    Maximize2,
    RefreshCw,
} from 'lucide-react';
import { useTagdeer } from '@/context/TagdeerContext';
import { describeChanceRules, describeEntryMode, formatCountdown, resolveDrawImageUrl } from '@/lib/verifiedDraws';

/**
 * Full-screen Counter / TV / Social Livestream Display for Merchant Verified Draws.
 * Shows live countdown, scannable QR code straight to /draws/[id], real-time verified
 * participant counter, and animated step-by-step winner reveal with SHA-256 proof.
 */
export default function MerchantLiveDrawDisplay() {
    const params = useParams();
    const pathname = usePathname();
    const drawId = params?.id;
    const basePath = pathname?.startsWith('/merchant') ? '/merchant' : '';
    const { supabase } = useTagdeer();

    const [draw, setDraw] = useState(null);
    const [loading, setLoading] = useState(true);
    const [nowMs, setNowMs] = useState(() => Date.now());
    const [revealStep, setRevealStep] = useState(0);
    const confettiFiredRef = useRef(false);

    const loadDraw = useCallback(async () => {
        if (!supabase || !drawId) return;
        const { data, error } = await supabase.rpc('get_draw_details', { p_draw_id: drawId });
        if (!error && data) setDraw(data);
        setLoading(false);
    }, [supabase, drawId]);

    useEffect(() => {
        loadDraw();
    }, [loadDraw]);

    useEffect(() => {
        const timer = setInterval(() => {
            setNowMs(Date.now());
            loadDraw();
        }, 10000);
        return () => clearInterval(timer);
    }, [loadDraw]);

    const activeWinners = (draw?.winners || []).filter((w) => w.status !== 'redrawn');

    useEffect(() => {
        if (draw?.status !== 'drawn' || activeWinners.length === 0) return;
        if (revealStep >= activeWinners.length) {
            if (!confettiFiredRef.current) {
                confettiFiredRef.current = true;
                try {
                    confetti({ particleCount: 90, spread: 70, origin: { y: 0.6 } });
                } catch {
                    // ignore in headless/test environments
                }
            }
            return;
        }
        const t = setTimeout(() => setRevealStep((s) => s + 1), 1500);
        return () => clearTimeout(t);
    }, [draw?.status, activeWinners.length, revealStep]);

    const toggleFullscreen = () => {
        if (typeof document === 'undefined') return;
        if (!document.fullscreenElement) {
            document.documentElement.requestFullscreen?.().catch(() => {});
        } else {
            document.exitFullscreen?.().catch(() => {});
        }
    };

    const publicUrl = typeof window !== 'undefined'
        ? `${window.location.origin.replace(/^https?:\/\/(merchant|business)\./, 'https://')}/draws/${drawId}`
        : `https://tagdeer.app/draws/${drawId}`;

    if (loading) {
        return (
            <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center">
                <RefreshCw className="w-8 h-8 animate-spin text-emerald-400" />
            </div>
        );
    }

    if (!draw) {
        return (
            <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center gap-4 p-6">
                <p className="text-lg font-bold">Draw not found</p>
                <Link href={`${basePath}/draws`} className="text-emerald-400 hover:underline text-sm">
                    Back to Draws
                </Link>
            </div>
        );
    }

    const isDrawn = draw.status === 'drawn';

    return (
        <div
            className="min-h-screen bg-gradient-to-br from-slate-950 via-emerald-950/80 to-slate-950 text-white p-4 sm:p-8 flex flex-col justify-between"
            dir="rtl"
        >
            {/* Top Bar */}
            <div className="max-w-6xl w-full mx-auto flex items-center justify-between gap-4">
                <Link
                    href={`${basePath}/draws`}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 hover:text-white bg-white/10 px-3 py-1.5 rounded-full"
                >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    العودة للوحة التاجر
                </Link>
                <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold bg-emerald-500/20 border border-emerald-400/30 text-emerald-200 px-3 py-1 rounded-full">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        سحب تقدير الموثّق
                    </span>
                    <button
                        type="button"
                        onClick={toggleFullscreen}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold bg-white/10 hover:bg-white/20 px-3 py-1.5 rounded-full"
                    >
                        <Maximize2 className="w-3.5 h-3.5" />
                        ملء الشاشة
                    </button>
                </div>
            </div>

            {/* Main Counter Stage */}
            <main className="max-w-6xl w-full mx-auto grid lg:grid-cols-3 gap-6 items-center my-8">
                <div className="lg:col-span-2 space-y-6">
                    {resolveDrawImageUrl(draw.image_url) && (
                        <div className="rounded-3xl overflow-hidden border border-white/15 shadow-2xl h-48 sm:h-64 w-full bg-slate-900">
                            <img
                                src={resolveDrawImageUrl(draw.image_url)}
                                alt={draw.prize_title_ar || draw.title_ar}
                                className="w-full h-full object-cover"
                            />
                        </div>
                    )}
                    <div>
                        <div className="text-emerald-300 font-bold text-sm mb-2">
                            {draw.business_name || 'سحب تقدير الرسمي'}
                        </div>
                        <h1 className="text-3xl sm:text-5xl font-black leading-tight text-white">
                            {draw.title_ar}
                        </h1>
                        <p className="mt-3 text-xl sm:text-2xl font-extrabold text-amber-300 flex items-center gap-2">
                            <Sparkles className="w-6 h-6 shrink-0" />
                            <span>{draw.prize_title_ar}</span>
                        </p>
                    </div>

                    <div className="grid grid-cols-3 gap-4">
                        <div className="rounded-2xl bg-white/10 border border-white/10 p-4 text-center">
                            <Users className="w-6 h-6 text-emerald-300 mx-auto mb-1" />
                            <div className="text-3xl sm:text-4xl font-black">{draw.participants ?? 0}</div>
                            <div className="text-xs text-slate-300 mt-1">مشارك موثّق</div>
                        </div>
                        <div className="rounded-2xl bg-white/10 border border-white/10 p-4 text-center">
                            <Ticket className="w-6 h-6 text-amber-300 mx-auto mb-1" />
                            <div className="text-3xl sm:text-4xl font-black">{draw.tickets ?? 0}</div>
                            <div className="text-xs text-slate-300 mt-1">إجمالي الفرص</div>
                        </div>
                        <div className="rounded-2xl bg-white/10 border border-white/10 p-4 text-center">
                            <Trophy className="w-6 h-6 text-yellow-300 mx-auto mb-1" />
                            <div className="text-3xl sm:text-4xl font-black">{draw.winner_count}</div>
                            <div className="text-xs text-slate-300 mt-1">عدد الفائزين</div>
                        </div>
                    </div>

                    <div className="rounded-2xl bg-black/30 border border-white/10 p-4 space-y-1.5 text-sm text-slate-200">
                        <div className="flex items-center gap-2 font-bold text-amber-300">
                            <Clock className="w-4 h-4" />
                            {isDrawn ? 'تم تنفيذ السحب التلقائي وإشعار الفائزين ✓' : formatCountdown(draw.ends_at, 'ar', nowMs)}
                        </div>
                        <div className="text-xs text-slate-300">{describeEntryMode(draw.entry_mode, 'ar')}</div>
                        <div className="text-xs text-slate-300">{describeChanceRules(draw, 'ar')}</div>
                    </div>

                    {isDrawn && (
                        <div className="space-y-3">
                            <h2 className="text-xl font-black text-amber-300 flex items-center gap-2">
                                <Trophy className="w-5 h-5" />
                                الفائزون الموثّقون
                            </h2>
                            {activeWinners.length === 0 ? (
                                <div className="rounded-2xl bg-white/10 p-4 text-sm text-slate-300">
                                    لم يكن هناك مشاركون مؤهّلون عند انتهاء السحب.
                                </div>
                            ) : (
                                <div className="grid sm:grid-cols-2 gap-3">
                                    {activeWinners.slice(0, revealStep).map((w) => (
                                        <div
                                            key={w.id || w.rank}
                                            className="rounded-2xl bg-gradient-to-br from-amber-500/20 to-emerald-500/20 border border-amber-400/40 p-4 animate-in zoom-in duration-500"
                                        >
                                            <div className="text-xs font-bold text-amber-300 mb-1">الفائز #{w.rank}</div>
                                            <div className="text-2xl font-black text-white">{w.masked_name}</div>
                                            <div className="text-xs font-mono text-emerald-200 mt-1" dir="ltr">
                                                {w.member_code ? `${w.member_code} · ` : ''}{w.ticket_code}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* Right QR Poster Card */}
                <div className="rounded-3xl bg-white text-slate-900 p-6 shadow-2xl flex flex-col items-center text-center space-y-4">
                    <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-extrabold">
                        {isDrawn ? 'تحقّق من نتيجة السحب' : 'امسح الكود للاشتراك مجاناً'}
                    </span>
                    <div className="p-3 bg-white rounded-2xl border-2 border-emerald-200">
                        <QRCodeSVG value={publicUrl} size={220} level="M" includeMargin={false} />
                    </div>
                    <div className="space-y-1">
                        <p className="font-extrabold text-base text-slate-900">
                            {draw.entry_mode === 'walk_in_scan'
                                ? 'امسح بطاقة القَدْر عند الكاشير لدخول السحب'
                                : 'افتح صفحة السحب واشترك بضغطة زر'}
                        </p>
                        <p className="text-xs text-slate-500 font-mono break-all" dir="ltr">
                            {publicUrl}
                        </p>
                    </div>
                </div>
            </main>

            {/* Footer Proof */}
            <footer className="max-w-6xl w-full mx-auto flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 border-t border-white/10 pt-4">
                <span>أعطيهم تقديرك، واكسب قدرك · سحب مجاني 100% بدون خصم قَدْر</span>
                {draw.audit_hash && (
                    <span className="font-mono text-emerald-300" dir="ltr">
                        SHA-256 Proof: {draw.audit_hash.slice(0, 32)}…
                    </span>
                )}
            </footer>
        </div>
    );
}
