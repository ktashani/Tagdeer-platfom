import { createClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';
import { verifyAdminSessionToken } from '@/lib/adminSessionToken';

/**
 * List of profile roles that grant admin access.
 * Must be kept in sync with the check-auth route and the admin middleware.
 */
const ADMIN_ROLES = ['super_admin', 'admin', 'assistant_admin', 'support_agent'];

/**
 * Verifies the HMAC-signed admin_auth cookie and returns the admin's user ID and role.
 *
 * Security:
 * 1. Cryptographically verifies the HMAC-SHA256 signature and expiration timestamp.
 *    Raw unsigned UUIDs, forged values, expired tokens, and legacy `'true'` are rejected.
 * 2. Cross-references the verified userId against the profiles table to ensure
 *    the account still holds an active role in ADMIN_ROLES.
 *
 * Usage:
 *   import { verifyAdmin } from '@/lib/adminAuth';
 *   const admin = await verifyAdmin();
 *   if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
 *
 * @returns {Promise<{ id: string, role: string } | null>}
 */
export async function verifyAdmin() {
    try {
        const cookieStore = await cookies();
        const adminCookie = cookieStore.get('admin_auth');

        const verified = await verifyAdminSessionToken(adminCookie?.value);
        if (!verified) {
            return null;
        }

        const userId = verified.userId;

        const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
        const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

        if (!supabaseUrl || !serviceRoleKey) {
            return null;
        }

        const supabase = createClient(supabaseUrl, serviceRoleKey, {
            auth: { autoRefreshToken: false, persistSession: false }
        });

        const { data: profile, error } = await supabase
            .from('profiles')
            .select('role, status')
            .eq('id', userId)
            .single();

        if (error || !profile || !ADMIN_ROLES.includes(profile.role)) {
            return null;
        }

        if (profile.status === 'Banned' || profile.status === 'Restricted') {
            return null;
        }

        return { id: userId, role: profile.role };
    } catch {
        return null;
    }
}
