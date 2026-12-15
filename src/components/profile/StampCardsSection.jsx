"use client";

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Stamp } from 'lucide-react';
import { stampProgress, stampCardDaysLeft } from '@/lib/loyaltyMechanics';

const rewardText = (card, isAr) => {
    if (card.offer_type === 'free_item') return card.item_name || (isAr ? 'هدية مجانية' : 'Free item');
    if (card.offer_type === 'percentage') return isAr ? `خصم ${card.discount_value}%` : `${card.discount_value}% off`;
    if (card.offer_type === 'fixed') return isAr ? `خصم ${card.discount_value} د.ل` : `${card.discount_value} LYD off`;
    return card.title || '';
};

// First letter of the business name, shown when the business has no logo.
const initialOf = (name) => (String(name || '').trim().charAt(0) || '★').toUpperCase();

function daysLeftText(days, isAr) {
    if (days === null) return null;
    if (days === 0) return isAr ? 'آخر يوم لهذه البطاقة' : 'Last day for this card';
    if (days === 1) return isAr ? 'تنتهي غداً' : 'Ends tomorrow';
    if (isAr) {
        if (days === 2) return 'تنتهي بعد يومين';
        if (days <= 10) return `تنتهي بعد ${days} أيام`;
        return `تنتهي بعد ${days} يوماً`;
    }
    return `Ends in ${days} days`;
}

function BusinessBadge({ card }) {
    const [broken, setBroken] = useState(false);
    if (card.business_logo_url && !broken) {
        return (
            <div className="w-11 h-11 rounded-2xl bg-white border border-amber-200 overflow-hidden shrink-0">
                <img
                    src={card.business_logo_url}
                    alt=""
                    className="w-full h-full object-cover"
                    loading="lazy"
                    onError={() => setBroken(true)}
                    data-testid={`stamp-card-logo-${card.id}`}
                />
            </div>
        );
    }
    return (
        <div className="w-11 h-11 rounded-2xl bg-amber-500 text-white font-black text-lg flex items-center justify-center shrink-0" aria-hidden="true">
            {initialOf(card.business_name)}
        </div>
    );
}

function starterText(n, isAr) {
    if (!n) return null;
    if (isAr) return n === 1 ? 'يشمل ختماً مجانياً للبداية' : 'يشمل ختمين مجانيين للبداية';
    return n === 1 ? 'Includes 1 free starter stamp' : `Includes ${n} free starter stamps`;
}

function StampDots({ count, required }) {
    return (
        <div className="flex flex-wrap gap-1.5" aria-hidden="true">
            {Array.from({ length: required }, (_, i) => (
                <span
                    key={i}
                    className={`w-6 h-6 rounded-full flex items-center justify-center border ${
                        i < count
                            ? 'bg-amber-500 border-amber-500 text-white'
                            : 'bg-white/70 dark:bg-slate-800 border-amber-200 dark:border-slate-700'
                    }`}
                >
                    {i < count ? <Check className="w-3.5 h-3.5" /> : null}
                </span>
            ))}
        </div>
    );
}

/**
 * The customer's stamp cards as a wallet they can swipe through, one card at a
 * time, each with its stamps, a Migdar bar and how long it has left. Cards fill
 * up by themselves when a merchant scans the Gader Pass (one stamp a day); a
 * full card puts its reward coupon in the wallet.
 */
export default function StampCardsSection({ supabase, userId, lang = 'ar' }) {
    const isAr = lang === 'ar';
    const [cards, setCards] = useState([]);
    const [active, setActive] = useState(0);
    const trackRef = useRef(null);

    useEffect(() => {
        if (!supabase || !userId) return;
        let cancelled = false;
        (async () => {
            const { data, error } = await supabase.rpc('get_my_stamp_cards');
            if (!cancelled && !error && Array.isArray(data)) setCards(data);
        })();
        return () => { cancelled = true; };
    }, [supabase, userId]);

    // Which card is in view, from the scroll position (works in RTL too).
    const onScroll = useCallback(() => {
        const el = trackRef.current;
        if (!el || !el.firstElementChild) return;
        const step = el.firstElementChild.getBoundingClientRect().width || 1;
        const idx = Math.round(Math.abs(el.scrollLeft) / step);
        setActive(Math.max(0, Math.min(cards.length - 1, idx)));
    }, [cards.length]);

    const goTo = (i) => {
        const el = trackRef.current;
        const child = el?.children?.[i];
        if (child && typeof child.scrollIntoView === 'function') {
            child.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'start' });
        }
        setActive(i);
    };

    // L1c: a card saved before visiting can be taken off the wallet.
    const removeSaved = async (card) => {
        const { data, error } = await supabase.rpc('remove_saved_stamp_card', { p_program_id: card.program_id });
        if (!error && data?.success !== false) {
            setCards((prev) => prev.filter((c) => c.id !== card.id));
            setActive(0);
        }
    };

    if (cards.length === 0) return null;

    return (
        <section className="mb-8" data-testid="stamp-cards" aria-label={isAr ? 'بطاقات الأختام' : 'Stamp cards'}>
            <div className="flex items-center justify-between mb-3">
                <h2 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                    <Stamp className="w-5 h-5 text-amber-600" />
                    {isAr ? 'بطاقات الأختام' : 'Stamp cards'}
                </h2>
                {cards.length > 1 && (
                    <span className="text-xs font-bold text-slate-500" data-testid="stamp-cards-count">
                        {isAr ? `${active + 1} من ${cards.length}` : `${active + 1} of ${cards.length}`}
                    </span>
                )}
            </div>

            <div
                ref={trackRef}
                onScroll={onScroll}
                className="flex gap-3 overflow-x-auto snap-x snap-mandatory pb-2 -mx-1 px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                role="list"
                aria-label={isAr ? 'اسحب لرؤية بطاقاتك' : 'Swipe to see your cards'}
            >
                {cards.map((card) => {
                    const progress = stampProgress(card);
                    const label = `${card.business_name || ''} ${isAr ? 'مقدار' : 'Migdar'}`.trim();
                    const days = stampCardDaysLeft(card);
                    const daysText = daysLeftText(days, isAr);
                    const done = card.status === 'completed';
                    const expired = card.status === 'expired';
                    const saved = card.status === 'saved';
                    const starter = starterText(Number(card.starter_stamps || 0), isAr);
                    return (
                        <div
                            key={card.id}
                            role="listitem"
                            className={`snap-start shrink-0 w-[85%] sm:w-[60%] md:w-[46%] rounded-3xl border p-4 shadow-sm ${
                                expired
                                    ? 'border-slate-200 bg-slate-50 dark:bg-slate-900 dark:border-slate-800 opacity-70'
                                    : 'border-amber-200 bg-gradient-to-br from-amber-50 to-white dark:from-amber-900/20 dark:to-slate-900 dark:border-amber-900/40'
                            }`}
                            data-testid={`stamp-card-${card.id}`}
                        >
                            <div className="flex items-start gap-3">
                                <BusinessBadge card={card} />
                                <div className="min-w-0 flex-1">
                                    <p className="font-bold text-slate-900 dark:text-white truncate">{card.business_name}</p>
                                    <p className="text-xs text-slate-600 dark:text-slate-400">
                                        {isAr ? 'المكافأة: ' : 'Reward: '}{rewardText(card, isAr)}
                                    </p>
                                </div>
                                <span className="text-sm font-black text-amber-700 shrink-0">{progress.count} / {progress.required}</span>
                            </div>

                            <div className="mt-3">
                                <StampDots count={progress.count} required={progress.required} />
                            </div>

                            <div className="mt-3 h-2 w-full rounded-full bg-amber-100 dark:bg-slate-800 overflow-hidden" role="progressbar" aria-label={label} aria-valuenow={progress.count} aria-valuemin={0} aria-valuemax={progress.required}>
                                <div className="h-full rounded-full bg-amber-500" style={{ width: `${progress.percent}%` }} />
                            </div>

                            <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">
                                {done
                                    ? (isAr ? 'اكتملت البطاقة! المكافأة في كوبوناتك.' : 'Card full! Your reward is in My coupons.')
                                    : saved
                                        ? (isAr
                                            ? 'محفوظة. تبدأ البطاقة في أول زيارة عند مسح بطاقة القَدْر.'
                                            : 'Saved. Your first visit starts this card when they scan your Gader Pass.')
                                    : expired
                                        ? (isAr ? 'انتهت صلاحية هذه البطاقة.' : 'This card has expired.')
                                        : (isAr
                                            ? `باقي ${progress.remaining} زيارة. ختم واحد في اليوم عند مسح بطاقة القَدْر.`
                                            : `${progress.remaining} more visits to go. One stamp a day when they scan your Gader Pass.`)}
                            </p>
                            {starter && !done && !expired && (
                                <p className="mt-1 text-xs font-semibold text-amber-700" data-testid={`stamp-card-starter-${card.id}`}>{starter}</p>
                            )}
                            {saved && (
                                <button
                                    type="button"
                                    onClick={() => removeSaved(card)}
                                    className="mt-2 text-xs font-semibold text-slate-500 underline"
                                    data-testid={`stamp-card-remove-${card.id}`}
                                >
                                    {isAr ? 'إزالة من كوبوناتي' : 'Remove from My coupons'}
                                </button>
                            )}
                            {daysText && (
                                <p className={`mt-1 text-xs font-semibold ${days <= 3 ? 'text-red-600' : 'text-slate-500'}`} data-testid={`stamp-card-days-${card.id}`}>
                                    {daysText}
                                </p>
                            )}
                        </div>
                    );
                })}
            </div>

            {cards.length > 1 && (
                <div className="flex justify-center gap-1.5 mt-2" role="tablist" aria-label={isAr ? 'البطاقات' : 'Cards'}>
                    {cards.map((card, i) => (
                        <button
                            key={card.id}
                            type="button"
                            role="tab"
                            aria-selected={i === active}
                            aria-label={isAr ? `البطاقة ${i + 1}: ${card.business_name || ''}` : `Card ${i + 1}: ${card.business_name || ''}`}
                            onClick={() => goTo(i)}
                            className="p-2 -m-0.5 rounded-full"
                        >
                            <span className={`block h-2 rounded-full transition-all ${i === active ? 'w-5 bg-amber-500' : 'w-2 bg-slate-300 dark:bg-slate-700'}`} />
                        </button>
                    ))}
                </div>
            )}
        </section>
    );
}
