import { NextResponse } from 'next/server'
import { createMiddlewareClient } from '@/lib/supabase/server'
import { verifyAdminSessionToken } from '@/lib/adminSessionToken'
import {
    NOINDEX_HEADER_VALUE,
    checkStagingBasicAuth,
    isNonProductionHost,
} from '@/lib/stagingGuard'

export const config = {
    matcher: [
        /*
         * Match all request paths except for the ones starting with or matching:
         * - api (API routes)
         * - _next/static (static files)
         * - _next/image (image optimization files)
         * - favicon.ico (favicon file)
         * - robots.txt (must remain readable so crawlers see Disallow: / on staging)
         * - sw.js, offline.html (shared service worker and offline fallback)
         * - icons/ (PWA icons, badge, and install-sheet screenshots)
         * - apple-touch-icon.png, *.webmanifest, and root image files (.png, .svg, .ico)
         */
        '/((?!api|_next/static|_next/image|favicon\\.ico$|robots\\.txt$|sw\\.js$|offline\\.html$|icons/|apple-touch-icon\\.png$|[^/]+\\.webmanifest$|[^/]+\\.png$|[^/]+\\.svg$|[^/]+\\.ico$).*)',
    ],
}

export function isPublicPwaStaticPath(pathname) {
    if (!pathname) return false
    if (
        pathname === '/sw.js' ||
        pathname === '/offline.html' ||
        pathname === '/apple-touch-icon.png' ||
        pathname === '/favicon.ico' ||
        pathname === '/robots.txt' ||
        pathname.startsWith('/icons/')
    ) {
        return true
    }
    return /^\/[^/]+\.(webmanifest|png|svg|ico)$/i.test(pathname)
}

export async function middleware(request) {
    const hostname = request.headers.get('host') || ''
    const pathname = request.nextUrl.pathname

    // Always serve shared PWA static files directly from public/ on every subdomain,
    // without rewrites, auth redirects, or Basic Auth credential issues.
    if (isPublicPwaStaticPath(pathname)) {
        return NextResponse.next()
    }

    // Define the main app domain (handle localhost, staging, and production)
    const isLocalhost = hostname.includes('localhost') || hostname.includes('127.0.0.1')
    const isStaging = hostname.includes('staging.tagdeer.app')
    const isNonProd = isNonProductionHost(hostname)

    const withNoIndexIfNonProd = (response) => {
        if (isNonProd) {
            response.headers.set('X-Robots-Tag', NOINDEX_HEADER_VALUE)
        }
        return response
    }

    // Admin and merchant portals are never search results, in any environment.
    const withNoIndex = (response) => {
        response.headers.set('X-Robots-Tag', NOINDEX_HEADER_VALUE)
        return response
    }

    // Optional Zero-Cost Staging Playground Lock:
    // Set STAGING_ACCESS_PASSWORD in Vercel Preview env (optional STAGING_ACCESS_USER, default 'tagdeer')
    // to lock all staging.tagdeer.app & *.vercel.app pages behind browser Basic Auth.
    const stagingPassword = process.env.STAGING_ACCESS_PASSWORD
    if (isNonProd && stagingPassword) {
        const stagingUser = process.env.STAGING_ACCESS_USER || 'tagdeer'
        const authHeader = request.headers.get('authorization')
        if (!checkStagingBasicAuth(authHeader, stagingPassword, stagingUser)) {
            return new NextResponse('Tagdeer Staging Playground — Authentication Required', {
                status: 401,
                headers: {
                    'WWW-Authenticate': 'Basic realm="Tagdeer Staging Playground", charset="UTF-8"',
                    'X-Robots-Tag': NOINDEX_HEADER_VALUE,
                    'Cache-Control': 'no-store',
                },
            })
        }
    }

    // Auto-detect environment: localhost → staging → production
    const rootDomain = isLocalhost
        ? 'localhost:3000'
        : isStaging
            ? 'staging.tagdeer.app'
            : (process.env.NEXT_PUBLIC_ROOT_DOMAIN || 'tagdeer.app')

    // Check if we are on a subdomain
    let currentHost = hostname.replace(`.${rootDomain}`, '')

    // For localhost, simple parsing
    if (isLocalhost) {
        if (hostname.startsWith('admin.')) {
            currentHost = 'admin'
        } else if (hostname.startsWith('merchant.') || hostname.startsWith('business.')) {
            currentHost = 'merchant'
        } else {
            currentHost = 'www' // default / main app
        }
    }

    // Routing Logic
    // 1. Admin Subdomain — uses HMAC-SHA256 signed admin_auth cookie (NOT Supabase SSR)
    if (currentHost === 'admin') {
        if (!pathname.startsWith('/_next') && !pathname.includes('api')) {
            const authCookie = request.cookies.get('admin_auth');
            const verifiedSession = await verifyAdminSessionToken(authCookie?.value);
            const isAuthenticated = Boolean(verifiedSession);

            if (!isAuthenticated && pathname !== '/login') {
                const loginUrl = request.nextUrl.clone();
                loginUrl.pathname = '/login';
                const redirectRes = NextResponse.redirect(loginUrl);
                // Clear tampered/expired/legacy unsigned cookie if present
                if (authCookie?.value) {
                    redirectRes.cookies.delete('admin_auth');
                }
                return withNoIndex(redirectRes);
            }

            if (isAuthenticated && pathname === '/login') {
                const dashboardUrl = request.nextUrl.clone();
                dashboardUrl.pathname = '/';
                return withNoIndex(NextResponse.redirect(dashboardUrl));
            }
        }

        const newPath = pathname.startsWith('/admin') ? pathname : `/admin${pathname}`
        const newUrl = new URL(newPath, request.url)
        return withNoIndex(NextResponse.rewrite(newUrl))
    }

    // 2. Merchant Subdomain — uses Supabase SSR cookie-based session
    if (currentHost === 'merchant' || currentHost === 'business') {
        if (!pathname.startsWith('/_next') && !pathname.includes('api')) {
            const newPath = pathname.startsWith('/merchant') ? pathname : `/merchant${pathname}`
            const newUrl = new URL(newPath, request.url)
            let response = NextResponse.rewrite(newUrl)

            const supabase = createMiddlewareClient(request, response)
            const { data: { user }, error } = await supabase.auth.getUser()

            const isAuthenticated = !!user && !error

            const normalizedPathname = pathname.startsWith('/merchant')
                ? pathname.replace(/^\/merchant/, '') || '/'
                : pathname;

            const isPublicRoute = ['/login', '/onboarding', '/reset-password'].includes(normalizedPathname);

            if (!isAuthenticated && !isPublicRoute) {
                const loginUrl = request.nextUrl.clone();
                loginUrl.pathname = '/login';
                return withNoIndex(NextResponse.redirect(loginUrl));
            }

            if (isAuthenticated && normalizedPathname === '/login') {
                const dashboardUrl = request.nextUrl.clone();
                dashboardUrl.pathname = '/dashboard';
                return withNoIndex(NextResponse.redirect(dashboardUrl));
            }

            return withNoIndex(response)
        }

        const newPath = pathname.startsWith('/merchant') ? pathname : `/merchant${pathname}`
        const newUrl = new URL(newPath, request.url)
        return withNoIndex(NextResponse.rewrite(newUrl))
    }

    // 3. Main App (www or root) → proceeds normally
    if (/^\/(admin|merchant)(\/|$)/.test(pathname)) {
        return withNoIndex(NextResponse.next())
    }
    return withNoIndexIfNonProd(NextResponse.next())
}
