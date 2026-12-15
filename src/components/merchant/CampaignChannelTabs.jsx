"use client";

import Link from 'next/link';
import { Sparkles, Store, QrCode, MessageCircle } from 'lucide-react';

/**
 * Splits the merchant's campaigns into the two families of decision D-01:
 *   grow    – community pool campaigns that Tagdeer distributes to new customers
 *   counter – walk-in grants (live Gader Pass scan) and apology offers (inbox)
 */
export default function CampaignChannelTabs({
    activeTab,
    onChange,
    counts = { grow: 0, counter: 0 },
    redemptions = { redeemed: 0, gader: 0 },
    lang = 'ar',
    inboxHref = '/inbox',
    dashboardHref = '/dashboard',
}) {
    const isRTL = lang === 'ar';

    const tabs = [
        {
            key: 'grow',
            icon: Sparkles,
            label: isRTL ? 'النمو: زبائن جدد' : 'Grow: new customers',
            hint: isRTL ? 'صندوق المجتمع يوزّعه تقدير' : 'Community pool, distributed by Tagdeer',
            active: 'border-indigo-500 bg-indigo-50 text-indigo-800 dark:bg-indigo-900/20 dark:text-indigo-300',
        },
        {
            key: 'counter',
            icon: Store,
            label: isRTL ? 'الكاونتر والاعتذارات' : 'Counter & disputes',
            hint: isRTL ? 'منح عند مسح بطاقة القَدْر، واعتذار من صندوق الحلول' : 'Walk-in grants and apology offers',
            active: 'border-emerald-500 bg-emerald-50 text-emerald-800 dark:bg-emerald-900/20 dark:text-emerald-300',
        },
    ];

    return (
        <div className="space-y-3" dir={isRTL ? 'rtl' : 'ltr'}>
            <div role="tablist" aria-label={isRTL ? 'أنواع الحملات' : 'Campaign families'} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {tabs.map(({ key, icon: Icon, label, hint, active }) => {
                    const selected = activeTab === key;
                    return (
                        <button
                            key={key}
                            type="button"
                            role="tab"
                            id={`campaign-tab-${key}`}
                            aria-selected={selected}
                            aria-controls="campaign-tabpanel"
                            onClick={() => onChange?.(key)}
                            className={`flex items-center gap-3 rounded-xl border-2 p-4 text-start transition-colors ${selected
                                ? active
                                : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300'}`}
                        >
                            <Icon className="w-6 h-6 shrink-0" />
                            <span className="flex-1">
                                <span className="block font-semibold">{label}</span>
                                <span className="block text-xs opacity-75">{hint}</span>
                            </span>
                            <span className="rounded-full bg-white/80 dark:bg-slate-900 px-2.5 py-0.5 text-xs font-bold" data-testid={`tab-count-${key}`}>
                                {counts[key] ?? 0}
                            </span>
                        </button>
                    );
                })}
            </div>

            {activeTab === 'grow' ? (
                <p className="text-sm text-slate-600 dark:text-slate-400" data-testid="grow-summary">
                    {isRTL
                        ? `استُخدم ${redemptions.redeemed} كوبوناً من حملاتك المعروضة، وكسب الأعضاء ${redemptions.gader} قَدْر عند استخدامها.`
                        : `${redemptions.redeemed} coupons from the campaigns shown were used in your store; members earned ${redemptions.gader} Gader for them.`}
                </p>
            ) : (
                <div className="flex flex-wrap gap-2 text-sm" data-testid="counter-links">
                    <Link href={dashboardHref} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-900">
                        <QrCode className="w-4 h-4 text-emerald-600" />
                        {isRTL ? 'امسح بطاقة القَدْر من لوحة التحكم' : 'Scan a Gader Pass from your dashboard'}
                    </Link>
                    <Link href={inboxHref} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-900">
                        <MessageCircle className="w-4 h-4 text-emerald-500" />
                        {isRTL ? 'صندوق الحلول (كوبونات الاعتذار)' : 'Resolution inbox (apology offers)'}
                    </Link>
                    <span className="text-xs text-slate-500 self-center">
                        {isRTL ? 'هذه الكوبونات لا تمنح الأعضاء قَدْراً عند استخدامها.' : 'These coupons do not pay Gader when used.'}
                    </span>
                </div>
            )}
        </div>
    );
}
