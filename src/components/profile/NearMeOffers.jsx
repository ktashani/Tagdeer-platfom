'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Clock, MapPin, Store } from 'lucide-react';
import { useTagdeer } from '@/context/TagdeerContext';
import {
    libyaHourNow, offerKindLabel, offerRuleLine, offerState, offerStateText, offerValueLabel, sortOffers,
} from '@/lib/rewardsHub';

const CITIES = ['Tripoli', 'Benghazi'];
const CITY_AR = { Tripoli: 'طرابلس', Benghazi: 'بنغازي' };

/**
 * Rewards hub, Near me: counter offers a member can use on their next visit,
 * in their city. Read only: nothing is claimed by listing an offer.
 */
export default function NearMeOffers() {
    const { supabase, user, lang } = useTagdeer() || {};
    const ar = lang === 'ar';
    const homeCity = CITIES.includes(user?.city) ? user.city : '';
    const [city, setCity] = useState(homeCity);
    const [offers, setOffers] = useState(null);
    const [failed, setFailed] = useState(false);

    useEffect(() => { setCity(homeCity); }, [homeCity]);

    useEffect(() => {
        if (!supabase?.rpc || !user?.id) return;
        let cancelled = false;
        setOffers(null);
        setFailed(false);
        supabase.rpc('get_offers_near_me', { p_region: city || null }).then(({ data, error }) => {
            if (cancelled) return;
            if (error) { setFailed(true); setOffers([]); return; }
            setOffers(Array.isArray(data) ? data : []);
        });
        return () => { cancelled = true; };
    }, [supabase, user?.id, city]);

    const hour = libyaHourNow();
    const sorted = useMemo(() => sortOffers(offers, hour), [offers, hour]);

    const chip = (value, label) => (
        <button
            key={value || 'all'}
            type="button"
            data-testid={`near-city-${value || 'all'}`}
            aria-pressed={city === value}
            onClick={() => setCity(value)}
            className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-colors ${
                city === value
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-white text-slate-600 border-slate-200 hover:border-emerald-300'
            }`}
        >
            {label}
        </button>
    );

    return (
        <section data-testid="near-me-offers" dir={ar ? 'rtl' : 'ltr'}>
            <div className="mb-4">
                <h2 className="text-xl font-black text-slate-900 dark:text-white">
                    {ar ? 'عروض قريبة منك' : 'Offers near you'}
                </h2>
                <p className="text-sm text-slate-500 mt-1">
                    {ar
                        ? 'عروض تحصل عليها عند الكاونتر: أظهر بطاقة القَدْر عند الدفع.'
                        : 'Offers you get at the counter: show your Gader Pass when you pay.'}
                </p>
            </div>

            <div className="flex flex-wrap gap-2 mb-5" role="group" aria-label={ar ? 'المدينة' : 'City'}>
                {CITIES.map((c) => chip(c, ar ? CITY_AR[c] : c))}
                {chip('', ar ? 'كل المدن' : 'All cities')}
            </div>

            {offers === null ? (
                <div className="grid gap-3" aria-busy="true">
                    {[1, 2, 3].map((i) => <div key={i} className="h-24 rounded-2xl bg-slate-100 animate-pulse" />)}
                </div>
            ) : sorted.length === 0 ? (
                <div data-testid="near-empty" className="text-center py-12 rounded-2xl border border-slate-200 bg-white">
                    <MapPin className="w-10 h-10 text-slate-300 mx-auto mb-3" aria-hidden="true" />
                    <p className="font-bold text-slate-800">
                        {failed
                            ? (ar ? 'تعذّر تحميل العروض الآن.' : "Offers couldn't load right now.")
                            : (ar ? 'لا توجد عروض عند الكاونتر هنا بعد.' : 'No counter offers here yet.')}
                    </p>
                    {!failed && (
                        <p className="text-sm text-slate-500 mt-1 max-w-sm mx-auto">
                            {ar
                                ? 'عندما يطلق مكان قريب عرضاً أو بطاقة أختام سيظهر هنا.'
                                : 'When a place nearby starts an offer or a stamp card, it shows here.'}
                        </p>
                    )}
                </div>
            ) : (
                <ul className="grid gap-3">
                    {sorted.map((offer) => {
                        const state = offerState(offer, hour);
                        const ready = state === 'ready';
                        const rule = offerRuleLine(offer, lang);
                        const body = (
                            <div className={`flex gap-3 rounded-2xl border p-4 bg-white transition-shadow ${
                                ready ? 'border-emerald-200 hover:shadow-md' : 'border-slate-200 opacity-80'
                            }`}>
                                <div className="w-12 h-12 shrink-0 rounded-xl bg-slate-100 overflow-hidden flex items-center justify-center">
                                    {offer.logo_url
                                        ? <img src={offer.logo_url} alt="" className="w-full h-full object-cover" />
                                        : <Store className="w-5 h-5 text-slate-400" aria-hidden="true" />}
                                </div>
                                <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-2 mb-0.5">
                                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800">
                                            {offerKindLabel(offer, lang)}
                                        </span>
                                        <span className="text-xs text-slate-500 truncate">{offer.business_name}</span>
                                    </div>
                                    <p className="font-black text-slate-900">{offerValueLabel(offer, lang)}</p>
                                    {rule && <p className="text-xs text-slate-500 mt-0.5">{rule}</p>}
                                    <p
                                        data-testid={`near-state-${offer.program_id}`}
                                        className={`text-xs font-semibold mt-1.5 flex items-center gap-1 ${ready ? 'text-emerald-700' : 'text-slate-500'}`}
                                    >
                                        {state === 'later' && <Clock className="w-3.5 h-3.5" aria-hidden="true" />}
                                        {offerStateText(state, offer, lang)}
                                    </p>
                                </div>
                            </div>
                        );
                        return (
                            <li key={offer.program_id} data-testid={`near-offer-${offer.program_id}`} data-state={state}>
                                {offer.slug
                                    ? <Link href={`/b/${offer.slug}`} className="block">{body}</Link>
                                    : body}
                            </li>
                        );
                    })}
                </ul>
            )}
        </section>
    );
}
