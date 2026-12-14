import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createServerComponentClient } from '@/lib/supabase/server';

const ALLOWED_APPS = new Set(['public', 'merchant']);

/**
 * Called by public/sw.js during `pushsubscriptionchange` so a rotated browser
 * push subscription is persisted even when no Tagdeer tab is open.
 * Requires a valid authenticated Supabase session cookie.
 */
export async function POST(request) {
    try {
        const body = await request.json();
        const endpoint = typeof body?.endpoint === 'string' ? body.endpoint.trim() : '';
        const p256dh = typeof body?.p256dh === 'string' ? body.p256dh.trim() : '';
        const auth = typeof body?.auth === 'string' ? body.auth.trim() : '';
        const oldEndpoint = typeof body?.oldEndpoint === 'string' ? body.oldEndpoint.trim() : '';
        const app = ALLOWED_APPS.has(body?.app) ? body.app : 'public';

        if (!endpoint.startsWith('https://') || !p256dh || !auth) {
            return NextResponse.json({ error: 'Invalid push subscription payload' }, { status: 400 });
        }

        const cookieStore = await cookies();
        const supabase = createServerComponentClient(cookieStore);
        const { data: { user }, error: authError } = await supabase.auth.getUser();

        if (authError || !user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const userAgent = (request.headers.get('user-agent') || '').slice(0, 500) || null;

        const { error: saveError } = await supabase.rpc('save_push_subscription', {
            p_endpoint: endpoint,
            p_p256dh: p256dh,
            p_auth: auth,
            p_app: app,
            p_user_agent: userAgent,
        });

        if (saveError) {
            return NextResponse.json({ error: saveError.message }, { status: 500 });
        }

        if (oldEndpoint && oldEndpoint !== endpoint) {
            await supabase
                .from('push_subscriptions')
                .delete()
                .eq('endpoint', oldEndpoint);
        }

        return NextResponse.json({ ok: true });
    } catch {
        return NextResponse.json({ error: 'Malformed request' }, { status: 400 });
    }
}
