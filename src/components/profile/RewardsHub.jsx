'use client';

import React, { useEffect, useState } from 'react';
import { useSearchParams, useRouter, usePathname } from 'next/navigation';
import { useTagdeer } from '@/context/TagdeerContext';
import { hubTabFromQuery } from '@/lib/rewardsHub';
import { WalletTab } from './WalletTab';
import NearMeOffers from './NearMeOffers';
import FollowingList from './FollowingList';
import LevelTab from './LevelTab';

const TABS = [
    { id: 'near', ar: 'قريب مني', en: 'Near me' },
    { id: 'coupons', ar: 'كوبوناتي', en: 'My coupons' },
    { id: 'level', ar: 'مستواي', en: 'My level' },
];

/**
 * Rewards hub (L1d): Near me, My coupons and My level on one screen.
 * My coupons is the existing wallet, unchanged, and stays the default tab.
 * ?tab=near|coupons|level opens a tab directly, so notifications can link to it.
 */
export default function RewardsHub() {
    const { lang } = useTagdeer() || {};
    const ar = lang === 'ar';
    const params = useSearchParams();
    const router = useRouter();
    const pathname = usePathname();
    const queryTab = params?.get('tab') || null;
    const [tab, setTab] = useState(() => hubTabFromQuery(queryTab));

    // Follow the address when it changes (a link or the back button).
    useEffect(() => { setTab(hubTabFromQuery(queryTab)); }, [queryTab]);

    const choose = (id) => {
        setTab(id);
        if (router?.replace && pathname) router.replace(id === 'coupons' ? pathname : `${pathname}?tab=${id}`, { scroll: false });
    };

    return (
        <div className="w-full">
            <div
                role="tablist"
                aria-label={ar ? 'المكافآت' : 'Rewards'}
                dir={ar ? 'rtl' : 'ltr'}
                className="grid grid-cols-3 gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-2xl mb-6 max-w-md"
            >
                {TABS.map((t) => (
                    <button
                        key={t.id}
                        type="button"
                        role="tab"
                        id={`hub-tab-${t.id}`}
                        data-testid={`hub-tab-${t.id}`}
                        aria-selected={tab === t.id}
                        aria-controls={`hub-panel-${t.id}`}
                        onClick={() => choose(t.id)}
                        className={`py-2.5 rounded-xl text-sm font-bold transition-all ${
                            tab === t.id
                                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                                : 'text-slate-500 hover:text-slate-800'
                        }`}
                    >
                        {ar ? t.ar : t.en}
                    </button>
                ))}
            </div>

            <div role="tabpanel" id={`hub-panel-${tab}`} aria-labelledby={`hub-tab-${tab}`}>
                {tab === 'near' && (<><FollowingList /><NearMeOffers /></>)}
                {tab === 'coupons' && <WalletTab />}
                {tab === 'level' && <LevelTab />}
            </div>
        </div>
    );
}
