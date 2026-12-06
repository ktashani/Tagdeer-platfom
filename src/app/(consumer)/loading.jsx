import { Skeleton } from '@/components/ui/SkeletonLoaders';

/**
 * Route-level streaming skeleton for Consumer pages (Home, Add, Profile, Wallet, etc.)
 */
export default function ConsumerLoading() {
    return (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8 animate-in fade-in duration-200" aria-busy="true" aria-label="Loading content">
            {/* Header shimmer */}
            <div className="space-y-3">
                <Skeleton className="h-9 w-64 rounded-xl" />
                <Skeleton className="h-4 w-96 max-w-full rounded-lg" />
            </div>

            {/* Content cards grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {[0, 1, 2, 3].map((i) => (
                    <div
                        key={i}
                        className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-4"
                    >
                        <div className="flex items-start gap-4">
                            <Skeleton className="w-16 h-16 rounded-2xl shrink-0" />
                            <div className="flex-1 space-y-2.5">
                                <Skeleton className="h-6 w-3/4 rounded-lg" />
                                <div className="flex gap-2">
                                    <Skeleton className="h-5 w-20 rounded-md" />
                                    <Skeleton className="h-5 w-24 rounded-md" />
                                </div>
                            </div>
                        </div>
                        <div className="bg-slate-50 rounded-xl p-4 space-y-3 border border-slate-100">
                            <div className="flex justify-between">
                                <Skeleton className="h-5 w-28" />
                                <Skeleton className="h-5 w-16" />
                            </div>
                            <Skeleton className="h-4 w-full rounded-full" />
                        </div>
                        <div className="flex gap-3">
                            <Skeleton className="h-11 flex-1 rounded-xl" />
                            <Skeleton className="h-11 flex-1 rounded-xl" />
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}
