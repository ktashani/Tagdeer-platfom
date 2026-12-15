import Link from 'next/link';
import { createClient } from '@supabase/supabase-js';
import { resolveRegionByDbName } from '@/lib/seoTaxonomy';
import { formatBusinessLocation } from '@/lib/locationDisplay';
import { formatGaderPercent } from '@/lib/gaderScore';

const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
);

/**
 * Streaming skeleton fallback for RelatedBusinessesSection
 * (allows /b/[slug] primary content to stream immediately without waiting on related query)
 */
export function RelatedBusinessesSkeleton() {
    return (
        <section className="mt-12" aria-busy="true" aria-label="Loading similar businesses">
            <div className="flex items-center justify-between gap-3 mb-4">
                <div className="h-7 w-52 rounded-lg bg-slate-200 dark:bg-slate-800 animate-pulse" />
                <div className="h-4 w-20 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[0, 1, 2, 3].map((i) => (
                    <div
                        key={i}
                        className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 flex items-start justify-between gap-2"
                    >
                        <div className="space-y-2 flex-1">
                            <div className="h-5 w-3/4 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
                            <div className="h-3.5 w-1/3 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
                        </div>
                        <div className="h-6 w-12 rounded-full bg-slate-200 dark:bg-slate-800 animate-pulse shrink-0" />
                    </div>
                ))}
            </div>
        </section>
    );
}

/**
 * Async Server Component streamed via <Suspense> to eliminate the sequential
 * storefront → relatedBusinesses waterfall on /b/[slug].
 */
export default async function RelatedBusinessesSection({
    businessId,
    businessCategory,
    businessRegion,
    categoryInfo,
    regionInfo,
    isRTL,
    relatedTitle,
}) {
    let relatedBusinesses = [];
    try {
        const categoryFilterValues = categoryInfo?.dbValues || (businessCategory ? [businessCategory] : []);
        if (categoryFilterValues.length > 0) {
            const { data: relatedRows } = await supabase
                .from('storefronts')
                .select('slug, seo_metadata, businesses!inner ( id, name, region, neighborhood, category, display_score, recommends, complains, claimed_by )')
                .eq('status', 'published')
                .neq('business_id', businessId)
                .in('businesses.category', categoryFilterValues)
                .limit(12);

            if (Array.isArray(relatedRows)) {
                relatedBusinesses = relatedRows
                    .filter((r) => r.slug && r.businesses)
                    .sort((a, b) => {
                        const aSame = a.businesses.region === businessRegion ? 1 : 0;
                        const bSame = b.businesses.region === businessRegion ? 1 : 0;
                        if (bSame !== aSame) return bSame - aSame;
                        const aVotes = (a.businesses.recommends || 0) + (a.businesses.complains || 0);
                        const bVotes = (b.businesses.recommends || 0) + (b.businesses.complains || 0);
                        return bVotes - aVotes;
                    })
                    .slice(0, 6);
            }
        }
    } catch {
        relatedBusinesses = [];
    }

    if (relatedBusinesses.length === 0) return null;

    return (
        <section className="mt-12" aria-labelledby="related-businesses-heading">
            <div className="flex items-center justify-between gap-3 mb-4">
                <h2 id="related-businesses-heading" className="text-2xl font-black text-slate-900 dark:text-white">
                    {isRTL
                        ? `${relatedTitle} ${regionInfo.arIn}`
                        : `${relatedTitle} ${regionInfo.enIn}`}
                </h2>
                {categoryInfo && (
                    <Link
                        href={`/discover/${regionInfo.slug}/${categoryInfo.slug}`}
                        className="text-sm font-bold text-emerald-600 hover:underline shrink-0"
                    >
                        {isRTL ? 'عرض الكل ←' : 'View all →'}
                    </Link>
                )}
            </div>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {relatedBusinesses.map((rel) => {
                    const rb = rel.businesses;
                    const relVotes = (rb.recommends || 0) + (rb.complains || 0);
                    const relScore =
                        rb.display_score != null && relVotes > 0 ? formatGaderPercent(rb.display_score, !!rb.claimed_by) : null;
                    const relRegion = resolveRegionByDbName(rb.region);
                    const relLocation = formatBusinessLocation({
                        region: rb.region,
                        neighborhood: rb.neighborhood,
                        seoMetadata: rel.seo_metadata,
                        contextRegion: businessRegion,
                        lang: isRTL ? 'ar' : 'en',
                    });

                    return (
                        <li key={rel.slug}>
                            <Link
                                href={`/b/${rel.slug}`}
                                className="block bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 hover:border-emerald-400 hover:shadow-md transition-all"
                            >
                                <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0">
                                        <h3 className="font-bold text-slate-900 dark:text-white truncate">
                                            {rb.name}
                                        </h3>
                                        {relLocation.cardLabel && (
                                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 truncate">
                                                {relLocation.cardLabel}
                                            </p>
                                        )}
                                    </div>
                                    {relScore ? (
                                        <span className="shrink-0 px-2.5 py-1 rounded-full text-xs font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                            {relScore}
                                        </span>
                                    ) : (
                                        <span className="shrink-0 px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-500">
                                            {isRTL ? 'جديد' : 'New'}
                                        </span>
                                    )}
                                </div>
                            </Link>
                        </li>
                    );
                })}
            </ul>
        </section>
    );
}
