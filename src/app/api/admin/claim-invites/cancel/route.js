import { NextResponse } from 'next/server';
import { verifyAdmin } from '@/lib/adminAuth';
import { validateCsrfHeader } from '@/lib/csrf';
import { serviceClient, knownError, UUID_RE } from '../_shared';

/**
 * POST /api/admin/claim-invites/cancel   { inviteId }
 * Stops a claim link that was not used yet.
 */
export async function POST(req) {
    try {
        const admin = await verifyAdmin();
        if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        if (!validateCsrfHeader(req)) return NextResponse.json({ error: 'Invalid request origin' }, { status: 403 });

        const body = await req.json().catch(() => ({}));
        if (!body?.inviteId || !UUID_RE.test(body.inviteId)) {
            return NextResponse.json({ error: 'Missing or invalid fields' }, { status: 400 });
        }

        const supabaseAdmin = serviceClient();
        if (!supabaseAdmin) return NextResponse.json({ error: 'Server configuration error' }, { status: 500 });

        const { error } = await supabaseAdmin.rpc('admin_cancel_claim_invite', {
            p_invite_id: body.inviteId,
            p_admin_id: admin.id,
        });
        if (error) {
            const known = knownError(error);
            if (known) return NextResponse.json({ error: known.message, code: known.code }, { status: 409 });
            console.error('[Admin] admin_cancel_claim_invite failed:', error);
            return NextResponse.json({ error: 'Could not cancel the claim link' }, { status: 500 });
        }
        return NextResponse.json({ success: true });
    } catch (err) {
        console.error('Admin cancel claim invite exception:', err);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}
