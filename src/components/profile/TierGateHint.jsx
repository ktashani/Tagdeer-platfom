'use client';

import React, { useEffect, useState } from 'react';
import { CheckCircle2, Circle } from 'lucide-react';
import { useTagdeer } from '@/context/TagdeerContext';

const TIER_AR = { Guest: 'ضيف', Bronze: 'برونزي', Silver: 'فضي', Gold: 'ذهبي', VIP: 'VIP' };

const num = (v) => Math.max(0, Math.round(Number(v) || 0));

// One line per missing requirement from member_tier_status().missing.
export function describeMissing(item, lang) {
    const ar = lang === 'ar';
    const need = num(item?.need);
    const have = num(item?.have);
    const left = Math.max(need - have, 0);
    switch (item?.kind) {
        case 'gader':
            return ar ? `اكسب ${left.toLocaleString('ar-LY')} قَدْر إضافي` : `Earn ${left.toLocaleString('en-US')} more Gader`;
        case 'phone_verified':
            return ar ? 'وثّق رقم هاتفك' : 'Verify your phone number';
        case 'account_days':
            return ar
                ? `يصبح عمر حسابك ${need} يومًا (باقي ${left} يوم)`
                : `Your account turns ${need} days old (${left} ${left === 1 ? 'day' : 'days'} to go)`;
        case 'businesses':
            return ar
                ? `قيّم ${left} أماكن مختلفة أخرى (${have} من ${need})`
                : `Rate ${left} more different ${left === 1 ? 'place' : 'places'} (${have} of ${need})`;
        default:
            return null;
    }
}

export function tierHeading(nextTier, lang) {
    if (!nextTier) return null;
    return lang === 'ar' ? `للوصول إلى ${TIER_AR[nextTier] || nextTier}:` : `To reach ${nextTier}:`;
}

/**
 * What is left before the next tier (G3). A tier needs its Gader and its gate
 * (verified phone, account age, places rated), so Gader alone can be enough
 * on the bar while the tier still waits on something else.
 */
export function TierGateHint({ status: statusProp, lang: langProp }) {
    const ctx = useTagdeer() || {};
    const lang = langProp || ctx.lang;
    const { supabase, user } = ctx;
    const [fetched, setFetched] = useState(null);
    const status = statusProp || fetched;

    useEffect(() => {
        if (statusProp || !supabase?.rpc || !user?.id) return;
        let cancelled = false;
        supabase.rpc('member_tier_status').then(({ data, error }) => {
            if (!cancelled && !error && data && !data.error) setFetched(data);
        });
        return () => { cancelled = true; };
    }, [statusProp, supabase, user?.id, user?.gader]);

    if (!status?.next_tier) return null;
    const missing = (status.missing || []).filter(m => m?.kind);
    if (missing.length === 0) return null;
    const gaderDone = !missing.some(m => m.kind === 'gader');

    return (
        <div className="mt-3 rounded-lg border border-slate-200 bg-white p-3 text-sm" data-testid="tier-gate-hint">
            <p className="font-semibold text-slate-700 mb-1">{tierHeading(status.next_tier, lang)}</p>
            <ul className="space-y-1">
                {gaderDone && (
                    <li className="flex items-center gap-2 text-emerald-700">
                        <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>{lang === 'ar' ? 'لديك ما يكفي من القَدْر' : 'You have enough Gader'}</span>
                    </li>
                )}
                {missing.map((m) => {
                    const text = describeMissing(m, lang);
                    if (!text) return null;
                    return (
                        <li key={m.kind} className="flex items-center gap-2 text-slate-600">
                            <Circle className="w-4 h-4 shrink-0 text-slate-400" aria-hidden="true" />
                            <span>{text}</span>
                        </li>
                    );
                })}
            </ul>
        </div>
    );
}

export default TierGateHint;
