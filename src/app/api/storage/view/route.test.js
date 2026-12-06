import { describe, it, expect, vi, beforeEach } from 'vitest';

const verifyAdminSpy = vi.fn();
const getUserSpy = vi.fn();
const getSignedUrlSpy = vi.fn();

vi.mock('next/headers', () => ({
    cookies: vi.fn(async () => ({ getAll: () => [] })),
}));

vi.mock('@/lib/adminAuth', () => ({
    verifyAdmin: () => verifyAdminSpy(),
}));

vi.mock('@/lib/supabase/server', () => ({
    createServerComponentClient: () => ({
        auth: { getUser: () => getUserSpy() },
    }),
}));

vi.mock('@/lib/r2', () => ({
    r2Client: {},
}));

vi.mock('@aws-sdk/s3-request-presigner', () => ({
    getSignedUrl: (...args) => getSignedUrlSpy(...args),
}));

import { GET } from './route';

describe('GET /api/storage/view security guard', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        vi.stubEnv('R2_BUCKET_NAME', 'tagdeer-private');
        verifyAdminSpy.mockResolvedValue(null);
        getUserSpy.mockResolvedValue({ data: { user: null }, error: null });
        getSignedUrlSpy.mockResolvedValue('https://signed.r2.cloudflarestorage.com/obj?sig=1');
    });

    it('rejects path traversal and unsupported folders with 400', async () => {
        const resTraversal = await GET(
            new Request('https://tagdeer.app/api/storage/view?key=payment_receipts/../secret.txt')
        );
        expect(resTraversal.status).toBe(400);

        const resUnknown = await GET(
            new Request('https://tagdeer.app/api/storage/view?key=private_keys/root.pem')
        );
        expect(resUnknown.status).toBe(400);
    });

    it('blocks unauthenticated access to private payment_receipts with 401', async () => {
        const res = await GET(
            new Request('https://tagdeer.app/api/storage/view?key=payment_receipts/abc.png')
        );
        expect(res.status).toBe(401);
    });

    it('allows verified platform admin to view private payment_receipts via 302 signed redirect', async () => {
        verifyAdminSpy.mockResolvedValue({ id: 'admin-1', role: 'super_admin' });

        const res = await GET(
            new Request('https://tagdeer.app/api/storage/view?key=payment_receipts/abc.png')
        );
        expect(res.status).toBe(302);
        expect(res.headers.get('location')).toBe('https://signed.r2.cloudflarestorage.com/obj?sig=1');
        expect(res.headers.get('cache-control')).toBe('private, no-store');
    });

    it('allows public storefront_logo reads via 302 signed redirect without auth', async () => {
        const res = await GET(
            new Request('https://tagdeer.app/api/storage/view?key=storefront_logo/brand.png')
        );
        expect(res.status).toBe(302);
        expect(res.headers.get('location')).toBe('https://signed.r2.cloudflarestorage.com/obj?sig=1');
        expect(res.headers.get('cache-control')).toBe('public, max-age=300');
    });
});
