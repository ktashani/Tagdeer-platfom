import { Skeleton } from '@/components/ui/SkeletonLoaders';

/**
 * Route-level streaming skeleton for /guides index
 */
export default function GuidesIndexLoading() {
    return (
        <div className="min-h-screen bg-slate-50 pb-20" aria-busy="true" aria-label="Loading Libya guides">
            <div className="bg-slate-900 py-16 md:py-20">
                <div className="max-w-5xl mx-auto px-4 text-center space-y-4 flex flex-col items-center">
                    <div className="h-7 w-56 rounded-full bg-slate-800 animate-pulse" />
                    <div className="h-12 w-3/4 max-w-2xl rounded-2xl bg-slate-800 animate-pulse" />
                    <div className="h-5 w-2/3 max-w-xl rounded-lg bg-slate-800 animate-pulse" />
                </div>
            </div>
            <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 -mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {[0, 1, 2, 3, 4, 5].map((i) => (
                    <div key={i} className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-4">
                        <div className="flex justify-between">
                            <Skeleton className="h-6 w-36 rounded-full" />
                            <Skeleton className="w-11 h-11 rounded-2xl" />
                        </div>
                        <Skeleton className="h-6 w-4/5 rounded-lg" />
                        <Skeleton className="h-4 w-full" />
                        <Skeleton className="h-4 w-5/6" />
                        <div className="flex gap-2 pt-2">
                            <Skeleton className="h-6 w-20 rounded-lg" />
                            <Skeleton className="h-6 w-20 rounded-lg" />
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}
