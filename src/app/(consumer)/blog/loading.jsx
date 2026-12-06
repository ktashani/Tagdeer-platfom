import { Skeleton } from '@/components/ui/SkeletonLoaders';

export default function BlogIndexLoading() {
    return (
        <div className="min-h-screen bg-slate-50 pb-20" aria-busy="true" aria-label="Loading Tagdeer Journal">
            <div className="bg-slate-900 py-16">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-4">
                    <Skeleton className="h-7 w-56 rounded-full bg-slate-800" />
                    <Skeleton className="h-12 w-3/4 max-w-2xl rounded-xl bg-slate-800" />
                    <Skeleton className="h-5 w-2/3 max-w-xl rounded-lg bg-slate-800" />
                </div>
            </div>
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 -mt-8 space-y-10">
                <div className="bg-white rounded-[2rem] border border-slate-200 overflow-hidden grid grid-cols-1 lg:grid-cols-12 shadow-lg">
                    <Skeleton className="lg:col-span-7 h-72 lg:h-96 rounded-none" />
                    <div className="lg:col-span-5 p-8 space-y-4">
                        <Skeleton className="h-6 w-32 rounded-lg" />
                        <Skeleton className="h-9 w-full rounded-lg" />
                        <Skeleton className="h-20 w-full rounded-lg" />
                        <Skeleton className="h-11 w-40 rounded-xl" />
                    </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
                    {[0, 1, 2].map((i) => (
                        <div key={i} className="bg-white rounded-3xl border border-slate-200 overflow-hidden">
                            <Skeleton className="aspect-[16/9] w-full rounded-none" />
                            <div className="p-6 space-y-3">
                                <Skeleton className="h-5 w-28 rounded-md" />
                                <Skeleton className="h-7 w-full rounded-lg" />
                                <Skeleton className="h-14 w-full rounded-lg" />
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}
