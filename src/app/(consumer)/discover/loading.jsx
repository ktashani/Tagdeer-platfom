import { Skeleton, BusinessCardSkeletonGrid } from '@/components/ui/SkeletonLoaders';

/**
 * Route-level streaming skeleton for /discover directory
 */
export default function DiscoverLoading() {
    return (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8" aria-busy="true" aria-label="Loading businesses">
            <Skeleton className="h-9 w-64 rounded-xl" />

            {/* Search & filter bar skeleton */}
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 flex flex-col md:flex-row gap-4">
                <Skeleton className="h-12 flex-1 rounded-xl" />
                <div className="flex gap-4">
                    <Skeleton className="h-12 w-36 rounded-xl" />
                    <Skeleton className="h-12 w-36 rounded-xl" />
                </div>
            </div>

            <BusinessCardSkeletonGrid count={6} />
        </div>
    );
}
