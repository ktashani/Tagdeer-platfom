'use client';

import { useRef, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Upload } from 'lucide-react';
import RejectedCodesList from './RejectedCodesList';
import { parseCodeFile, stockLine, topUpMessage } from '@/lib/importedCodes';

// Stock of an imported campaign, with a way to add more codes.
export default function ImportedCodesStock({ campaign, stock, supabase, isRTL = false, showToast, onChanged }) {
    const fileRef = useRef(null);
    const [busy, setBusy] = useState(false);
    const [result, setResult] = useState(null);
    const ended = campaign.status === 'expired' || campaign.status === 'archived';

    const handleFile = async (e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file || !supabase) return;
        setBusy(true);
        try {
            const codes = parseCodeFile(await file.text());
            if (codes.length === 0) {
                showToast?.(isRTL ? 'لا توجد أكواد في الملف' : 'No codes found in the file');
                return;
            }
            const res = await supabase.rpc('add_program_codes', { p_program_id: campaign.id, p_codes: codes });
            const data = res?.error ? { success: false, error: res.error.message } : res?.data;
            setResult(data);
            showToast?.(topUpMessage(data, isRTL));
            if (data?.success) onChanged?.();
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="mt-3 space-y-2" data-testid={`code-stock-${campaign.id}`}>
            <div className="flex items-center justify-between gap-2 text-sm">
                <span className="text-slate-600 dark:text-slate-300">{stock ? stockLine(stock, isRTL) : (isRTL ? 'أكواد مستوردة' : 'Imported codes')}</span>
                {stock?.running_low && (
                    <Badge variant="outline" className="border-amber-400 text-amber-700 text-[10px] shrink-0">
                        {Number(stock.in_stock) === 0 ? (isRTL ? 'نفدت' : 'Out of codes') : (isRTL ? 'قاربت على النفاد' : 'Running low')}
                    </Badge>
                )}
            </div>
            {!ended && (
                <>
                    <input ref={fileRef} type="file" accept=".csv,.txt" className="hidden" onChange={handleFile} aria-label={isRTL ? 'ملف الأكواد' : 'Codes file'} />
                    <button
                        type="button"
                        onClick={() => fileRef.current?.click()}
                        disabled={busy}
                        className="inline-flex items-center text-xs font-medium text-emerald-700 hover:underline disabled:opacity-50"
                    >
                        <Upload className="w-3.5 h-3.5 mr-1" />
                        {busy ? (isRTL ? 'جارٍ الإضافة…' : 'Adding…') : (isRTL ? 'إضافة أكواد' : 'Add codes')}
                    </button>
                </>
            )}
            {result?.success && <RejectedCodesList rejected={result.rejected} total={Number(result.rejected_count) || 0} isRTL={isRTL} />}
        </div>
    );
}
