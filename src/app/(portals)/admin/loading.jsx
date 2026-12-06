import { SkeletonDark, SkeletonStats, SkeletonTable } from '@/components/ui/SkeletonLoaders';

/**
 * Route-level streaming skeleton for Admin Portal pages
 */
export default function AdminLoading() {
    return (
        <div className="space-y-8 py-4" aria-busy="true" aria-label="Loading admin portal">
            <div className="space-y-2">
                <SkeletonDark className="h-8 w-56 rounded-xl" />
                <SkeletonDark className="h-4 w-72 max-w-full rounded-lg" />
            </div>

            <SkeletonStats count={4} variant="dark" />

            <div className="bg-slate-800/40 rounded-2xl border border-slate-700/60 overflow-hidden">
                <SkeletonTable rows={6} cols={5} variant="dark" />
            </div>
        </div>
    );
}
