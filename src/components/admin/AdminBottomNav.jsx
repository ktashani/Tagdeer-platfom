'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LayoutGrid, X, LogOut, ChevronRight } from 'lucide-react';
import { logoutAdmin } from '@/actions/adminAuth';
import { useTagdeer } from '@/context/TagdeerContext';
import { useAdminRole, isRouteAllowedForRole } from '@/components/admin/AdminGuard';
import {
    ADMIN_NAV_GROUPS,
    ADMIN_NAV_ITEMS,
    resolveAdminPath,
    isAdminNavItemActive,
} from '@/components/admin/adminNavItems';

function formatBadge(count) {
    if (!count || count <= 0) return null;
    return count > 99 ? '99+' : String(count);
}

/**
 * Mobile-only bottom tab bar + grouped "All Views" drawer for the Admin PWA.
 * Sets `data-bottom-tabbar=""` so globals.css keeps page content & install banners clear.
 */
export default function AdminBottomNav() {
    const pathname = usePathname();
    const { supabase } = useTagdeer();
    const { role: adminRole } = useAdminRole();
    const [sheetOpen, setSheetOpen] = useState(false);
    const [counts, setCounts] = useState({
        pendingClaims: 0,
        openDisputes: 0,
        openAuditCases: 0,
        pendingTransfers: 0,
    });

    const isLogin = pathname === '/admin/login' || pathname === '/login';

    useEffect(() => {
        if (!supabase || isLogin) return;
        let cancelled = false;
        (async () => {
            try {
                const [claimsRes, flaggedRes, reportsRes, auditRes, transfersRes] = await Promise.all([
                    supabase.from('business_claims').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
                    supabase.from('logs').select('id', { count: 'exact', head: true }).eq('is_flagged', true),
                    supabase.from('business_reports').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
                    supabase.from('vote_audit_cases').select('id', { count: 'exact', head: true }).eq('status', 'open'),
                    supabase.from('transactions').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
                ]);
                if (!cancelled) {
                    setCounts({
                        pendingClaims: claimsRes?.count || 0,
                        openDisputes: (flaggedRes?.count || 0) + (reportsRes?.count || 0),
                        openAuditCases: auditRes?.count || 0,
                        pendingTransfers: transfersRes?.count || 0,
                    });
                }
            } catch {
                // Non-fatal badge fetch
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [supabase, isLogin, pathname]);

    const handleLogout = useCallback(async () => {
        setSheetOpen(false);
        await logoutAdmin();
        if (supabase) await supabase.auth.signOut();
        window.location.href = '/login';
    }, [supabase]);

    if (isLogin) return null;

    const isSubdomain = typeof window !== 'undefined' && window.location.hostname.startsWith('admin.');
    const allowed = (href) => (!adminRole ? true : isRouteAllowedForRole(href, adminRole));

    // Primary 4 thumb tabs: Pulse, Claims, Disputes, and Push (falls back to Users for support agents)
    const primaryHrefs = [
        '/admin',
        '/admin/requests',
        '/admin/disputes',
        allowed('/admin/notifications') ? '/admin/notifications' : '/admin/users',
    ];
    const primaryTabs = primaryHrefs
        .map((href) => ADMIN_NAV_ITEMS.find((item) => item.href === href))
        .filter((item) => item && allowed(item.href));

    const visibleGroups = ADMIN_NAV_GROUPS.map((group) => ({
        ...group,
        items: group.items.filter((item) => allowed(item.href)),
    })).filter((group) => group.items.length > 0);

    const isMoreActive =
        !primaryTabs.some((item) => isAdminNavItemActive(pathname, item.href, isSubdomain)) &&
        pathname !== '/admin/login' &&
        pathname !== '/login';

    const secondaryPendingCount =
        (counts.openAuditCases || 0) + (allowed('/admin/financials') ? counts.pendingTransfers || 0 : 0);

    return (
        <>
            <nav
                data-bottom-tabbar=""
                aria-label="Admin mobile navigation"
                className="md:hidden fixed inset-x-0 bottom-0 z-40 bg-slate-950/95 backdrop-blur-md border-t border-slate-800 shadow-[0_-4px_20px_rgba(2,6,23,0.5)] pb-[env(safe-area-inset-bottom)]"
            >
                <ul className="flex items-stretch justify-between max-w-lg mx-auto px-1.5 list-none m-0">
                    {primaryTabs.map((item) => {
                        const targetPath = resolveAdminPath(item.href, isSubdomain);
                        const isActive = isAdminNavItemActive(pathname, item.href, isSubdomain);
                        const Icon = item.icon;
                        const badge = item.countKey ? formatBadge(counts[item.countKey]) : null;
                        return (
                            <li key={item.href} className="flex flex-1 min-w-0">
                                <Link
                                    href={targetPath}
                                    aria-current={isActive ? 'page' : undefined}
                                    onClick={() => setSheetOpen(false)}
                                    className={`flex flex-1 flex-col items-center justify-center gap-1 min-h-[58px] min-w-[44px] px-1 pt-1.5 pb-1 text-xs font-semibold transition-colors rounded-xl ${
                                        isActive ? 'text-emerald-400' : 'text-slate-400 hover:text-slate-200'
                                    }`}
                                >
                                    <span
                                        aria-hidden="true"
                                        className={`h-1 w-6 rounded-full mb-0.5 ${isActive ? 'bg-emerald-400' : 'bg-transparent'}`}
                                    />
                                    <span className="relative inline-flex">
                                        <Icon className="h-5 w-5" aria-hidden="true" />
                                        {badge && (
                                            <span className="absolute -top-1.5 -end-2.5 min-w-[1.125rem] h-[1.125rem] px-1 rounded-full bg-amber-500 text-slate-950 text-[10px] font-black leading-none flex items-center justify-center whitespace-nowrap">
                                                {badge}
                                            </span>
                                        )}
                                    </span>
                                    <span className="truncate max-w-full">{item.shortLabel}</span>
                                </Link>
                            </li>
                        );
                    })}

                    <li className="flex flex-1 min-w-0">
                        <button
                            type="button"
                            onClick={() => setSheetOpen((prev) => !prev)}
                            aria-expanded={sheetOpen}
                            aria-controls="admin-all-tabs-sheet"
                            className={`flex flex-1 flex-col items-center justify-center gap-1 min-h-[58px] min-w-[44px] px-1 pt-1.5 pb-1 text-xs font-semibold transition-colors rounded-xl ${
                                sheetOpen || isMoreActive ? 'text-emerald-400' : 'text-slate-400 hover:text-slate-200'
                            }`}
                        >
                            <span
                                aria-hidden="true"
                                className={`h-1 w-6 rounded-full mb-0.5 ${
                                    sheetOpen || isMoreActive ? 'bg-emerald-400' : 'bg-transparent'
                                }`}
                            />
                            <span className="relative inline-flex">
                                <LayoutGrid className="h-5 w-5" aria-hidden="true" />
                                {secondaryPendingCount > 0 && (
                                    <span
                                        aria-hidden="true"
                                        className="absolute -top-1 -end-1.5 w-2.5 h-2.5 rounded-full bg-amber-400 ring-2 ring-slate-950"
                                    />
                                )}
                            </span>
                            <span>More</span>
                        </button>
                    </li>
                </ul>
            </nav>

            {/* Categorized "All Admin Views" Bottom Sheet */}
            {sheetOpen && (
                <>
                    <div
                        className="md:hidden fixed inset-0 bg-black/70 backdrop-blur-sm z-50"
                        onClick={() => setSheetOpen(false)}
                    />
                    <div
                        id="admin-all-tabs-sheet"
                        role="dialog"
                        aria-modal="true"
                        aria-label="All Admin Views"
                        className="md:hidden fixed inset-x-0 bottom-0 z-50 bg-slate-950 border-t border-slate-800 rounded-t-3xl shadow-2xl max-h-[82dvh] flex flex-col animate-in slide-in-from-bottom duration-200 pb-[env(safe-area-inset-bottom)]"
                    >
                        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800 shrink-0">
                            <div>
                                <h2 className="text-base font-bold text-white">All Admin Views</h2>
                                <p className="text-xs text-slate-400">Switch between management, review, and config tabs</p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setSheetOpen(false)}
                                aria-label="Close views sheet"
                                className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-xl bg-slate-900 text-slate-300 hover:text-white border border-slate-800"
                            >
                                <X className="w-5 h-5" aria-hidden="true" />
                            </button>
                        </div>

                        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
                            {visibleGroups.map((group) => (
                                <div key={group.id} className="space-y-2">
                                    <p className="px-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                                        {group.label}
                                    </p>
                                    <div className="grid grid-cols-2 gap-2">
                                        {group.items.map((item) => {
                                            const targetPath = resolveAdminPath(item.href, isSubdomain);
                                            const isActive = isAdminNavItemActive(pathname, item.href, isSubdomain);
                                            const Icon = item.icon;
                                            const badge = item.countKey ? formatBadge(counts[item.countKey]) : null;
                                            return (
                                                <Link
                                                    key={item.href}
                                                    href={targetPath}
                                                    onClick={() => setSheetOpen(false)}
                                                    aria-current={isActive ? 'page' : undefined}
                                                    className={`flex items-center justify-between gap-2 p-3.5 rounded-2xl border transition-all min-h-[52px] ${
                                                        isActive
                                                            ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 font-bold'
                                                            : 'bg-slate-900/80 border-slate-800 text-slate-200 hover:border-slate-700 font-medium'
                                                    }`}
                                                >
                                                    <span className="flex items-center gap-2.5 min-w-0">
                                                        <Icon
                                                            className={`w-4 h-4 shrink-0 ${
                                                                isActive ? 'text-emerald-400' : 'text-slate-400'
                                                            }`}
                                                            aria-hidden="true"
                                                        />
                                                        <span className="text-sm truncate">{item.name}</span>
                                                    </span>
                                                    {badge ? (
                                                        <span className="px-2 py-0.5 rounded-full bg-amber-500 text-slate-950 text-xs font-black shrink-0">
                                                            {badge}
                                                        </span>
                                                    ) : (
                                                        <ChevronRight className="w-4 h-4 text-slate-600 shrink-0" aria-hidden="true" />
                                                    )}
                                                </Link>
                                            );
                                        })}
                                    </div>
                                </div>
                            ))}
                        </div>

                        <div className="p-4 border-t border-slate-800 shrink-0">
                            <button
                                type="button"
                                onClick={handleLogout}
                                className="flex items-center justify-center gap-2 w-full min-h-[46px] px-4 py-2.5 rounded-xl text-sm font-semibold text-red-400 bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 transition-colors"
                            >
                                <LogOut className="w-4 h-4" aria-hidden="true" />
                                Sign Out
                            </button>
                        </div>
                    </div>
                </>
            )}
        </>
    );
}
