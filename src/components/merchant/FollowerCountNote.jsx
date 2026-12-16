"use client";

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Heart } from 'lucide-react';
import { useTagdeer } from '@/context/TagdeerContext';

/**
 * F1: how many members follow the business. The merchant sees the count
 * only, never who follows. Followers hear when a walk-in promotion,
 * Buy X get Y or stamp card goes live.
 */
export default function FollowerCountNote({ businessId, lang = 'en' }) {
    const { supabase } = useTagdeer() || {};
    const [count, setCount] = useState(null);
    const ar = lang === 'ar';

    useEffect(() => {
        if (!supabase?.rpc || !businessId) return;
        let cancelled = false;
        supabase.rpc('business_follow_state', { p_business_id: businessId }).then(({ data, error }) => {
            if (!cancelled && !error && data) setCount(Number(data.follower_count) || 0);
        });
        return () => { cancelled = true; };
    }, [supabase, businessId]);

    if (count === null) return null;

    return (
        <div data-testid="follower-count-note" dir={ar ? 'rtl' : 'ltr'}
            className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-sm">
            <span className="w-9 h-9 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                <Heart className="w-4 h-4" aria-hidden="true" />
            </span>
            <p className="flex-1 text-slate-700">
                <span className="font-bold text-slate-900">
                    {ar ? `${count} ${count === 1 ? 'متابع' : 'متابعين'}` : `${count} ${count === 1 ? 'follower' : 'followers'}`}
                </span>
                {' '}
                {ar
                    ? 'يصلهم تنبيه عندما تنشر عرضاً في المحل أو بطاقة أختام.'
                    : 'They get an alert when you publish a walk-in offer or stamp card.'}
            </p>
            <Link href="/merchant/coupons" className="text-emerald-700 font-semibold text-xs shrink-0">
                {ar ? 'أنشئ عرضاً' : 'Create an offer'}
            </Link>
        </div>
    );
}
