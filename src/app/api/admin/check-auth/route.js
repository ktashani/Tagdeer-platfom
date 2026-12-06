import { NextResponse } from 'next/server'
import { verifyAdmin } from '@/lib/adminAuth'

/**
 * GET /api/admin/check-auth
 * Cryptographically verifies the HMAC-signed admin_auth cookie and
 * cross-references the user's active admin role in the profiles table.
 */
export async function GET() {
    const admin = await verifyAdmin()
    if (!admin) {
        return NextResponse.json(
            { authenticated: false },
            { headers: { 'Cache-Control': 'no-store' } }
        )
    }

    return NextResponse.json(
        { authenticated: true, user: { id: admin.id, role: admin.role } },
        { headers: { 'Cache-Control': 'no-store' } }
    )
}
