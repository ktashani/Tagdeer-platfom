"use client";

import React, { useEffect, useState } from 'react';
import { useTagdeer } from '@/context/TagdeerContext';
import { useRouter } from 'next/navigation';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { AlertCircle, Clock, Gift, Loader2, Lock, Phone, ShieldCheck, Store, Ticket, Zap } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { getBarrierProgress, poolCouponsPerWeekFor } from '@/lib/couponEngine';
import { usePlatformConfig } from '@/hooks/usePlatformConfig';
import { PlatformHelp } from './PlatformHelp';
import StampCardsSection from './StampCardsSection';
import FirstCouponPushCard from '@/components/pwa/FirstCouponPushCard';

export function WalletTab() {
    const { user, supabase, loading, lang, t, isRTL } = useTagdeer();
    const router = useRouter();

    const [coupons, setCoupons] = useState([]);
    const [isLoadingCoupons, setIsLoadingCoupons] = useState(true);
    const [selectedCoupon, setSelectedCoupon] = useState(null);
    const [walletTab, setWalletTab] = useState('ACTIVE'); // 'ACTIVE' | 'REDEEMED' | 'EXPIRED'

    // Barrier + Phone Gate (coupon level from Tier rules + phone_verified)
    const { minGaderForRewards, poolCouponsPerWeekByTier } = usePlatformConfig();
    // Pool coupons a week for this member's tier (Tier rules), shown in the empty wallet.
    const weeklyPoolCoupons = poolCouponsPerWeekFor(poolCouponsPerWeekByTier, user?.vipTier);
    const barrierProgress = getBarrierProgress(user, minGaderForRewards);
    const isEligible = barrierProgress.isFullyEligible;
    // false when the pool has no coupon to hand out right now; null while unknown.
    const [poolOpen, setPoolOpen] = useState(null);

    useEffect(() => {
        if (!isEligible || !supabase) return;
        let cancelled = false;
        (async () => {
            try {
                const { data, error } = await supabase.rpc('pool_coupon_status');
                if (!cancelled && !error && data && typeof data.pool_open === 'boolean') setPoolOpen(data.pool_open);
            } catch {
                // Leave the note hidden when the status can't be read.
            }
        })();
        return () => { cancelled = true; };
    }, [isEligible, supabase]);

    useEffect(() => {
        if (!loading && !user) {
            router.push('/');
        }
    }, [user, loading, router]);

    useEffect(() => {
        if (user?.id && supabase) {
            const fetchCoupons = async () => {
                setIsLoadingCoupons(true);
                try {
                    const { data, error } = await supabase
                        .from('user_coupons')
                        .select(`
                            id, serial_code, generated_at, valid_until, redeemed_at, merchant_verified_at, redemption_metadata, status, source,
                            merchant_coupons:campaign_id (
                                id, title, offer_type, discount_value, item_name,
                                businesses:business_id ( name, region, category )
                            )
                        `)
                        .eq('user_id', user.id)
                        .in('status', ['ACTIVE', 'REDEEMED', 'EXPIRED'])
                        .order('generated_at', { ascending: false });

                    if (error) throw error;
                    setCoupons(data || []);
                } catch (err) {
                    console.error("Error fetching wallet:", err);
                } finally {
                    setIsLoadingCoupons(false);
                }
            };
            fetchCoupons();
        } else {
            setIsLoadingCoupons(false);
        }
    }, [user?.id, supabase]);

    const directOrResolutionCoupons = coupons.filter(
        c => (c.source === 'DIRECT' || c.source === 'RESOLUTION') && c.status === 'ACTIVE'
    );
    const activeCoupons = coupons.filter(c => c.status === 'ACTIVE');
    const redeemedCoupons = coupons.filter(c => c.status === 'REDEEMED');
    const expiredCoupons = coupons.filter(c => c.status === 'EXPIRED');
    const visibleCoupons = walletTab === 'REDEEMED'
        ? redeemedCoupons
        : walletTab === 'EXPIRED'
            ? expiredCoupons
            : activeCoupons;

    if (loading) {
        return (
            <div className="min-h-[400px] flex items-center justify-center bg-slate-50/50 rounded-2xl border border-slate-100 mt-2">
                <Loader2 className="w-8 h-8 animate-spin text-emerald-700" />
            </div>
        );
    }

    const renderCouponCard = (coupon) => {
        const mc = coupon.merchant_coupons;
        if (!mc) return null;
        const biz = mc.businesses;
        const couponName = mc.offer_type === 'free_item'
            ? (mc.item_name || mc.title || (lang === 'ar' ? 'هدية مجانية' : 'Free Item'))
            : `${mc.discount_value}${mc.offer_type === 'percentage' ? '%' : ' LYD'} Off`;

        const isRedeemed = coupon.status === 'REDEEMED';
        const isExpired = coupon.status === 'EXPIRED';
        const isActive = coupon.status === 'ACTIVE';
        const wasHotBonus = Boolean(coupon.redemption_metadata?.hot_coupon);
        const ptsAwarded = coupon.redemption_metadata?.points_awarded;

        // Check Hot Coupon status (< 48 hours from acquired)
        const ageHours = (new Date() - new Date(coupon.generated_at)) / (1000 * 60 * 60);
        const isHot = isActive && ageHours < 48;

        const expiryDate = new Date(coupon.valid_until || coupon.generated_at);
        const daysToExpiry = Math.ceil((expiryDate - new Date()) / (1000 * 60 * 60 * 24));
        const isExpiringSoon = isActive && daysToExpiry <= 3;

        const headerBg = isRedeemed
            ? 'from-slate-600 to-slate-700'
            : isExpired
                ? 'from-rose-700 to-slate-800'
                : 'from-emerald-600 to-teal-600';

        return (
            <Card
                key={coupon.id}
                className={`overflow-hidden transition-all border-slate-200 dark:border-slate-800 group ${isActive ? 'cursor-pointer hover:shadow-lg' : 'opacity-90'}`}
                onClick={() => isActive && setSelectedCoupon(coupon)}
            >
                <div className={`bg-gradient-to-r ${headerBg} p-6 relative overflow-hidden`}>
                    <div className="absolute -right-4 -top-4 w-24 h-24 bg-white/10 rounded-full blur-xl group-hover:scale-150 transition-transform"></div>
                    <div className="relative z-10 flex justify-between items-start">
                        <div>
                            <div className="flex flex-wrap items-center gap-2 mb-3">
                                <Badge className="bg-white/20 hover:bg-white/30 text-white border-0 backdrop-blur-md">
                                    {mc.title || (lang === 'ar' ? 'مكافأة تقدير' : 'Tagdeer Reward')}
                                </Badge>
                                {coupon.source === 'DIRECT' && (
                                    <Badge className="bg-emerald-500/30 hover:bg-emerald-500/40 text-white border-0 backdrop-blur-md text-xs">
                                        {lang === 'ar' ? 'مباشر' : 'Direct'}
                                    </Badge>
                                )}
                                {coupon.source === 'COUNTER' && (
                                    <Badge className="bg-amber-500/30 hover:bg-amber-500/40 text-white border-0 backdrop-blur-md text-xs">
                                        {lang === 'ar' ? 'عرض عند الكاونتر' : 'At the counter'}
                                    </Badge>
                                )}
                                {coupon.source === 'RESOLUTION' && (
                                    <Badge className="bg-teal-500/30 hover:bg-teal-500/40 text-white border-0 backdrop-blur-md text-xs">
                                        {lang === 'ar' ? 'اعتذار ودي' : 'Resolution'}
                                    </Badge>
                                )}
                                {isRedeemed && (
                                    <Badge className="bg-emerald-400 text-slate-950 border-0 text-xs font-bold">
                                        {lang === 'ar' ? 'تم الاستخدام ✓' : 'Used ✓'}
                                    </Badge>
                                )}
                                {isExpired && (
                                    <Badge className="bg-red-500/80 text-white border-0 text-xs">
                                        {lang === 'ar' ? 'منتهي' : 'Expired'}
                                    </Badge>
                                )}
                            </div>
                            <h3 className="text-2xl font-black text-white mb-1">{couponName}</h3>
                            <p className="text-emerald-100 flex items-center gap-1 text-sm font-medium">
                                <Store className="w-4 h-4" /> {biz?.name}
                            </p>
                        </div>
                        <div className="w-12 h-12 bg-white/20 rounded-xl flex items-center justify-center backdrop-blur-md">
                            <Ticket className="w-6 h-6 text-white" />
                        </div>
                    </div>
                </div>

                <CardContent className="p-4 bg-white dark:bg-slate-900 border-t border-dashed border-slate-300 dark:border-slate-700 relative">
                    {/* Semi-circles for ticket effect */}
                    <div className="absolute -top-3 -left-3 w-6 h-6 bg-slate-50 dark:bg-slate-950 rounded-full"></div>
                    <div className="absolute -top-3 -right-3 w-6 h-6 bg-slate-50 dark:bg-slate-950 rounded-full"></div>

                    <div className="flex justify-between items-center mt-2">
                        <div className="space-y-1">
                            <p className="text-xs text-slate-500 font-semibold uppercase tracking-wider">
                                {isRedeemed
                                    ? (lang === 'ar' ? 'تاريخ الاستخدام' : 'Redeemed On')
                                    : (lang === 'ar' ? 'صالح حتى' : 'Valid Until')}
                            </p>
                            <p className={`text-sm font-bold flex items-center gap-1 ${isExpiringSoon ? 'text-red-600' : 'text-slate-800 dark:text-slate-200'}`}>
                                <Clock className="w-4 h-4" />
                                {isRedeemed && (coupon.redeemed_at || coupon.merchant_verified_at)
                                    ? new Date(coupon.redeemed_at || coupon.merchant_verified_at).toLocaleDateString()
                                    : expiryDate.toLocaleDateString()}
                            </p>
                        </div>
                        {isRedeemed && ptsAwarded && (
                            <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100 border-0 flex items-center gap-1">
                                <ShieldCheck className="w-3 h-3" />
                                +{ptsAwarded} {lang === 'ar' ? 'قَدْر' : 'Gader'} {wasHotBonus ? '🔥' : ''}
                            </Badge>
                        )}
                        {isHot && (
                            <Badge className="bg-amber-100 text-amber-700 hover:bg-amber-100 border-0 flex items-center gap-1 animate-pulse">
                                <Zap className="w-3 h-3" />
                                {lang === 'ar' ? '🔥 جديد!' : '🔥 Hot!'}
                            </Badge>
                        )}
                        {isExpiringSoon && !isHot && (
                            <Badge className="bg-red-100 text-red-700 hover:bg-red-100 border-0 flex items-center gap-1">
                                <AlertCircle className="w-3 h-3" />
                                {lang === 'ar' ? `${daysToExpiry} يوم` : `${daysToExpiry}d left`}
                            </Badge>
                        )}
                    </div>
                </CardContent>
            </Card>
        );
    };

    // ═══ Locked Pool State — Still surfaces DIRECT / RESOLUTION coupons if granted ═══
    if (!isEligible) {
        return (
            <div className="w-full max-w-4xl mx-auto pt-4 space-y-8">
                {directOrResolutionCoupons.length > 0 && (
                    <div className="space-y-4">
                        <h2 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
                            <Gift className="w-5 h-5 text-emerald-600" />
                            {lang === 'ar' ? 'كوبوناتك المباشرة والخاصة' : 'Your Direct & Recovery Coupons'}
                        </h2>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            {directOrResolutionCoupons.map(renderCouponCard)}
                        </div>
                    </div>
                )}

                {/* Stamp cards don't need the coupon level: every member collects them. */}
                <StampCardsSection supabase={supabase} userId={user?.id} lang={lang} />
                <div className="min-h-[400px] flex items-center justify-center p-6 bg-slate-50/50 rounded-2xl border border-slate-100 mt-2">
                    <div className="max-w-md w-full text-center space-y-5">
                        <div className="w-20 h-20 bg-slate-200 dark:bg-slate-800 rounded-full flex items-center justify-center mx-auto">
                            <Lock className="w-10 h-10 text-slate-400" />
                        </div>
                        <h1 className="text-2xl font-bold text-slate-800 dark:text-slate-100">
                            {lang === 'ar' ? 'كوبوناتك مقفلة' : 'Coupons Locked'}
                        </h1>
                        <p className="text-slate-500">
                            {lang === 'ar'
                                ? 'لفتح كوبوناتك، تحتاج إلى استيفاء شرطين:'
                                : 'To unlock your coupons, you need to meet two requirements:'}
                        </p>

                        {/* Gate checklist */}
                        <div className="space-y-3 text-left max-w-xs mx-auto">
                            {/* Gader Gate */}
                            <div className={`flex items-center gap-3 p-3 rounded-xl border ${
                                barrierProgress.meetsBarrier
                                    ? 'bg-emerald-50 border-emerald-200'
                                    : 'bg-slate-50 border-slate-200'
                            }`}>
                                <div className={`w-8 h-8 rounded-full flex items-center justify-center ${
                                    barrierProgress.meetsBarrier ? 'bg-emerald-100 text-emerald-600' : 'bg-slate-200 text-slate-400'
                                }`}>
                                    {barrierProgress.meetsBarrier ? <ShieldCheck className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                                </div>
                                <div className="flex-grow">
                                    <p className="text-sm font-semibold text-slate-700">
                                        {lang === 'ar' ? `${barrierProgress.current} / ${barrierProgress.required} قدر` : `${barrierProgress.current} / ${barrierProgress.required} Gader`}
                                    </p>
                                    <div className="w-full h-2 bg-slate-200 rounded-full mt-1 overflow-hidden">
                                        <div className="h-full bg-gradient-to-r from-indigo-500 to-blue-500 rounded-full transition-all" style={{ width: `${barrierProgress.percentage}%` }} />
                                    </div>
                                </div>
                            </div>

                            {/* Phone Gate */}
                            <div className={`flex items-center gap-3 p-3 rounded-xl border ${
                                barrierProgress.meetsPhone
                                    ? 'bg-emerald-50 border-emerald-200'
                                    : 'bg-orange-50 border-orange-200'
                            }`}>
                                <div className={`w-8 h-8 rounded-full flex items-center justify-center ${
                                    barrierProgress.meetsPhone ? 'bg-emerald-100 text-emerald-600' : 'bg-orange-100 text-orange-500'
                                }`}>
                                    {barrierProgress.meetsPhone ? <ShieldCheck className="w-4 h-4" /> : <Phone className="w-4 h-4" />}
                                </div>
                                <p className="text-sm font-semibold text-slate-700">
                                    {barrierProgress.meetsPhone
                                        ? (lang === 'ar' ? 'هاتف موثّق ✓' : 'Phone Verified ✓')
                                        : (lang === 'ar' ? 'هاتف غير موثّق' : 'Phone Not Verified')}
                                </p>
                            </div>
                        </div>

                        <div className="bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 text-start space-y-2 text-xs text-slate-600 dark:text-slate-400">
                            <p className="font-bold text-slate-800 dark:text-slate-200">
                                {lang === 'ar' ? `ما الذي تكسبه فوراً مقابل ما يُفتح عند ${barrierProgress.required} قَدْر؟` : `What you earn right now vs. at ${barrierProgress.required} Gader:`}
                            </p>
                            <ul className="space-y-1.5 list-disc ps-4">
                                <li>
                                    {lang === 'ar'
                                        ? 'فوراً: حتى +10 قَدْر لكل تقدير موثّق (أقل عند تكرار تقييم نفس المكان وفي المستويات الأعلى)، وزن ثقة أعلى (1.0x حتى 2.5x مقارنة بـ 0.25x للزوار)، وبطاقة القَدْر الرقمية الخاصة بك.'
                                        : 'Immediately: up to +10 Gader per verified Tagdeer (less for repeat ratings of the same place and at higher tiers), higher trust weight (1.0x–2.5x vs. 0.25x anonymous), and your Digital Gader Card.'}
                                </li>
                                <li>
                                    {lang === 'ar'
                                        ? `عند ${barrierProgress.required} قَدْر + هاتف موثّق: تُفتح كوبوناتك لاستقبال كوبونات من صندوق اكتشاف المجتمع (من كوبون إلى 4 أسبوعياً حسب مستواك وتوفر عروض الشركاء، ولا تُمنح أبداً مقابل تقييم نشاط معيّن).`
                                        : `At ${barrierProgress.required} Gader + verified phone: unlocks neutral Community Discovery Pool coupons (1 to 4 a week depending on your tier and partner offers — never tied to reviewing a specific store).`}
                                </li>
                            </ul>
                        </div>

                        <div className="pt-2">
                            <Button onClick={() => router.push('/discover')} className="rounded-full px-8">
                                {lang === 'ar' ? 'اكتشف واكسب قدر' : 'Discover & Earn Gader'}
                            </Button>
                        </div>
                    </div>
                </div>
                <PlatformHelp defaultTab="consumer" role="consumer" />
                {selectedCoupon && (
                    <div
                        className="fixed inset-0 z-[100] bg-slate-900/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in"
                        onClick={() => setSelectedCoupon(null)}
                    >
                        <div
                            className="bg-white dark:bg-slate-900 w-full max-w-sm rounded-[2rem] overflow-hidden shadow-2xl relative"
                            onClick={e => e.stopPropagation()}
                        >
                            <div className="bg-gradient-to-br from-indigo-500 to-purple-600 p-8 text-center relative">
                                <button
                                    onClick={() => setSelectedCoupon(null)}
                                    className="absolute top-4 right-4 w-8 h-8 bg-white/20 hover:bg-white/30 rounded-full flex items-center justify-center text-white transition-colors"
                                >
                                    ✕
                                </button>
                                <h3 className="text-2xl font-black text-white mb-2">
                                    {selectedCoupon.merchant_coupons?.offer_type === 'free_item'
                                        ? (selectedCoupon.merchant_coupons.item_name || selectedCoupon.merchant_coupons.title || (lang === 'ar' ? 'هدية مجانية' : 'Free Item'))
                                        : `${selectedCoupon.merchant_coupons?.discount_value}${selectedCoupon.merchant_coupons?.offer_type === 'percentage' ? '%' : ' LYD'} Off`}
                                </h3>
                                <p className="text-indigo-100 font-medium bg-black/20 inline-block px-3 py-1 rounded-full text-sm">
                                    {selectedCoupon.merchant_coupons?.businesses?.name}
                                </p>
                            </div>
                            <div className="p-8 flex flex-col items-center bg-white relative">
                                <p className="text-slate-500 text-sm mb-6 text-center">
                                    {lang === 'ar' ? 'أظهر هذا الرمز للتاجر عند الدفع' : 'Show this QR code to the merchant at checkout'}
                                </p>
                                <div className="p-4 rounded-3xl bg-white shadow-[0_0_40px_-10px_rgba(0,0,0,0.1)] border border-slate-100 mb-6">
                                    <QRCodeSVG
                                        value={`https://tagdeer.app/redeem/${selectedCoupon.serial_code}`}
                                        size={200}
                                        fgColor="#0f172a"
                                        level="H"
                                    />
                                </div>
                                <div className="text-center w-full bg-slate-50 p-3 rounded-xl border border-dashed border-slate-300">
                                    <p className="text-xs text-slate-500 font-bold uppercase tracking-wider mb-1">
                                        {lang === 'ar' ? 'رمز القسيمة' : 'Coupon Code'}
                                    </p>
                                    <p className="text-xl font-mono font-black tracking-widest text-slate-800">
                                        {selectedCoupon.serial_code}
                                    </p>
                                </div>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        );
    }

    return (
        <div className="w-full max-w-4xl mx-auto pt-4">
            <div>
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
                    <div className="flex items-center gap-3">
                        <div className="w-12 h-12 bg-indigo-100 dark:bg-indigo-900/30 text-indigo-600 rounded-2xl flex items-center justify-center shadow-inner">
                            <Gift className="w-6 h-6" />
                        </div>
                        <div>
                            <h1 className="text-3xl font-black text-slate-900 dark:text-white">
                                {lang === 'ar' ? 'كوبوناتي' : 'My coupons'}
                            </h1>
                            <p className="text-slate-500 font-medium mt-1">
                                {lang === 'ar' ? 'استخدم تصاريح الخصم الخاصة بك قبل انتهائها.' : 'Redeem your acquired coupons before they expire.'}
                            </p>
                        </div>
                    </div>

                    {/* Wallet Status Tabs */}
                    <div className="inline-flex bg-slate-100 dark:bg-slate-800 p-1 rounded-xl self-start">
                        {[
                            { id: 'ACTIVE', labelAr: `نشطة (${activeCoupons.length})`, labelEn: `Active (${activeCoupons.length})` },
                            { id: 'REDEEMED', labelAr: `مستخدمة (${redeemedCoupons.length})`, labelEn: `Used (${redeemedCoupons.length})` },
                            { id: 'EXPIRED', labelAr: `منتهية (${expiredCoupons.length})`, labelEn: `Expired (${expiredCoupons.length})` },
                        ].map(tab => (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => setWalletTab(tab.id)}
                                className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all ${
                                    walletTab === tab.id
                                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                                        : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                                }`}
                            >
                                {lang === 'ar' ? tab.labelAr : tab.labelEn}
                            </button>
                        ))}
                    </div>
                </div>

                <StampCardsSection supabase={supabase} userId={user?.id} lang={lang} />

                {poolOpen === false && (
                    <div
                        data-testid="pool-empty-note"
                        className="mb-6 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200"
                    >
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                        <p>
                            {lang === 'ar'
                                ? 'لا توجد كوبونات في الصندوق حالياً. تقدّمك محفوظ، وستصلك الكوبونات تلقائياً عندما يضيف الشركاء عروضاً جديدة.'
                                : 'There are no coupons in the pool right now. Your progress is kept, and coupons will arrive automatically when partners add new offers.'}
                        </p>
                    </div>
                )}

                {activeCoupons.length > 0 && <FirstCouponPushCard className="mb-6" />}

                {isLoadingCoupons ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        {[1, 2, 3, 4].map(i => (
                            <div key={i} className="h-48 bg-slate-200 dark:bg-slate-800 rounded-xl animate-pulse"></div>
                        ))}
                    </div>
                ) : visibleCoupons.length === 0 ? (
                    <div className="text-center py-20 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm">
                        <Ticket className="w-16 h-16 text-slate-300 mx-auto mb-4" />
                        <h3 className="text-xl font-bold text-slate-800 dark:text-slate-200 mb-2">
                            {walletTab === 'REDEEMED'
                                ? (lang === 'ar' ? 'لا توجد كوبونات مستخدمة بعد' : 'No redeemed coupons yet')
                                : walletTab === 'EXPIRED'
                                    ? (lang === 'ar' ? 'لا توجد كوبونات منتهية' : 'No expired coupons')
                                    : (lang === 'ar' ? 'لا توجد كوبونات بعد' : 'No coupons yet')}
                        </h3>
                        <p className="text-slate-500 max-w-md mx-auto mb-6 text-sm leading-relaxed">
                            {lang === 'ar'
                                ? `كوبوناتك مفتوحة وجاهزة! استمر في مشاركة تقديرك الصادق — يوزّع صندوق اكتشاف المجتمع كوبونات الشركاء تلقائياً (${weeklyPoolCoupons === 1 ? 'كوبون واحد' : weeklyPoolCoupons === 2 ? 'كوبونان' : `حتى ${weeklyPoolCoupons} كوبونات`} في الأسبوع حسب مستواك وتوفر العروض) لأماكن لم تزرها من قبل.`
                                : `Your coupons are unlocked and ready! Keep sharing honest Tagdeer — our neutral Community Discovery Pool automatically drops partner coupons (up to ${weeklyPoolCoupons} a week at your level, subject to active partner availability) for places you haven’t tried yet.`}
                        </p>
                        <Button onClick={() => router.push('/discover')} className="rounded-full px-8">
                            {lang === 'ar' ? 'استكشف لتربح' : 'Discover & Earn'}
                        </Button>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        {visibleCoupons.map(renderCouponCard)}
                    </div>
                )}
            </div>

            {/* Platform Help & Feature Directory */}
            <PlatformHelp defaultTab="consumer" role="consumer" />

            {/* Modal for QR Code Display */}
            {selectedCoupon && (
                <div
                    className="fixed inset-0 z-[100] bg-slate-900/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in"
                    onClick={() => setSelectedCoupon(null)}
                >
                    <div
                        className="bg-white dark:bg-slate-900 w-full max-w-sm rounded-[2rem] overflow-hidden shadow-2xl relative"
                        onClick={e => e.stopPropagation()}
                    >
                        {/* Header */}
                        <div className="bg-gradient-to-br from-indigo-500 to-purple-600 p-8 text-center relative">
                            <button
                                onClick={() => setSelectedCoupon(null)}
                                className="absolute top-4 right-4 w-8 h-8 bg-white/20 hover:bg-white/30 rounded-full flex items-center justify-center text-white transition-colors"
                            >
                                ✕
                            </button>
                            <h3 className="text-2xl font-black text-white mb-2">
                                {selectedCoupon.merchant_coupons?.offer_type === 'free_item'
                                    ? (selectedCoupon.merchant_coupons.item_name || selectedCoupon.merchant_coupons.title || (lang === 'ar' ? 'هدية مجانية' : 'Free Item'))
                                    : `${selectedCoupon.merchant_coupons?.discount_value}${selectedCoupon.merchant_coupons?.offer_type === 'percentage' ? '%' : ' LYD'} Off`}
                            </h3>
                            <p className="text-indigo-100 font-medium bg-black/20 inline-block px-3 py-1 rounded-full text-sm">
                                {selectedCoupon.merchant_coupons?.businesses?.name}
                            </p>
                        </div>

                        {/* QR Section */}
                        <div className="p-8 flex flex-col items-center bg-white relative">
                            <p className="text-slate-500 text-sm mb-6 text-center">
                                {lang === 'ar' ? 'أظهر هذا الرمز للتاجر عند الدفع' : 'Show this QR code to the merchant at checkout'}
                            </p>

                            <div className="p-4 rounded-3xl bg-white shadow-[0_0_40px_-10px_rgba(0,0,0,0.1)] border border-slate-100 mb-6">
                                <QRCodeSVG
                                    value={`https://tagdeer.app/redeem/${selectedCoupon.serial_code}`}
                                    size={200}
                                    fgColor="#0f172a"
                                    level="H"
                                />
                            </div>

                            <div className="text-center w-full bg-slate-50 p-3 rounded-xl border border-dashed border-slate-300">
                                <p className="text-xs text-slate-500 font-bold uppercase tracking-wider mb-1">
                                    {lang === 'ar' ? 'رمز القسيمة' : 'Coupon Code'}
                                </p>
                                <p className="text-xl font-mono font-black tracking-widest text-slate-800">
                                    {selectedCoupon.serial_code}
                                </p>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
