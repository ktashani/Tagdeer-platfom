"use client";

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Stamp, Check } from 'lucide-react';
import { useTagdeer } from '@/context/TagdeerContext';

function rewardText(p, isAr) {
    if (p.offer_type === 'free_item') return p.item_name || (isAr ? 'هدية مجانية' : 'a free item');
    if (p.offer_type === 'percentage') return isAr ? `خصم ${p.discount_value}%` : `${p.discount_value}% off`;
    if (p.offer_type === 'fixed') return isAr ? `خصم ${p.discount_value} د.ل` : `${p.discount_value} LYD off`;
    return p.title || '';
}

/**
 * L1c: the stamp cards a business offers, on its public page. A member can
 * save a card to My coupons before visiting; the first Gader Pass scan at
 * the business starts it. Visitors are asked to sign in first.
 */
export default function StampCardOffer({ businessId, isRTL = true }) {
    const isAr = isRTL;
    const { supabase, user, setShowLoginModal, showToast } = useTagdeer();
    const [programs, setPrograms] = useState([]);
    const [busy, setBusy] = useState(null);

    useEffect(() => {
        if (!supabase || !businessId) return;
        let cancelled = false;
        (async () => {
            const { data, error } = await supabase.rpc('get_business_stamp_programs', { p_business_id: businessId });
            if (!cancelled && !error && Array.isArray(data)) setPrograms(data);
        })();
        return () => { cancelled = true; };
    }, [supabase, businessId, user?.id]);

    if (programs.length === 0) return null;

    const collect = async (program) => {
        if (!user) {
            setShowLoginModal?.(true);
            return;
        }
        setBusy(program.program_id);
        try {
            const { data, error } = await supabase.rpc('collect_stamp_card', { p_program_id: program.program_id });
            if (error || !data?.success) {
                showToast?.(data?.error || (isAr ? 'تعذّر حفظ البطاقة.' : 'Could not save the card.'));
                return;
            }
            setPrograms((prev) => prev.map((p) => (p.program_id === program.program_id ? { ...p, my_state: data.state } : p)));
            showToast?.(isAr ? 'أُضيفت البطاقة إلى كوبوناتي.' : 'Card added to My coupons.');
        } finally {
            setBusy(null);
        }
    };

    return (
        <section className="mt-4 space-y-3" data-testid="stamp-card-offer" aria-label={isAr ? 'بطاقات الأختام' : 'Stamp cards'}>
            {programs.map((p) => {
                const starter = Number(p.starter_stamps || 0);
                const visits = Number(p.stamps_required) - starter;
                return (
                    <div key={p.program_id} className="rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50 to-white dark:from-amber-900/20 dark:to-slate-900 dark:border-amber-900/40 p-4">
                        <div className="flex items-start gap-3">
                            <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0">
                                <Stamp className="w-5 h-5" aria-hidden="true" />
                            </div>
                            <div className="min-w-0 flex-1">
                                <p className="font-bold text-slate-900 dark:text-white">
                                    {isAr ? `بطاقة أختام: ${rewardText(p, true)}` : `Stamp card: ${rewardText(p, false)}`}
                                </p>
                                <p className="text-sm text-slate-600 dark:text-slate-400">
                                    {isAr
                                        ? `${p.stamps_required} أختام، ختم واحد في كل يوم تزور فيه.`
                                        : `${p.stamps_required} stamps, one for each day you visit.`}
                                    {starter > 0 && (isAr
                                        ? ` تبدأ بـ${starter === 1 ? 'ختم مجاني' : 'ختمين مجانيين'}، فيبقى ${visits} زيارات.`
                                        : ` Starts with ${starter} free ${starter === 1 ? 'stamp' : 'stamps'}, so ${visits} visits to go.`)}
                                </p>
                            </div>
                        </div>
                        <div className="mt-3 flex items-center justify-between gap-3">
                            {p.my_state === 'active' ? (
                                <span className="text-sm font-semibold text-emerald-700 flex items-center gap-1" data-testid={`stamp-offer-active-${p.program_id}`}>
                                    <Check className="w-4 h-4" aria-hidden="true" />
                                    {isAr ? `لديك ${p.my_stamps} من ${p.stamps_required}` : `You have ${p.my_stamps} of ${p.stamps_required}`}
                                </span>
                            ) : p.my_state === 'saved' ? (
                                <span className="text-sm font-semibold text-emerald-700 flex items-center gap-1" data-testid={`stamp-offer-saved-${p.program_id}`}>
                                    <Check className="w-4 h-4" aria-hidden="true" />
                                    {isAr ? 'في كوبوناتي' : 'In My coupons'}
                                </span>
                            ) : (
                                <button
                                    type="button"
                                    onClick={() => collect(p)}
                                    disabled={busy === p.program_id}
                                    className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-sm font-bold disabled:opacity-60"
                                    data-testid={`stamp-offer-collect-${p.program_id}`}
                                >
                                    {isAr ? 'أضفها إلى كوبوناتي' : 'Add to My coupons'}
                                </button>
                            )}
                            {p.my_state && (
                                <Link href="/wallet" className="text-xs font-semibold text-slate-600 underline">
                                    {isAr ? 'افتح كوبوناتي' : 'Open My coupons'}
                                </Link>
                            )}
                        </div>
                        <p className="mt-2 text-[11px] text-slate-500">
                            {isAr
                                ? 'تبدأ البطاقة عند أول زيارة: اطلب من الموظف مسح بطاقة القَدْر.'
                                : 'The card starts on your first visit: ask staff to scan your Gader Pass.'}
                        </p>
                    </div>
                );
            })}
        </section>
    );
}
