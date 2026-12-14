import { createClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';
import { verifyAdmin } from '@/lib/adminAuth';

const BROADCAST_ADMIN_ROLES = ['super_admin', 'admin'];

function getServiceClient() {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) return null;
    return createClient(url, key, {
        auth: { autoRefreshToken: false, persistSession: false },
    });
}

/**
 * GET /api/admin/notifications
 * Returns filter metadata (cities, business categories/regions), subscriber KPIs,
 * recent admin_broadcasts history, and optional user search (?q=...).
 */
export async function GET(request) {
    try {
        const admin = await verifyAdmin();
        if (!admin || !BROADCAST_ADMIN_ROLES.includes(admin.role)) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const supabaseAdmin = getServiceClient();
        if (!supabaseAdmin) {
            return NextResponse.json({ error: 'Server configuration error' }, { status: 500 });
        }

        const { searchParams } = new URL(request.url);
        const searchQ = (searchParams.get('q') || '').trim();

        // Optional lightweight single-user search for test/VIP targeting
        if (searchQ.length >= 2) {
            const safePattern = `%${searchQ.replace(/[%_]/g, '')}%`;
            const { data: users, error: searchErr } = await supabaseAdmin
                .from('profiles')
                .select('id, full_name, email, phone, role, city, vip_tier, gader_points')
                .or(`full_name.ilike.${safePattern},email.ilike.${safePattern},phone.ilike.${safePattern}`)
                .limit(12);

            if (searchErr) {
                return NextResponse.json({ error: searchErr.message }, { status: 500 });
            }

            const ids = (users || []).map((u) => u.id);
            let subCounts = {};
            if (ids.length > 0) {
                const { data: subs } = await supabaseAdmin
                    .from('push_subscriptions')
                    .select('profile_id, app')
                    .in('profile_id', ids);
                for (const s of subs || []) {
                    subCounts[s.profile_id] = (subCounts[s.profile_id] || 0) + 1;
                }
            }

            return NextResponse.json({
                users: (users || []).map((u) => ({
                    ...u,
                    push_devices: subCounts[u.id] || 0,
                })),
            });
        }

        const [subsRes, citiesRes, bizRes, historyRes] = await Promise.all([
            supabaseAdmin.from('push_subscriptions').select('profile_id, app'),
            supabaseAdmin.from('profiles').select('city').not('city', 'is', null),
            supabaseAdmin.from('businesses').select('category, region').not('claimed_by', 'is', null),
            supabaseAdmin
                .from('admin_broadcasts')
                .select('id, title, message, target_url, filters, matched_users, push_devices, created_at')
                .order('created_at', { ascending: false })
                .limit(20),
        ]);

        const subs = subsRes.data || [];
        const uniqueSubscribers = new Set();
        let publicDevices = 0;
        let merchantDevices = 0;
        for (const s of subs) {
            if (s.app === 'public') {
                publicDevices += 1;
                uniqueSubscribers.add(s.profile_id);
            } else if (s.app === 'merchant') {
                merchantDevices += 1;
                uniqueSubscribers.add(s.profile_id);
            }
        }

        const defaultCities = ['Tripoli', 'Benghazi', 'Misrata', 'Zawiya', 'Sabha', 'Zliten', 'Khoms'];
        const citySet = new Set(defaultCities);
        for (const row of citiesRes.data || []) {
            if (row.city && String(row.city).trim()) {
                citySet.add(String(row.city).trim());
            }
        }

        const categorySet = new Set();
        const regionSet = new Set();
        for (const b of bizRes.data || []) {
            if (b.category && String(b.category).trim()) categorySet.add(String(b.category).trim());
            if (b.region && String(b.region).trim()) regionSet.add(String(b.region).trim());
        }

        return NextResponse.json({
            stats: {
                totalSubscribedUsers: uniqueSubscribers.size,
                publicDevices,
                merchantDevices,
                broadcastsSent: (historyRes.data || []).length,
            },
            options: {
                cities: Array.from(citySet).sort(),
                merchantCategories: Array.from(categorySet).sort(),
                merchantRegions: Array.from(regionSet).sort(),
            },
            history: historyRes.error ? [] : (historyRes.data || []),
        });
    } catch (err) {
        console.error('[admin/notifications GET] error:', err);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}
