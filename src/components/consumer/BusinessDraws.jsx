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
            className="mt-4"
            data-testid="business-draws"
            aria-label={isRTL ? 'السحوبات الموثّقة الجارية' : 'Verified draws'}
        >
            <h2 className="text-sm font-bold text-slate-700 dark:text-slate-200 mb-2 flex items-center gap-1.5">
                <Trophy className="w-4 h-4 text-emerald-700" aria-hidden="true" />
                {isRTL ? 'سحوبات موثّقة من هذا النشاط' : 'Verified draws by this business'}
            </h2>
            <div className="space-y-3">
                {draws.map((d) => (
                    <DrawCard key={d.id} draw={d} compact />
                ))}
            </div>
        </section>
    );
}
