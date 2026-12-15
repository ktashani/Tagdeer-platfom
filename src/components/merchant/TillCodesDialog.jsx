'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogTrigger } from '@/components/ui/dialog';
import { ClipboardCheck, Upload } from 'lucide-react';
import { parseCodeFile, tillReportLines } from '@/lib/importedCodes';

// Codes the merchant's own till or shop system shows as used.
export default function TillCodesDialog({ businessId, supabase, isRTL = false, showToast, onChanged }) {
    const [open, setOpen] = useState(false);
    const [busy, setBusy] = useState(false);
    const [report, setReport] = useState(null);
    const [fileName, setFileName] = useState('');

    const handleFile = async (e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file || !supabase || !businessId) return;
        setFileName(file.name);
        setReport(null);
        setBusy(true);
        try {
            const codes = parseCodeFile(await file.text());
            if (codes.length === 0) {
                showToast?.(isRTL ? 'لا توجد أكواد في الملف' : 'No codes found in the file');
                return;
            }
            const res = await supabase.rpc('mark_codes_used_at_till', { p_business_id: businessId, p_codes: codes });
            const data = res?.error ? { success: false, error: res.error.message } : res?.data;
            if (!data?.success) {
                showToast?.(data?.error || (isRTL ? 'تعذّر تحديث الأكواد' : 'Could not update the codes'));
                return;
            }
            setReport(data);
            onChanged?.();
        } finally {
            setBusy(false);
        }
    };

    const lines = tillReportLines(report, isRTL);

    return (
        <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) { setReport(null); setFileName(''); } }}>
            <DialogTrigger asChild>
                <Button variant="outline" className="w-full sm:w-auto">
                    <ClipboardCheck className="w-4 h-4 mr-2" />
                    {isRTL ? 'أكواد استُخدمت في متجرك' : 'Codes used at your till'}
                </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[520px] bg-white dark:bg-slate-950" dir={isRTL ? 'rtl' : 'ltr'}>
                <DialogHeader>
                    <DialogTitle>{isRTL ? 'أكواد استُخدمت في متجرك' : 'Codes used at your till'}</DialogTitle>
                    <DialogDescription>
                        {isRTL
                            ? 'ارفع قائمة الأكواد التي يظهرها نظام البيع لديك كمستخدمة. سنعلّمها كمستخدمة في تقدير ولن نعطيها لأحد بعد ذلك.'
                            : 'Upload the codes your till or shop system shows as used. Tagdeer marks them as used and never gives them out again.'}
                    </DialogDescription>
                </DialogHeader>

                <div className="border border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-6 text-center bg-slate-50 dark:bg-slate-900/50 relative">
                    <Input
                        type="file"
                        accept=".csv,.txt"
                        onChange={handleFile}
                        disabled={busy}
                        aria-label={isRTL ? 'ملف الأكواد المستخدمة' : 'Used codes file'}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                    />
                    <Upload className="w-7 h-7 text-slate-400 mx-auto mb-2" />
                    <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                        {busy ? (isRTL ? 'جارٍ التحديث…' : 'Updating…') : (fileName || (isRTL ? 'اختر ملف CSV أو TXT' : 'Choose a CSV or TXT file'))}
                    </p>
                    <p className="text-xs text-slate-500 mt-1">{isRTL ? 'كود واحد في كل سطر، أو في العمود الأول' : 'One code per line, or in the first column'}</p>
                </div>

                {report && (
                    <div className="rounded-lg bg-slate-50 dark:bg-slate-900 p-3 text-sm space-y-1" data-testid="till-report">
                        {lines.length === 0
                            ? <p>{isRTL ? 'لا توجد أكواد في الملف' : 'No codes in the file'}</p>
                            : lines.map((l) => <p key={l}>{l}</p>)}
                    </div>
                )}
            </DialogContent>
        </Dialog>
    );
}
