'use client'

import { useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { logoutAdmin } from '@/actions/adminAuth'
import { useTagdeer } from '@/context/TagdeerContext'
import { useAdminRole, isRouteAllowedForRole } from '@/components/admin/AdminGuard'
import {
    ADMIN_NAV_GROUPS,
    ADMIN_NAV_ITEMS,
    resolveAdminPath,
    isAdminNavItemActive,
} from '@/components/admin/adminNavItems'
import InstallAppButton from '@/components/pwa/InstallAppButton'
import { Menu, X, LogOut } from 'lucide-react'

export default function AdminTopNav() {
    const pathname = usePathname()
    const { supabase } = useTagdeer()
    const { role: adminRole } = useAdminRole()
    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)

    const isAllowed = (href) => (!adminRole ? true : isRouteAllowedForRole(href, adminRole))
    const visibleNavItems = ADMIN_NAV_ITEMS.filter((item) => isAllowed(item.href))
    const visibleGroups = ADMIN_NAV_GROUPS.map((group) => ({
        ...group,
        items: group.items.filter((item) => isAllowed(item.href)),
    })).filter((group) => group.items.length > 0)

    const isSubdomain = typeof window !== 'undefined' && window.location.hostname.startsWith('admin.')
    const getPath = (href) => resolveAdminPath(href, isSubdomain)

    const currentNavItem = visibleNavItems.find((item) =>
        isAdminNavItemActive(pathname, item.href, isSubdomain)
    )

    const roleInitials =
        adminRole === 'super_admin'
            ? 'SA'
            : adminRole === 'assistant_admin'
                ? 'AA'
                : adminRole === 'support_agent'
                    ? 'SP'
                    : 'A'

    const handleLogout = async () => {
        await logoutAdmin()
        if (supabase) await supabase.auth.signOut()
        window.location.href = '/login'
    }

    if (pathname === '/admin/login' || pathname === '/login') return null

    return (
        <>
            <nav className="border-b border-slate-800 bg-slate-950/95 backdrop-blur-md px-3 md:px-6 pt-[calc(0.625rem+env(safe-area-inset-top,0px))] pb-2.5 flex justify-between items-center gap-3 sticky top-0 z-50">
                <div className="flex items-center gap-2.5 md:gap-6 min-w-0 flex-1">
                    {/* Hamburger Menu Button (Mobile & Tablet) */}
                    <button
                        type="button"
                        onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
                        className="xl:hidden inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-xl hover:bg-slate-800 text-slate-300 hover:text-white transition-colors shrink-0"
                        aria-label="Toggle menu"
                        aria-expanded={isMobileMenuOpen}
                        aria-controls="admin-mobile-menu"
                    >
                        {isMobileMenuOpen ? <X className="w-5 h-5" aria-hidden="true" /> : <Menu className="w-5 h-5" aria-hidden="true" />}
                    </button>

                    <Link
                        href={getPath('/admin')}
                        className="font-bold text-base md:text-lg tracking-tight text-emerald-400 whitespace-nowrap shrink-0 flex items-center gap-1.5"
                    >
                        <span>Tagdeer</span>
                        <span className="text-white">Admin</span>
                        {currentNavItem && (
                            <span className="xl:hidden text-xs font-semibold text-slate-400 bg-slate-900 border border-slate-800 px-2 py-0.5 rounded-full ms-1">
                                {currentNavItem.shortLabel}
                            </span>
                        )}
                    </Link>

                    {/* Desktop Navigation (xl+) */}
                    <div className="hidden xl:flex gap-1 items-center bg-slate-900/60 p-1 rounded-xl border border-slate-800 overflow-x-auto max-w-full">
                        {visibleNavItems.map((item) => {
                            const targetPath = getPath(item.href)
                            const isActive = isAdminNavItemActive(pathname, item.href, isSubdomain)
                            return (
                                <Link
                                    key={item.name}
                                    href={targetPath}
                                    aria-current={isActive ? 'page' : undefined}
                                    className={`px-3 py-1.5 rounded-lg text-sm font-medium whitespace-nowrap transition-all duration-200 ${
                                        isActive
                                            ? 'bg-emerald-500/15 text-emerald-400 shadow-sm'
                                            : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                                    }`}
                                >
                                    {item.name}
                                </Link>
                            )
                        })}
                    </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                    <InstallAppButton
                        app="admin"
                        variant="dark"
                        size="compact"
                        labelClassName="sr-only sm:not-sr-only"
                    />
                    <div
                        title={adminRole || 'Admin'}
                        className="h-9 w-9 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-xs font-bold text-emerald-400 shadow-inner"
                    >
                        {roleInitials}
                    </div>
                    <button
                        type="button"
                        onClick={handleLogout}
                        className="text-sm font-medium text-slate-400 hover:text-red-400 transition-colors hidden sm:block px-2 py-1"
                    >
                        Logout
                    </button>
                </div>
            </nav>

            {/* Tablet Quick-Tab Strip (md to xl) so iPad/tablet switches all views in one tap */}
            <div className="hidden md:flex xl:hidden items-center gap-1.5 overflow-x-auto px-4 py-2 bg-slate-900/90 border-b border-slate-800">
                {visibleNavItems.map((item) => {
                    const targetPath = getPath(item.href)
                    const isActive = isAdminNavItemActive(pathname, item.href, isSubdomain)
                    const Icon = item.icon
                    return (
                        <Link
                            key={item.href}
                            href={targetPath}
                            aria-current={isActive ? 'page' : undefined}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                                isActive
                                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                                    : 'text-slate-400 hover:text-white hover:bg-slate-800 border border-transparent'
                            }`}
                        >
                            <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                            {item.name}
                        </Link>
                    )
                })}
            </div>

            {/* Mobile & Tablet Categorized Navigation Drawer */}
            {isMobileMenuOpen && (
                <>
                    <div
                        className="xl:hidden fixed inset-0 bg-black/70 backdrop-blur-sm z-50"
                        onClick={() => setIsMobileMenuOpen(false)}
                    />

                    <div
                        id="admin-mobile-menu"
                        role="dialog"
                        aria-modal="true"
                        aria-label="Admin menu"
                        className="xl:hidden fixed top-0 start-0 w-72 max-w-[85vw] h-full pt-[env(safe-area-inset-top,0px)] bg-slate-950 border-e border-slate-800 z-50 animate-in slide-in-from-left duration-200 flex flex-col"
                    >
                        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
                            <span className="font-bold text-lg text-emerald-400">
                                Tagdeer <span className="text-white">Admin</span>
                            </span>
                            <button
                                type="button"
                                onClick={() => setIsMobileMenuOpen(false)}
                                aria-label="Close menu"
                                className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-xl hover:bg-slate-800 text-slate-400 hover:text-white"
                            >
                                <X className="w-5 h-5" aria-hidden="true" />
                            </button>
                        </div>

                        <div className="flex-1 overflow-y-auto py-4 px-3 space-y-5">
                            {visibleGroups.map((group) => (
                                <div key={group.id} className="space-y-1">
                                    <p className="px-3 text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                                        {group.label}
                                    </p>
                                    {group.items.map((item) => {
                                        const targetPath = getPath(item.href)
                                        const isActive = isAdminNavItemActive(pathname, item.href, isSubdomain)
                                        const Icon = item.icon
                                        return (
                                            <Link
                                                key={item.name}
                                                href={targetPath}
                                                onClick={() => setIsMobileMenuOpen(false)}
                                                aria-current={isActive ? 'page' : undefined}
                                                className={`flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-all ${
                                                    isActive
                                                        ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                                                        : 'text-slate-300 hover:text-white hover:bg-slate-800/80 border border-transparent'
                                                }`}
                                            >
                                                <Icon
                                                    className={`w-5 h-5 ${isActive ? 'text-emerald-400' : 'text-slate-500'}`}
                                                    aria-hidden="true"
                                                />
                                                {item.name}
                                            </Link>
                                        )
                                    })}
                                </div>
                            ))}
                        </div>

                        <div className="border-t border-slate-800 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
                            <button
                                type="button"
                                onClick={handleLogout}
                                className="flex items-center justify-center gap-2 w-full px-4 py-3 rounded-xl text-sm font-semibold text-red-400 bg-red-500/10 hover:bg-red-500/20 transition-all"
                            >
                                <LogOut className="w-4 h-4" aria-hidden="true" />
                                Logout
                            </button>
                        </div>
                    </div>
                </>
            )}
        </>
    )
}
