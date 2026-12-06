import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import crypto from 'crypto';

const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

function isAuthorizedErpRequest(request) {
    const authHeader = request.headers.get('Authorization') || '';
    const expectedKey = process.env.ERP_SYNC_API_KEY;
    if (!expectedKey || expectedKey.length < 16) return false;

    const expectedHeader = `Bearer ${expectedKey}`;
    const a = Buffer.from(authHeader, 'utf8');
    const b = Buffer.from(expectedHeader, 'utf8');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
}

// GET: Dequeue pending ERP events (for external polling by Odoo)
export async function GET(request) {
    if (!isAuthorizedErpRequest(request)) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const rawLimit = parseInt(new URL(request.url).searchParams.get('limit') || '50', 10);
    const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 200) : 50;

    const { data, error } = await supabase
        .from('erp_sync_queue')
        .select('*')
        .eq('status', 'pending')
        .order('created_at', { ascending: true })
        .limit(limit);

    if (error) {
        console.error('[ERP Sync GET] Database error:', error);
        return NextResponse.json({ error: 'Failed to dequeue events' }, { status: 500 });
    }

    return NextResponse.json({ events: data, count: data.length });
}

// POST: Mark events as synced (called by Odoo after processing)
export async function POST(request) {
    if (!isAuthorizedErpRequest(request)) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    try {
        const body = await request.json();
        const { event_ids, status = 'synced' } = body;

        if (!Array.isArray(event_ids) || event_ids.length === 0 || event_ids.length > 200) {
            return NextResponse.json({ error: 'event_ids array (1-200 items) is required' }, { status: 400 });
        }

        const ALLOWED_STATUSES = ['synced', 'failed', 'pending'];
        if (!ALLOWED_STATUSES.includes(status)) {
            return NextResponse.json({ error: 'Invalid status' }, { status: 400 });
        }

        // Increment attempt count and update status
        for (const eventId of event_ids) {
            await supabase
                .from('erp_sync_queue')
                .update({
                    status: status,
                    synced_at: status === 'synced' ? new Date().toISOString() : null,
                })
                .eq('id', eventId);

            // Increment sync_attempts using RPC if available
            await supabase.rpc('increment_sync_attempt', { p_event_id: eventId }).catch(() => {
                // RPC may not exist yet, that's OK
            });
        }

        return NextResponse.json({
            success: true,
            processed: event_ids.length
        });
    } catch (err) {
        console.error('[ERP Sync POST] Error:', err);
        return NextResponse.json({ error: 'Failed to update sync status' }, { status: 500 });
    }
}
