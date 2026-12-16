import { NextResponse } from 'next/server';
import { verifyAdmin } from '@/lib/adminAuth';
import { validateCsrfHeader } from '@/lib/csrf';
import { claimInviteLink, claimInviteMessage } from '@/lib/businessClaims';
import { serviceClient, knownError, UUID_RE } from './_shared';
import { offerClaimNote } from '@/lib/planOffers';

/**
 * Claim links an admin makes for one business (claim review step C).
 *
 * GET  /api/admin/claim-invites           the latest 200 links with their state
 * GET  /api/admin/claim-invites?q=name    businesses with no owner, to make a link for
 * POST /api/admin/claim-invites           { businessId, mode: 'in_person' | 'remote', days?, offerId? }
 *                                          offerId attaches a free-plan offer (PL-3) to the link
 *
 * The admin portal uses cookie auth, so auth.uid() is empty in Postgres. We
 * verify the admin here and pass their id to functions only the service role
 * may call. The link's token is shown once, when it is made: the database keeps
 * only its hash.
 */
export async function GET(req) {
    try {
        const admin = await verifyAdmin();
        if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

        const supabaseAdmin = serviceClient();
        if (!supabaseAdmin) return NextResponse.json({ error: 'Server configuration error' }, { status: 500 });

        // ?q=<name> finds businesses with no owner yet, to make a link for.
        const q = new URL(req.url).searchParams.get('q');
        if (q !== null) {
            const term = q.trim().replace(/[%_,()\\]/g, ' ').slice(0, 60);
            if (term.length < 2) return NextResponse.json({ businesses: [] });
            const { data, error } = await supabaseAdmin
                .from('businesses')
                .select('id, name, region, category')
                .is('claimed_by', null)
                .ilike('name', `%${term}%`)
                .order('name')
                .limit(20);
            if (error) {
                console.error('[Admin] claim invite business search failed:', error);
                return NextResponse.json({ error: 'Could not search businesses' }, { status: 500 });
            }
            return NextResponse.json({ businesses: data || [] });
        }

        const { data, error } = await supabaseAdmin
            .from('claim_invites')
            .select('id, business_id, offer_id, mode, created_by, created_at, expires_at, first_opened_at, open_count, used_at, used_by, cancelled_at, businesses(name, region, claimed_by)')
            .order('created_at', { ascending: false })
            .limit(200);
        if (error) {
            console.error('[Admin] list claim invites failed:', error);
            return NextResponse.json({ error: 'Could not load the claim links' }, { status: 500 });
        }

        const invites = (data || []).map(({ businesses: biz, ...rest }) => ({
            ...rest,
            business_name: biz?.name || null,
            region: biz?.region || null,
            business_claimed: Boolean(biz?.claimed_by),
        }));
        return NextResponse.json({ invites });
    } catch (err) {
        console.error('Admin claim invites exception:', err);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}

export async function POST(req) {
    try {
        const admin = await verifyAdmin();
        if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        if (!validateCsrfHeader(req)) return NextResponse.json({ error: 'Invalid request origin' }, { status: 403 });

        const body = await req.json().catch(() => ({}));
        const businessId = body?.businessId;
        const mode = body?.mode;
        const days = Number.isInteger(body?.days) ? body.days : 30;
        const offerId = body?.offerId || null;
        if (!businessId || !UUID_RE.test(businessId) || !['in_person', 'remote'].includes(mode)
            || (offerId && !UUID_RE.test(offerId))) {
            return NextResponse.json({ error: 'Missing or invalid fields' }, { status: 400 });
        }

        const supabaseAdmin = serviceClient();
        if (!supabaseAdmin) return NextResponse.json({ error: 'Server configuration error' }, { status: 500 });

        const { data, error } = await supabaseAdmin.rpc('admin_create_claim_invite', {
            p_business_id: businessId,
            p_mode: mode,
            p_admin_id: admin.id,
            p_days: days,
        });
        if (error) {
            const known = knownError(error);
            if (known) return NextResponse.json({ error: known.message, code: known.code }, { status: 409 });
            console.error('[Admin] admin_create_claim_invite failed:', error);
            return NextResponse.json({ error: 'Could not make the claim link' }, { status: 500 });
        }

        // Attach the free-plan offer. If that is refused, the link is cancelled
        // so the admin never hands out a link that silently lacks the offer.
        let offer = null;
        if (offerId) {
            const { error: offerErr } = await supabaseAdmin.rpc('admin_set_claim_invite_offer', {
                p_invite_id: data.invite_id,
                p_offer_id: offerId,
                p_admin_id: admin.id,
            });
            if (offerErr) {
                await supabaseAdmin.rpc('admin_cancel_claim_invite', { p_invite_id: data.invite_id, p_admin_id: admin.id });
                const message = offerErr.message?.replace(/^[A-Z_]+:\s*/, '') || 'Could not attach the free plan';
                return NextResponse.json({ error: `${message}. The link was not made.` }, { status: 409 });
            }
            const { data: row } = await supabaseAdmin.from('plan_offers').select('tier, months').eq('id', offerId).maybeSingle();
            offer = row || null;
        }

        const link = claimInviteLink(req.headers.get('host'), data.token);
        return NextResponse.json({
            invite: {
                id: data.invite_id,
                offer,
                businessId: data.business_id,
                businessName: data.business_name,
                mode: data.mode,
                expiresAt: data.expires_at,
                link,
                messageAr: claimInviteMessage({ businessName: data.business_name, link, mode: data.mode, lang: 'ar' })
                    + (offer ? `\n${offerClaimNote(offer, 'ar')}` : ''),
                messageEn: claimInviteMessage({ businessName: data.business_name, link, mode: data.mode, lang: 'en' })
                    + (offer ? `\n${offerClaimNote(offer, 'en')}` : ''),
            },
        });
    } catch (err) {
        console.error('Admin create claim invite exception:', err);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}
