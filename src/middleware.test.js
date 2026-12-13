import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

vi.mock('@/lib/adminSessionToken', () => ({ verifyAdminSessionToken: vi.fn(async () => null) }));
vi.mock('@/lib/supabase/server', () => ({
    createMiddlewareClient: () => ({ auth: { getUser: async () => ({ data: { user: null }, error: null }) } }),
}));

import { middleware } from './middleware';

const req = (url) => new NextRequest(url, { headers: { host: new URL(url).host } });

describe('middleware search-engine headers (production)', () => {
    beforeEach(() => {
        vi.unstubAllEnvs();
        vi.stubEnv('NEXT_PUBLIC_ROOT_DOMAIN', 'tagdeer.app');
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
