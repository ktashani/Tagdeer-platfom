import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const mockGetUser = vi.fn(async () => ({ data: { user: null }, error: null }));

vi.mock('@/lib/adminSessionToken', () => ({ verifyAdminSessionToken: vi.fn(async () => null) }));
vi.mock('@/lib/supabase/server', () => ({
    createMiddlewareClient: () => ({ auth: { getUser: mockGetUser } }),
}));

import { middleware, config, isPublicPwaStaticPath } from './middleware';

const req = (url) => new NextRequest(url, { headers: { host: new URL(url).host } });

describe('middleware search-engine headers (production)', () => {
    beforeEach(() => {
        vi.unstubAllEnvs();
        vi.stubEnv('NEXT_PUBLIC_ROOT_DOMAIN', 'tagdeer.app');
        mockGetUser.mockResolvedValue({ data: { user: null }, error: null });
    });

    it('marks the admin and merchant portals noindex', async () => {
        for (const url of ['https://admin.tagdeer.app/login', 'https://merchant.tagdeer.app/login', 'https://tagdeer.app/merchant/login', 'https://tagdeer.app/admin']) {
            const res = await middleware(req(url));
            expect(res.headers.get('X-Robots-Tag'), url).toMatch(/noindex/);
        }
    });

    it('leaves the public site indexable', async () => {
        for (const url of ['https://tagdeer.app/', 'https://tagdeer.app/b/some-cafe', 'https://tagdeer.app/discover/tripoli']) {
            const res = await middleware(req(url));
            expect(res.headers.get('X-Robots-Tag'), url).toBeNull();
        }
    });
});

describe('middleware PWA static asset handling across subdomains', () => {
    beforeEach(() => {
        vi.unstubAllEnvs();
        vi.stubEnv('NEXT_PUBLIC_ROOT_DOMAIN', 'tagdeer.app');
        mockGetUser.mockResolvedValue({ data: { user: null }, error: null });
    });

    it('excludes PWA manifests, service worker, offline page, and icons from matcher', () => {
        const matcherRegex = new RegExp(`^${config.matcher[0]}$`);

        const skippedPaths = [
            '/sw.js',
            '/offline.html',
            '/site.webmanifest',
            '/merchant.webmanifest',
            '/admin.webmanifest',
            '/icons/icon-192.png',
            '/icons/merchant-icon-512.png',
            '/icons/badge-96.png',
            '/apple-touch-icon.png',
            '/favicon.ico',
            '/icon.svg',
            '/icon-512x512.png',
            '/robots.txt',
        ];
        for (const path of skippedPaths) {
            expect(matcherRegex.test(path), `matcher should skip ${path}`).toBe(false);
            expect(isPublicPwaStaticPath(path), `isPublicPwaStaticPath(${path})`).toBe(true);
        }

        const matchedPaths = [
            '/',
            '/dashboard',
            '/coupons',
            '/login',
            '/wallet',
            '/b/some-cafe',
            '/merchant/dashboard',
        ];
        for (const path of matchedPaths) {
            expect(matcherRegex.test(path), `matcher should run on ${path}`).toBe(true);
            expect(isPublicPwaStaticPath(path), `isPublicPwaStaticPath(${path})`).toBe(false);
        }
    });

    it('serves /sw.js, manifests, and /icons/* without rewrite or redirect on merchant, admin, and staging hosts', async () => {
        const hosts = [
            'https://merchant.tagdeer.app',
            'https://admin.tagdeer.app',
            'https://staging.tagdeer.app',
            'https://merchant.staging.tagdeer.app',
            'https://admin.staging.tagdeer.app',
        ];
        const paths = ['/sw.js', '/merchant.webmanifest', '/site.webmanifest', '/offline.html', '/icons/merchant-icon-192.png'];

        for (const host of hosts) {
            for (const path of paths) {
                const url = `${host}${path}`;
                const res = await middleware(req(url));
                expect(res.status, url).toBe(200);
                expect(res.headers.get('location'), `${url} should not redirect`).toBeNull();
                expect(res.headers.get('x-middleware-rewrite'), `${url} should not rewrite`).toBeNull();
            }
        }
    });

    it('still rewrites /dashboard to /merchant/dashboard on merchant host for authenticated merchants', async () => {
        mockGetUser.mockResolvedValue({ data: { user: { id: 'merchant-1' } }, error: null });

        const res = await middleware(req('https://merchant.tagdeer.app/dashboard'));
        expect(res.headers.get('location')).toBeNull();
        expect(res.headers.get('x-middleware-rewrite')).toBe('https://merchant.tagdeer.app/merchant/dashboard');
        expect(res.headers.get('X-Robots-Tag')).toMatch(/noindex/);
    });

    it('still redirects signed-out visitors on merchant /dashboard to /login', async () => {
        mockGetUser.mockResolvedValue({ data: { user: null }, error: null });

        const res = await middleware(req('https://merchant.tagdeer.app/dashboard'));
        expect(res.status).toBe(307);
        expect(res.headers.get('location')).toBe('https://merchant.tagdeer.app/login');
    });
});
