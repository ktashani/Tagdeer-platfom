'use client';

import { useState, useEffect } from 'react';
import { CheckCircle2, Loader2, Sparkles, AlertCircle, PhoneCall } from 'lucide-react';
import { supabase as defaultSupabase } from '@/lib/supabaseClient';
import { planLabel, planRequest, upgradeOptions, yearlyPrice } from '@/lib/plans';

/**
 * UpgradeRequestForm — Request-Only subscription onboarding.
 * Merchants select their desired plan and submit a subscription request with NO
 * upfront payment method or receipt required. The request lands in Admin Financials
 * so the Tagdeer team can contact the merchant to complete onboarding & activation.
 */
export default function UpgradeRequestForm({
    currentTier,
    businessId,
    onSuccess,
    lang = 'ar',
    defaultOpen = false,
    supabaseClient = null,
}) {
    const supabase = supabaseClient || defaultSupabase;
    const isAr = lang === 'ar';

    const [tiers, setTiers] = useState([]);
    const [selectedTier, setSelectedTier] = useState(null);
    const [cycle, setCycle] = useState('monthly');
    const [contactNote, setContactNote] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [showForm, setShowForm] = useState(defaultOpen);
    const [submitted, setSubmitted] = useState(false);
    const [errorMsg, setErrorMsg] = useState('');

    useEffect(() => {
        if (!supabase) return;
        let cancelled = false;

        const fetchTiers = async () => {
            try {
                // One plan list: platform_config.tier_pricing (admin settings).
                const { data } = await supabase
                    .from('platform_config')
                    .select('value')
                    .eq('key', 'tier_pricing')
                    .maybeSingle();

                if (cancelled) return;
                setTiers(upgradeOptions(Array.isArray(data?.value) ? data.value : [], currentTier));
            } catch (err) {
                console.error('[UpgradeRequestForm] tier load error:', err);
            }
        };

        fetchTiers();
        return () => {
            cancelled = true;
        };
    }, [currentTier, supabase]);

    const handleSubmit = async () => {
        if (!selectedTier) return;
        setErrorMsg('');

        if (!businessId) {
            setErrorMsg(
                isAr
                    ? 'يرجى اختيار أو توثيق نشاط تجاري أولاً قبل إرسال طلب الاشتراك.'
                    : 'Please select or claim a business before submitting a subscription request.'
            );
            return;
        }

        setSubmitting(true);
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) throw new Error(isAr ? 'يرجى تسجيل الدخول أولاً' : 'Not authenticated');

            const { error } = await supabase.from('transactions').insert([
                {
                    owner_id: user.id,
                    business_id: businessId,
                    ...planRequest(selectedTier, cycle),
                    upgrade_from_tier: currentTier || 'Free',
                    currency: 'LYD',
                    exchange_rate: null,
                    payment_method: 'contact_request',
                    payment_gateway: 'contact_sales',
                    gateway_reference: contactNote.trim() || null,
                    proof_url: null,
                    screenshot_url: null,
                    status: 'pending',
                },
            ]);

            if (error) throw error;
            setSubmitted(true);
            if (onSuccess) onSuccess();
        } catch (err) {
            console.error('[UpgradeRequestForm] submit error:', err);
            setErrorMsg(
                (isAr ? 'فشل في إرسال الطلب: ' : 'Failed to submit request: ') + err.message
            );
        } finally {
            setSubmitting(false);
        }
    };

    if (submitted) {
        return (
            <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-6 text-center animate-in zoom-in-95 space-y-2">
                <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
                <h3 className="text-lg font-bold text-emerald-700">
                    {isAr ? 'تم استلام طلب الاشتراك بنجاح!' : 'Subscription Request Received!'}
                </h3>
                <p className="text-slate-600 text-sm max-w-md mx-auto leading-relaxed">
                    {isAr
                        ? 'لا يُطلب أي دفع إلكتروني حالياً — سيتواصل معك فريق تقدير قريباً لإتمام الإجراءات وتفعيل باقتك.'
                        : 'No online payment is required right now — the Tagdeer team will contact you shortly to arrange onboarding and activate your plan.'}
                </p>
            </div>
        );
    }

    if (!showForm) {
        return (
            <button
                type="button"
                onClick={() => setShowForm(true)}
                className="w-full py-3 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-bold rounded-xl transition-all shadow-lg shadow-emerald-500/20 text-sm"
            >
                {isAr ? '⬆️ طلب ترقية الاشتراك' : '⬆️ Request Plan Upgrade'}
            </button>
        );
    }

    return (
        <div className="bg-slate-900 border border-slate-700 rounded-2xl p-6 space-y-5 text-white animate-in slide-in-from-bottom-2">
            <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-indigo-400" aria-hidden="true" />
                    {isAr ? 'اختر الباقة المطلوبة' : 'Select Your Desired Plan'}
                </h3>
                <button
                    type="button"
                    onClick={() => setShowForm(false)}
                    className="text-slate-400 hover:text-slate-200 text-sm"
                    aria-label="Close upgrade form"
                >
                    ✕
                </button>
            </div>

            {errorMsg && (
                <div className="bg-red-500/10 border border-red-500/30 text-red-300 rounded-xl p-3 text-xs flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{errorMsg}</span>
                </div>
            )}

            {/* Monthly or yearly (yearly = 12 months for the price of 10) */}
            <div className="flex gap-2 bg-slate-800/60 p-1 rounded-xl" role="group" aria-label={isAr ? 'مدة الدفع' : 'Billing period'}>
                {['monthly', 'yearly'].map((c) => (
                    <button
                        type="button"
                        key={c}
                        onClick={() => setCycle(c)}
                        aria-pressed={cycle === c}
                        className={`flex-1 py-2 rounded-lg text-xs font-bold transition-all ${cycle === c ? 'bg-indigo-600 text-white' : 'text-slate-300 hover:text-white'}`}
                    >
                        {c === 'monthly'
                            ? (isAr ? 'شهري' : 'Monthly')
                            : (isAr ? 'سنوي (شهران مجاناً)' : 'Yearly (2 months free)')}
                    </button>
                ))}
            </div>

            {/* Step 1: Tier Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {tiers.map((tier) => (
                    <button
                        type="button"
                        key={tier.id}
                        onClick={() => setSelectedTier(tier)}
                        className={`p-4 rounded-xl border-2 text-start transition-all ${
                            selectedTier?.id === tier.id
                                ? 'border-indigo-500 bg-indigo-500/15'
                                : 'border-slate-700 hover:border-slate-500 bg-slate-800/50'
                        }`}
                    >
                        <div className="font-bold text-white text-sm">
                            {planLabel(tier, isAr ? 'ar' : 'en')}
                        </div>
                        <div className="text-indigo-400 font-bold mt-1">
                            {cycle === 'yearly' ? yearlyPrice(tier) : tier.price} LYD
                            <span className="text-xs text-slate-400">
                                {cycle === 'yearly' ? (isAr ? '/سنة' : '/yr') : (isAr ? '/شهر' : '/mo')}
                            </span>
                        </div>
                        {(tier.description_ar || tier.description) && (
                            <p className="text-xs text-slate-400 mt-2 line-clamp-2">
                                {isAr && tier.description_ar ? tier.description_ar : tier.description}
                            </p>
                        )}
                    </button>
                ))}
            </div>

            {selectedTier && (
                <>
                    {/* Step 2: Concierge No-Upfront-Payment Notice */}
                    <div className="bg-sky-500/10 border border-sky-500/25 rounded-xl p-4 flex items-start gap-3 text-xs">
                        <PhoneCall className="w-5 h-5 text-sky-400 shrink-0 mt-0.5" aria-hidden="true" />
                        <div className="space-y-1">
                            <p className="font-bold text-sky-200">
                                {isAr
                                    ? 'بدون دفع إلكتروني حالياً — سيتواصل معك فريقنا'
                                    : 'No Upfront Payment Required — We Will Contact You'}
                            </p>
                            <p className="text-sky-100/80 leading-relaxed">
                                {isAr
                                    ? `سيتم تسجيل طلب اشتراكك في باقة ${planLabel(selectedTier, 'ar')} (${cycle === 'yearly' ? `${yearlyPrice(selectedTier)} د.ل/سنة` : `${selectedTier.price} د.ل/شهر`}) دون الحاجة لإدخال وسيلة دفع أو رفع إيصال. سيتواصل معك فريق تقدير مباشرة لإتمام الإجراءات والتفعيل.`
                                    : `Your request for ${planLabel(selectedTier, 'en')} (${cycle === 'yearly' ? `${yearlyPrice(selectedTier)} LYD/yr` : `${selectedTier.price} LYD/mo`}) will be logged with no payment method or receipt required. Our team will reach out directly to finalize activation.`}
                            </p>
                        </div>
                    </div>

                    {/* Optional Preferred Contact / WhatsApp Note */}
                    <div>
                        <label htmlFor="upgrade-contact-note" className="block text-xs text-slate-300 mb-1.5">
                            {isAr
                                ? 'رقم واتساب أو ملاحظة للتواصل (اختياري)'
                                : 'Preferred WhatsApp / Phone or Note (Optional)'}
                        </label>
                        <input
                            id="upgrade-contact-note"
                            type="text"
                            maxLength={160}
                            value={contactNote}
                            onChange={(e) => setContactNote(e.target.value)}
                            placeholder={
                                isAr
                                    ? 'مثال: +218 91 XXX XXXX — يفضل التواصل مساءً'
                                    : 'e.g. +218 91 XXX XXXX — prefer afternoon call'
                            }
                            className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-white placeholder:text-slate-500 text-sm outline-none focus:border-indigo-500"
                        />
                    </div>

                    {/* Submit Request */}
                    <button
                        type="button"
                        onClick={handleSubmit}
                        disabled={submitting}
                        className="w-full py-3 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-bold rounded-xl transition-all disabled:opacity-50 flex items-center justify-center gap-2 text-sm shadow-lg shadow-emerald-500/20"
                    >
                        {submitting ? (
                            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        ) : (
                            '📩'
                        )}{' '}
                        {isAr ? 'إرسال طلب الاشتراك' : 'Submit Subscription Request'}
                    </button>
                </>
            )}
        </div>
    );
}
