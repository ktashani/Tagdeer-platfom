'use client';

import { useState, useRef, useEffect } from 'react';
import { supabase } from '@/lib/supabaseClient';

/**
 * Merchant Coupon Verification Page
 * Looks up coupons by serial code (TAG-XXX-YYYYYY) or UUID and redeems via redeem_coupon RPC.
 */
export default function MerchantVerifyPage() {
    const [couponId, setCouponId] = useState('');
    const [couponData, setCouponData] = useState(null);
    const [loading, setLoading] = useState(false);
    const [verifying, setVerifying] = useState(false);
    const [result, setResult] = useState(null);
    const [error, setError] = useState(null);
    // P4: Buy X get Y coupons need the cashier to confirm the basket first.
    const [basketPrompt, setBasketPrompt] = useState(null);
    const [recentVerifications, setRecentVerifications] = useState([]);
    const inputRef = useRef(null);

    useEffect(() => {
        const fetchRecent = async () => {
            if (!supabase) return;
            const { data: user } = await supabase.auth.getUser();
            if (!user?.user) return;

            const { data, error: recentErr } = await supabase.rpc('get_recent_merchant_redemptions', {
                p_limit: 10,
            });

            if (!recentErr && Array.isArray(data)) {
                setRecentVerifications(data);
            }
        };
        fetchRecent();
    }, [result]);

    const formatDiscount = (item) => {
        if (!item) return '';
        if (item.offer_type === 'free_item') {
            return item.item_name || item.title || 'هدية مجانية';
        }
        if (item.offer_type === 'percentage') {
            return `${item.discount_value}%`;
        }
        return `${item.discount_value} د.ل`;
    };

    const handleLookup = async () => {
        if (!couponId.trim() || !supabase) return;
        setLoading(true);
        setError(null);
        setCouponData(null);
        setResult(null);

        try {
            const { data, error: rpcErr } = await supabase.rpc('lookup_coupon_for_redemption', {
                p_lookup: couponId.trim(),
            });

            if (rpcErr) throw rpcErr;
            if (!data?.success || !data?.coupon) {
                setError(data?.error || 'لم يتم العثور على الكوبون ضمن حملات نشاطك');
                return;
            }
            setCouponData(data.coupon);
        } catch (err) {
            setError(err.message || 'خطأ في البحث');
        } finally {
            setLoading(false);
        }
    };

    const handleVerify = async () => {
        if (!couponData || !supabase) return;
        const basketConfirmed = Boolean(basketPrompt);
        setVerifying(true);
        setError(null);

        try {
            const { data, error: rpcErr } = await supabase.rpc('redeem_coupon', {
                p_serial_code: couponData.serial_code,
                p_merchant_id: couponData.business_id,
                ...(basketConfirmed ? { p_basket_confirmed: true } : {}),
            });
            if (rpcErr) throw rpcErr;
            if (data?.error_code === 'basket_confirmation_required') {
                setBasketPrompt(data.error || data.message);
                return;
            }
            if (!data?.success) {
                throw new Error(data?.error || data?.message || 'فشل في التحقق');
            }
            setBasketPrompt(null);

            setResult(data);
            setCouponData(null);
            setCouponId('');
        } catch (err) {
            setError(err.message || 'فشل في التحقق');
        } finally {
            setVerifying(false);
        }
    };

    const statusLabels = {
        ACTIVE: { label: 'نشط', color: 'bg-emerald-100 text-emerald-800' },
        REDEEMED: { label: 'مستخدم', color: 'bg-slate-100 text-slate-600' },
        EXPIRED: { label: 'منتهي', color: 'bg-red-100 text-red-700' },
    };

    return (
        <div className="max-w-2xl mx-auto space-y-6 animate-in fade-in duration-500">
            <div>
                <h1 className="text-2xl font-bold text-white">التحقق من الكوبون</h1>
                <p className="text-slate-400 mt-1">أدخل رمز الكوبون (مثل TAG-XXX-YYYYYY) أو امسح رمز QR للتحقق واستخدامه</p>
            </div>

            <div className="bg-slate-800/50 backdrop-blur-sm border border-slate-700 rounded-2xl p-6">
                <label className="block text-sm font-medium text-slate-300 mb-2">رمز الكوبون</label>
                <div className="flex gap-3">
                    <input
                        ref={inputRef}
                        type="text"
                        value={couponId}
                        onChange={(e) => setCouponId(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && handleLookup()}
                        placeholder="TAG-XXX-YYYYYY"
                        className="flex-1 px-4 py-3 bg-slate-900/50 border border-slate-600 rounded-xl text-white placeholder:text-slate-500 focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none transition-all text-sm font-mono"
                        dir="ltr"
                    />
                    <button
                        type="button"
                        onClick={handleLookup}
                        disabled={loading || !couponId.trim()}
                        className="px-6 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl transition-colors disabled:opacity-50 flex items-center gap-2 text-sm"
                    >
                        {loading ? (
                            <div className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent" />
                        ) : '🔍'} بحث
                    </button>
                </div>
            </div>

            {error && (
                <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-4 text-red-400 text-sm">
                    ⚠️ {error}
                </div>
            )}

            {result && (
                <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-6 text-center animate-in zoom-in-95 duration-300">
                    <div className="text-4xl mb-3">✅</div>
                    <h3 className="text-lg font-bold text-emerald-400">تم استخدام الكوبون بنجاح!</h3>
                    <p className="text-emerald-300/80 text-sm mt-1">
                        {result.business_name} — {new Date(result.verified_at || Date.now()).toLocaleString('ar-LY')}
                    </p>
                    {result.points_awarded && (
                        <p className="text-xs text-emerald-400 font-bold mt-2">
                            +{result.points_awarded} قَدْر مُنحت للعميل {result.hot_coupon ? '🔥 (كوبون ساخن خلال 48 ساعة)' : ''}
                        </p>
                    )}
                </div>
            )}

            {couponData && (
                <div className="bg-slate-800/50 backdrop-blur-sm border border-slate-700 rounded-2xl p-6 space-y-4 animate-in slide-in-from-bottom-2 duration-300">
                    <h3 className="text-lg font-bold text-white flex items-center gap-2">
                        🎟️ تفاصيل الكوبون
                    </h3>

                    <div className="grid grid-cols-2 gap-4 text-sm">
                        <div>
                            <span className="text-slate-400 block mb-1">الرمز</span>
                            <span className="text-white font-mono">{couponData.serial_code}</span>
                        </div>
                        <div>
                            <span className="text-slate-400 block mb-1">العرض / الخصم</span>
                            <span className="text-white font-bold">{formatDiscount(couponData)}</span>
                        </div>
                        <div>
                            <span className="text-slate-400 block mb-1">الحالة</span>
                            <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${statusLabels[couponData.status]?.color || 'bg-slate-100 text-slate-600'}`}>
                                {statusLabels[couponData.status]?.label || couponData.status}
                            </span>
                        </div>
                        <div>
                            <span className="text-slate-400 block mb-1">تاريخ الإصدار</span>
                            <span className="text-white text-xs">{new Date(couponData.created_at).toLocaleDateString('ar-LY')}</span>
                        </div>
                        {couponData.holder_name && (
                            <div>
                                <span className="text-slate-400 block mb-1">حامل البطاقة</span>
                                <span className="text-white text-xs">{couponData.holder_name} ({couponData.holder_tier || 'Bronze'})</span>
                            </div>
                        )}
                        {couponData.valid_until && (
                            <div>
                                <span className="text-slate-400 block mb-1">صالح حتى</span>
                                <span className="text-white text-xs">{new Date(couponData.valid_until).toLocaleDateString('ar-LY')}</span>
                            </div>
                        )}
                    </div>

                    {couponData.merchant_verified_at || couponData.redeemed_at ? (
                        <div className="text-amber-400 text-sm bg-amber-500/10 border border-amber-500/20 rounded-lg p-3">
                            ⚠️ تم استخدام هذا الكوبون مسبقاً في {new Date(couponData.merchant_verified_at || couponData.redeemed_at).toLocaleString('ar-LY')}
                        </div>
                    ) : couponData.status === 'ACTIVE' ? (
                        <>
                        {basketPrompt && (
                            <div className="text-amber-300 text-sm bg-amber-500/10 border border-amber-500/20 rounded-lg p-3" data-testid="basket-check">
                                🧺 تأكد من السلة أولاً. {basketPrompt}
                            </div>
                        )}
                        <button
                            type="button"
                            onClick={handleVerify}
                            disabled={verifying}
                            className="w-full py-3 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-bold rounded-xl transition-all disabled:opacity-50 flex items-center justify-center gap-2 text-sm shadow-lg shadow-emerald-500/20"
                        >
                            {verifying ? (
                                <div className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent" />
                            ) : '✓'} {basketPrompt ? 'تم التأكد من السلة، استخدم الكوبون' : 'تأكيد التحقق واستخدام الكوبون'}
                        </button>
                        </>
                    ) : (
                        <div className="text-slate-400 text-sm text-center p-3 bg-slate-700/30 rounded-lg">
                            هذا الكوبون {couponData.status === 'REDEEMED' ? 'مستخدم بالفعل' : 'منتهي الصلاحية'}
                        </div>
                    )}
                </div>
            )}

            {recentVerifications.length > 0 && (
                <div className="bg-slate-800/50 backdrop-blur-sm border border-slate-700 rounded-2xl p-6">
                    <h3 className="text-sm font-bold text-slate-300 mb-3">آخر التحققات</h3>
                    <div className="space-y-2">
                        {recentVerifications.map(v => (
                            <div key={v.id} className="flex items-center justify-between text-xs text-slate-400 py-2 border-b border-slate-700/50 last:border-0">
                                <span className="font-mono text-slate-300">{v.serial_code}</span>
                                <span>{formatDiscount(v)}</span>
                                <span className="text-emerald-400">
                                    {new Date(v.merchant_verified_at || v.redeemed_at).toLocaleDateString('ar-LY', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                                </span>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}
