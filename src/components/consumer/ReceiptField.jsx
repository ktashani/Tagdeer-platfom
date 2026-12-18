'use client';

import React, { useState } from 'react';
import { Receipt, Loader2, CheckCircle2 } from 'lucide-react';
import { getPresignedUploadUrl } from '@/app/actions/storage';
import { receiptFileProblem } from '@/lib/receiptChecks';

/**
 * Receipt photo for a review at a shop that asks for one (receipt check level 2).
 * Uploads straight to private storage and hands back the object key.
 */
export function ReceiptField({ value, onChange, lang = 'en' }) {
    const isAr = lang === 'ar';
    const [busy, setBusy] = useState(false);
    const [problem, setProblem] = useState('');

    const onPick = async (e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        const why = receiptFileProblem(file);
        if (why) {
            setProblem(why === 'size'
                ? (isAr ? 'الصورة أكبر من 8 ميغابايت.' : 'The photo is larger than 8 MB.')
                : (isAr ? 'اختر صورة (JPG أو PNG أو HEIC).' : 'Choose a photo (JPG, PNG or HEIC).'));
            return;
        }
        setProblem('');
        setBusy(true);
        try {
            const init = await getPresignedUploadUrl({
                folder: 'review_receipts',
                filename: file.name,
                contentType: file.type || 'image/jpeg',
            });
            const put = await fetch(init.uploadUrl, {
                method: 'PUT',
                headers: { 'Content-Type': file.type || 'image/jpeg' },
                body: file,
            });
            if (!put.ok) throw new Error('upload failed');
            onChange?.(init.objectKey);
        } catch {
            setProblem(isAr ? 'تعذّر رفع الصورة. حاول مرة أخرى.' : 'The photo could not be uploaded. Please try again.');
            onChange?.(null);
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm">
            <label className="flex items-center gap-2 font-semibold text-amber-800 cursor-pointer">
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : value ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <Receipt className="w-4 h-4" />}
                <span>
                    {value
                        ? (isAr ? 'تم إرفاق صورة الفاتورة (اضغط للتغيير)' : 'Receipt photo attached (tap to change)')
                        : (isAr ? 'أرفق صورة الفاتورة' : 'Attach a photo of your receipt')}
                </span>
                <input type="file" accept="image/*" className="sr-only" onChange={onPick} disabled={busy} aria-label={isAr ? 'صورة الفاتورة' : 'Receipt photo'} />
            </label>
            <p className="mt-1 text-xs text-amber-700">
                {isAr ? 'لا يراها إلا فريق تقدير، ولا تُعرض مع تقديرك.' : 'Only the Tagdeer team sees it; it is not shown with your review.'}
            </p>
            {problem && <p className="mt-1 text-xs text-red-600" role="alert">{problem}</p>}
        </div>
    );
}
