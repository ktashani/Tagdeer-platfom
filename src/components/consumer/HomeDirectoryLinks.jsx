import Link from 'next/link';
import { MapPin, Store } from 'lucide-react';
import { nonEmptyHubs, topListingsByCity, countHubListings, ALL_LIBYA_REGION } from '@/lib/seoHubs';

/**
 * Server-rendered directory links for the home page. They are in the first HTML Google
 * fetches (the rest of the home page fills in on the client), so every city hub,
 * every non-empty City × Category hub and the most active businesses are one click
 * from the home page.
 */
export default function HomeDirectoryLinks({ listings }) {
    if (!Array.isArray(listings) || listings.length === 0) return null;

    const counts = countHubListings(listings);
    const hubs = nonEmptyHubs(counts);
    const cityHubs = hubs.filter((h) => h.region.slug !== ALL_LIBYA_REGION);
    const libyaHubs = hubs.filter((h) => h.region.slug === ALL_LIBYA_REGION);
    const topByCity = topListingsByCity(listings, 6);

    const byCity = new Map();
    for (const h of cityHubs) {
        if (!byCity.has(h.region.slug)) byCity.set(h.region.slug, { region: h.region, hubs: [] });
        byCity.get(h.region.slug).hubs.push(h);
    }

    return (
        <section
            aria-labelledby="home-directory-heading"
            className="bg-white border-t border-slate-200 py-12 px-4"
        >
            <div className="max-w-6xl mx-auto space-y-10" dir="rtl">
                <header className="text-center space-y-2">
                    <h2 id="home-directory-heading" className="text-2xl md:text-3xl font-black text-slate-900">
                        دليل تقدير حسب المدينة والقسم
                    </h2>
                    <p className="text-slate-500 text-sm" lang="en" dir="ltr">
                        Browse the Tagdeer directory by city and category
                    </p>
                </header>

                <nav aria-label="أقسام الدليل في ليبيا" className="flex flex-wrap justify-center gap-2">
                    {libyaHubs.map(({ category, count }) => (
                        <Link
                            key={category.slug}
                            href={`/discover/${ALL_LIBYA_REGION}/${category.slug}`}
                            className="px-3 py-1.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-sm font-semibold hover:bg-emerald-100"
                        >
                            {category.ar} في ليبيا <span className="text-emerald-600">({count})</span>
                        </Link>
                    ))}
                </nav>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    {[...byCity.values()].map(({ region, hubs: regionHubs }) => {
                        const top = topByCity.find((t) => t.region.slug === region.slug)?.listings || [];
                        return (
                            <div key={region.slug} className="rounded-2xl border border-slate-200 p-5 space-y-4">
                                <h3 className="text-lg font-black text-slate-900 flex items-center gap-2">
                                    <MapPin className="w-5 h-5 text-emerald-600" aria-hidden="true" />
                                    <Link href={`/discover/${region.slug}`} className="hover:text-emerald-700">
                                        دليل {region.ar}
                                    </Link>
                                </h3>
                                <ul className="flex flex-wrap gap-2">
                                    {regionHubs.map(({ category, count }) => (
                                        <li key={category.slug}>
                                            <Link
                                                href={`/discover/${region.slug}/${category.slug}`}
                                                className="inline-block px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold hover:bg-emerald-50 hover:text-emerald-800"
                                            >
                                                {category.ar} {region.arIn} ({count})
                                            </Link>
                                        </li>
                                    ))}
                                </ul>
                                {top.length > 0 && (
                                    <div className="space-y-2">
                                        <h4 className="text-sm font-bold text-slate-500">الأكثر تقديراً {region.arIn}</h4>
                                        <ul className="space-y-1">
                                            {top.map((l) => (
                                                <li key={l.slug}>
                                                    <Link
                                                        href={`/b/${l.slug}`}
                                                        className="flex items-center gap-2 text-sm text-slate-800 hover:text-emerald-700"
                                                    >
                                                        <Store className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                                                        <span>{l.name}</span>
                                                    </Link>
                                                </li>
                                            ))}
                                        </ul>
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            </div>
        </section>
    );
}
