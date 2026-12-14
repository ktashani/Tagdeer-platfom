'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { CheckCircle2, Loader2, QrCode, ShieldCheck, Store, Ticket, AlertCircle } from 'lucide-react';
import { useTagdeer } from '@/context/TagdeerContext';
import { Button } from '@/components/ui/button';

export default function RedeemCouponQrPage() {
    const params = useParams();
    const serial = decodeURIComponent(String(params?.serial || '')).trim().toUpperCase();
    const { user, loading: authLoading, supabase, lang } = useTagdeer();
    const isAr = lang === 'ar';

    const [lookupLoading, setLookupLoading] = useState(true);
    const [coupon, setCoupon] = useState(null);
    const [lookupError, setLookupError] = useState(null);
    const [redeeming, setRedeeming] = useState(false);
    const [redeemSuccess, setRedeemSuccess] = useState(null);
    // P4: Buy X get Y coupons need the cashier to confirm the basket first.
    const [basketPrompt, setBasketPrompt] = useState(null);

    useEffect(() => {
        const inspectCoupon = async () => {
            if (authLoading) return;
            if (!user?.id || !supabase || !serial) {
                setLookupLoading(false);
                return;
            }
            setLookupLoading(true);
            setLookupError(null);
            try {
                const { data, error } = await supabase.rpc('lookup_coupon_for_redemption', {
                    p_lookup: serial,
                });
                if (error) throw error;
                if (!data?.success || !data?.coupon) {
                    setLookupError(data?.error || (isAr ? 'هذا الكوبون لا يتبع لنشاطك التجاري أو غير صالح' : 'Coupon does not belong to your business or is invalid'));
                } else {
                    setCoupon(data.coupon);
                }
            } catch (err) {
                setLookupError(err.message || (isAr ? 'تعذر التحقق من الكوبون' : 'Unable to verify coupon'));
            } finally {
                setLookupLoading(false);
            }
        };
        inspectCoupon();
    }, [authLoading, user?.id, supabase, serial, isAr]);

    const handleRedeem = async () => {
        if (!coupon || !supabase) return;
        const basketConfirmed = Boolean(basketPrompt);
        setRedeeming(true);
        setLookupError(null);
        try {
            const { data, error } = await supabase.rpc('redeem_coupon', {
                p_serial_code: coupon.serial_code,
                p_merchant_id: coupon.business_id,
                ...(basketConfirmed ? { p_basket_confirmed: true } : {}),
            });
            if (error) throw error;
            if (data?.error_code === 'basket_confirmation_required') {
                setBasketPrompt(data.error || data.message);
                return;
            }
            if (!data?.success) {
                throw new Error(data?.error || data?.message || 'Redemption failed');
            }
            setRedeemSuccess(data);
        } catch (err) {
            setLookupError(err.message || (isAr ? 'فشل استخدام الكوبون' : 'Redemption failed'));
        } finally {
            setRedeeming(false);
        }
    };

    const formatOffer = (c) => {
        if (!c) return '';
        if (c.offer_type === 'free_item') return c.item_name || c.title || (isAr ? 'هدية مجانية' : 'Free Item');
        return `${c.discount_value}${c.offer_type === 'percentage' ? '%' : ' LYD'} Off`;
    };

    return (
        <div className="min-h-[75vh] flex items-center justify-center px-4 py-12" dir={isAr ? 'rtl' : 'ltr'}>
            <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-xl p-6 sm:p-8 space-y-6">
                <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                        <QrCode className="w-6 h-6" />
                    </div>
                    <div>
                        <h1 className="text-xl font-black text-slate-900 dark:text-white">
                            {isAr ? 'تفعيل واستخدام كوبون تقدير' : 'Redeem Tagdeer Coupon'}
                        </h1>
                        <p className="text-xs font-mono text-slate-500 mt-0.5">{serial || '—'}</p>
                    </div>
                </div>

                {authLoading || lookupLoading ? (
                    <div className="py-10 flex flex-col items-center gap-3 text-slate-500">
                        <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
                        <span className="text-sm">{isAr ? 'جارٍ فحص الكوبون...' : 'Checking coupon...'}</span>
                    </div>
                ) : redeemSuccess ? (
                    <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-6 text-center space-y-3">
                        <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
                        <h2 className="text-lg font-extrabold text-emerald-900">
                            {isAr ? 'تم خصم واستخدام الكوبون بنجاح!' : 'Coupon Redeemed Successfully!'}
                        </h2>
                        <p className="text-sm text-emerald-700">
                            {redeemSuccess.business_name} • +{redeemSuccess.points_awarded} {isAr ? 'قَدْر للعميل' : 'Gader awarded to customer'}
                        </p>
                        <Link href="/merchant/coupons" className="inline-block pt-2">
                            <Button variant="outline">{isAr ? 'العودة إلى الكوبونات' : 'Back to Coupons'}</Button>
                        </Link>
                    </div>
                ) : !user?.id ? (
                    <div className="space-y-4 text-center bg-slate-50 dark:bg-slate-800/50 rounded-2xl p-6 border border-slate-200 dark:border-slate-700">
                        <Ticket className="w-10 h-10 text-indigo-500 mx-auto" />
                        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                            {isAr
                                ? 'هذا الرمز مخصص لمسح واستخدام الكوبونات في متجر الشريك. إذا كنت صاحب النشاط التجاري، سجّل دخولك بحساب الشريك لتفعيل الخصم.'
                                : 'This QR code is for merchant checkout verification. Sign in with your verified Merchant account to confirm and redeem this coupon.'}
                        </p>
                        <Link href={`/merchant/login?next=${encodeURIComponent(`/redeem/${serial}`)}`} className="block">
                            <Button className="w-full rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold">
                                {isAr ? 'تسجيل دخول الشريك لتفعيل الكوبون' : 'Merchant Sign In to Redeem'}
                            </Button>
                        </Link>
                    </div>
                ) : lookupError ? (
                    <div className="space-y-4 bg-amber-50 border border-amber-200 rounded-2xl p-5 text-amber-900 text-sm">
                        <div className="flex items-start gap-2.5">
                            <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                            <p>{lookupError}</p>
                        </div>
                        <div className="flex gap-2">
                            <Link href="/wallet" className="flex-1">
                                <Button variant="outline" className="w-full">{isAr ? 'كوبوناتي' : 'My coupons'}</Button>
                            </Link>
                            <Link href="/merchant/verify" className="flex-1">
                                <Button className="w-full bg-slate-900 text-white">{isAr ? 'التحقق اليدوي' : 'Merchant Verify'}</Button>
                            </Link>
                        </div>
                    </div>
                ) : coupon ? (
                    <div className="space-y-5">
                        <div className="rounded-2xl bg-gradient-to-br from-indigo-600 to-blue-700 p-5 text-white space-y-2">
                            <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-indigo-100">
                                <Store className="w-4 h-4" />
                                <span>{coupon.business_name}</span>
                            </div>
                            <div className="text-3xl font-black">{formatOffer(coupon)}</div>
                            {coupon.holder_name && (
                                <div className="text-xs text-indigo-100 flex items-center gap-1.5">
                                    <ShieldCheck className="w-4 h-4" />
                                    <span>{coupon.holder_name} ({coupon.holder_tier || 'Bronze'})</span>
                                </div>
                            )}
                        </div>

                        {coupon.status === 'ACTIVE' && basketPrompt && (
                            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-sm" data-testid="basket-check">
                                {isAr ? 'تأكد من السلة أولاً. ' : 'Check the basket first. '}{basketPrompt}
                            </div>
                        )}
                        {coupon.status === 'ACTIVE' ? (
                            <Button
                                type="button"
                                onClick={handleRedeem}
                                disabled={redeeming}
                                className="w-full py-6 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-base"
                            >
                                {redeeming ? (
                                    <><Loader2 className="w-5 h-5 animate-spin mr-2" /> {isAr ? 'جارٍ التفعيل...' : 'Redeeming...'}</>
                                ) : (
                                    basketPrompt
                                        ? (isAr ? '✓ تم التأكد من السلة، استخدم الكوبون' : '✓ Basket confirmed, redeem')
                                        : (isAr ? '✓ تأكيد استخدام وخصم الكوبون' : '✓ Confirm & Redeem Coupon')
                                )}
                            </Button>
                        ) : (
                            <div className="p-4 rounded-xl bg-slate-100 text-slate-700 text-sm text-center font-semibold">
                                {isAr
                                    ? `حالة الكوبون الحالية: ${coupon.status === 'REDEEMED' ? 'مستخدم مسبقاً' : 'منتهي الصلاحية'}`
                                    : `Current coupon status: ${coupon.status}`}
                            </div>
                        )}
                    </div>
                ) : null}
            </div>
        </div>
    );
}
