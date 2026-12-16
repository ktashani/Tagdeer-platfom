import { NextResponse } from 'next/server';
import { verifyAdmin } from '@/lib/adminAuth';
import { validateCsrfHeader } from '@/lib/csrf';
import { offerLink, offerMessage } from '@/lib/planOffers';
import { serviceClient, UUID_RE } from '../claim-invites/_shared';

/**
 * Free-plan offers ("Pro for N months"), PL-3.
 *
 * GET   /api/admin/plan-offers   every offer with its funnel (opened, joined, started, paid)
 * POST  /api/admin/plan-offers   { name, months, maxUses, days?, tier? }
 * PATCH /api/admin/plan-offers   { offerId, status: 'active' | 'paused' | 'cancelled' }
 *
 * The admin portal uses cookie auth, so auth.uid() is empty in Postgres. We
 * verify the admin here and pass their id to functions only the service role
 * may call. Only admins and super admins may give plans away; the database
 * checks that too.
 */

const OFFER_ERRORS = ['NOT_ADMIN', 'BAD_NAME', 'BAD_MONTHS', 'BAD_USES', 'BAD_DAYS', 'BAD_TIER', 'BAD_STATUS', 'NOT_FOUND', 'CANCELLED'];

function offerError(error) {
    const code = OFFER_ERRORS.find((c) => error?.message?.startsWith(c));
    return code ? { code, message: error.message.replace(/^[A-Z_]+:\s*/, '') } : null;
}

function withLinks(offer, host) {
    const link = offerLink(host, offer.token);
    return {
        ...offer,
        link,
        messageAr: offerMessage({ tier: offer.tier, months: offer.months, link }, 'ar'),
        messageEn: offerMessage({ tier: offer.tier, months: offer.months, link }, 'en'),
    };
}

export async function GET(req) {
    try {
        const admin = await verifyAdmin();
        if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        const db = serviceClient();
        if (!db) return NextResponse.json({ error: 'Server configuration error' }, { status: 500 });

        const { data, error } = await db.rpc('admin_plan_offers', { p_admin_id: admin.id });
        if (error) {
            const known = offerError(error);
            if (known) return NextResponse.json({ error: known.message, code: known.code }, { status: 403 });
            console.error('[Admin] admin_plan_offers failed:', error);
            return NextResponse.json({ error: 'Could not load the offers' }, { status: 500 });
        }
        const host = req.headers.get('host');
        return NextResponse.json({ offers: (data || []).map((o) => withLinks(o, host)) });
    } catch (err) {
        console.error('Admin plan offers exception:', err);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}

export async function POST(req) {
    try {
        const admin = await verifyAdmin();
        if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        if (!validateCsrfHeader(req)) return NextResponse.json({ error: 'Invalid request origin' }, { status: 403 });

        const body = await req.json().catch(() => ({}));
        const name = typeof body?.name === 'string' ? body.name.trim() : '';
        const months = Number.parseInt(body?.months, 10);
        const maxUses = Number.parseInt(body?.maxUses, 10);
        const days = Number.isInteger(body?.days) ? body.days : 60;
        const tier = body?.tier === 'Enterprise' ? 'Enterprise' : 'Pro';
        if (!name || !Number.isInteger(months) || !Number.isInteger(maxUses)) {
            return NextResponse.json({ error: 'Missing or invalid fields' }, { status: 400 });
        }

        const db = serviceClient();
        if (!db) return NextResponse.json({ error: 'Server configuration error' }, { status: 500 });

        const { data, error } = await db.rpc('admin_create_plan_offer', {
            p_admin_id: admin.id,
            p_name: name,
            p_months: months,
            p_max_uses: maxUses,
            p_days: days,
            p_tier: tier,
        });
        if (error) {
            const known = offerError(error);
            if (known) return NextResponse.json({ error: known.message, code: known.code }, { status: 409 });
            console.error('[Admin] admin_create_plan_offer failed:', error);
            return NextResponse.json({ error: 'Could not make the offer' }, { status: 500 });
        }

        return NextResponse.json({
            offer: withLinks({ id: data.offer_id, token: data.token, name, tier, months, max_uses: maxUses, ends_at: data.ends_at }, req.headers.get('host')),
        });
    } catch (err) {
        console.error('Admin create plan offer exception:', err);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}

export async function PATCH(req) {
    try {
        const admin = await verifyAdmin();
        if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        if (!validateCsrfHeader(req)) return NextResponse.json({ error: 'Invalid request origin' }, { status: 403 });

        const body = await req.json().catch(() => ({}));
        const offerId = body?.offerId;
        const status = body?.status;
        if (!offerId || !UUID_RE.test(offerId) || !['active', 'paused', 'cancelled'].includes(status)) {
            return NextResponse.json({ error: 'Missing or invalid fields' }, { status: 400 });
        }

        const db = serviceClient();
        if (!db) return NextResponse.json({ error: 'Server configuration error' }, { status: 500 });

        const { data, error } = await db.rpc('admin_set_plan_offer_status', {
            p_offer_id: offerId,
            p_status: status,
            p_admin_id: admin.id,
        });
        if (error) {
            const known = offerError(error);
            if (known) return NextResponse.json({ error: known.message, code: known.code }, { status: 409 });
            console.error('[Admin] admin_set_plan_offer_status failed:', error);
            return NextResponse.json({ error: 'Could not change the offer' }, { status: 500 });
        }
        return NextResponse.json({ result: data });
    } catch (err) {
        console.error('Admin change plan offer exception:', err);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}
