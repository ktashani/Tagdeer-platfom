'use client';

import { useEffect, useState } from 'react';
import { useTagdeer } from '@/context/TagdeerContext';
import { Button } from '@/components/ui/button';
import { Store, UploadCloud, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import { PhoneVerifyPrompt } from '@/components/Auth/PhoneVerifyPrompt';
import { getPresignedUploadUrl } from '@/app/actions/storage';
import { claimErrorMessage, clearInviteIntent } from '@/lib/businessClaims';
import { merchantBase, merchantDashboardPath } from '@/lib/merchantPaths';
import { offerClaimNote } from '@/lib/planOffers';

/**
 * Claim a business with an invite link an admin made (claim review step C).
 * In person: verify the phone, confirm, and the business is yours.
 * Remote: verify the phone and send a licence or shop-front photo for review.
 */
export default function ClaimInvitePanel({ token, onDone }) {
    const { supabase, user, loading, lang, isRTL, showToast } = useTagdeer();
    const ar = lang === 'ar';

    const [info, setInfo] = useState(null);
    const [phoneVerified, setPhoneVerified] = useState(null);
    const [showPhoneVerify, setShowPhoneVerify] = useState(false);
    const [proofType, setProofType] = useState('licence');
    const [claimCode, setClaimCode] = useState('');
    const [file, setFile] = useState(null);
    const [busy, setBusy] = useState(false);
    const [done, setDone] = useState(null); // 'approved' | 'pending'
    const [error, setError] = useState('');

    useEffect(() => {
        if (!supabase || !token) return;
        let cancelled = false;
        supabase.rpc('claim_invite_info', { p_token: token }).then(({ data }) => {
            if (!cancelled) setInfo(data || { status: 'not_found' });
        });
        return () => { cancelled = true; };
    }, [supabase, token]);

    useEffect(() => {
        if (!supabase || !user?.id) return;
        let cancelled = false;
        supabase.from('profiles').select('phone_verified').eq('id', user.id).maybeSingle()
            .then(({ data }) => { if (!cancelled) setPhoneVerified(data?.phone_verified === true); });
        return () => { cancelled = true; };
    }, [supabase, user?.id]);

    useEffect(() => {
        if (!supabase || !user?.id || !info?.business_id || info.mode !== 'remote') return;
        let cancelled = false;
        supabase.rpc('claim_code_for', { p_business_id: info.business_id })
            .then(({ data }) => { if (!cancelled) setClaimCode(typeof data === 'string' ? data : ''); });
        return () => { cancelled = true; };
    }, [supabase, user?.id, info?.business_id, info?.mode]);

    const leave = () => {
        clearInviteIntent();
        if (onDone) onDone();
    };

    const openDashboard = () => {
        clearInviteIntent();
        // A full load, so the new owner's role and business are read again.
        window.location.href = merchantDashboardPath(null, window.location.pathname);
    };

    const redeem = async () => {
        setError('');
        if (phoneVerified === false) {
            setShowPhoneVerify(true);
            return;
        }
        setBusy(true);
        try {
            const args = { p_token: token };
            if (info.mode === 'remote') {
                if (!file) throw new Error(ar ? 'اختر صورة أو ملفاً أولاً.' : 'Choose a photo or file first.');
                const upload = await getPresignedUploadUrl({
                    folder: 'merchant_documents',
                    filename: file.name,
                    contentType: file.type || 'application/octet-stream',
                });
                if (!upload?.success || !upload.uploadUrl) throw new Error(ar ? 'تعذر رفع الملف.' : 'We could not upload the file.');
                const res = await fetch(upload.uploadUrl, {
                    method: 'PUT',
                    body: file,
                    headers: { 'Content-Type': file.type || 'application/octet-stream' },
                });
                if (!res.ok) throw new Error(ar ? 'تعذر رفع الملف.' : 'We could not upload the file.');
                Object.assign(args, {
                    p_document_url: upload.objectKey,
                    p_file_size: file.size,
                    p_mime_type: file.type || 'application/octet-stream',
                    p_proof_type: proofType,
                });
            }
            const { data, error: rpcError } = await supabase.rpc('redeem_claim_invite', args);
            if (rpcError) throw new Error(claimErrorMessage(rpcError, lang));
            clearInviteIntent();
            setDone(data?.status === 'approved' ? 'approved' : 'pending');
        } catch (e) {
            setError(e.message || (ar ? 'حدث خطأ. حاول مرة أخرى.' : 'Something went wrong. Please try again.'));
        } finally {
            setBusy(false);
        }
    };

    const shell = (children) => (
        <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-6" dir={isRTL ? 'rtl' : 'ltr'}>
            <PhoneVerifyPrompt
                isOpen={showPhoneVerify}
                onClose={() => setShowPhoneVerify(false)}
                onVerified={() => {
                    setPhoneVerified(true);
                    setShowPhoneVerify(false);
                    if (showToast) showToast(ar ? 'تم تأكيد رقم هاتفك.' : 'Your phone number is verified.');
                }}
            />
            <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl shadow-xl border border-slate-100 dark:border-slate-800 p-8">
                {children}
            </div>
        </div>
    );

    if (!info) {
        return shell(<div className="flex justify-center py-10"><Loader2 className="w-8 h-8 animate-spin text-emerald-600" /></div>);
    }

    if (!loading && !user) {
        const loginHref = `${merchantBase(typeof window !== 'undefined' ? window.location.pathname : '')}/login?invite=${token}`;
        return shell(
            <div className="text-center">
                <Store className="w-12 h-12 text-emerald-600 mx-auto mb-4" />
                <p className="font-semibold mb-6">{ar ? `سجّل الدخول لتوثيق ${info.business_name || 'نشاطك'}.` : `Sign in to claim ${info.business_name || 'your business'}.`}</p>
                <Button onClick={() => { window.location.href = loginHref; }} className="rounded-full px-8 bg-emerald-600">{ar ? 'تسجيل الدخول' : 'Sign in'}</Button>
            </div>
        );
    }

    if (done) {
        return shell(
            <div className="text-center">
                <CheckCircle2 className="w-14 h-14 text-emerald-600 mx-auto mb-4" />
                <h2 className="text-xl font-bold mb-2">
                    {done === 'approved'
                        ? (ar ? `أصبحت مالك ${info.business_name}` : `You now own ${info.business_name}`)
                        : (ar ? 'وصلنا طلبك' : 'We have your claim')}
                </h2>
                <p className="text-slate-500 mb-6">
                    {done === 'approved'
                        ? (ar ? 'افتح لوحة التاجر لتبدأ.' : 'Open your merchant dashboard to get started.')
                        : (ar ? 'يراجع فريق تقدير الإثبات ويرسل لك إشعاراً بالنتيجة.' : 'The Tagdeer team will check your proof and notify you.')}
                </p>
                <Button onClick={openDashboard} className="rounded-full px-8 bg-emerald-600">{ar ? 'لوحة التاجر' : 'Merchant dashboard'}</Button>
            </div>
        );
    }

    if (info.status !== 'valid') {
        const msg = {
            used: ar ? 'تم استخدام رابط التوثيق هذا من قبل.' : 'This claim link was already used.',
            cancelled: ar ? 'تم إلغاء رابط التوثيق هذا.' : 'This claim link was cancelled.',
            expired: ar ? 'انتهت صلاحية رابط التوثيق هذا.' : 'This claim link has expired.',
            claimed: ar ? 'لهذا النشاط مالك مؤكد بالفعل.' : 'This business already has a confirmed owner.',
        }[info.status] || (ar ? 'رابط التوثيق هذا غير صالح.' : 'This claim link is not valid.');
        return shell(
            <div className="text-center">
                <AlertCircle className="w-12 h-12 text-amber-500 mx-auto mb-4" />
                <p className="font-semibold mb-2">{msg}</p>
                <p className="text-sm text-slate-500 mb-6">{ar ? 'تواصل مع فريق تقدير لطلب رابط جديد، أو وثّق نشاطك من صفحته.' : 'Contact the Tagdeer team for a new link, or claim your business from its page.'}</p>
                <Button variant="outline" onClick={leave} className="rounded-full">{ar ? 'متابعة' : 'Continue'}</Button>
            </div>
        );
    }

    const remote = info.mode === 'remote';

    return shell(
        <div>
            <div className="flex items-center gap-3 mb-6">
                <div className="w-12 h-12 bg-emerald-100 dark:bg-emerald-900/40 rounded-2xl flex items-center justify-center text-emerald-700"><Store className="w-6 h-6" /></div>
                <div>
                    <div className="text-xs font-semibold text-emerald-600 uppercase tracking-wider">{ar ? 'رابط توثيق' : 'Claim link'}</div>
                    <h2 className="text-xl font-bold">{info.business_name}</h2>
                    {info.region && <div className="text-xs text-slate-500">{info.region}</div>}
                </div>
            </div>

            {info.offer && (
                <div className="mb-5 p-4 rounded-2xl bg-indigo-50 dark:bg-indigo-900/20 border border-indigo-200 dark:border-indigo-800 text-sm text-indigo-800 dark:text-indigo-200" data-testid="claim-offer-note">
                    {offerClaimNote(info.offer, ar ? 'ar' : 'en')}
                </div>
            )}

            {phoneVerified === false && (
                <div className="mb-5 p-4 rounded-2xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 text-sm text-amber-800 dark:text-amber-200">
                    {ar ? 'أولاً، أكّد رقم هاتفك عبر واتساب.' : 'First, verify your phone number on WhatsApp.'}
                    <Button size="sm" onClick={() => setShowPhoneVerify(true)} className="mt-3 w-full rounded-full bg-emerald-600">{ar ? 'تأكيد الرقم' : 'Verify phone'}</Button>
                </div>
            )}

            {remote ? (
                <div className="space-y-3 mb-6">
                    <p className="text-sm text-slate-600 dark:text-slate-300">{ar ? 'أرسل إثبات الملكية، وسيراجعه فريق تقدير.' : 'Send proof of ownership and the Tagdeer team will review it.'}</p>
                    {[
                        ['licence', ar ? 'صورة الرخصة أو السجل التجاري' : 'Licence or register photo'],
                        ['shop_front', ar ? 'صورة واجهة المحل مع رمزك' : 'Shop-front photo with your code'],
                    ].map(([id, label]) => (
                        <button
                            key={id}
                            type="button"
                            role="radio"
                            aria-checked={proofType === id}
                            onClick={() => { setProofType(id); setFile(null); }}
                            className={`w-full text-start p-3 rounded-2xl border-2 text-sm font-semibold ${proofType === id ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-900/20' : 'border-slate-200 dark:border-slate-700'}`}
                        >
                            {label}
                        </button>
                    ))}
                    {proofType === 'shop_front' && (
                        <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-900/20 text-center">
                            <div className="text-xs text-amber-700 dark:text-amber-300">{ar ? 'اكتب هذا الرمز على ورقة وصوّرها أمام المحل' : 'Write this code on a paper and photograph it in front of the shop'}</div>
                            <div dir="ltr" className="font-mono text-2xl font-black tracking-[0.3em]">{claimCode || '······'}</div>
                        </div>
                    )}
                    <label className="flex flex-col items-center justify-center gap-2 p-6 border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-2xl cursor-pointer text-sm text-slate-500">
                        <UploadCloud className="w-7 h-7 text-emerald-600" />
                        <span className="font-semibold">{file ? file.name : (ar ? 'اضغط لاختيار الصورة' : 'Tap to choose the photo')}</span>
                        <input
                            type="file"
                            className="hidden"
                            accept={proofType === 'shop_front' ? 'image/*' : 'image/*,application/pdf'}
                            onChange={(e) => setFile(e.target.files?.[0] || null)}
                        />
                    </label>
                </div>
            ) : (
                <p className="text-sm text-slate-600 dark:text-slate-300 mb-6">
                    {ar
                        ? 'أعطاك فريق تقدير هذا الرابط عند زيارة محلك. بعد تأكيد رقم هاتفك تصبح الصفحة لك مباشرة.'
                        : 'The Tagdeer team gave you this link at your shop. Once your phone is verified, the page is yours straight away.'}
                </p>
            )}

            {error && <p className="text-sm text-red-600 mb-4">{error}</p>}

            <Button
                onClick={redeem}
                disabled={busy || phoneVerified === null || (remote && !file)}
                className="w-full rounded-full h-12 bg-emerald-600 font-bold"
            >
                {busy ? <Loader2 className="w-5 h-5 animate-spin" /> : remote
                    ? (ar ? 'أرسل الطلب' : 'Send my claim')
                    : (ar ? 'أؤكد أنني صاحب هذا النشاط' : 'I confirm I own this business')}
            </Button>
            <button type="button" onClick={leave} className="block w-full text-center text-sm text-slate-500 mt-4 hover:underline">
                {ar ? 'ليس الآن' : 'Not now'}
            </button>
        </div>
    );
}
