'use client';

import { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
    LayoutDashboard,
    MessageSquare,
    Ticket,
    BarChart3,
    Menu,
    X,
    Wallet,
    Settings,
    QrCode,
    Trophy,
    LogOut,
    Lock,
    ChevronRight,
    BellRing,
} from 'lucide-react';
import { useTagdeer } from '@/context/TagdeerContext';
import { useActiveBusiness } from '@/context/providers/ActiveBusinessProvider';

/**
 * Mobile-only bottom tab bar + "More" sheet for the Merchant PWA (merchant.tagdeer.app).
 * Sets `data-bottom-tabbar=""` so globals.css keeps page content and InstallPrompt clear.
 */
export default function MerchantBottomNav() {
    const pathname = usePathname();
    const router = useRouter();
    const { user, supabase, logout, showToast } = useTagdeer();
    const { activeBusiness, claimStatuses } = useActiveBusiness();
    const [moreOpen, setMoreOpen] = useState(false);
    const [inboxCount, setInboxCount] = useState(0);

    const basePath = pathname?.startsWith('/merchant') ? '/merchant' : '';

    const isBusinessLocked = useMemo(() => {
        if (!activeBusiness) return true;
        const status = claimStatuses[activeBusiness.id];
        return status === 'pending' || status === 'missing_docs';
    }, [activeBusiness, claimStatuses]);

    useEffect(() => {
        if (!supabase || !user?.id) return;
        let cancelled = false;
        (async () => {
            try {
                const { count, error } = await supabase
                    .from('resolution_threads')
                    .select('id', { count: 'exact', head: true })
                    .eq('merchant_id', user.id)
                    .neq('status', 'resolved');
                if (!cancelled && !error) setInboxCount(count || 0);
            } catch {
                // Non-fatal
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [supabase, user?.id, pathname]);

    const primaryTabs = [
        { href: `${basePath}/dashboard`, icon: LayoutDashboard, label: 'Home', requiresBusiness: false },
        {
            href: `${basePath}/inbox`,
            icon: MessageSquare,
            label: 'Inbox',
            badge: inboxCount > 0 ? (inboxCount > 99 ? '99+' : String(inboxCount)) : null,
            requiresBusiness: true,
        },
        { href: `${basePath}/coupons`, icon: Ticket, label: 'Coupons', requiresBusiness: true },
        { href: `${basePath}/analytics`, icon: BarChart3, label: 'Analytics', requiresBusiness: true },
    ];

    const secondaryLinks = [
        {
            href: `${basePath}/draws`,
            icon: Trophy,
            label: 'Verified Draws',
            description: 'Run giveaways and counter live displays',
            requiresBusiness: true,
        },
        {
            href: `${basePath}/verify`,
            icon: QrCode,
            label: 'Verify Coupon',
            description: 'Scan or enter a customer coupon code',
            requiresBusiness: true,
        },
        {
            href: `${basePath}/billing`,
            icon: Wallet,
            label: 'Billing & Plan',
            description: 'Manage your subscription and invoices',
            requiresBusiness: false,
        },
        {
            href: `${basePath}/settings`,
            icon: Settings,
            label: 'Settings & Device Alerts',
            description: 'Profile, storefront, and push notifications',
            requiresBusiness: false,
        },
    ];

    const isMoreActive = secondaryLinks.some((item) => pathname?.startsWith(item.href));

    return (
        <>
            <nav
                data-bottom-tabbar=""
                aria-label="Merchant mobile navigation"
                className="md:hidden fixed inset-x-0 bottom-0 z-40 bg-[#1A1C23]/95 backdrop-blur-md border-t border-[#2C2E3E] shadow-[0_-4px_20px_rgba(15,23,42,0.35)] pb-[env(safe-area-inset-bottom)]"
            >
                <ul className="flex items-stretch justify-between max-w-lg mx-auto px-1.5 list-none m-0">
                    {primaryTabs.map((item) => {
                        const isActive = pathname?.startsWith(item.href);
                        const Icon = item.icon;
                        const isLocked = item.requiresBusiness && isBusinessLocked;

                        if (isLocked) {
                            return (
                                <li key={item.href} className="flex flex-1 min-w-0">
                                    <button
                                        type="button"
                                        onClick={() =>
                                            showToast?.('Your business is still under review. This feature will unlock once approved.')
                                        }
                                        className="flex flex-1 flex-col items-center justify-center gap-1 min-h-[58px] min-w-[44px] px-1 pt-1.5 pb-1 text-xs font-semibold text-slate-500 opacity-50"
                                    >
                                        <span aria-hidden="true" className="h-1 w-6 rounded-full mb-0.5 bg-transparent" />
                                        <span className="relative inline-flex">
                                            <Icon className="h-5 w-5" aria-hidden="true" />
                                            <Lock className="h-3 w-3 absolute -top-1 -end-1.5" aria-hidden="true" />
                                        </span>
                                        <span className="truncate max-w-full">{item.label}</span>
                                    </button>
                                </li>
                            );
                        }

                        return (
                            <li key={item.href} className="flex flex-1 min-w-0">
                                <Link
                                    href={item.href}
                                    aria-current={isActive ? 'page' : undefined}
                                    onClick={() => setMoreOpen(false)}
                                    className={`flex flex-1 flex-col items-center justify-center gap-1 min-h-[58px] min-w-[44px] px-1 pt-1.5 pb-1 text-xs font-semibold transition-colors rounded-xl ${
                                        isActive ? 'text-indigo-400' : 'text-slate-400 hover:text-slate-200'
                                    }`}
                                >
                                    <span
                                        aria-hidden="true"
                                        className={`h-1 w-6 rounded-full mb-0.5 ${isActive ? 'bg-indigo-400' : 'bg-transparent'}`}
                                    />
                                    <span className="relative inline-flex">
                                        <Icon className="h-5 w-5" aria-hidden="true" />
                                        {item.badge && (
                                            <span className="absolute -top-1.5 -end-2.5 min-w-[1.125rem] h-[1.125rem] px-1 rounded-full bg-rose-500 text-white text-[10px] font-black leading-none flex items-center justify-center whitespace-nowrap">
                                                {item.badge}
                                            </span>
                                        )}
                                    </span>
                                    <span className="truncate max-w-full">{item.label}</span>
                                </Link>
                            </li>
                        );
                    })}

                    <li className="flex flex-1 min-w-0">
                        <button
                            type="button"
                            onClick={() => setMoreOpen((prev) => !prev)}
                            aria-expanded={moreOpen}
                            aria-controls="merchant-more-sheet"
                            className={`flex flex-1 flex-col items-center justify-center gap-1 min-h-[58px] min-w-[44px] px-1 pt-1.5 pb-1 text-xs font-semibold transition-colors rounded-xl ${
                                moreOpen || isMoreActive ? 'text-indigo-400' : 'text-slate-400 hover:text-slate-200'
                            }`}
                        >
                            <span
                                aria-hidden="true"
                                className={`h-1 w-6 rounded-full mb-0.5 ${
                                    moreOpen || isMoreActive ? 'bg-indigo-400' : 'bg-transparent'
                                }`}
                            />
                            <Menu className="h-5 w-5" aria-hidden="true" />
                            <span>More</span>
                        </button>
                    </li>
                </ul>
            </nav>

            {moreOpen && (
                <>
                    <div
                        className="md:hidden fixed inset-0 bg-black/70 backdrop-blur-sm z-50"
                        onClick={() => setMoreOpen(false)}
                    />
                    <div
                        id="merchant-more-sheet"
                        role="dialog"
                        aria-modal="true"
                        aria-label="Merchant tools and settings"
                        className="md:hidden fixed inset-x-0 bottom-0 z-50 bg-[#16181D] border-t border-[#2A2D35] rounded-t-3xl shadow-2xl max-h-[80dvh] flex flex-col animate-in slide-in-from-bottom duration-200 pb-[env(safe-area-inset-bottom)]"
                    >
                        <div className="flex items-center justify-between px-5 py-4 border-b border-[#2A2D35]">
                            <div>
                                <h2 className="text-base font-bold text-white">Merchant Tools</h2>
                                <p className="text-xs text-slate-400">
                                    {activeBusiness?.name || user?.full_name || 'Tagdeer Business'}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setMoreOpen(false)}
                                aria-label="Close merchant menu"
                                className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-xl bg-[#1E222B] text-slate-300 hover:text-white border border-[#2A2D35]"
                            >
                                <X className="w-5 h-5" aria-hidden="true" />
                            </button>
                        </div>

                        <div className="p-4 space-y-2 overflow-y-auto">
                            {secondaryLinks.map((item) => {
                                const Icon = item.icon;
                                const isActive = pathname?.startsWith(item.href);
                                const isLocked = item.requiresBusiness && isBusinessLocked;

                                if (isLocked) {
                                    return (
                                        <button
                                            key={item.href}
                                            type="button"
                                            onClick={() =>
                                                showToast?.('Your business is still under review. This feature will unlock once approved.')
                                            }
                                            className="w-full flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-[#1A1C23] border border-[#2A2D35] opacity-50 text-left"
                                        >
                                            <div className="flex items-center gap-3">
                                                <div className="w-10 h-10 rounded-xl bg-slate-800 flex items-center justify-center text-slate-500">
                                                    <Icon className="w-5 h-5" />
                                                </div>
                                                <div>
                                                    <p className="text-sm font-bold text-slate-300">{item.label}</p>
                                                    <p className="text-xs text-slate-500">Unlocks after approval</p>
                                                </div>
                                            </div>
                                            <Lock className="w-4 h-4 text-slate-500 shrink-0" />
                                        </button>
                                    );
                                }

                                return (
                                    <Link
                                        key={item.href}
                                        href={item.href}
                                        onClick={() => setMoreOpen(false)}
                                        aria-current={isActive ? 'page' : undefined}
                                        className={`w-full flex items-center justify-between gap-3 p-3.5 rounded-2xl border transition-colors ${
                                            isActive
                                                ? 'bg-indigo-500/15 border-indigo-500/40 text-white'
                                                : 'bg-[#1A1C23] border-[#2A2D35] text-slate-200 hover:border-slate-600'
                                        }`}
                                    >
                                        <div className="flex items-center gap-3 min-w-0">
                                            <div
                                                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                                                    isActive
                                                        ? 'bg-indigo-500/20 text-indigo-300'
                                                        : 'bg-slate-800 text-slate-300'
                                                }`}
                                            >
                                                <Icon className="w-5 h-5" />
                                            </div>
                                            <div className="min-w-0">
                                                <p className="text-sm font-bold truncate">{item.label}</p>
                                                <p className="text-xs text-slate-400 truncate">{item.description}</p>
                                            </div>
                                        </div>
                                        <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                                    </Link>
                                );
                            })}

                            <Link
                                href={`${basePath}/settings`}
                                onClick={() => setMoreOpen(false)}
                                className="w-full flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300"
                            >
                                <div className="flex items-center gap-3">
                                    <BellRing className="w-5 h-5 shrink-0" />
                                    <span className="text-sm font-bold">Device Push Notifications</span>
                                </div>
                                <ChevronRight className="w-4 h-4 shrink-0" />
                            </Link>
                        </div>

                        <div className="p-4 border-t border-[#2A2D35]">
                            <button
                                type="button"
                                onClick={() => {
                                    setMoreOpen(false);
                                    if (logout) logout();
                                    router.push('/');
                                }}
                                className="flex items-center justify-center gap-2 w-full min-h-[46px] px-4 py-2.5 rounded-xl text-sm font-semibold text-rose-400 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 transition-colors"
                            >
                                <LogOut className="w-4 h-4" />
                                Log out
                            </button>
                        </div>
                    </div>
                </>
            )}
        </>
    );
}
