import React from 'react';
import Link from 'next/link';
import { MapPin, ThumbsUp, ArrowLeft, ArrowRight, PlusCircle } from 'lucide-react';

/**
 * Real businesses right under the search box. `businesses` comes from
 * buildTopListings() on the server (published storefronts, refreshed hourly),
 * so the cards are in the first HTML and show before any JavaScript loads,
 * which matters on slow connections.
 */
export default function HomeTopBusinesses({ businesses = [], lang = 'ar', isRTL = true }) {
    const DirArrow = isRTL ? ArrowLeft : ArrowRight;
    const ar = lang === 'ar';

    return (
        <section
            className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-10"
            dir={isRTL ? 'rtl' : 'ltr'}
            aria-labelledby="home-top-businesses-heading"
        >
            <div className="flex items-end justify-between gap-3 mb-4">
                <div>
                    <h2 id="home-top-businesses-heading" className="text-xl sm:text-2xl font-black text-slate-900">
                        {ar ? 'الأكثر تقديراً في ليبيا' : 'Most rated in Libya'}
                    </h2>
                    <p className="text-sm text-slate-500 mt-0.5">
                        {ar ? 'اختر نشاطاً وشارك تجربتك أو اطّلع على تجارب غيرك' : 'Pick a business to rate it or read what others said'}
                    </p>
                </div>
                <Link
                    href="/discover"
                    className="inline-flex items-center gap-1 text-sm font-bold text-emerald-700 hover:text-emerald-800 hover:underline shrink-0"
                >
                    <span>{ar ? 'عرض الكل' : 'See all'}</span>
                    <DirArrow className="w-4 h-4" aria-hidden="true" />
                </Link>
            </div>

            {businesses.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center space-y-3">
                    <p className="text-slate-600">
                        {ar ? 'تصفح الأنشطة في ليبيا أو أضف نشاطاً وشارك أول تقدير.' : 'Browse businesses in Libya or add one and give the first Tagdeer.'}
                    </p>
                    <div className="flex flex-wrap justify-center gap-3">
                        <Link href="/discover" className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm">
                            {ar ? 'تصفح الأنشطة' : 'Browse businesses'}
                        </Link>
                        <Link href="/add" className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl border border-slate-300 text-slate-700 font-bold text-sm hover:bg-slate-50">
                            <PlusCircle className="w-4 h-4" aria-hidden="true" />
                            {ar ? 'أضف نشاطاً' : 'Add a business'}
                        </Link>
                    </div>
                </div>
            ) : (
                <ul className="flex gap-3 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden snap-x snap-mandatory pb-3 -mx-4 px-4 sm:mx-0 sm:px-0 sm:grid sm:grid-cols-2 lg:grid-cols-4 sm:overflow-visible">
                    {businesses.map((b) => (
                        <li key={b.slug} className="snap-start shrink-0 w-[72%] sm:w-auto">
                            <Link
                                href={`/b/${b.slug}`}
                                className="h-full flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 hover:border-emerald-400 hover:shadow-sm transition-colors"
                            >
                                <div className="min-w-0">
                                    <h3 className="font-extrabold text-slate-900 leading-snug line-clamp-2">{b.name}</h3>
                                    <p className="mt-1 text-xs text-slate-500 flex items-center gap-1 min-w-0">
                                        <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
                                        <span className="truncate">
                                            {[ar ? b.cityAr : b.cityEn, ar ? b.categoryAr : b.categoryEn].filter(Boolean).join(' • ')}
                                        </span>
                                    </p>
                                </div>
                                <div className="flex items-center justify-between gap-2 text-sm">
                                    {b.votes > 0 ? (
                                        <span className="inline-flex items-center gap-1 font-bold text-slate-700">
                                            <ThumbsUp className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                                            {b.votes} {ar ? 'تقدير' : 'Tagdeer'}
                                        </span>
                                    ) : (
                                        <span className="font-bold text-emerald-700">{ar ? 'كن أول من يقدّر' : 'Be the first to rate'}</span>
                                    )}
                                    {b.score != null && (
                                        <span
                                            className="px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-800 font-black"
                                            title={ar ? 'مؤشر القَدْر' : 'Gader Index'}
                                        >
                                            {b.score}
                                        </span>
                                    )}
                                </div>
                            </Link>
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}
