'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { supabase } from '@/lib/supabaseClient';
import { useTagdeer } from '@/context/TagdeerContext';
import { BadgeCheck, ShieldCheck, MapPin, Zap, Gift, Loader2, UserX, CheckCircle2, X, Lock } from 'lucide-react';
import Link from 'next/link';
import { toast } from 'sonner';
import { describeSkippedGader, campaignLabel, LEGACY_PASS_MESSAGE } from '@/lib/gaderPass';

export default function VerifyUserPage() {
    const params = useParams();
    const rawId = decodeURIComponent(params.id || '');
    const { lang, t, user: viewerUser, loading: authLoading } = useTagdeer();
    const isAr = lang === 'ar';

    // A live Gader Pass (p-<token>) is business-facing; anything else is the public card.
    const isLivePass = rawId.startsWith('p-');

    const [profile, setProfile] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    // Business-facing preview state (live pass)
    const [staffBusinesses, setStaffBusinesses] = useState(null); // null = not loaded yet
    const [selectedBusinessId, setSelectedBusinessId] = useState(null);
    const [scanResult, setScanResult] = useState(null);

    // Walk-in coupon state
    const [showCouponPicker, setShowCouponPicker] = useState(false);
    const [merchantCoupons, setMerchantCoupons] = useState([]);
    const [loadingCoupons, setLoadingCoupons] = useState(false);
    const [grantingId, setGrantingId] = useState(null);
    const [grantSuccess, setGrantSuccess] = useState(null);

    // ── Public card (legacy links: /verify-user/<uuid or member id>) ──
    useEffect(() => {
        if (isLivePass) return;
        const fetchProfile = async () => {
            if (!rawId || !supabase || rawId.startsWith('t=')) {
                setError(rawId.startsWith('t=') ? 'legacy' : 'not_found');
                setLoading(false);
                return;
            }
            try {
                // Single-lookup non-PII RPC (never exposes phone/email or allows bulk profile enumeration)
                const { data: rpcRows, error: err } = await supabase.rpc('get_public_gader_card', {
                    p_lookup: rawId,
                });
                const data = Array.isArray(rpcRows) ? rpcRows[0] : rpcRows;
                if (err || !data) setError('not_found');
                else setProfile(data);
            } catch (e) {
                console.error('Error fetching user:', e);
                setError('not_found');
            } finally {
                setLoading(false);
            }
        };
        fetchProfile();
    }, [rawId, isLivePass]);

    // ── Live pass: find the businesses this viewer staffs ──
    useEffect(() => {
        if (!isLivePass || authLoading) return;
        if (!viewerUser?.id) {
            setStaffBusinesses([]);
            setLoading(false);
            return;
        }
        const loadBusinesses = async () => {
            try {
                const [{ data: owned }, { data: memberships }] = await Promise.all([
                    supabase.from('businesses').select('id, name').eq('claimed_by', viewerUser.id),
                    supabase.from('business_team_members').select('business_id, businesses(id, name)').eq('profile_id', viewerUser.id),
                ]);
                const byId = new Map();
                (owned || []).forEach(b => byId.set(b.id, b));
                (memberships || []).forEach(m => {
                    const b = m.businesses || { id: m.business_id, name: '' };
                    if (b.id && !byId.has(b.id)) byId.set(b.id, b);
                });
                const list = [...byId.values()];
                setStaffBusinesses(list);
                if (list.length === 1) setSelectedBusinessId(list[0].id);
            } catch (e) {
                console.error('Error loading businesses:', e);
                setStaffBusinesses([]);
            } finally {
                setLoading(false);
            }
        };
        loadBusinesses();
    }, [isLivePass, authLoading, viewerUser?.id]);

    // ── Live pass: scan it for the chosen business (records the visit) ──
    useEffect(() => {
        if (!isLivePass || !selectedBusinessId) return;
        let cancelled = false;
        const scan = async () => {
            setLoading(true);
            setError('');
            try {
                const { data, error: rpcError } = await supabase.rpc('scan_gader_pass', {
                    p_pass: rawId,
                    p_business_id: selectedBusinessId,
                });
                if (cancelled) return;
                if (rpcError || !data?.success) {
                    setError(data?.error || rpcError?.message || 'scan_failed');
                    return;
                }
                setScanResult(data);
                setProfile(data.customer);
                if (data.points_awarded > 0) {
                    toast.success(isAr ? `تم منح +${data.points_awarded} قدر` : `+${data.points_awarded} Gader awarded`);
                }
            } catch (e) {
                if (!cancelled) setError(e?.message || 'scan_failed');
            } finally {
                if (!cancelled) setLoading(false);
            }
        };
        scan();
        return () => { cancelled = true; };
    }, [isLivePass, selectedBusinessId, rawId, isAr]);

    // Walk-in campaigns of the scanning business only
    useEffect(() => {
        if (!showCouponPicker || !selectedBusinessId) return;
        const fetchCoupons = async () => {
            setLoadingCoupons(true);
            try {
                const { data: campaigns } = await supabase
                    .from('merchant_coupons')
                    .select('*, businesses!inner(name)')
                    .eq('business_id', selectedBusinessId)
                    .eq('status', 'active')
                    .eq('distribution_rule', 'VIP_SCAN')
                    .gt('remaining_quantity', 0);
                setMerchantCoupons(campaigns || []);
            } catch (err) {
                console.error('Error fetching merchant coupons:', err);
            } finally {
                setLoadingCoupons(false);
            }
        };
        fetchCoupons();
    }, [showCouponPicker, selectedBusinessId]);

    const handleGrantCoupon = async (campaign) => {
        if (!profile?.id || !viewerUser?.id) return;
        setGrantingId(campaign.id);
        try {
            const { data, error: rpcError } = await supabase.rpc('grant_direct_coupon', {
                p_campaign_id: campaign.id,
                p_target_user_id: profile.id,
                p_merchant_id: viewerUser.id
            });
            if (rpcError) throw rpcError;
            if (!data.success) throw new Error(data.error);

            setGrantSuccess(data);
            toast.success(isAr
                ? `🎟️ تم إرسال الكوبون إلى ${data.user_name}`
                : `🎟️ Coupon sent to ${data.user_name}'s coupons!`);
        } catch (err) {
            toast.error(err.message || 'Failed to grant coupon');
        } finally {
            setGrantingId(null);
        }
    };

    // ── Live pass, viewer is not staff anywhere ──
    if (isLivePass && !loading && staffBusinesses && staffBusinesses.length === 0) {
        return (
            <div className="flex justify-center items-center min-h-[70vh] px-4" dir={isAr ? 'rtl' : 'ltr'}>
                <div className="text-center max-w-md" data-testid="pass-staff-only">
                    <div className="bg-slate-100 w-20 h-20 rounded-full mx-auto mb-6 flex items-center justify-center">
                        <Lock className="w-10 h-10 text-slate-400" />
                    </div>
                    <h1 className="text-2xl font-bold text-slate-800 mb-2">
                        {isAr ? 'بطاقة قَدِّر لزبون' : 'A customer\'s Gader Pass'}
                    </h1>
                    <p className="text-slate-500 mb-6">
                        {isAr
                            ? 'يمكن لفريق النشاط التجاري فقط فتح هذه البطاقة. سجّل الدخول بحساب التاجر أو امسحها من لوحة التاجر.'
                            : 'Only a business team can open this pass. Sign in with your business account, or scan it from your merchant dashboard.'}
                    </p>
                    <Link href="/discover" className="inline-flex items-center gap-2 bg-emerald-700 text-white px-6 py-3 rounded-xl font-bold hover:bg-emerald-800 transition-colors">
                        {isAr ? 'العودة للاستكشاف' : 'Back to Discover'}
                    </Link>
                </div>
            </div>
        );
    }

    // ── Live pass, viewer staffs several businesses: choose which one is scanning ──
    if (isLivePass && !loading && !selectedBusinessId && staffBusinesses?.length > 1) {
        return (
            <div className="max-w-md mx-auto px-4 py-16" dir={isAr ? 'rtl' : 'ltr'}>
                <h1 className="text-xl font-bold text-slate-800 mb-4 text-center">
                    {isAr ? 'أي نشاط يستقبل هذا الزبون؟' : 'Which business is this visit for?'}
                </h1>
                <div className="space-y-2">
                    {staffBusinesses.map(b => (
                        <button
                            key={b.id}
                            onClick={() => setSelectedBusinessId(b.id)}
                            className="w-full p-4 rounded-xl border border-slate-200 hover:border-emerald-400 hover:bg-emerald-50 font-semibold text-slate-800 text-start"
                        >
                            {b.name || b.id}
                        </button>
                    ))}
                </div>
            </div>
        );
    }

    if (loading) {
        return (
            <div className="flex justify-center items-center min-h-[70vh]">
                <div className="flex flex-col items-center gap-3">
                    <Loader2 className="w-10 h-10 text-emerald-700 animate-spin" />
                    <p className="text-slate-500 font-medium">{lang === 'ar' ? 'جارِ التحميل...' : 'Loading...'}</p>
                </div>
            </div>
        );
    }

    if (error || !profile) {
        return (
            <div className="flex justify-center items-center min-h-[70vh] px-4">
                <div className="text-center max-w-md">
                    <div className="bg-red-50 w-20 h-20 rounded-full mx-auto mb-6 flex items-center justify-center">
                        <UserX className="w-10 h-10 text-red-400" />
                    </div>
                    <h1 className="text-2xl font-bold text-slate-800 mb-2">
                        {isLivePass
                            ? (isAr ? 'تعذر فتح البطاقة' : 'Could not open this pass')
                            : (isAr ? 'المستخدم غير موجود' : 'User Not Found')}
                    </h1>
                    <p className="text-slate-500 mb-6" data-testid="verify-error">
                        {error === 'legacy'
                            ? (isAr ? LEGACY_PASS_MESSAGE.ar : LEGACY_PASS_MESSAGE.en)
                            : isLivePass && error && error !== 'not_found'
                                ? error
                                : (isAr
                                    ? 'يبدو أن هذا الرابط غير صالح أو أن المستخدم لم يعد موجوداً.'
                                    : 'This link appears to be invalid or the user no longer exists.')}
                    </p>
                    <Link href="/discover" className="inline-flex items-center gap-2 bg-emerald-700 text-white px-6 py-3 rounded-xl font-bold hover:bg-emerald-800 transition-colors">
                        {lang === 'ar' ? 'العودة للاستكشاف' : 'Back to Discover'}
                    </Link>
                </div>
            </div>
        );
    }

    // Calculate tier info
    const points = profile.gader_points || 0;
    const tierInfo = points >= 20000
        ? { emoji: '💎', name: 'VIP', color: 'from-indigo-600 to-blue-700', badgeBg: 'bg-indigo-100 text-indigo-700', border: 'border-indigo-200' }
        : points >= 5000
            ? { emoji: '🥇', name: 'Gold', color: 'from-yellow-500 to-amber-600', badgeBg: 'bg-yellow-100 text-yellow-700', border: 'border-yellow-200' }
            : points >= 1000
                ? { emoji: '🥈', name: 'Silver', color: 'from-slate-400 to-gray-500', badgeBg: 'bg-slate-100 text-slate-700', border: 'border-slate-200' }
                : { emoji: '🥉', name: 'Bronze', color: 'from-amber-600 to-orange-700', badgeBg: 'bg-amber-100 text-amber-700', border: 'border-amber-200' };

    const isLocalGuide = points >= 1000;
    const isPhoneVerified = profile.phone_verified === true;

    return (
        <div className="max-w-lg mx-auto px-4 py-12" dir={lang === 'ar' ? 'rtl' : 'ltr'}>
            {/* Header */}
            <div className="text-center mb-8">
                <div className="inline-flex items-center gap-2 py-1.5 px-4 rounded-full bg-emerald-50 border border-emerald-100 text-emerald-600 text-sm font-bold tracking-wider mb-4">
                    <ShieldCheck className="h-4 w-4" />
                    {lang === 'ar' ? 'ملف ثقة موثّق' : 'Verified Trust Profile'}
                </div>
                <h1 className="text-3xl font-extrabold text-slate-900">
                    {lang === 'ar' ? 'ملف المستخدم العام' : 'Public User Profile'}
                </h1>
            </div>

            {/* Profile Card */}
            <div className={`bg-white rounded-3xl shadow-lg border ${tierInfo.border} overflow-hidden`}>
                {/* Gradient banner */}
                <div className={`bg-gradient-to-r ${tierInfo.color} h-24 relative`}>
                    <div className="absolute -bottom-10 left-1/2 -translate-x-1/2">
                        <div className="w-20 h-20 bg-white rounded-2xl shadow-lg flex items-center justify-center text-4xl border-4 border-white">
                            {tierInfo.emoji}
                        </div>
                    </div>
                </div>

                {/* Profile info */}
                <div className="pt-14 pb-6 px-6 text-center">
                    <h2 className="text-2xl font-extrabold text-slate-800 mb-1">
                        {profile.full_name || (lang === 'ar' ? 'عضو تقدير' : 'Tagdeer Member')}
                    </h2>

                    {profile.city && (
                        <div className="flex items-center justify-center gap-1.5 text-slate-500 mb-4">
                            <MapPin className="w-4 h-4" />
                            <span className="text-sm font-medium">{t(profile.city) || profile.city}</span>
                        </div>
                    )}

                    {/* Verified Local Guide Badge */}
                    {isLocalGuide && (
                        <div className="inline-flex items-center gap-2 bg-emerald-50 border border-emerald-200 text-emerald-700 px-4 py-2 rounded-full mb-6 shadow-sm">
                            <BadgeCheck className="w-5 h-5" />
                            <span className="font-bold text-sm">
                                {lang === 'ar' ? 'دليل محلي موثّق ✨' : 'Verified Local Guide ✨'}
                            </span>
                        </div>
                    )}

                    {/* Stats */}
                    <div className="grid grid-cols-2 gap-4 mb-6">
                        <div className="bg-slate-50 rounded-xl p-4 border border-slate-100">
                            <span className="text-xs text-slate-400 uppercase tracking-wider font-semibold block mb-1">
                                {lang === 'ar' ? 'المستوى' : 'Tier'}
                            </span>
                            <div className={`inline-flex items-center gap-1.5 py-1 px-3 rounded-full text-sm font-bold ${tierInfo.badgeBg}`}>
                                <span>{tierInfo.emoji}</span>
                                <span>{tierInfo.name}</span>
                            </div>
                        </div>
                        <div className="bg-slate-50 rounded-xl p-4 border border-slate-100">
                            <span className="text-xs text-slate-400 uppercase tracking-wider font-semibold block mb-1">
                                {lang === 'ar' ? 'القَدْر' : 'Gader'}
                            </span>
                            <div className="flex items-center justify-center gap-1.5">
                                <Zap className="w-5 h-5 text-amber-500" />
                                <span className="text-2xl font-black text-slate-800">{Number(points).toLocaleString()}</span>
                            </div>
                        </div>
                    </div>

                    {/* Phone verification status */}
                    <div className={`flex items-center justify-center gap-2 text-sm font-semibold mb-4 py-2 px-4 rounded-full ${
                        isPhoneVerified
                            ? 'bg-emerald-50 text-emerald-600 border border-emerald-100'
                            : 'bg-orange-50 text-orange-600 border border-orange-100'
                    }`}>
                        {isPhoneVerified ? <ShieldCheck className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                        {isPhoneVerified
                            ? (lang === 'ar' ? 'هاتف موثّق' : 'Phone Verified')
                            : (lang === 'ar' ? 'غير موثّق' : 'Not Phone Verified')}
                    </div>

                    {/* Member ID */}
                    <div className="bg-slate-50 rounded-xl p-3 border border-slate-100 mb-6">
                        <span className="text-xs text-slate-400 uppercase tracking-wider font-semibold block mb-1">
                            {lang === 'ar' ? 'رقم العضوية' : 'Member ID'}
                        </span>
                        <span className="font-mono text-sm font-bold text-slate-600">{profile.member_id || profile.user_id || String(profile.id).slice(0, 8)}</span>
                    </div>

                    {isLivePass && scanResult && (
                        <div className={`text-sm font-semibold mb-4 py-2 px-4 rounded-xl ${scanResult.points_awarded > 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`} data-testid="scan-outcome">
                            {scanResult.points_awarded > 0
                                ? (isAr ? `زيارة مسجّلة — +${scanResult.points_awarded} قدر` : `Visit recorded — +${scanResult.points_awarded} Gader`)
                                : scanResult.replay
                                    ? (isAr ? 'الزيارة مسجّلة مسبقاً' : 'Visit already recorded')
                                    : describeSkippedGader(scanResult.points_skipped_reason, isAr)}
                        </div>
                    )}

                    {/* ═══ Grant Recognition Section ═══ */}
                    {grantSuccess ? (
                        // Success state
                        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-6 text-center">
                            <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto mb-3" />
                            <h3 className="text-lg font-bold text-emerald-800 mb-1">
                                {lang === 'ar' ? 'تم إرسال الكوبون!' : 'Coupon Sent!'}
                            </h3>
                            <p className="text-sm text-emerald-600 font-medium">
                                {grantSuccess.campaign_name} — {grantSuccess.business_name}
                            </p>
                            <p className="text-xs text-emerald-500 mt-1 font-mono">
                                {grantSuccess.serial}
                            </p>
                        </div>
                    ) : showCouponPicker ? (
                        // Coupon picker
                        <div className="border border-slate-200 rounded-xl overflow-hidden">
                            <div className="p-3 bg-slate-100 border-b flex justify-between items-center">
                                <span className="text-sm font-semibold text-slate-700">
                                    {lang === 'ar' ? 'اختر كوبون الزيارة' : 'Select walk-in coupon'}
                                </span>
                                <button onClick={() => setShowCouponPicker(false)} className="text-slate-400 hover:text-slate-600">
                                    <X className="w-4 h-4" />
                                </button>
                            </div>

                            {!isPhoneVerified && (
                                <div className="p-4 bg-orange-50 border-b border-orange-100 text-sm text-orange-700">
                                    <Lock className="w-4 h-4 inline mr-1" />
                                    {lang === 'ar'
                                        ? 'هذا المستخدم لم يوثّق هاتفه بعد. لا يمكن إرسال كوبون.'
                                        : 'This user has not verified their phone. Cannot send coupon.'}
                                </div>
                            )}

                            {loadingCoupons ? (
                                <div className="p-6 text-center text-slate-500">
                                    <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2" />
                                    {lang === 'ar' ? 'جارِ تحميل الكوبونات...' : 'Loading coupons...'}
                                </div>
                            ) : merchantCoupons.length === 0 ? (
                                <div className="p-6 text-center text-slate-500 italic">
                                    {lang === 'ar' ? 'لا توجد حملات زيارة (بطاقة قَدِّر) نشطة' : 'No active walk-in (Gader Card) campaigns'}
                                </div>
                            ) : (
                                merchantCoupons.map(coupon => {
                                    const couponName = campaignLabel(coupon);

                                    return (
                                        <button
                                            key={coupon.id}
                                            disabled={!isPhoneVerified || grantingId === coupon.id}
                                            onClick={() => handleGrantCoupon(coupon)}
                                            className="w-full flex items-center justify-between p-4 border-b last:border-0 hover:bg-indigo-50 transition-colors group disabled:opacity-50 disabled:cursor-not-allowed"
                                        >
                                            <div className="flex items-center gap-3">
                                                <div className="w-8 h-8 rounded-full bg-indigo-100 text-indigo-600 flex items-center justify-center group-hover:scale-110 transition-transform">
                                                    <Gift className="w-4 h-4" />
                                                </div>
                                                <div className="text-left">
                                                    <span className="font-semibold text-slate-800 block">{couponName}</span>
                                                    <span className="text-xs text-slate-400">{coupon.businesses?.name}</span>
                                                </div>
                                            </div>
                                            {grantingId === coupon.id ? (
                                                <Loader2 className="w-4 h-4 animate-spin text-indigo-500" />
                                            ) : (
                                                <span className="text-xs font-semibold bg-indigo-50 text-indigo-700 px-2 py-1 rounded-full">
                                                    {coupon.remaining_quantity} {lang === 'ar' ? 'متبقي' : 'left'}
                                                </span>
                                            )}
                                        </button>
                                    );
                                })
                            )}
                        </div>
                    ) : (
                        // Default: Grant Recognition button
                        <>
                            {isLivePass && scanResult ? (
                                <button
                                    onClick={() => setShowCouponPicker(true)}
                                    className="w-full bg-gradient-to-r from-emerald-600 to-teal-600 text-white py-3.5 rounded-xl font-bold text-base hover:from-emerald-700 hover:to-teal-700 transition-all shadow-md hover:shadow-lg flex items-center justify-center gap-2"
                                >
                                    <Gift className="w-5 h-5" />
                                    {isAr ? 'منح تقدير' : 'Grant Recognition'}
                                </button>
                            ) : (
                                <button
                                    disabled
                                    className="w-full bg-slate-200 text-slate-400 py-3.5 rounded-xl font-bold text-base flex items-center justify-center gap-2 cursor-not-allowed"
                                >
                                    <Gift className="w-5 h-5" />
                                    {isAr ? 'منح تقدير' : 'Grant Recognition'}
                                </button>
                            )}
                            <p className="text-xs text-slate-400 mt-2">
                                {isLivePass && scanResult
                                    ? (isAr ? 'أرسل كوبون زيارة خلال 10 دقائق من المسح' : 'Send a walk-in coupon within 10 minutes of the scan')
                                    : (isAr ? 'لمنح كوبون، امسح بطاقة قَدِّر الحية للزبون من حساب نشاطك' : 'To grant a coupon, scan the customer\'s live Gader Pass from your business account')}
                            </p>
                        </>
                    )}
                </div>
            </div>

            {/* Powered by Tagdeer */}
            <div className="text-center mt-8">
                <Link href="/" className="text-sm text-slate-400 hover:text-emerald-700 font-medium transition-colors">
                    {lang === 'ar' ? 'مدعوم من تقدير 🦌' : 'Powered by Tagdeer 🦌'}
                </Link>
            </div>
        </div>
    );
}
