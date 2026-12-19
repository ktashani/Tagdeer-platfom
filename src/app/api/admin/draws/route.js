import { NextResponse } from 'next/server';
import { verifyAdmin } from '@/lib/adminAuth';
import { validateCsrfHeader } from '@/lib/csrf';
import { serviceClient, UUID_RE } from '../claim-invites/_shared';

/**
 * Verified Draws admin API (Owner Decision D-25).
 *
 * GET   /api/admin/draws   list all platform + business draws with live counts & winners
 * POST  /api/admin/draws   create a Tagdeer Platform Draw (free_opt_in or community_votes)
 * PATCH /api/admin/draws   { action: 'cancel' | 'execute' | 'claim' | 'redraw', ... }
 */

const KNOWN_ERRORS = [
    'NOT_ADMIN',
    'BAD_ENTRY_MODE',
    'BAD_CHANCE_MODE',
    'BAD_MIN_TIER',
    'BAD_WINNERS',
    'BAD_END_DATE',
    'BAD_IMAGE_URL',
    'DRAW_NOT_FOUND',
    'BAD_STATE',
    'WINNER_NOT_FOUND',
    'NOT_EXPIRED',
    'UNAUTHORIZED',
];

function parseKnownError(error) {
    const code = KNOWN_ERRORS.find((c) => error?.message?.startsWith(c));
    return code ? { code, message: error.message.replace(/^[A-Z_]+:\s*/, '') } : null;
}

export async function GET() {
    try {
        const admin = await verifyAdmin();
        if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

        const db = serviceClient();
        if (!db) return NextResponse.json({ error: 'Server configuration error' }, { status: 500 });

        const { data, error } = await db.rpc('admin_list_draws', { p_admin_id: admin.id });
        if (error) {
            const known = parseKnownError(error);
            if (known) return NextResponse.json({ error: known.message, code: known.code }, { status: 403 });
            console.error('[Admin] admin_list_draws failed:', error);
            return NextResponse.json({ error: 'Could not load draws' }, { status: 500 });
        }

        return NextResponse.json({ draws: Array.isArray(data) ? data : [] });
    } catch (err) {
        console.error('[Admin] GET /api/admin/draws exception:', err);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}

export async function POST(req) {
    try {
        const admin = await verifyAdmin();
        if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        if (!validateCsrfHeader(req)) return NextResponse.json({ error: 'Invalid request origin' }, { status: 403 });

        const body = await req.json().catch(() => ({}));
        const titleAr = typeof body?.titleAr === 'string' ? body.titleAr.trim() : '';
        const titleEn = typeof body?.titleEn === 'string' ? body.titleEn.trim() : null;
        const prizeTitleAr = typeof body?.prizeTitleAr === 'string' ? body.prizeTitleAr.trim() : '';
        const prizeTitleEn = typeof body?.prizeTitleEn === 'string' ? body.prizeTitleEn.trim() : null;
        const prizeDescription = typeof body?.prizeDescription === 'string' ? body.prizeDescription.trim() : null;
        const imageUrl = typeof body?.imageUrl === 'string' ? body.imageUrl.trim() : null;
        const entryMode = body?.entryMode === 'community_votes' ? 'community_votes' : 'free_opt_in';
        const chanceMode = body?.chanceMode === 'equal' ? 'equal' : 'tier_weighted';
        const minTier = ['ALL', 'SILVER_ONLY', 'GOLD_ONLY', 'VIP_ONLY'].includes(body?.minTier) ? body.minTier : 'ALL';
        const winnerCount = Number.parseInt(body?.winnerCount, 10) || 3;
        const maxEntriesPerPerson = Number.parseInt(body?.maxEntriesPerPerson, 10) || (entryMode === 'community_votes' ? 15 : 1);
        const claimDeadlineDays = Number.parseInt(body?.claimDeadlineDays, 10) || 14;
        const endsAt = typeof body?.endsAt === 'string' ? body.endsAt : '';
        const tierWeights = body?.tierWeights && typeof body.tierWeights === 'object' ? body.tierWeights : null;

        if (!titleAr || titleAr.length < 2 || !prizeTitleAr || prizeTitleAr.length < 2 || !endsAt) {
            return NextResponse.json({ error: 'Arabic title, Arabic prize, and end date are required.' }, { status: 400 });
        }

        const parsedEnd = new Date(endsAt);
        if (Number.isNaN(parsedEnd.getTime())) {
            return NextResponse.json({ error: 'Invalid end date.' }, { status: 400 });
        }

        const db = serviceClient();
        if (!db) return NextResponse.json({ error: 'Server configuration error' }, { status: 500 });

        const { data, error } = await db.rpc('admin_create_platform_draw', {
            p_admin_id: admin.id,
            p_title_ar: titleAr,
            p_prize_title_ar: prizeTitleAr,
            p_ends_at: parsedEnd.toISOString(),
            p_entry_mode: entryMode,
            p_chance_mode: chanceMode,
            p_tier_weights: tierWeights,
            p_min_tier: minTier,
            p_winner_count: winnerCount,
            p_max_entries_per_person: maxEntriesPerPerson,
            p_claim_deadline_days: claimDeadlineDays,
            p_title_en: titleEn || null,
            p_prize_title_en: prizeTitleEn || null,
            p_prize_description: prizeDescription || null,
            p_image_url: imageUrl || null,
        });

        if (error) {
            const known = parseKnownError(error);
            if (known) return NextResponse.json({ error: known.message, code: known.code }, { status: 400 });
            console.error('[Admin] admin_create_platform_draw failed:', error);
            return NextResponse.json({ error: 'Could not create draw' }, { status: 500 });
        }

        return NextResponse.json({ result: data });
    } catch (err) {
        console.error('[Admin] POST /api/admin/draws exception:', err);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}

export async function PATCH(req) {
    try {
        const admin = await verifyAdmin();
        if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        if (!validateCsrfHeader(req)) return NextResponse.json({ error: 'Invalid request origin' }, { status: 403 });

        const body = await req.json().catch(() => ({}));
        const action = body?.action;

        const db = serviceClient();
        if (!db) return NextResponse.json({ error: 'Server configuration error' }, { status: 500 });

        if (action === 'cancel') {
            if (!UUID_RE.test(body?.drawId || '')) {
                return NextResponse.json({ error: 'Invalid drawId' }, { status: 400 });
            }
            const { data, error } = await db.rpc('admin_cancel_draw', {
                p_draw_id: body.drawId,
                p_admin_id: admin.id,
            });
            if (error) {
                const known = parseKnownError(error);
                if (known) return NextResponse.json({ error: known.message, code: known.code }, { status: 409 });
                return NextResponse.json({ error: 'Could not cancel draw' }, { status: 500 });
            }
            return NextResponse.json({ result: data });
        }

        if (action === 'execute') {
            if (!UUID_RE.test(body?.drawId || '')) {
                return NextResponse.json({ error: 'Invalid drawId' }, { status: 400 });
            }
            const { data, error } = await db.rpc('execute_draw', { p_draw_id: body.drawId });
            if (error) {
                const known = parseKnownError(error);
                if (known) return NextResponse.json({ error: known.message, code: known.code }, { status: 409 });
                return NextResponse.json({ error: 'Could not run draw' }, { status: 500 });
            }
            return NextResponse.json({ result: data });
        }

        if (action === 'claim') {
            const claimCode = typeof body?.claimCode === 'string' ? body.claimCode.trim() : '';
            if (!claimCode) return NextResponse.json({ error: 'Missing claimCode' }, { status: 400 });
            const { data, error } = await db.rpc('verify_draw_winner_claim', {
                p_claim_code: claimCode,
                p_business_id: null,
            });
            if (error) {
                const known = parseKnownError(error);
                if (known) return NextResponse.json({ error: known.message, code: known.code }, { status: 409 });
                return NextResponse.json({ error: 'Could not verify claim code' }, { status: 500 });
            }
            if (!data?.success) {
                return NextResponse.json({ error: data?.error || 'Claim verification failed', result: data }, { status: 409 });
            }
            return NextResponse.json({ result: data });
        }

        if (action === 'redraw') {
            if (!UUID_RE.test(body?.winnerId || '')) {
                return NextResponse.json({ error: 'Invalid winnerId' }, { status: 400 });
            }
            const { data, error } = await db.rpc('redraw_expired_winner', { p_winner_id: body.winnerId });
            if (error) {
                const known = parseKnownError(error);
                if (known) return NextResponse.json({ error: known.message, code: known.code }, { status: 409 });
                return NextResponse.json({ error: 'Could not redraw winner' }, { status: 500 });
            }
            if (!data?.success) {
                return NextResponse.json({ error: data?.error || 'Redraw failed', result: data }, { status: 409 });
            }
            return NextResponse.json({ result: data });
        }

        return NextResponse.json({ error: 'Unsupported action' }, { status: 400 });
    } catch (err) {
        console.error('[Admin] PATCH /api/admin/draws exception:', err);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}
