import { Skeleton } from '@/components/ui/SkeletonLoaders';

/**
 * Route-level streaming skeleton for /guides/[slug] editorial guide landing page
 */
export default function GuideDetailLoading() {
    return (
        <div className="min-h-screen bg-slate-50 pb-20" aria-busy="true" aria-label="Loading guide">
            <div className="bg-slate-900 pt-10 pb-16">
                <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-5">
                    <div className="h-4 w-56 rounded bg-slate-800 animate-pulse" />
                    <div className="h-7 w-44 rounded-full bg-slate-800 animate-pulse" />
                    <div className="h-11 w-3/4 max-w-2xl rounded-xl bg-slate-800 animate-pulse" />
                    <div className="h-5 w-2/3 max-w-xl rounded-lg bg-slate-800 animate-pulse" />
                </div>
            </div>
            <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 -mt-6 space-y-4">
                {[0, 1, 2, 3].map((i) => (
                    <div key={i} className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm flex flex-col md:flex-row gap-5">
                        <div className="flex items-start gap-4 flex-1">
                            <Skeleton className="w-12 h-12 rounded-2xl shrink-0" />
                            <div className="flex-1 space-y-3">
                                <Skeleton className="h-6 w-2/3 rounded-lg" />
                                <div className="flex gap-2">
                                    <Skeleton className="h-6 w-28 rounded-lg" />
                                    <Skeleton className="h-6 w-32 rounded-lg" />
                                </div>
                                <Skeleton className="h-4 w-full" />
                            </div>
                        </div>
                        <div className="md:w-72 shrink-0 bg-slate-50 rounded-2xl p-4 space-y-3 border border-slate-100">
                            <Skeleton className="h-5 w-full" />
                            <Skeleton className="h-10 w-full rounded-xl" />
                            <Skeleton className="h-9 w-full rounded-xl" />
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}
