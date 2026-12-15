"use client";

import React, { useEffect, useState } from 'react';
import { Stamp } from 'lucide-react';
import { stampProgress } from '@/lib/loyaltyMechanics';

const rewardText = (card, isAr) => {
    if (card.offer_type === 'free_item') return card.item_name || (isAr ? 'هدية مجانية' : 'Free item');
    if (card.offer_type === 'percentage') return isAr ? `خصم ${card.discount_value}%` : `${card.discount_value}% off`;
    if (card.offer_type === 'fixed') return isAr ? `خصم ${card.discount_value} د.ل` : `${card.discount_value} LYD off`;
    return card.title || '';
};

/**
 * P4: the customer's stamp cards, each with a Migdar bar. Cards fill up by
 * themselves when a merchant scans the Gader Pass (one stamp a day); a full
 * card puts its reward coupon in the wallet.
 */
export default function StampCardsSection({ supabase, userId, lang = 'ar' }) {
    const isAr = lang === 'ar';
    const [cards, setCards] = useState([]);

    useEffect(() => {
        if (!supabase || !userId) return;
        let cancelled = false;
        (async () => {
            const { data, error } = await supabase.rpc('get_my_stamp_cards');
            if (!cancelled && !error && Array.isArray(data)) setCards(data);
        })();
        return () => { cancelled = true; };
    }, [supabase, userId]);

    if (cards.length === 0) return null;

    return (
        <section className="mb-8" data-testid="stamp-cards" aria-label={isAr ? 'بطاقات الأختام' : 'Stamp cards'}>
            <h2 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2 mb-3">
                <Stamp className="w-5 h-5 text-amber-600" />
                {isAr ? 'بطاقات الأختام' : 'Stamp cards'}
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {cards.map((card) => {
                    const progress = stampProgress(card);
                    const label = `${card.business_name || ''} ${isAr ? 'مقدار' : 'Migdar'}`.trim();
                    return (
                        <div key={card.id} className="rounded-2xl border border-amber-200 bg-amber-50/60 dark:bg-amber-900/10 dark:border-amber-900/40 p-4" data-testid={`stamp-card-${card.id}`}>
                            <div className="flex justify-between items-start gap-2">
                                <div className="min-w-0">
                                    <p className="font-bold text-slate-900 dark:text-white truncate">{card.business_name}</p>
                                    <p className="text-xs text-slate-600 dark:text-slate-400">
                                        {isAr ? 'المكافأة: ' : 'Reward: '}{rewardText(card, isAr)}
                                    </p>
                                </div>
                                <span className="text-sm font-black text-amber-700">{progress.count} / {progress.required}</span>
                            </div>
                            <div className="mt-3 h-2.5 w-full rounded-full bg-amber-100 dark:bg-slate-800 overflow-hidden" role="progressbar" aria-label={label} aria-valuenow={progress.count} aria-valuemin={0} aria-valuemax={progress.required}>
                                <div className="h-full rounded-full bg-amber-500" style={{ width: `${progress.percent}%` }} />
                            </div>
                            <p className="mt-2 text-xs text-slate-500">
                                {card.status === 'completed'
                                    ? (isAr ? 'اكتملت البطاقة! المكافأة في كوبوناتك.' : 'Card full! Your reward is in My coupons.')
                                    : card.status === 'expired'
                                        ? (isAr ? 'انتهت صلاحية هذه البطاقة.' : 'This card has expired.')
                                        : (isAr
                                            ? `باقي ${progress.remaining} زيارة. ختم واحد في اليوم عند مسح بطاقة القَدْر.`
                                            : `${progress.remaining} more visits to go. One stamp a day when they scan your Gader Pass.`)}
                            </p>
                        </div>
                    );
                })}
            </div>
        </section>
    );
}
