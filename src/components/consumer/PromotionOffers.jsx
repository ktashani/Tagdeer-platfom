"use client";

import { useEffect, useState } from 'react';
import { Megaphone, Copy, Check, Lock } from 'lucide-react';
import { useTagdeer } from '@/context/TagdeerContext';
import { usageLine } from '@/lib/promotionCodes';

function offerText(p, isAr) {
    if (p.offer_type === 'free_item') return p.item_name || (isAr ? 'هدية مجانية' : 'a free item');
    if (p.offer_type === 'percentage') return isAr ? `خصم ${p.discount_value}%` : `${p.discount_value}% off`;
    if (p.offer_type === 'fixed') return isAr ? `خصم ${p.discount_value} د.ل` : `${p.discount_value} LYD off`;
    return p.title || '';
}

function endText(endsAt, isAr) {
    if (!endsAt) return '';
    const d = new Date(endsAt);
    if (Number.isNaN(d.getTime())) return '';
    const day = d.toLocaleDateString(isAr ? 'ar-LY' : 'en-GB', { day: 'numeric', month: 'short', timeZone: 'Africa/Tripoli' });
    return isAr ? `حتى ${day}` : `Until ${day}`;
}

function hoursText(hours, isAr) {
    if (!hours || hours.from === undefined || hours.to === undefined) return '';
    const h = (n) => `${String(n).padStart(2, '0')}:00`;
    return isAr ? `من ${h(hours.from)} إلى ${h(hours.to)}` : `${h(hours.from)} to ${h(hours.to)}`;
}

/**
 * F2: a business's public promotions, as cards you swipe through on its
 * page. Anyone sees the offer, the end date and how much it has been used.
 * Signed-in members see the code; visitors are asked to sign up for it.
 */
export default function PromotionOffers({ businessId, isRTL = true }) {
    const isAr = isRTL;
    const { supabase, user, setShowLoginModal, showToast } = useTagdeer();
    const [promotions, setPromotions] = useState([]);
    const [copied, setCopied] = useState(null);

    useEffect(() => {
        if (!supabase || !businessId) return;
        let cancelled = false;
        (async () => {
            const { data, error } = await supabase.rpc('get_business_promotions', { p_business_id: businessId });
            if (!cancelled && !error && Array.isArray(data)) setPromotions(data);
        })();
        return () => { cancelled = true; };
    }, [supabase, businessId, user?.id]);

    if (promotions.length === 0) return null;

    const copy = async (p) => {
        try {
            await navigator.clipboard.writeText(p.code);
            setCopied(p.program_id);
            setTimeout(() => setCopied(null), 2000);
        } catch {
            showToast?.(isAr ? 'تعذر النسخ. اكتب الرمز كما هو.' : 'Could not copy. Type the code as shown.');
        }
    };

    return (
        <section className="mt-4" data-testid="promotion-offers" aria-label={isAr ? 'العروض الجارية' : 'Running promotions'}>
            <h2 className="text-sm font-bold text-slate-700 dark:text-slate-200 mb-2 flex items-center gap-1">
                <Megaphone className="w-4 h-4 text-emerald-700" aria-hidden="true" />
                {isAr ? 'العروض الجارية' : 'Running promotions'}
            </h2>
            <div className="flex gap-3 overflow-x-auto snap-x snap-mandatory pb-2 -mx-1 px-1">
                {promotions.map((p) => (
                    <article
                        key={p.program_id}
                        className="snap-start shrink-0 w-[85%] max-w-sm rounded-2xl border border-emerald-200 dark:border-emerald-900/40 bg-gradient-to-br from-emerald-50 to-white dark:from-emerald-900/20 dark:to-slate-900 p-4"
                        data-testid={`promotion-card-${p.program_id}`}
                    >
                        <p className="font-bold text-lg text-slate-900 dark:text-white">{offerText(p, isAr)}</p>
                        {p.title && <p className="text-sm text-slate-600 dark:text-slate-400">{p.title}</p>}
                        <p className="mt-1 text-xs text-slate-500">
                            {[endText(p.ends_at, isAr), hoursText(p.hours, isAr)].filter(Boolean).join(' · ')}
                        </p>
                        <p className="text-xs text-slate-500">{usageLine(p.uses, p.uses_left, isAr ? 'ar' : 'en')}</p>

                        <div className="mt-3">
                            {p.code ? (
                                <div className="flex items-center gap-2">
                                    <span dir="ltr" className="flex-1 text-center font-mono font-bold tracking-wider text-lg py-2 rounded-xl border-2 border-dashed border-emerald-400 bg-white dark:bg-slate-950" data-testid={`promotion-code-${p.program_id}`}>
                                        {p.code}
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => copy(p)}
                                        className="h-11 px-3 rounded-xl bg-emerald-600 text-white text-sm font-semibold flex items-center gap-1"
                                        aria-label={isAr ? 'انسخ الرمز' : 'Copy the code'}
                                    >
                                        {copied === p.program_id ? <Check className="w-4 h-4" aria-hidden="true" /> : <Copy className="w-4 h-4" aria-hidden="true" />}
                                        {copied === p.program_id ? (isAr ? 'نُسخ' : 'Copied') : (isAr ? 'نسخ' : 'Copy')}
                                    </button>
                                </div>
                            ) : (
                                <button
                                    type="button"
                                    onClick={() => setShowLoginModal?.(true)}
                                    className="w-full py-2 rounded-xl border-2 border-dashed border-emerald-400 text-emerald-800 dark:text-emerald-300 text-sm font-semibold flex items-center justify-center gap-1"
                                    data-testid={`promotion-signup-${p.program_id}`}
                                >
                                    <Lock className="w-4 h-4" aria-hidden="true" />
                                    {isAr ? 'سجّل لترى الرمز' : 'Sign up to see the code'}
                                </button>
                            )}
                        </div>
                        <p className="mt-2 text-[11px] text-slate-500">
                            {isAr
                                ? 'قل الرمز للكاشير، أو اطلب مسح بطاقة القَدْر.'
                                : 'Tell the cashier the code, or ask them to scan your Gader Pass.'}
                        </p>
                    </article>
                ))}
            </div>
        </section>
    );
}
