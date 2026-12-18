import { createClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';
import { verifyAdmin } from '@/lib/adminAuth';
import { validateCsrfHeader } from '@/lib/csrf';

const DECISIONS = new Set(['approved', 'rejected', 'missing_docs']);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Error codes raised by admin_decide_claim that the admin can act on.
const KNOWN_ERRORS = ['NOTE_REQUIRED', 'BAD_STATE', 'ALREADY_CLAIMED', 'CLAIM_NOT_FOUND', 'BAD_DECISION', 'NOT_ADMIN'];

/**
 * POST /api/admin/claims/update
 * Body: { claimId, status: 'approved' | 'rejected' | 'missing_docs', note? }
 *
 * The admin portal uses cookie auth, so auth.uid() is empty inside Postgres.
 * We verify the admin here and pass their id to admin_decide_claim, which
 * only the service role may call. The function does the whole decision in one
 * transaction: claim status, owner, publishing, merchant role, closing other
 * claims, notifications, and who decided and why.
 */
export async function POST(req) {
    try {
        const admin = await verifyAdmin();
        if (!admin) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        if (!validateCsrfHeader(req)) {
            return NextResponse.json({ error: 'Invalid request origin' }, { status: 403 });
        }

        const body = await req.json().catch(() => ({}));
        const claimId = body?.claimId;
        const status = body?.status;
        const note = typeof body?.note === 'string' ? body.note.trim().slice(0, 1000) : '';

        if (!claimId || !UUID_RE.test(claimId) || !DECISIONS.has(status)) {
            return NextResponse.json({ error: 'Missing or invalid fields' }, { status: 400 });
        }
        if (status !== 'approved' && !note) {
            return NextResponse.json({ error: 'Write a short note for the business owner.' }, { status: 400 });
        }

        const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
        const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
        if (!supabaseUrl || !serviceRoleKey) {
            return NextResponse.json({ error: 'Server configuration error' }, { status: 500 });
        }

        const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
            auth: { autoRefreshToken: false, persistSession: false }
        });

        const { data, error } = await supabaseAdmin.rpc('admin_decide_claim', {
            p_claim_id: claimId,
            p_decision: status,
            p_note: note || null,
            p_admin_id: admin.id
        });

        if (error) {
            const known = KNOWN_ERRORS.find((code) => error.message?.startsWith(code));
            if (known) {
                return NextResponse.json({ error: error.message.replace(/^[A-Z_]+:\s*/, ''), code: known }, { status: 409 });
            }
            console.error('[Admin] admin_decide_claim failed:', error);
            return NextResponse.json({ error: 'Could not save the decision' }, { status: 500 });
        }

        return NextResponse.json({ success: true, result: data });
    } catch (err) {
        console.error('Admin update claim exception:', err);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}
