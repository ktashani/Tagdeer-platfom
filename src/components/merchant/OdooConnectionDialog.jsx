'use client';

import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogTrigger } from '@/components/ui/dialog';
import { Link2, RefreshCw } from 'lucide-react';
import { callOdooSync, lastRunLine } from '@/lib/odooConnection';

const EMPTY_FORM = { url: '', db: '', login: '', key: '' };

// P6: connect a merchant's Odoo (17 or later) coupon program to Tagdeer.
// The API key goes to the server once and is never shown back.
export default function OdooConnectionDialog({ businessId, supabase, isRTL = false, showToast, onChanged }) {
    const [open, setOpen] = useState(false);
    const [status, setStatus] = useState(null);
    const [form, setForm] = useState(EMPTY_FORM);
    const [programs, setPrograms] = useState([]);
    const [programId, setProgramId] = useState('');
    const [busy, setBusy] = useState('');
    const [message, setMessage] = useState('');

    const t = (en, ar) => (isRTL ? ar : en);

    const loadStatus = useCallback(async () => {
        if (!supabase || !businessId) return null;
        const res = await supabase.rpc('odoo_connection_status', { p_business_id: businessId });
        const data = res?.data;
        if (data?.success) {
            setStatus(data);
            if (data.connected) {
                setForm({ url: data.base_url || '', db: data.db_name || '', login: data.login || '', key: '' });
                setProgramId(data.program_id ? String(data.program_id) : '');
            }
            return data;
        }
        setStatus(null);
        return null;
    }, [supabase, businessId]);

    useEffect(() => {
        if (open) loadStatus();
    }, [open, loadStatus]);

    const run = async (name, fn) => {
        setBusy(name);
        setMessage('');
        try {
            await fn();
        } finally {
            setBusy('');
        }
    };

    const testConnection = () => run('test', async () => {
        const out = await callOdooSync(supabase, businessId, 'test');
        if (out.success) {
            setPrograms(out.programs || []);
            setMessage(out.programs?.length
                ? t(`Connected to Odoo ${out.version || ''}. Pick the coupon program Tagdeer should give out.`, `تم الاتصال بـ Odoo ${out.version || ''}. اختر برنامج الكوبونات الذي يوزّعه تقدير.`)
                : t('Connected, but Odoo has no coupon program yet. Create one in Odoo under Sales > Loyalty, type "Coupons".', 'تم الاتصال، لكن لا يوجد برنامج كوبونات في Odoo بعد. أنشئ واحداً من المبيعات > الولاء بنوع "كوبونات".'));
        } else {
            setMessage(out.error || t('Odoo did not answer.', 'لم يرد Odoo.'));
        }
        await loadStatus();
    });

    const saveConnection = (e) => {
        e.preventDefault();
        return run('save', async () => {
            const res = await supabase.rpc('save_odoo_connection', {
                p_business_id: businessId,
                p_base_url: form.url,
                p_db_name: form.db,
                p_login: form.login,
                p_api_key: form.key,
            });
            const data = res?.error ? { success: false, error: res.error.message } : res?.data;
            if (!data?.success) {
                setMessage(data?.error || t('Could not save the connection.', 'تعذّر حفظ الاتصال.'));
                return;
            }
            setForm(prev => ({ ...prev, key: '' }));
            await loadStatus();
            setBusy('test');
            const out = await callOdooSync(supabase, businessId, 'test');
            if (out.success) {
                setPrograms(out.programs || []);
                setMessage(t('Saved and connected. Pick the coupon program below.', 'تم الحفظ والاتصال. اختر برنامج الكوبونات بالأسفل.'));
            } else {
                setMessage(out.error || t('Saved, but Odoo did not answer.', 'تم الحفظ، لكن Odoo لم يرد.'));
            }
            await loadStatus();
        });
    };

    const saveProgram = (value) => run('program', async () => {
        setProgramId(value);
        const chosen = programs.find(p => String(p.id) === String(value));
        const res = await supabase.rpc('set_odoo_program', {
            p_business_id: businessId,
            p_program_id: Number(value),
            p_program_name: chosen?.name || '',
        });
        const data = res?.error ? { success: false, error: res.error.message } : res?.data;
        if (!data?.success) {
            setMessage(data?.error || t('Could not choose that program.', 'تعذّر اختيار هذا البرنامج.'));
            setProgramId(status?.program_id ? String(status.program_id) : '');
            return;
        }
        const preview = await callOdooSync(supabase, businessId, 'preview');
        setMessage(preview.success
            ? t(`${preview.available} unused coupons in this program have no customer yet and can be given out.`, `${preview.available} كوبون غير مستخدم في هذا البرنامج بلا عميل ويمكن توزيعه.`)
            : (preview.error || ''));
        await loadStatus();
        onChanged?.();
    });

    const syncNow = () => run('sync', async () => {
        const out = await callOdooSync(supabase, businessId, 'sync');
        if (out.success) {
            showToast?.(t('Synced with Odoo', 'تمت المزامنة مع Odoo'));
            setMessage(lastRunLine(out, isRTL));
            onChanged?.();
        } else {
            setMessage(out.error || t('The sync did not finish.', 'لم تكتمل المزامنة.'));
        }
        await loadStatus();
    });

    const disconnect = () => run('disconnect', async () => {
        const res = await supabase.rpc('disconnect_odoo', { p_business_id: businessId });
        const data = res?.error ? { success: false, error: res.error.message } : res?.data;
        if (!data?.success) {
            setMessage(data?.error || t('Could not disconnect.', 'تعذّر قطع الاتصال.'));
            return;
        }
        setPrograms([]);
        setProgramId('');
        setForm(EMPTY_FORM);
        showToast?.(t('Odoo disconnected', 'تم قطع الاتصال بـ Odoo'));
        await loadStatus();
        onChanged?.();
    });

    const connected = Boolean(status?.connected);
    const planOk = status ? Boolean(status.plan_ok) : true;
    const programOptions = programs.length
        ? programs
        : (status?.program_id ? [{ id: status.program_id, name: status.program_name || `#${status.program_id}` }] : []);
    const lastRun = status?.runs?.[0];

    return (
        <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) { setMessage(''); setPrograms([]); } }}>
            <DialogTrigger asChild>
                <Button variant="outline" className="w-full sm:w-auto">
                    <Link2 className="w-4 h-4 mr-2" />
                    {t('Odoo', 'Odoo')}
                </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[560px] bg-white dark:bg-slate-950 max-h-[90vh] overflow-y-auto" dir={isRTL ? 'rtl' : 'ltr'}>
                <DialogHeader>
                    <DialogTitle>{t('Connect your Odoo', 'اربط Odoo الخاص بك')}</DialogTitle>
                    <DialogDescription>
                        {t('Tagdeer gives out unused coupons from one Odoo coupon program and keeps both sides in step every 15 minutes. Customer details are never sent to Odoo. Works with Odoo 17 or later.',
                            'يوزّع تقدير الكوبونات غير المستخدمة من برنامج كوبونات واحد في Odoo ويحدّث الطرفين كل 15 دقيقة. لا تُرسل بيانات العملاء إلى Odoo. يعمل مع Odoo 17 أو أحدث.')}
                    </DialogDescription>
                </DialogHeader>

                {!planOk ? (
                    <p className="rounded-lg bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900 p-4 text-sm text-amber-800 dark:text-amber-300" data-testid="odoo-needs-enterprise">
                        {t('Connecting Odoo needs the Enterprise plan.', 'ربط Odoo متاح في باقة Enterprise.')}
                    </p>
                ) : (
                    <div className="space-y-5">
                        <form onSubmit={saveConnection} className="space-y-3">
                            <div className="space-y-1">
                                <Label htmlFor="odoo-url">{t('Odoo address', 'عنوان Odoo')}</Label>
                                <Input id="odoo-url" dir="ltr" placeholder="https://yourshop.odoo.com" value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} />
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <div className="space-y-1">
                                    <Label htmlFor="odoo-db">{t('Database', 'قاعدة البيانات')}</Label>
                                    <Input id="odoo-db" dir="ltr" value={form.db} onChange={(e) => setForm({ ...form, db: e.target.value })} />
                                </div>
                                <div className="space-y-1">
                                    <Label htmlFor="odoo-login">{t('Login', 'اسم الدخول')}</Label>
                                    <Input id="odoo-login" dir="ltr" autoComplete="off" value={form.login} onChange={(e) => setForm({ ...form, login: e.target.value })} />
                                </div>
                            </div>
                            <div className="space-y-1">
                                <Label htmlFor="odoo-key">{t('API key', 'مفتاح API')}</Label>
                                <Input
                                    id="odoo-key"
                                    type="password"
                                    dir="ltr"
                                    autoComplete="new-password"
                                    placeholder={connected && status?.has_key ? t('Saved. Leave empty to keep it.', 'محفوظ. اتركه فارغاً لإبقائه.') : ''}
                                    value={form.key}
                                    onChange={(e) => setForm({ ...form, key: e.target.value })}
                                />
                                <p className="text-xs text-slate-500">
                                    {t('Make it in Odoo under your user > Account Security > New API Key. Use a user that can only manage loyalty programs.',
                                        'أنشئه في Odoo من المستخدم > أمان الحساب > مفتاح API جديد. استخدم مستخدماً صلاحياته على برامج الولاء فقط.')}
                                </p>
                            </div>
                            <div className="flex flex-wrap gap-2">
                                <Button type="submit" disabled={Boolean(busy)} className="bg-emerald-600 hover:bg-emerald-700 text-white">
                                    {busy === 'save' ? t('Saving…', 'جارٍ الحفظ…') : t('Save and test', 'احفظ واختبر')}
                                </Button>
                                {connected && (
                                    <Button type="button" variant="outline" disabled={Boolean(busy)} onClick={testConnection}>
                                        {busy === 'test' ? t('Testing…', 'جارٍ الاختبار…') : t('Test again', 'اختبر مجدداً')}
                                    </Button>
                                )}
                            </div>
                        </form>

                        {connected && (
                            <div className="space-y-3 border-t border-slate-100 dark:border-slate-800 pt-4">
                                <div className="space-y-1">
                                    <Label htmlFor="odoo-program">{t('Coupon program', 'برنامج الكوبونات')}</Label>
                                    <select
                                        id="odoo-program"
                                        className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                                        value={programId}
                                        disabled={Boolean(busy) || programOptions.length === 0}
                                        onChange={(e) => saveProgram(e.target.value)}
                                    >
                                        <option value="">{programOptions.length ? t('Pick a program', 'اختر برنامجاً') : t('Test the connection to list programs', 'اختبر الاتصال لعرض البرامج')}</option>
                                        {programOptions.map(p => <option key={p.id} value={String(p.id)}>{p.name}</option>)}
                                    </select>
                                </div>

                                <div className="rounded-lg bg-slate-50 dark:bg-slate-900 p-3 text-sm space-y-1" data-testid="odoo-status">
                                    <p>
                                        {status.status === 'error'
                                            ? t(`Problem: ${status.last_error || ''}`, `مشكلة: ${status.last_error || ''}`)
                                            : status.status === 'ok'
                                                ? t('Connected', 'متصل')
                                                : t('Not tested yet', 'لم يُختبر بعد')}
                                    </p>
                                    {status.campaign && (
                                        <p>{t(`Campaign: ${status.campaign.title || 'Untitled'}`, `الحملة: ${status.campaign.title || 'بدون عنوان'}`)}</p>
                                    )}
                                    {lastRun && <p className="text-slate-500">{lastRunLine(lastRun, isRTL)}</p>}
                                </div>

                                <div className="flex flex-wrap gap-2">
                                    <Button type="button" variant="outline" disabled={Boolean(busy) || !status.program_id || !status.campaign} onClick={syncNow}>
                                        <RefreshCw className="w-4 h-4 mr-2" />
                                        {busy === 'sync' ? t('Syncing…', 'جارٍ المزامنة…') : t('Sync now', 'زامن الآن')}
                                    </Button>
                                    <Button type="button" variant="outline" disabled={Boolean(busy)} onClick={disconnect} className="text-red-600">
                                        {t('Disconnect', 'قطع الاتصال')}
                                    </Button>
                                </div>
                                {!status.campaign && status.program_id && (
                                    <p className="text-xs text-slate-500">
                                        {t('Next: open Import Codes and choose "Codes from Odoo" to start a campaign.', 'التالي: افتح استيراد الأكواد واختر "أكواد من Odoo" لبدء حملة.')}
                                    </p>
                                )}
                            </div>
                        )}

                        {message && <p className="text-sm text-slate-700 dark:text-slate-300" role="status">{message}</p>}
                    </div>
                )}
            </DialogContent>
        </Dialog>
    );
}
