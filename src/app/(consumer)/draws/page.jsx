'use client';

import { useEffect, useState } from 'react';
import { Trophy, Sparkles, ShieldCheck } from 'lucide-react';
import { useTagdeer } from '@/context/TagdeerContext';
import DrawCard from '@/components/consumer/DrawCard';

/**
 * Public Verified Draws Hub (/draws) — shows active Tagdeer Platform Draws,
 * active Merchant Draws across Libya, and recently pulled verified winners.
 */
export default function DrawsHubPage() {
    const { supabase, user, lang, isRTL } = useTagdeer();
    const ar = lang === 'ar' || isRTL;
    const [draws, setDraws] = useState([]);
    const [loading, setLoading] = useState(true);
    const [filter, setFilter] = useState('all'); // all | platform | business | drawn

    useEffect(() => {
        if (!supabase) return;
        let cancelled = false;
        (async () => {
            setLoading(true);
            const { data, error } = await supabase.rpc('list_public_draws', {
                p_business_id: null,
                p_scope: null,
            });
            if (!cancelled) {
                setDraws(!error && Array.isArray(data) ? data : []);
                setLoading(false);
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [supabase, user?.id]);

    const filtered = draws.filter((d) => {
        if (filter === 'platform') return d.scope === 'platform' && d.status === 'active';
        if (filter === 'business') return d.scope === 'business' && d.status === 'active';
        if (filter === 'drawn') return d.status === 'drawn';
        return true;
    });

    const tabs = [
        { id: 'all', ar: 'الكل', en: 'All' },
        { id: 'platform', ar: 'سحوبات تقدير', en: 'Tagdeer Draws' },
        { id: 'business', ar: 'سحوبات الأنشطة', en: 'Business Draws' },
        { id: 'drawn', ar: 'نتائج السحوبات السابقة', en: 'Past Winners' },
    ];

    return (
        <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8 pb-24" dir={ar ? 'rtl' : 'ltr'}>
            <header className="rounded-3xl bg-gradient-to-br from-emerald-600 to-teal-700 text-white p-6 sm:p-8 shadow-lg">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold bg-white/15 px-3 py-1 rounded-full mb-3">
                    <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                    {ar ? 'سحب إلكتروني موثّق وتلقائي ١٠٠٪' : '100% Automated & Provably Fair Draws'}
                </div>
                <h1 className="text-2xl sm:text-3xl font-extrabold flex items-center gap-2">
                    <Trophy className="w-7 h-7 shrink-0" aria-hidden="true" />
                    {ar ? 'السحوبات الموثّقة على تقدير' : 'Tagdeer Verified Draws'}
                </h1>
                <p className="mt-2 text-sm sm:text-base text-emerald-50 max-w-2xl leading-relaxed">
                    {ar
                        ? 'اشترك مجاناً في سحوبات تقدير الشهرية وسحوبات الأنشطة المشاركة — بدون أي رسوم وبدون خصم أي قَدْر. يتم اختيار الفائزين تلقائياً عند انتهاء الوقت مع إثبات نزاهة علني.'
                        : 'Join Tagdeer monthly draws and participating business giveaways for free — zero fees and zero Gader spent. Winners are pulled automatically at deadline with public fairness proof.'}
                </p>
            </header>

            <div className="flex flex-wrap gap-2 mt-6 mb-5" role="tablist">
                {tabs.map((tab) => (
                    <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={filter === tab.id}
                        onClick={() => setFilter(tab.id)}
                        className={`px-4 h-10 rounded-xl text-sm font-bold transition-colors ${
                            filter === tab.id
                                ? 'bg-emerald-600 text-white'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                        }`}
                    >
                        {ar ? tab.ar : tab.en}
                    </button>
                ))}
            </div>

            {loading ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {[1, 2].map((i) => (
                        <div key={i} className="h-56 rounded-2xl bg-slate-100 dark:bg-slate-800/60 animate-pulse" />
                    ))}
                </div>
            ) : filtered.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center">
                    <Sparkles className="w-8 h-8 text-emerald-600 mx-auto mb-2" aria-hidden="true" />
                    <p className="font-bold text-slate-800 dark:text-slate-200">
                        {ar ? 'لا توجد سحوبات في هذا القسم حالياً' : 'No draws in this section right now'}
                    </p>
                    <p className="mt-1 text-sm text-slate-500">
                        {ar
                            ? 'فعّل التنبيهات من حسابك لتصلك فور إطلاق السحب القادم.'
                            : 'Turn on notifications in your profile to hear the moment the next draw opens.'}
                    </p>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {filtered.map((d) => (
                        <DrawCard key={d.id} draw={d} />
                    ))}
                </div>
            )}
        </main>
    );
}
