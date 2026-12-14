'use client';
import React, { useEffect } from 'react';
import { X, CheckCircle, AlertCircle, Info } from 'lucide-react';

const ERROR_WORDS = ['error', 'failed', 'fail', 'invalid', 'cannot', "can't", 'خطأ', 'فشل', 'تعذر', 'تعذّر', 'لا يمكن', 'غير صالح', 'مرفوض', 'لم يتم'];
const SUCCESS_WORDS = ['success', 'received', 'saved', 'verified', 'copied', 'نجاح', 'بنجاح', 'شكراً', 'شكرا'];

/**
 * Work out a toast's text and kind. A caller can pass `{ text, type }` with an
 * explicit type ('error' | 'success' | 'info'); a plain string is still
 * accepted and its kind is guessed from Arabic or English wording.
 */
export function resolveToast(message) {
    if (!message) return null;
    if (typeof message === 'object') {
        const text = message.text ?? message.message ?? '';
        if (!text) return null;
        const type = ['error', 'success', 'info'].includes(message.type) ? message.type : guessToastType(text);
        return { text: String(text), type };
    }
    const text = String(message);
    return { text, type: guessToastType(text) };
}

export function guessToastType(text) {
    const lower = String(text).toLowerCase();
    if (ERROR_WORDS.some((w) => lower.includes(w))) return 'error';
    if (SUCCESS_WORDS.some((w) => lower.includes(w)) || /^تم(\s|ت|$)/.test(lower.trim())) return 'success';
    return 'info';
}

const STYLES = {
    error: { bg: 'bg-red-700', Icon: AlertCircle },
    success: { bg: 'bg-emerald-700', Icon: CheckCircle },
    info: { bg: 'bg-slate-800', Icon: Info },
};

export function Toast({ message, onClose, closeLabel }) {
    const toast = resolveToast(message);

    useEffect(() => {
        if (!toast) return undefined;
        // Errors stay a little longer so there is time to read them.
        const timer = setTimeout(() => {
            onClose();
        }, toast.type === 'error' ? 7000 : 4000);
        return () => clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [toast?.text, toast?.type, onClose]);

    if (!toast) return null;

    const { bg, Icon } = STYLES[toast.type];
    const label = closeLabel || (typeof document !== 'undefined' && document.documentElement.lang === 'en' ? 'Close' : 'إغلاق');

    return (
        <div
            className="fixed inset-x-4 bottom-[calc(5rem+env(safe-area-inset-bottom,0px))] md:inset-x-auto md:bottom-6 md:end-6 z-[100] flex justify-center md:block animate-fade-in-up"
            role={toast.type === 'error' ? 'alert' : 'status'}
            aria-live={toast.type === 'error' ? 'assertive' : 'polite'}
            aria-atomic="true"
        >
            <div className={`flex items-center gap-3 ps-5 pe-2 py-2 rounded-xl shadow-lg max-w-md ${bg} text-white`}>
                <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span dir="auto" className="font-medium py-1.5">{toast.text}</span>
                <button
                    type="button"
                    onClick={onClose}
                    aria-label={label}
                    className="ms-1 shrink-0 inline-flex items-center justify-center min-h-[44px] min-w-[44px] hover:bg-white/20 rounded-full transition-colors"
                >
                    <X className="h-4 w-4" aria-hidden="true" />
                </button>
            </div>
        </div>
    );
}
