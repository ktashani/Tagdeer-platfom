'use client';

import React, { useState, useEffect } from 'react';
import { Flag, X, ShieldAlert, CheckCircle2, Loader2 } from 'lucide-react';
import { useTagdeer } from '@/context/TagdeerContext';

const REPORT_REASONS = [
    {
        value: 'person_based',
        ar: 'هذا السجل يخص شخصاً طبيعياً (وليس نشاطاً تجارياً)',
        en: 'This listing targets a real person (not a business)',
    },
    {
        value: 'fake_or_spam',
        ar: 'نشاط وهمي أو غير حقيقي / إعلان مزعج',
        en: 'Fake, non-existent business, or spam',
    },
    {
        value: 'duplicate',
        ar: 'سجل مكرر لنشاط موجود مسبقاً',
        en: 'Duplicate of an existing listing',
    },
    {
        value: 'owner_removal',
        ar: 'طلب إزالة من صاحب النشاط التجاري',
        en: 'Business owner removal request',
    },
    {
        value: 'inappropriate',
        ar: 'محتوى مسيء أو مخالف لشروط الاستخدام',
        en: 'Inappropriate or policy-violating listing',
    },
];

export default function ReportListingButton({ businessId, businessName, isRTL = true }) {
    const { supabase } = useTagdeer();
    const [open, setOpen] = useState(false);
    const [reason, setReason] = useState('person_based');
    const [details, setDetails] = useState('');
    const [contact, setContact] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [submitted, setSubmitted] = useState(false);
    const [errorMsg, setErrorMsg] = useState('');

    useEffect(() => {
        if (!open) return;
        const onKeyDown = (e) => {
            if (e.key === 'Escape') setOpen(false);
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [open]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!supabase || !businessId) return;
        setSubmitting(true);
        setErrorMsg('');

        try {
            const { data, error } = await supabase.rpc('submit_business_report', {
                p_business_id: businessId,
                p_reason: reason,
                p_details: details.trim() || null,
                p_reporter_contact: contact.trim() || null,
            });

            if (error) throw error;
            if (!data?.success) {
                throw new Error(
                    data?.error ||
                        (isRTL ? 'تعذّر إرسال البلاغ، يرجى المحاولة لاحقاً.' : 'Could not submit report.')
                );
            }

            setSubmitted(true);
        } catch (err) {
            setErrorMsg(
                err?.message || (isRTL ? 'حدث خطأ أثناء إرسال البلاغ.' : 'Failed to submit report.')
            );
        } finally {
            setSubmitting(false);
        }
    };

    const handleClose = () => {
        setOpen(false);
        setErrorMsg('');
        if (submitted) {
            setSubmitted(false);
            setDetails('');
            setContact('');
            setReason('person_based');
        }
    };

    return (
        <>
            <button
                type="button"
                onClick={() => setOpen(true)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700 dark:text-rose-400 hover:underline mt-2"
            >
                <Flag className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                    {isRTL
                        ? 'الإبلاغ عن سجل يخص شخصاً طبيعياً أو مخالفاً'
                        : 'Report person-based or policy-violating listing'}
                </span>
            </button>

            {open && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
                    onClick={(e) => {
                        if (e.target === e.currentTarget) handleClose();
                    }}
                >
                    <div
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="report-listing-title"
                        dir={isRTL ? 'rtl' : 'ltr'}
                        className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden"
                    >
                        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800">
                            <h2
                                id="report-listing-title"
                                className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2"
                            >
                                <ShieldAlert className="w-5 h-5 text-rose-600" aria-hidden="true" />
                                <span>{isRTL ? 'الإبلاغ عن سجل للمراجعة والإزالة' : 'Report Listing for Review'}</span>
                            </h2>
                            <button
                                type="button"
                                onClick={handleClose}
                                aria-label={isRTL ? 'إغلاق' : 'Close'}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                                <X className="w-5 h-5" aria-hidden="true" />
                            </button>
                        </div>

                        {submitted ? (
                            <div className="p-6 text-center space-y-4">
                                <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto" aria-hidden="true" />
                                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                                    {isRTL ? 'تم استلام بلاغك بنجاح' : 'Report Received'}
                                </h3>
                                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                                    {isRTL
                                        ? 'شكراً لك. سيقوم فريق المراجعة في تقدير بالتحقق من هذا السجل وإزالته فوراً إذا ثبت أنه يخص شخصاً طبيعياً أو يخالف سياسات المنصة.'
                                        : 'Thank you. Our moderation team will review this listing and immediately remove it if it targets a private individual or violates Tagdeer policy.'}
                                </p>
                                <button
                                    type="button"
                                    onClick={handleClose}
                                    className="w-full py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold text-sm"
                                >
                                    {isRTL ? 'حسناً' : 'Done'}
                                </button>
                            </div>
                        ) : (
                            <form onSubmit={handleSubmit} className="p-5 space-y-4">
                                <div className="bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60 rounded-xl p-3 text-xs text-rose-800 dark:text-rose-300 leading-relaxed">
                                    {isRTL
                                        ? `تقدير منصة لتقييم الأنشطة التجارية فقط وليس الأشخاص الطبيعيين. أنت تبلغ عن: «${businessName}».`
                                        : `Tagdeer evaluates businesses only — never real persons. Reporting: "${businessName}".`}
                                </div>

                                <fieldset className="space-y-2">
                                    <legend className="text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                                        {isRTL ? 'سبب الإبلاغ' : 'Reason for reporting'}
                                    </legend>
                                    {REPORT_REASONS.map((r) => (
                                        <label
                                            key={r.value}
                                            className={`flex items-start gap-2.5 p-2.5 rounded-xl border text-xs cursor-pointer transition-colors ${
                                                reason === r.value
                                                    ? 'border-rose-400 bg-rose-50/70 dark:bg-rose-950/20 text-slate-900 dark:text-white font-semibold'
                                                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                                            }`}
                                        >
                                            <input
                                                type="radio"
                                                name="report_reason"
                                                value={r.value}
                                                checked={reason === r.value}
                                                onChange={() => setReason(r.value)}
                                                className="mt-0.5 accent-rose-600 shrink-0"
                                            />
                                            <span>{isRTL ? r.ar : r.en}</span>
                                        </label>
                                    ))}
                                </fieldset>

                                <div>
                                    <label htmlFor="report-details" className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                                        {isRTL ? 'تفاصيل إضافية (اختياري)' : 'Additional details (optional)'}
                                    </label>
                                    <textarea
                                        id="report-details"
                                        rows={2}
                                        maxLength={1000}
                                        value={details}
                                        onChange={(e) => setDetails(e.target.value)}
                                        placeholder={
                                            isRTL
                                                ? 'وضّح لماذا يجب إزالة هذا السجل...'
                                                : 'Explain why this listing should be removed...'
                                        }
                                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-800 dark:text-white outline-none focus:ring-2 focus:ring-rose-500"
                                    />
                                </div>

                                <div>
                                    <label htmlFor="report-contact" className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                                        {isRTL ? 'وسيلة تواصل للمتابعة (اختياري)' : 'Contact email or phone (optional)'}
                                    </label>
                                    <input
                                        id="report-contact"
                                        type="text"
                                        maxLength={160}
                                        value={contact}
                                        onChange={(e) => setContact(e.target.value)}
                                        placeholder={isRTL ? 'بريد إلكتروني أو رقم واتساب' : 'Email or WhatsApp number'}
                                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-800 dark:text-white outline-none focus:ring-2 focus:ring-rose-500"
                                    />
                                </div>

                                {errorMsg && (
                                    <p className="text-xs font-semibold text-rose-600" role="alert">
                                        {errorMsg}
                                    </p>
                                )}

                                <div className="flex gap-2 pt-1">
                                    <button
                                        type="button"
                                        onClick={handleClose}
                                        className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-bold text-xs hover:bg-slate-50 dark:hover:bg-slate-800"
                                    >
                                        {isRTL ? 'إلغاء' : 'Cancel'}
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={submitting}
                                        className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 disabled:opacity-60"
                                    >
                                        {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
                                        <span>{isRTL ? 'إرسال البلاغ' : 'Submit Report'}</span>
                                    </button>
                                </div>
                            </form>
                        )}
                    </div>
                </div>
            )}
        </>
    );
}
