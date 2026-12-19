'use client';

import { useEffect, useState } from 'react';
import { Trophy } from 'lucide-react';
import { useTagdeer } from '@/context/TagdeerContext';
import DrawCard from '@/components/consumer/DrawCard';

/**
 * Shows active & recent Verified Draws hosted by a single business on /b/[slug].
 * Renders nothing if the business has no active or recently drawn giveaways.
 */
export default function BusinessDraws({ businessId, isRTL = true }) {
    const { supabase, user } = useTagdeer();
    const [draws, setDraws] = useState([]);

    useEffect(() => {
        if (!supabase || !businessId) return;
        let cancelled = false;
        (async () => {
            const { data, error } = await supabase.rpc('list_public_draws', {
                p_business_id: businessId,
                p_scope: 'business',
            });
            if (!cancelled && !error && Array.isArray(data)) {
                setDraws(data);
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [supabase, businessId, user?.id]);

    if (draws.length === 0) return null;

    return (
        <section
            className="mt-6"
            data-testid="business-draws"
            aria-label={isRTL ? 'السحوبات الموثّقة الجارية' : 'Verified draws'}
        >
            <div className="flex items-center justify-between gap-2 mb-3">
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                    <span className="w-7 h-7 rounded-lg bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 inline-flex items-center justify-center">
                        <Trophy className="w-4 h-4" aria-hidden="true" />
                    </span>
                    {isRTL ? 'سحوبات موثّقة من هذا النشاط' : 'Verified draws by this business'}
                </h2>
                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300">
                    {isRTL ? 'مجاني 100%' : '100% Free'}
                </span>
            </div>
            <div className="space-y-4">
                {draws.map((d) => (
                    <DrawCard key={d.id} draw={d} compact />
                ))}
            </div>
        </section>
    );
}
