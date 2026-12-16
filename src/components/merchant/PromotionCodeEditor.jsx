"use client";

import { useState } from 'react';
import { useTagdeer } from '@/context/TagdeerContext';
import { generatePromotionCode, normalizePromotionCode, promotionCodeProblem } from '@/lib/promotionCodes';

/**
 * F2: the public code of one walk-in promotion, on its card in the merchant
 * studio. Shows the code and how often the cashier typed it, and lets staff
 * add, change or remove it. The database checks every rule again.
 */
export default function PromotionCodeEditor({
    programId,
    code = null,
    codeUses = 0,
    firstVisitOnly = false,
    targetTier = 'ALL',
    businessName = '',
    lang = 'ar',
    onChanged,
}) {
    const { supabase, showToast } = useTagdeer();
    const isAr = lang !== 'en';
    const [editing, setEditing] = useState(false);
    const [draft, setDraft] = useState(code || '');
    const [busy, setBusy] = useState(false);

    const blocked = firstVisitOnly || (targetTier && targetTier !== 'ALL');
    const problem = promotionCodeProblem(draft, { firstVisitOnly, targetTier, lang: isAr ? 'ar' : 'en' });

    const save = async (value) => {
        if (!supabase) return;
        setBusy(true);
        try {
            const { data, error } = await supabase.rpc('set_promotion_code', { p_program_id: programId, p_code: value });
            if (error || !data?.success) {
                const taken = data?.error_code === 'code_taken';
                showToast?.(taken
                    ? (isAr ? 'هذا الرمز مستخدم في عرض آخر لديك.' : 'You already use that code on another promotion.')
                    : (data?.error || (isAr ? 'تعذر حفظ الرمز.' : 'Could not save the code.')));
                return;
            }
            setEditing(false);
            showToast?.(value
                ? (isAr ? 'حُفظ الرمز.' : 'Code saved.')
                : (isAr ? 'أُزيل الرمز. العرض الآن ببطاقة القَدْر فقط.' : 'Code removed. The promotion now works with the Gader Pass only.'));
            onChanged?.();
        } finally {
            setBusy(false);
        }
    };

    if (blocked && !code) return null;

    if (editing) {
        return (
            <div className="mt-2 space-y-1" data-testid={`promotion-code-editor-${programId}`}>
                <div className="flex gap-2">
                    <input
                        aria-label={isAr ? 'الرمز' : 'Code'}
                        dir="ltr"
                        maxLength={20}
                        className="flex-1 min-w-0 h-8 px-2 text-sm font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                        value={draft}
                        onChange={(e) => setDraft(normalizePromotionCode(e.target.value))}
                    />
                    <button type="button" className="px-2 text-xs rounded-md border border-slate-300 dark:border-slate-700"
                        onClick={() => setDraft(generatePromotionCode(businessName))}>
                        {isAr ? 'رمز جديد' : 'New code'}
                    </button>
                </div>
                {draft && problem && <p className="text-xs text-red-600" role="alert">{problem}</p>}
                <div className="flex gap-2">
                    <button type="button" disabled={busy || !draft || !!problem}
                        className="px-3 h-8 text-xs font-semibold rounded-md bg-emerald-600 text-white disabled:opacity-50"
                        onClick={() => save(draft)}>
                        {isAr ? 'حفظ' : 'Save'}
                    </button>
                    {code && (
                        <button type="button" disabled={busy}
                            className="px-3 h-8 text-xs rounded-md border border-red-300 text-red-700 disabled:opacity-50"
                            onClick={() => save('')}>
                            {isAr ? 'إزالة الرمز' : 'Remove code'}
                        </button>
                    )}
                    <button type="button" className="px-3 h-8 text-xs rounded-md" onClick={() => { setEditing(false); setDraft(code || ''); }}>
                        {isAr ? 'إلغاء' : 'Cancel'}
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300" data-testid={`promotion-code-${programId}`}>
            {code ? (
                <>
                    <span>{isAr ? 'الرمز' : 'Code'}: <span dir="ltr" className="font-mono font-semibold">{code}</span></span>
                    <span>· {isAr ? `كُتب ${codeUses || 0} مرة` : `typed ${codeUses || 0} times`}</span>
                </>
            ) : (
                <span>{isAr ? 'بدون رمز عام' : 'No public code'}</span>
            )}
            <button type="button" className="underline font-semibold" onClick={() => { setDraft(code || generatePromotionCode(businessName)); setEditing(true); }}>
                {code ? (isAr ? 'تغيير' : 'Change') : (isAr ? 'أضف رمزاً' : 'Add a code')}
            </button>
        </div>
    );
}
