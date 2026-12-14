import { createClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';
import { verifyAdmin } from '@/lib/adminAuth';
import { resolveBroadcastAudience } from '@/lib/adminBroadcastTargeting';

const BROADCAST_ADMIN_ROLES = ['super_admin', 'admin'];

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

        const body = await request.json().catch(() => ({}));
        const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
            auth: { autoRefreshToken: false, persistSession: false },
        });

        const result = await resolveBroadcastAudience(supabaseAdmin, body?.filters || {});

        return NextResponse.json({
            matchedUsers: result.matchedUsersCount,
            pushReachableUsers: result.pushReachableUsersCount,
            pushDevices: result.pushDevicesCount,
            publicDevices: result.publicDevicesCount,
            merchantDevices: result.merchantDevicesCount,
        });
    } catch (err) {
        console.error('[admin/notifications/preview POST] error:', err);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}
