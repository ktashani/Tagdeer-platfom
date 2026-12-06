import { Skeleton } from '@/components/ui/SkeletonLoaders';

export default function BlogArticleLoading() {
    return (
        <div className="min-h-screen bg-slate-50 pb-20" aria-busy="true" aria-label="Loading article">
            <div className="bg-slate-950 py-12">
                <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-5">
                    <Skeleton className="h-5 w-48 rounded-md bg-slate-800" />
                    <Skeleton className="h-12 w-full max-w-3xl rounded-xl bg-slate-800" />
                    <Skeleton className="h-6 w-2/3 rounded-lg bg-slate-800" />
                    <Skeleton className="aspect-[16/9] w-full rounded-3xl bg-slate-800" />
                </div>
            </div>
            <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 mt-10 grid grid-cols-1 lg:grid-cols-12 gap-8">
                <div className="lg:col-span-8 space-y-6">
                    <Skeleton className="h-40 w-full rounded-3xl" />
                    <Skeleton className="h-96 w-full rounded-3xl" />
                </div>
                <div className="lg:col-span-4 space-y-6">
                    <Skeleton className="h-56 w-full rounded-3xl" />
                    <Skeleton className="h-44 w-full rounded-3xl" />
                </div>
            </div>
        </div>
    );
}
