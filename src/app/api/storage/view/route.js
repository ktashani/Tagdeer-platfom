import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createClient } from '@supabase/supabase-js';
import { GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { r2Client } from '@/lib/r2';
import { createServerComponentClient } from '@/lib/supabase/server';
import { verifyAdmin } from '@/lib/adminAuth';
import { extractR2ObjectKey } from '@/lib/paymentGateways';

const PRIVATE_RECEIPT_FOLDERS = new Set(['payment_receipts', 'payment-receipts']);
const PRIVATE_CLAIM_FOLDERS = new Set(['merchant_documents', 'documents']);
const PUBLIC_ASSET_FOLDERS = new Set([
    'storefront_gallery',
    'storefront_logo',
    'storefront_banner',
    'storefront_products',
    'draw_images',
    'avatars',
]);
const ALLOWED_VIEW_FOLDERS = new Set([
    ...PRIVATE_RECEIPT_FOLDERS,
    ...PRIVATE_CLAIM_FOLDERS,
    ...PUBLIC_ASSET_FOLDERS,
]);

/**
 * GET /api/storage/view?key=<objectKey>
 *
 * Securely redirects to a short-lived (15-min) presigned Cloudflare R2 GET URL.
 * - Public storefront & avatar folders: readable publicly (works even when R2 public r2.dev is disabled).
 * - Private receipt & merchant document folders: strictly requires Platform Admin OR verified owner.
 */
export async function GET(request) {
    try {
        const { searchParams } = new URL(request.url);
        const rawKey = searchParams.get('key');
        const objectKey = extractR2ObjectKey(rawKey);

        if (!objectKey || objectKey.includes('..') || objectKey.startsWith('/') || objectKey.includes('\\')) {
            return NextResponse.json({ error: 'Invalid storage key' }, { status: 400 });
        }

        const [folder] = objectKey.split('/');
        if (!ALLOWED_VIEW_FOLDERS.has(folder)) {
            return NextResponse.json({ error: 'Unsupported storage folder' }, { status: 400 });
        }

        const bucketName = process.env.R2_BUCKET_NAME;
        if (!bucketName) {
            return NextResponse.json({ error: 'Storage not configured' }, { status: 500 });
        }

        const isPublicFolder = PUBLIC_ASSET_FOLDERS.has(folder);

        if (!isPublicFolder) {
            // 1. Platform Admins can view any receipt or verification document
            const admin = await verifyAdmin();
            let isAuthorized = Boolean(admin);

            // 2. Otherwise check Supabase authenticated session + resource ownership
            if (!isAuthorized) {
                const cookieStore = await cookies();
                const supabase = createServerComponentClient(cookieStore);
                const { data: { user }, error: authErr } = await supabase.auth.getUser();

                if (authErr || !user) {
                    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
                }

                const supabaseAdmin = createClient(
                    process.env.NEXT_PUBLIC_SUPABASE_URL,
                    process.env.SUPABASE_SERVICE_ROLE_KEY,
                    { auth: { autoRefreshToken: false, persistSession: false } }
                );

                if (PRIVATE_RECEIPT_FOLDERS.has(folder)) {
                    const { data: txns } = await supabaseAdmin
                        .from('transactions')
                        .select('id, proof_url, screenshot_url')
                        .eq('owner_id', user.id)
                        .limit(100);

                    isAuthorized = (txns || []).some(
                        (t) =>
                            extractR2ObjectKey(t.proof_url) === objectKey ||
                            extractR2ObjectKey(t.screenshot_url) === objectKey
                    );
                } else if (PRIVATE_CLAIM_FOLDERS.has(folder)) {
                    const { data: claims } = await supabaseAdmin
                        .from('business_claims')
                        .select('id, document_url')
                        .eq('user_id', user.id)
                        .limit(50);

                    isAuthorized = (claims || []).some(
                        (c) => extractR2ObjectKey(c.document_url) === objectKey
                    );
                }
            }

            if (!isAuthorized) {
                return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
            }
        }

        const command = new GetObjectCommand({
            Bucket: bucketName,
            Key: objectKey,
        });
        const viewUrl = await getSignedUrl(r2Client, command, { expiresIn: 900 });

        const response = NextResponse.redirect(viewUrl, 302);
        response.headers.set(
            'Cache-Control',
            isPublicFolder ? 'public, max-age=300' : 'private, no-store'
        );
        return response;
    } catch (err) {
        console.error('[/api/storage/view] error:', err);
        return NextResponse.json({ error: 'Failed to sign storage view URL' }, { status: 500 });
    }
}
