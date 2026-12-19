'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Trophy, ArrowLeft, ArrowRight } from 'lucide-react';
import { useTagdeer } from '@/context/TagdeerContext';
import DrawCard from '@/components/consumer/DrawCard';

/**
 * Surfaces active Tagdeer Platform Draws on the Home page to drive bulk
 * verified-member sign-ups. Quietly renders nothing when no active platform draw exists.
 */
export default function HomePlatformDrawBanner() {
    const { supabase, user, lang, isRTL } = useTagdeer();
    const ar = lang === 'ar' || isRTL;
    const [draws, setDraws] = useState([]);

    useEffect(() => {
        if (!supabase) return;
        let cancelled = false;
        (async () => {
            const { data, error } = await supabase.rpc('list_public_draws', {
                p_business_id: null,
                p_scope: 'platform',
            });
            if (!cancelled && !error && Array.isArray(data)) {
                setDraws(data.filter((d) => d.status === 'active').slice(0, 2));
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [supabase, user?.id]);

    if (draws.length === 0) return null;
    const DirArrow = ar ? ArrowLeft : ArrowRight;

    return (
        <section
            className="max-w-6xl mx-auto px-4 sm:px-6 mt-8"
            data-testid="home-platform-draws"
            aria-label={ar ? 'سحب تقدير العام الموثّق' : 'Tagdeer official verified draws'}
        >
            <div className="flex items-center justify-between gap-3 mb-3">
                <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                    <Trophy className="w-5 h-5 text-emerald-600" aria-hidden="true" />
                    {ar ? 'سحب تقدير الموثّق — اشترك مجاناً' : 'Tagdeer Verified Draws — Join Free'}
                </h2>
                <Link
                    href="/draws"
                    className="text-xs sm:text-sm font-bold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1 hover:underline"
                >
                    {ar ? 'كل السحوبات' : 'All draws'}
                    <DirArrow className="w-4 h-4" aria-hidden="true" />
                </Link>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {draws.map((d) => (
                    <DrawCard key={d.id} draw={d} />
                ))}
            </div>
        </section>
    );
}
