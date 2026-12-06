"use client";

import { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
    Wallet, CreditCard, Clock, CheckCircle2, XCircle,
    ArrowUpRight, Receipt, ShieldCheck, Store, Sparkles,
    AlertCircle, Loader2, FileText, ExternalLink, Copy
} from "lucide-react";
import { useTagdeer } from '@/context/TagdeerContext';
import { useActiveBusiness } from '@/context/providers/ActiveBusinessProvider';
import UpgradeRequestForm from '@/components/merchant/UpgradeRequestForm';
import { getActivePaymentGateways, resolveReceiptHref } from '@/lib/paymentGateways';

const STATUS_CONFIG = {
    pending:   { label: 'Pending Review', labelAr: 'قيد المراجعة', color: 'bg-amber-500/10 text-amber-600 border-amber-500/20', icon: Clock },
    completed: { label: 'Approved',       labelAr: 'مقبول',        color: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20', icon: CheckCircle2 },
    rejected:  { label: 'Declined',       labelAr: 'مرفوض',        color: 'bg-red-500/10 text-red-600 border-red-500/20', icon: XCircle },
};

const GATEWAY_LABELS = {
    manual_bank:  'Bank Transfer',
    bank_transfer: 'Bank Transfer',
    crypto_usdt:  'USDT (TRC-20)',
    tlync_lyd:    'Tlync',
};

export default function MerchantBilling() {
    const { user, supabase, showToast, lang = 'en' } = useTagdeer();
    const { activeBusiness } = useActiveBusiness();
    const isAr = lang === 'ar';

    const [isLoading, setIsLoading] = useState(true);
    const [subscription, setSubscription] = useState(null);
    const [transactions, setTransactions] = useState([]);
    const [quotaUsage, setQuotaUsage] = useState({ locationsUsed: 0, shieldsAssigned: 0, storefrontsAssigned: 0 });
    const [activeGateways, setActiveGateways] = useState([]);
    const [showUpgradePanel, setShowUpgradePanel] = useState(false);
    const [copiedId, setCopiedId] = useState('');

    const fetchBillingData = useCallback(async () => {
        if (!user || !supabase) {
            setIsLoading(false);
            return;
        }

        setIsLoading(true);
        try {
            const [subRes, txnRes, quotaRes, gwRes] = await Promise.all([
                supabase
                    .from('subscriptions')
                    .select('*')
                    .eq('profile_id', user.id)
                    .in('status', ['Active', 'Expiring Soon', 'Grace Period', 'Pending'])
                    .maybeSingle(),
                supabase
                    .from('transactions')
                    .select('id, requested_tier, upgrade_from_tier, amount, currency, payment_method, payment_gateway, gateway_reference, proof_url, screenshot_url, status, rejection_reason, created_at, confirmed_at, updated_at, duration')
                    .eq('owner_id', user.id)
                    .order('created_at', { ascending: false })
                    .limit(50),
                Promise.all([
                    supabase.from('businesses').select('id', { count: 'exact', head: true }).eq('claimed_by', user.id),
                    supabase.from('feature_allocations').select('id', { count: 'exact', head: true }).eq('profile_id', user.id).eq('feature_type', 'shield').eq('status', 'active'),
                    supabase.from('feature_allocations').select('id', { count: 'exact', head: true }).eq('profile_id', user.id).eq('feature_type', 'storefront').eq('status', 'active'),
                ]),
                // Unified canonical key matching Admin Settings
                supabase.from('platform_config').select('value').eq('key', 'payment_gateways').maybeSingle(),
            ]);

            if (subRes.data) setSubscription(subRes.data);
            if (txnRes.data) setTransactions(txnRes.data);

            const [bizCount, shieldCount, storefrontCount] = quotaRes;
            setQuotaUsage({
                locationsUsed: bizCount.count || 0,
                shieldsAssigned: shieldCount.count || 0,
                storefrontsAssigned: storefrontCount.count || 0,
            });

            setActiveGateways(getActivePaymentGateways(gwRes.data?.value));

            // Check for recently resolved upgrade requests -> toast
            if (typeof window !== 'undefined' && txnRes.data) {
                const lastCheck = localStorage.getItem('tagdeer_billing_last_check');
                if (lastCheck) {
                    const recentlyResolved = txnRes.data.filter(
                        (t) => {
                            const resolvedAt = t.confirmed_at || t.updated_at;
                            return (
                                (t.status === 'completed' || t.status === 'rejected') &&
                                resolvedAt &&
                                new Date(resolvedAt) > new Date(lastCheck)
                            );
                        }
                    );
                    recentlyResolved.forEach((t) => {
                        if (t.status === 'completed') {
                            showToast?.(
                                isAr
                                    ? `تمت الموافقة على طلب الترقية إلى ${t.requested_tier}! 🎉`
                                    : `Your upgrade to ${t.requested_tier} was approved! 🎉`
                            );
                        } else if (t.status === 'rejected') {
                            showToast?.(
                                isAr
                                    ? `تم رفض طلب الترقية. السبب: ${t.rejection_reason || 'غير محدد'}`
                                    : `Upgrade request declined. Reason: ${t.rejection_reason || 'Not specified'}`,
                                'error'
                            );
                        }
                    });
                }
                localStorage.setItem('tagdeer_billing_last_check', new Date().toISOString());
            }
        } catch (err) {
            console.error('Billing data fetch error:', err);
        } finally {
            setIsLoading(false);
        }
    }, [user, supabase, showToast, isAr]);

    useEffect(() => {
        fetchBillingData();
    }, [fetchBillingData]);

    const handleCopyValue = async (value, id) => {
        if (!value) return;
        try {
            await navigator.clipboard?.writeText(value);
            setCopiedId(id);
            setTimeout(() => setCopiedId(''), 2000);
        } catch {
            // Clipboard unavailable
        }
    };

    const quotas = subscription?.quotas || {};
    const maxLocations = quotas.max_locations ?? 1;
    const maxShields = quotas.max_shields ?? 0;
    const maxStorefronts = quotas.max_storefronts ?? 0;

    if (isLoading) {
        return (
            <div className="flex items-center justify-center min-h-[60vh]">
                <Loader2 className="w-8 h-8 text-indigo-400 animate-spin" />
            </div>
        );
    }

    return (
        <div className="animate-in fade-in duration-500 max-w-5xl mx-auto space-y-8">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-bold text-slate-800 tracking-tight">
                        {isAr ? 'الفواتير والمدفوعات' : 'Billing & Payments'}
                    </h1>
                    <p className="text-slate-500 mt-1">
                        {isAr
                            ? 'تتبع طلبات الترقية والمدفوعات وتفاصيل باقتك'
                            : 'Track your upgrade requests, payments, and subscription details.'}
                    </p>
                </div>
                <Button
                    variant="outline"
                    onClick={() => setShowUpgradePanel((prev) => !prev)}
                    className="border-indigo-200 text-indigo-600 hover:bg-indigo-50"
                >
                    <ArrowUpRight className="w-4 h-4 mr-2" />
                    {isAr ? 'ترقية الباقة' : 'Upgrade Plan'}
                </Button>
            </div>

            {/* Inline Upgrade Request Flow */}
            {showUpgradePanel && (
                <UpgradeRequestForm
                    currentTier={subscription?.tier || 'Free'}
                    businessId={activeBusiness?.id}
                    lang={lang}
                    defaultOpen={true}
                    supabaseClient={supabase}
                    onSuccess={() => {
                        fetchBillingData();
                    }}
                />
            )}

            {/* ─── Section 1: Active Subscription Summary ─── */}
            <Card className="border-slate-200 shadow-sm overflow-hidden">
                <CardHeader className="bg-gradient-to-r from-indigo-50 to-purple-50 border-b border-slate-100">
                    <CardTitle className="text-lg flex items-center gap-2 text-slate-800">
                        <Sparkles className="w-5 h-5 text-indigo-500" />
                        {isAr ? 'الباقة الحالية' : 'Current Plan'}
                    </CardTitle>
                </CardHeader>
                <CardContent className="p-6">
                    {subscription ? (
                        <div className="space-y-6">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                <div>
                                    <h3 className="text-2xl font-bold text-slate-800">
                                        {subscription.tier}
                                    </h3>
                                    <p className="text-sm text-slate-500 mt-1">
                                        {subscription.status === 'Active' && subscription.expires_at
                                            ? `${isAr ? 'ينتهي في' : 'Expires'} ${new Date(subscription.expires_at).toLocaleDateString()}`
                                            : subscription.status}
                                    </p>
                                </div>
                                <Badge
                                    className={`text-sm px-3 py-1 ${
                                        subscription.status === 'Active'
                                            ? 'bg-emerald-100 text-emerald-700'
                                            : subscription.status === 'Expiring Soon'
                                            ? 'bg-amber-100 text-amber-700'
                                            : 'bg-slate-100 text-slate-600'
                                    }`}
                                >
                                    {subscription.status}
                                </Badge>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                <QuotaBar
                                    icon={Store}
                                    label={isAr ? 'المواقع' : 'Locations'}
                                    used={quotaUsage.locationsUsed}
                                    max={maxLocations}
                                />
                                <QuotaBar
                                    icon={ShieldCheck}
                                    label={isAr ? 'الدروع' : 'Shields'}
                                    used={quotaUsage.shieldsAssigned}
                                    max={maxShields}
                                />
                                <QuotaBar
                                    icon={Store}
                                    label={isAr ? 'واجهات العرض' : 'Storefronts'}
                                    used={quotaUsage.storefrontsAssigned}
                                    max={maxStorefronts}
                                />
                            </div>
                        </div>
                    ) : (
                        <div className="text-center py-8">
                            <div className="w-14 h-14 rounded-full bg-slate-100 flex items-center justify-center mx-auto mb-4">
                                <Wallet className="w-7 h-7 text-slate-400" />
                            </div>
                            <p className="text-slate-500 font-medium">
                                {isAr ? 'أنت على الباقة المجانية' : 'You are on the Free plan'}
                            </p>
                            <p className="text-sm text-slate-400 mt-1">
                                {isAr
                                    ? 'قم بترقية باقتك للحصول على الدروع وواجهات العرض الموثقة'
                                    : 'Upgrade your plan to unlock Trust Shields and verified storefronts.'}
                            </p>
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* ─── Section 2: Transaction History ─── */}
            <Card className="border-slate-200 shadow-sm">
                <CardHeader className="border-b border-slate-100">
                    <CardTitle className="text-lg flex items-center gap-2 text-slate-800">
                        <Receipt className="w-5 h-5 text-amber-500" />
                        {isAr ? 'سجل الطلبات والفواتير' : 'Transaction History'}
                        {transactions.length > 0 && (
                            <Badge variant="outline" className="ml-2 text-xs">
                                {transactions.length}
                            </Badge>
                        )}
                    </CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                    {transactions.length === 0 ? (
                        <div className="text-center py-10">
                            <div className="w-14 h-14 rounded-full bg-slate-100 flex items-center justify-center mx-auto mb-4">
                                <FileText className="w-7 h-7 text-slate-400" />
                            </div>
                            <p className="text-slate-500 font-medium">
                                {isAr ? 'لا توجد طلبات بعد' : 'No transactions yet'}
                            </p>
                            <p className="text-sm text-slate-400 mt-1">
                                {isAr ? 'طلبات الترقية ستظهر هنا' : 'Upgrade requests will appear here'}
                            </p>
                        </div>
                    ) : (
                        <div className="divide-y divide-slate-100">
                            {transactions.map((txn) => {
                                const cfg = STATUS_CONFIG[txn.status] || STATUS_CONFIG.pending;
                                const StatusIcon = cfg.icon;
                                const receiptHref = resolveReceiptHref(txn.proof_url || txn.screenshot_url);
                                return (
                                    <div
                                        key={txn.id}
                                        className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/50 transition-colors"
                                    >
                                        <div className="flex items-start gap-3">
                                            <div className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 border ${cfg.color}`}>
                                                <StatusIcon className="w-4 h-4" />
                                            </div>
                                            <div>
                                                <p className="font-semibold text-slate-800 text-sm">
                                                    {txn.upgrade_from_tier && (
                                                        <span className="text-slate-400 font-normal">
                                                            {txn.upgrade_from_tier} →{' '}
                                                        </span>
                                                    )}
                                                    {txn.requested_tier}
                                                </p>
                                                <p className="text-xs text-slate-400 mt-0.5">
                                                    {new Date(txn.created_at).toLocaleDateString()} • {txn.duration} •{' '}
                                                    {GATEWAY_LABELS[txn.payment_gateway] || txn.payment_method}
                                                    {txn.gateway_reference ? ` • #${txn.gateway_reference}` : ''}
                                                </p>
                                                {txn.status === 'rejected' && txn.rejection_reason && (
                                                    <p className="text-xs text-red-500 mt-1 flex items-center gap-1">
                                                        <AlertCircle className="w-3 h-3" />
                                                        {txn.rejection_reason}
                                                    </p>
                                                )}
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-3">
                                            {receiptHref && (
                                                <a
                                                    href={receiptHref}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                    className="text-xs text-indigo-600 hover:underline inline-flex items-center gap-1"
                                                >
                                                    <ExternalLink className="w-3 h-3" />
                                                    {isAr ? 'الإيصال' : 'Receipt'}
                                                </a>
                                            )}
                                            <span className="font-bold text-slate-700 text-sm whitespace-nowrap">
                                                {txn.amount} {txn.currency || 'LYD'}
                                            </span>
                                            <Badge variant="outline" className={`text-[11px] border ${cfg.color}`}>
                                                {isAr ? cfg.labelAr : cfg.label}
                                            </Badge>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* ─── Section 3: Live Accepted Payment Methods (Synced from Admin Settings) ─── */}
            <Card className="border-slate-200 shadow-sm">
                <CardHeader className="border-b border-slate-100">
                    <CardTitle className="text-lg flex items-center gap-2 text-slate-800">
                        <CreditCard className="w-5 h-5 text-blue-500" />
                        {isAr ? 'طرق الدفع المعتمدة' : 'Accepted Payment Methods'}
                    </CardTitle>
                </CardHeader>
                <CardContent className="p-6">
                    {activeGateways.length === 0 ? (
                        <div className="text-center py-6 text-slate-500 text-sm">
                            {isAr
                                ? 'لا توجد طرق دفع مفعّلة حالياً. تواصل مع دعم تقدير.'
                                : 'No payment methods are currently active. Contact Tagdeer support.'}
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {activeGateways.map((gw) => (
                                <div
                                    key={gw.id}
                                    className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2.5"
                                >
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-2">
                                            <span className="text-xl">
                                                {gw.type === 'manual' ? '🏦' : gw.type === 'crypto' ? '🪙' : '💳'}
                                            </span>
                                            <div>
                                                <h4 className="font-bold text-slate-800 text-sm">
                                                    {isAr ? gw.name_ar : gw.name}
                                                </h4>
                                                <span className="text-[11px] text-slate-500">
                                                    {gw.currency}
                                                </span>
                                            </div>
                                        </div>
                                        <Badge className="bg-emerald-100 text-emerald-700 text-[10px]">
                                            {isAr ? 'مفعّل' : 'Active'}
                                        </Badge>
                                    </div>

                                    {gw.type === 'manual' && (
                                        <div className="text-xs text-slate-600 space-y-1.5 pt-2 border-t border-slate-200/80">
                                            {gw.config?.bank_name && (
                                                <p>
                                                    <strong>{isAr ? 'المصرف:' : 'Bank:'}</strong> {gw.config.bank_name}
                                                </p>
                                            )}
                                            {gw.config?.account_number && (
                                                <div className="flex items-center justify-between bg-white border border-slate-200 rounded-lg px-2.5 py-1.5">
                                                    <span dir="ltr" className="font-mono text-slate-800">
                                                        {gw.config.account_number}
                                                    </span>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleCopyValue(gw.config.account_number, gw.id)}
                                                        className="text-indigo-600 hover:text-indigo-800 inline-flex items-center gap-1"
                                                    >
                                                        <Copy className="w-3 h-3" />
                                                        {copiedId === gw.id ? (isAr ? 'نُسخ' : 'Copied') : (isAr ? 'نسخ' : 'Copy')}
                                                    </button>
                                                </div>
                                            )}
                                            {(gw.config?.instructions_ar || gw.config?.instructions) && (
                                                <p className="text-slate-500">
                                                    {isAr
                                                        ? gw.config.instructions_ar || gw.config.instructions
                                                        : gw.config.instructions || gw.config.instructions_ar}
                                                </p>
                                            )}
                                        </div>
                                    )}

                                    {gw.type === 'crypto' && (
                                        <div className="text-xs text-slate-600 space-y-1.5 pt-2 border-t border-slate-200/80">
                                            <p>
                                                <strong>{isAr ? 'الشبكة:' : 'Network:'}</strong>{' '}
                                                {gw.config?.network || 'TRC-20'} • 1 USDT ={' '}
                                                {gw.config?.exchange_rate_lyd_per_usdt || 6.2} LYD
                                            </p>
                                            {gw.config?.wallet_address && (
                                                <div className="flex items-center justify-between bg-white border border-slate-200 rounded-lg px-2.5 py-1.5">
                                                    <span dir="ltr" className="font-mono text-slate-800 truncate">
                                                        {gw.config.wallet_address}
                                                    </span>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleCopyValue(gw.config.wallet_address, gw.id)}
                                                        className="text-indigo-600 hover:text-indigo-800 inline-flex items-center gap-1 shrink-0"
                                                    >
                                                        <Copy className="w-3 h-3" />
                                                        {copiedId === gw.id ? (isAr ? 'نُسخ' : 'Copied') : (isAr ? 'نسخ' : 'Copy')}
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    {gw.type === 'api' && (
                                        <p className="text-xs text-slate-500 pt-2 border-t border-slate-200/80">
                                            {isAr
                                                ? 'دفع إلكتروني متاح مباشرة عند تقديم طلب الترقية.'
                                                : 'Online checkout available directly when submitting an upgrade request.'}
                                        </p>
                                    )}
                                </div>
                            ))}
                        </div>
                    )}
                </CardContent>
            </Card>
        </div>
    );
}

/* ─── Quota Usage Bar Component ─── */
function QuotaBar({ icon: Icon, label, used, max }) {
    const isUnlimited = max === -1;
    const percent = isUnlimited ? 0 : max > 0 ? Math.min((used / max) * 100, 100) : 0;
    const isFull = !isUnlimited && max > 0 && used >= max;

    return (
        <div className="bg-slate-50 rounded-xl p-4 border border-slate-100">
            <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                    <Icon className={`w-4 h-4 ${isFull ? 'text-red-500' : 'text-indigo-500'}`} />
                    <span className="text-sm font-medium text-slate-700">{label}</span>
                </div>
                <span className="text-xs font-bold text-slate-500">
                    {used}/{isUnlimited ? '∞' : max}
                </span>
            </div>
            {!isUnlimited && (
                <Progress
                    value={percent}
                    className={`h-2 ${isFull ? '[&>div]:bg-red-500' : '[&>div]:bg-indigo-500'}`}
                />
            )}
            {isUnlimited && (
                <div className="h-2 rounded-full bg-indigo-100 overflow-hidden">
                    <div className="h-full w-full bg-gradient-to-r from-indigo-400 to-purple-400 animate-pulse" />
                </div>
            )}
        </div>
    );
}
