"use client";

import { Lock, Sparkles } from 'lucide-react';
import { templatesFor, goalLabel, templateText } from '@/lib/programTemplates';

/**
 * L1e: "start from a template" strip at the top of the create-campaign form.
 * Shows the ready-made programs that fit the business's category and the open
 * tab. Picking one fills the form; the merchant can still change anything.
 */
export default function ProgramTemplatePicker({
    category,
    family = 'grow',
    merchantTier = 'Free',
    lang = 'en',
    appliedId = null,
    onApply,
}) {
    const isRTL = lang === 'ar';
    const templates = templatesFor(category, family, merchantTier);
    if (templates.length === 0) return null;

    return (
        <div className="space-y-2" data-testid="program-template-picker">
            <p className="text-sm font-semibold flex items-center gap-1 text-slate-800 dark:text-slate-200">
                <Sparkles className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                {isRTL ? 'ابدأ من قالب يناسب نشاطك' : 'Start from a template for your business'}
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
                {templates.map((t) => {
                    const { name, line } = templateText(t, lang);
                    const applied = appliedId === t.id;
                    return (
                        <div
                            key={t.id}
                            data-testid={`template-${t.id}`}
                            className={`rounded-lg border-2 p-3 text-start ${applied ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-900/20' : 'border-slate-200 dark:border-slate-800'}`}
                        >
                            <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">{goalLabel(t.goal, lang)}</span>
                            <p className="font-semibold text-sm text-slate-900 dark:text-slate-100">{name}</p>
                            <p className="text-xs text-slate-500 mt-0.5">{line}</p>
                            {t.locked ? (
                                <p className="mt-2 text-[11px] text-amber-700 flex items-center gap-1" data-testid={`template-locked-${t.id}`}>
                                    <Lock className="w-3 h-3" aria-hidden="true" />
                                    {isRTL ? 'متاح في باقة Pro' : 'Comes with the Pro plan'}
                                </p>
                            ) : (
                                <button
                                    type="button"
                                    data-testid={`template-use-${t.id}`}
                                    onClick={() => onApply?.(t)}
                                    className="mt-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                                >
                                    {applied ? (isRTL ? 'تم ملء النموذج، عدّل ما تريد' : 'Form filled, change anything you like') : (isRTL ? 'استخدم القالب' : 'Use this template')}
                                </button>
                            )}
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
