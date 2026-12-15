'use client';

import { reasonLabel } from '@/lib/importedCodes';

// Codes the server left out of an upload, with the reason for each.
export default function RejectedCodesList({ rejected = [], total = 0, isRTL = false }) {
    if (!total) return null;
    const shown = rejected.slice(0, 20);
    return (
        <div className="rounded-lg border border-amber-200 bg-amber-50 dark:bg-amber-950/20 dark:border-amber-900 p-3 text-sm" data-testid="rejected-codes">
            <p className="font-medium text-amber-800 dark:text-amber-300">
                {isRTL ? `تُرك ${total} كود:` : `${total} code${total === 1 ? '' : 's'} left out:`}
            </p>
            <ul className="mt-2 space-y-1 max-h-40 overflow-y-auto">
                {shown.map((r, i) => (
                    <li key={`${r.code}-${i}`} className="flex justify-between gap-3 text-xs">
                        <span className="font-mono truncate" dir="ltr">{r.code || '—'}</span>
                        <span className="text-amber-700 dark:text-amber-400 shrink-0">{reasonLabel(r.reason, isRTL)}</span>
                    </li>
                ))}
            </ul>
            {total > shown.length && (
                <p className="mt-2 text-xs text-amber-700 dark:text-amber-400">
                    {isRTL ? `و${total - shown.length} غيرها` : `and ${total - shown.length} more`}
                </p>
            )}
        </div>
    );
}
