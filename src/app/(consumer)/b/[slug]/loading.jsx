import { Skeleton } from '@/components/ui/SkeletonLoaders';

/**
 * Route-level streaming skeleton for Public Business Storefront (/b/[slug])
 */
export default function StorefrontLoading() {
    return (
        <div className="min-h-screen bg-[#f0f2f5] dark:bg-black/95 pb-24" aria-busy="true" aria-label="Loading storefront">
            {/* Banner + circular logo placeholder */}
            <div className="w-full h-56 md:h-72 bg-slate-200 dark:bg-slate-800 relative animate-pulse">
                <div className="max-w-3xl mx-auto h-full relative px-4 md:px-8">
                    <div className="absolute -bottom-12 start-4 md:start-8 w-28 h-28 md:w-32 md:h-32 rounded-full border-4 border-[#f0f2f5] dark:border-black/95 bg-slate-300 dark:bg-slate-700 shadow-md" />
                </div>
            </div>

            <div className="max-w-3xl mx-auto px-4 md:px-8 pt-16 space-y-6">
                {/* Breadcrumb shimmer */}
                <div className="flex items-center gap-2">
                    <Skeleton className="h-3.5 w-14" />
                    <Skeleton className="h-3.5 w-16" />
                    <Skeleton className="h-3.5 w-24" />
                </div>

                {/* Title & category */}
                <div className="space-y-3">
                    <Skeleton className="h-9 w-72 max-w-full rounded-xl" />
                    <Skeleton className="h-5 w-48 rounded-lg" />
                </div>

                {/* Social icon row */}
                <div className="flex gap-2">
                    {[0, 1, 2, 3].map((i) => (
                        <Skeleton key={i} className="w-10 h-10 rounded-full" />
                    ))}
                </div>

                {/* Description lines */}
                <div className="space-y-2.5 pt-2">
                    <Skeleton className="h-4 w-full" />
                    <Skeleton className="h-4 w-5/6" />
                    <Skeleton className="h-4 w-2/3" />
                </div>

                {/* CTA Buttons */}
                <div className="grid grid-cols-2 gap-4">
                    <Skeleton className="h-14 rounded-xl" />
                    <Skeleton className="h-14 rounded-xl" />
                </div>

                {/* Gader Index Score Card */}
                <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 space-y-4">
                    <div className="flex justify-between items-center">
                        <Skeleton className="h-6 w-36" />
                        <Skeleton className="h-8 w-20 rounded-xl" />
                    </div>
                    <Skeleton className="h-4 w-full rounded-full" />
                    <div className="space-y-3 pt-2">
                        <Skeleton className="h-20 w-full rounded-2xl" />
                        <Skeleton className="h-20 w-full rounded-2xl" />
                    </div>
                </div>
            </div>
        </div>
    );
}
