'use client';

import { useState, useEffect } from 'react';
import { Upload, CheckCircle2, Copy, Loader2, CreditCard, AlertCircle } from 'lucide-react';
import { supabase as defaultSupabase } from '@/lib/supabaseClient';
import { getPresignedUploadUrl } from '@/app/actions/storage';
import {
    getActivePaymentGateways,
    calculateGatewayAmount,
} from '@/lib/paymentGateways';

/**
 * UpgradeRequestForm — allows merchants to request a subscription tier upgrade
 * using live Admin-configured Libyan payment gateways and direct Cloudflare R2
 * transfer receipt upload.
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
    const [gateways, setGateways] = useState([]);
    const [selectedTier, setSelectedTier] = useState(null);
    const [selectedGatewayId, setSelectedGatewayId] = useState('');
    const [gatewayRef, setGatewayRef] = useState('');
    const [proofUrl, setProofUrl] = useState('');
    const [uploadedFileName, setUploadedFileName] = useState('');
    const [uploadingProof, setUploadingProof] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [showForm, setShowForm] = useState(defaultOpen);
    const [submitted, setSubmitted] = useState(false);
    const [errorMsg, setErrorMsg] = useState('');
    const [copiedField, setCopiedField] = useState('');

    useEffect(() => {
        if (!supabase) return;
        let cancelled = false;

        const fetchSetup = async () => {
            try {
                const [tiersRes, gwRes] = await Promise.all([
                    supabase
                        .from('subscription_tiers')
                        .select('id, name, name_ar, price, description, description_ar, allocations, is_active')
                        .order('price', { ascending: true }),
                    supabase
                        .from('platform_config')
                        .select('value')
                        .eq('key', 'payment_gateways')
                        .maybeSingle(),
                ]);

                if (cancelled) return;

                const activeTiers = (tiersRes.data || []).filter(
                    (t) =>
                        t.is_active !== false &&
                        t.name.toLowerCase() !== (currentTier || '').toLowerCase() &&
                        Number(t.price || 0) > 0
                );
                setTiers(activeTiers);

                const activeGws = getActivePaymentGateways(gwRes.data?.value);
                setGateways(activeGws);
                if (activeGws.length > 0) {
                    setSelectedGatewayId((prev) => prev || activeGws[0].id);
                }
            } catch (err) {
                console.error('[UpgradeRequestForm] setup load error:', err);
            }
        };

        fetchSetup();
        return () => {
            cancelled = true;
        };
    }, [currentTier, supabase]);

    const selectedGateway = gateways.find((g) => g.id === selectedGatewayId) || gateways[0] || null;
    const payable = selectedTier ? calculateGatewayAmount(selectedTier.price, selectedGateway) : null;

    const handleCopy = async (text, key) => {
        if (!text) return;
        try {
            await navigator.clipboard?.writeText(text);
            setCopiedField(key);
            setTimeout(() => setCopiedField(''), 2000);
        } catch {
            // Clipboard unavailable in some contexts
        }
    };

    const handleReceiptFileChange = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;

        if (file.size > 10 * 1024 * 1024) {
            setErrorMsg(isAr ? 'حجم الملف يتجاوز 10 ميجابايت.' : 'File exceeds the 10MB limit.');
            return;
        }

        setErrorMsg('');
        setUploadingProof(true);
        try {
            const { uploadUrl, objectKey } = await getPresignedUploadUrl({
                folder: 'payment_receipts',
                filename: file.name,
                contentType: file.type || 'application/octet-stream',
            });

            const putRes = await fetch(uploadUrl, {
                method: 'PUT',
                headers: { 'Content-Type': file.type || 'application/octet-stream' },
                body: file,
            });

            if (!putRes.ok) {
                throw new Error(`Upload failed (${putRes.status})`);
            }

            // Store private R2 objectKey directly; viewed via authenticated /api/storage/view
            setProofUrl(objectKey);
            setUploadedFileName(file.name);
        } catch (err) {
            console.error('[UpgradeRequestForm] R2 upload error:', err);
            setErrorMsg(
                isAr
                    ? 'تعذر رفع الإيصال حالياً. يمكنك لصق رابط الإيصال أدناه أو المحاولة مجدداً.'
                    : 'Receipt upload failed. You can paste a receipt URL below or retry.'
            );
        } finally {
            setUploadingProof(false);
        }
    };

    const handleSubmit = async () => {
        if (!selectedTier || !selectedGateway) return;
        setErrorMsg('');

        if (!businessId) {
            setErrorMsg(
                isAr
                    ? 'يرجى اختيار أو توثيق نشاط تجاري أولاً قبل إرسال طلب الترقية.'
                    : 'Please select or claim a business before requesting an upgrade.'
            );
            return;
        }

        setSubmitting(true);
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) throw new Error(isAr ? 'يرجى تسجيل الدخول أولاً' : 'Not authenticated');

            const calc = calculateGatewayAmount(selectedTier.price, selectedGateway);

            const { error } = await supabase.from('transactions').insert([
                {
                    owner_id: user.id,
                    business_id: businessId,
                    requested_tier: selectedTier.name,
                    upgrade_from_tier: currentTier || 'Free',
                    amount: calc.amount,
                    currency: calc.currency,
                    exchange_rate: calc.rate !== 1 ? calc.rate : null,
                    duration: '1_month',
                    payment_method: selectedGateway.type || 'manual',
                    payment_gateway: selectedGateway.id,
                    gateway_reference: gatewayRef.trim() || null,
                    proof_url: proofUrl.trim() || null,
                    screenshot_url: proofUrl.trim() || null,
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
            <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-6 text-center animate-in zoom-in-95">
                <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto mb-3" />
                <h3 className="text-lg font-bold text-emerald-600">
                    {isAr ? 'تم إرسال طلب الترقية بنجاح!' : 'Upgrade Request Submitted!'}
                </h3>
                <p className="text-slate-500 text-sm mt-1">
                    {isAr
                        ? 'سيتم مراجعة طلبك من قبل الإدارة وتفعيل باقتك فور التأكيد.'
                        : 'Our team will verify your payment and activate your plan shortly.'}
                </p>
            </div>
        );
    }

    if (!showForm) {
        return (
            <button
                type="button"
                onClick={() => setShowForm(true)}
                className="w-full py-3 bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 text-white font-bold rounded-xl transition-all shadow-lg shadow-indigo-500/20 text-sm"
            >
                {isAr ? '⬆️ ترقية الاشتراك' : '⬆️ Upgrade Subscription'}
            </button>
        );
    }

    return (
        <div className="bg-slate-900 border border-slate-700 rounded-2xl p-6 space-y-5 text-white animate-in slide-in-from-bottom-2">
            <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold flex items-center gap-2">
                    <CreditCard className="w-5 h-5 text-indigo-400" />
                    {isAr ? 'اختر الباقة وطريقة الدفع' : 'Select Plan & Payment Method'}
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
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{errorMsg}</span>
                </div>
            )}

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
                            {isAr && tier.name_ar ? tier.name_ar : tier.name}
                        </div>
                        <div className="text-indigo-400 font-bold mt-1">
                            {tier.price} LYD
                            <span className="text-xs text-slate-400">
                                {isAr ? '/شهر' : '/mo'}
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
                    {/* Step 2: Live Gateway Selector */}
                    {gateways.length > 0 && (
                        <div className="space-y-2">
                            <label className="block text-xs font-semibold text-slate-300">
                                {isAr ? 'طريقة الدفع المتاحة' : 'Available Payment Method'}
                            </label>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                {gateways.map((gw) => (
                                    <button
                                        type="button"
                                        key={gw.id}
                                        onClick={() => setSelectedGatewayId(gw.id)}
                                        className={`p-3 rounded-xl border text-xs font-semibold transition-all text-start ${
                                            selectedGateway?.id === gw.id
                                                ? 'border-emerald-500 bg-emerald-500/15 text-emerald-300'
                                                : 'border-slate-700 bg-slate-800/50 text-slate-300 hover:border-slate-500'
                                        }`}
                                    >
                                        <div>{isAr ? gw.name_ar : gw.name}</div>
                                        <div className="text-[10px] text-slate-400 mt-0.5">{gw.currency}</div>
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Step 3: Dynamic Gateway Instructions */}
                    {selectedGateway && payable && (
                        <div className="bg-blue-500/10 border border-blue-500/25 rounded-xl p-4 space-y-2 text-xs">
                            <p className="font-bold text-blue-300">
                                {isAr
                                    ? `تعليمات الدفع — ${selectedGateway.name_ar}`
                                    : `Payment Instructions — ${selectedGateway.name}`}
                            </p>

                            {selectedGateway.type === 'manual' && (
                                <div className="text-blue-200 space-y-1.5">
                                    {selectedGateway.config?.bank_name && (
                                        <p>
                                            {isAr ? 'المصرف:' : 'Bank:'}{' '}
                                            <strong>{selectedGateway.config.bank_name}</strong>
                                        </p>
                                    )}
                                    {selectedGateway.config?.account_number && (
                                        <div className="flex items-center justify-between gap-2 bg-slate-900/60 px-3 py-1.5 rounded-lg">
                                            <span dir="ltr" className="font-mono text-white">
                                                {selectedGateway.config.account_number}
                                            </span>
                                            <button
                                                type="button"
                                                onClick={() => handleCopy(selectedGateway.config.account_number, 'account')}
                                                className="text-blue-300 hover:text-white inline-flex items-center gap-1"
                                            >
                                                <Copy className="w-3.5 h-3.5" />
                                                {copiedField === 'account' ? (isAr ? 'تم النسخ' : 'Copied') : (isAr ? 'نسخ' : 'Copy')}
                                            </button>
                                        </div>
                                    )}
                                    <p>
                                        {isAr ? 'المبلغ المطلوب:' : 'Amount Due:'}{' '}
                                        <strong>{payable.formatted}</strong>
                                    </p>
                                    {(selectedGateway.config?.instructions_ar || selectedGateway.config?.instructions) && (
                                        <p className="text-slate-300">
                                            {isAr
                                                ? selectedGateway.config.instructions_ar || selectedGateway.config.instructions
                                                : selectedGateway.config.instructions || selectedGateway.config.instructions_ar}
                                        </p>
                                    )}
                                </div>
                            )}

                            {selectedGateway.type === 'crypto' && (
                                <div className="text-blue-200 space-y-1.5">
                                    <p>
                                        {isAr ? 'الشبكة:' : 'Network:'}{' '}
                                        <strong>{selectedGateway.config?.network || 'TRC-20'}</strong>
                                    </p>
                                    {selectedGateway.config?.wallet_address && (
                                        <div className="flex items-center justify-between gap-2 bg-slate-900/60 px-3 py-1.5 rounded-lg">
                                            <span dir="ltr" className="font-mono text-white truncate">
                                                {selectedGateway.config.wallet_address}
                                            </span>
                                            <button
                                                type="button"
                                                onClick={() => handleCopy(selectedGateway.config.wallet_address, 'wallet')}
                                                className="text-blue-300 hover:text-white inline-flex items-center gap-1 shrink-0"
                                            >
                                                <Copy className="w-3.5 h-3.5" />
                                                {copiedField === 'wallet' ? (isAr ? 'تم النسخ' : 'Copied') : (isAr ? 'نسخ' : 'Copy')}
                                            </button>
                                        </div>
                                    )}
                                    <p>
                                        {isAr ? 'المبلغ المطلوب:' : 'Amount Due:'}{' '}
                                        <strong>{payable.formatted}</strong>{' '}
                                        <span className="text-slate-400">
                                            (1 USDT = {payable.rate} LYD)
                                        </span>
                                    </p>
                                </div>
                            )}

                            {selectedGateway.type === 'api' && (
                                <div className="text-blue-200 space-y-1">
                                    <p>
                                        {isAr ? 'المبلغ المطلوب:' : 'Amount Due:'}{' '}
                                        <strong>{payable.formatted}</strong>
                                    </p>
                                    <p className="text-slate-300">
                                        {isAr
                                            ? 'أدخل رقم المرجع بعد إتمام الدفع عبر البوابة الإلكترونية.'
                                            : 'Enter your payment reference after completing online checkout.'}
                                    </p>
                                </div>
                            )}
                        </div>
                    )}

                    {/* Step 4: Transfer Reference & Direct R2 Receipt Upload */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                            <label className="block text-xs text-slate-400 mb-1">
                                {isAr ? 'رقم مرجع التحويل / TxHash (اختياري)' : 'Transfer Reference / TxHash (Optional)'}
                            </label>
                            <input
                                type="text"
                                value={gatewayRef}
                                onChange={(e) => setGatewayRef(e.target.value)}
                                placeholder={isAr ? 'مثال: REF-982341' : 'e.g. REF-982341'}
                                className="w-full px-3 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-white placeholder:text-slate-500 text-sm outline-none focus:border-indigo-500"
                                dir="ltr"
                            />
                        </div>

                        <div>
                            <label className="block text-xs text-slate-400 mb-1">
                                {isAr ? 'رفع صورة الإيصال (R2)' : 'Upload Transfer Receipt (R2)'}
                            </label>
                            <label className="flex items-center justify-center gap-2 w-full px-3 py-2.5 bg-slate-950 border border-dashed border-slate-600 hover:border-indigo-400 rounded-xl text-xs text-slate-300 cursor-pointer transition-colors">
                                {uploadingProof ? (
                                    <>
                                        <Loader2 className="w-4 h-4 animate-spin text-indigo-400" />
                                        <span>{isAr ? 'جاري الرفع...' : 'Uploading...'}</span>
                                    </>
                                ) : uploadedFileName ? (
                                    <>
                                        <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                                        <span className="truncate max-w-[180px] text-emerald-300">{uploadedFileName}</span>
                                    </>
                                ) : (
                                    <>
                                        <Upload className="w-4 h-4 text-indigo-400" />
                                        <span>{isAr ? 'اختر صورة أو PDF' : 'Choose Image or PDF'}</span>
                                    </>
                                )}
                                <input
                                    type="file"
                                    accept="image/*,.pdf"
                                    onChange={handleReceiptFileChange}
                                    disabled={uploadingProof}
                                    className="hidden"
                                />
                            </label>
                        </div>
                    </div>

                    {/* Fallback URL field */}
                    <div>
                        <label className="block text-xs text-slate-400 mb-1">
                            {isAr ? 'أو رابط إيصال الدفع' : 'Or Payment Receipt URL'}
                        </label>
                        <input
                            type="url"
                            value={proofUrl}
                            onChange={(e) => setProofUrl(e.target.value)}
                            placeholder="https://..."
                            className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white placeholder:text-slate-500 focus:border-indigo-500 outline-none text-xs"
                            dir="ltr"
                        />
                    </div>

                    {/* Submit */}
                    <button
                        type="button"
                        onClick={handleSubmit}
                        disabled={submitting || uploadingProof}
                        className="w-full py-3 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-bold rounded-xl transition-all disabled:opacity-50 flex items-center justify-center gap-2 text-sm shadow-lg shadow-emerald-500/20"
                    >
                        {submitting ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                            '📤'
                        )}{' '}
                        {isAr ? 'إرسال طلب الترقية' : 'Submit Upgrade Request'}
                    </button>
                </>
            )}
        </div>
    );
}
