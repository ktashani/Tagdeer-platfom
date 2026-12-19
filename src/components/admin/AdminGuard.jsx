'use client'

import { createContext, useContext, useEffect, useState } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import { Loader2 } from 'lucide-react'
import { setAnalyticsOptOut } from '@/lib/analytics'
import { getCookieDomain } from '@/lib/cookieDomain'

const AdminAuthContext = createContext({ role: null })

export function useAdminRole() {
    return useContext(AdminAuthContext)
}

const RESTRICTED_ROUTES = [
    '/financials',
    '/admin/financials',
    '/settings',
    '/admin/settings',
    '/notifications',
    '/admin/notifications',
    // Giving plans away is for admins only (the database checks this too).
    '/plan-offers',
    '/admin/plan-offers',
    '/draws',
    '/admin/draws',
]
const ELEVATED_ADMIN_ROLES = ['super_admin', 'admin']

export function isRouteAllowedForRole(pathname, role) {
    if (!pathname) return true
    const isRestricted = RESTRICTED_ROUTES.some(
        (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
    )
    if (!isRestricted) return true
    return ELEVATED_ADMIN_ROLES.includes(role)
}

/**
 * AdminGuard — Cookie-based auth + role-based route access control.
 * Admin identity lives in the httpOnly `admin_auth` cookie verified via `/api/admin/check-auth`.
 */
export default function AdminGuard({ children }) {
    const router = useRouter()
    const pathname = usePathname()
    const [isAuthorized, setIsAuthorized] = useState(false)
    const [adminRole, setAdminRole] = useState(null)
    const [checking, setChecking] = useState(true)

    useEffect(() => {
        if (pathname === '/admin/login' || pathname === '/login') {
            setIsAuthorized(true)
            setChecking(false)
            return
        }

        let isMounted = true
        let attempts = 0
        const MAX_ATTEMPTS = 3

        const checkAdminAuth = async () => {
            while (isMounted && attempts < MAX_ATTEMPTS) {
                attempts++
                try {
                    const res = await fetch('/api/admin/check-auth', {
                        credentials: 'include',
                        headers: { 'Cache-Control': 'no-cache' }
                    })

                    if (!isMounted) return

                    if (res.ok) {
                        const data = await res.json()

                        if (data.authenticated) {
                            const role = data.user?.role || null
                            setAdminRole(role)
                            // Admin browsers stay out of Google Analytics on the public site too.
                            setAnalyticsOptOut(true, { domain: getCookieDomain() })

                            if (!isRouteAllowedForRole(pathname, role)) {
                                const isSub = typeof window !== 'undefined' && window.location.hostname.startsWith('admin.')
                                setIsAuthorized(false)
                                setChecking(false)
                                router.replace(isSub ? '/disputes' : '/admin/disputes')
                                return
                            }

                            setIsAuthorized(true)
                            setChecking(false)
                            return
                        }

                        if (isMounted) {
                            setChecking(false)
                            router.replace('/login?redirect=' + encodeURIComponent(pathname))
                        }
                        return
                    }

                    if (attempts < MAX_ATTEMPTS) {
                        await new Promise(r => setTimeout(r, 1000 * attempts))
                    }
                } catch (err) {
                    console.error(`[AdminGuard] Fetch error (attempt ${attempts}):`, err)
                    if (attempts < MAX_ATTEMPTS) {
                        await new Promise(r => setTimeout(r, 1000 * attempts))
                    }
                }
            }

            if (isMounted) {
                setChecking(false)
                router.replace('/login?redirect=' + encodeURIComponent(pathname))
            }
        }

        checkAdminAuth()

        return () => {
            isMounted = false
        }
    }, [pathname, router])

    if (checking || !isAuthorized) {
        return (
            <div className="flex h-screen w-full items-center justify-center bg-slate-900">
                <Loader2 className="h-8 w-8 animate-spin text-emerald-500" />
            </div>
        )
    }

    return (
        <AdminAuthContext.Provider value={{ role: adminRole }}>
            {children}
        </AdminAuthContext.Provider>
    )
}
