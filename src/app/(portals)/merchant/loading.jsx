import { Skeleton, SkeletonStats, SkeletonList } from '@/components/ui/SkeletonLoaders';

/**
 * Route-level streaming skeleton for Merchant Portal pages
 */
export default function MerchantLoading() {
    return (
        <div className="space-y-8 py-4" aria-busy="true" aria-label="Loading merchant portal">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-2">
                    <Skeleton className="h-8 w-56 rounded-xl" />
                    <Skeleton className="h-4 w-80 max-w-full rounded-lg" />
                </div>
                <Skeleton className="h-10 w-36 rounded-xl" />
            </div>

            <SkeletonStats count={4} variant="light" />

            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
                <Skeleton className="h-6 w-48 mb-4" />
                <SkeletonList count={4} variant="light" />
            </div>
        </div>
    );
}
