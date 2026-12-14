import { createClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';
import { verifyAdmin } from '@/lib/adminAuth';
import { resolveBroadcastAudience } from '@/lib/adminBroadcastTargeting';
import { sanitizeRelativeUrl } from '@/lib/pushRouting';

const BROADCAST_ADMIN_ROLES = ['super_admin', 'admin'];
const INSERT_CHUNK_SIZE = 200;

export async function POST(request) {
    try {
        const admin = await verifyAdmin();
        if (!admin || !BROADCAST_ADMIN_ROLES.includes(admin.role)) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
        const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
        if (!supabaseUrl || !serviceRoleKey) {
            return NextResponse.json({ error: 'Server configuration error' }, { status: 500 });
        }

        const body = await request.json().catch(() => null);
        const title = typeof body?.title === 'string' ? body.title.trim() : '';
        const message = typeof body?.message === 'string' ? body.message.trim() : '';
        const rawUrl = typeof body?.targetUrl === 'string' ? body.targetUrl.trim() : '';

        if (title.length < 2 || title.length > 120) {
            return NextResponse.json({ error: 'Title must be between 2 and 120 characters' }, { status: 400 });
        }
        if (message.length < 2 || message.length > 400) {
            return NextResponse.json({ error: 'Message must be between 2 and 400 characters' }, { status: 400 });
        }

        let targetUrl = null;
        if (rawUrl) {
            targetUrl = sanitizeRelativeUrl(rawUrl);
            if (!targetUrl) {
                return NextResponse.json(
                    { error: 'Target URL must be an internal relative path starting with /' },
                    { status: 400 }
                );
            }
        }

        const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
            auth: { autoRefreshToken: false, persistSession: false },
        });

        const audience = await resolveBroadcastAudience(supabaseAdmin, body?.filters || {});
        if (audience.matchedProfileIds.length === 0) {
            return NextResponse.json(
                { error: 'No matching users found for the selected classification filters' },
                { status: 400 }
            );
        }

        // Record campaign audit entry first to attach its ID to notification metadata
        const { data: broadcastRow, error: auditErr } = await supabaseAdmin
            .from('admin_broadcasts')
            .insert({
                admin_id: admin.id,
                title,
                message,
                target_url: targetUrl,
                filters: audience.filters,
                matched_users: audience.matchedUsersCount,
                push_devices: audience.pushDevicesCount,
            })
            .select('id, created_at')
            .single();

        if (auditErr) {
            console.error('[admin/notifications/send] audit insert error:', auditErr);
            return NextResponse.json({ error: auditErr.message }, { status: 500 });
        }

        const metadata = {
            source: 'admin_broadcast',
            broadcast_id: broadcastRow.id,
            ...(targetUrl ? { url: targetUrl } : {}),
            ...(audience.filters.app === 'public' || audience.filters.app === 'merchant'
                ? { target_app: audience.filters.app }
                : {}),
        };

        // Insert notifications in chunks; each row fires the DB trigger -> push-dispatch asynchronously
        const rows = audience.matchedProfileIds.map((profileId) => ({
            profile_id: profileId,
            type: 'system_announcement',
            title,
            message,
            metadata,
        }));

        for (let i = 0; i < rows.length; i += INSERT_CHUNK_SIZE) {
            const chunk = rows.slice(i, i + INSERT_CHUNK_SIZE);
            const { error: insertErr } = await supabaseAdmin
                .from('notifications')
                .insert(chunk);
            if (insertErr) {
                console.error('[admin/notifications/send] chunk insert error:', insertErr);
                return NextResponse.json({ error: insertErr.message }, { status: 500 });
            }
        }

        return NextResponse.json({
            ok: true,
            broadcastId: broadcastRow.id,
            createdAt: broadcastRow.created_at,
            matchedUsers: audience.matchedUsersCount,
            pushReachableUsers: audience.pushReachableUsersCount,
            pushDevices: audience.pushDevicesCount,
            publicDevices: audience.publicDevicesCount,
            merchantDevices: audience.merchantDevicesCount,
        });
    } catch (err) {
        console.error('[admin/notifications/send POST] error:', err);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}
