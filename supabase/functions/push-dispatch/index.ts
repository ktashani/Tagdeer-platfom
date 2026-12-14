import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.7.1";
import * as webpush from "jsr:@negrel/webpush@0.5.0";
import { getCorsHeaders } from "../_shared/cors.ts";
import { resolvePushRoute, type NotificationRow, type PushApp } from "./routing.ts";
import { parseVapidKeysToJwk } from "./vapid.ts";

const MAX_CONSECUTIVE_FAILURES = 5;

function timingSafeEqual(a: string, b: string): boolean {
    const enc = new TextEncoder();
    const aBytes = enc.encode(a);
    const bBytes = enc.encode(b);
    if (aBytes.length !== bBytes.length || aBytes.length === 0) {
        return false;
    }
    let diff = 0;
    for (let i = 0; i < aBytes.length; i += 1) {
        diff |= aBytes[i] ^ bBytes[i];
    }
    return diff === 0;
}

interface PushSubscriptionRow {
    id: string;
    app: PushApp;
    endpoint: string;
    p256dh: string;
    auth: string;
    failure_count: number;
}

let cachedAppServer: webpush.ApplicationServer | null = null;
let cachedVapidFingerprint = "";

async function getApplicationServer(): Promise<webpush.ApplicationServer> {
    const publicKey = Deno.env.get("VAPID_PUBLIC_KEY") ?? "";
    const privateKey = Deno.env.get("VAPID_PRIVATE_KEY") ?? "";
    const subject = Deno.env.get("VAPID_SUBJECT") ?? "mailto:support@tagdeer.app";
    const fingerprint = `${publicKey}:${subject}`;

    if (cachedAppServer && cachedVapidFingerprint === fingerprint) {
        return cachedAppServer;
    }

    const exportedKeys = parseVapidKeysToJwk(publicKey, privateKey);
    const vapidKeys = await webpush.importVapidKeys(exportedKeys);
    cachedAppServer = await webpush.ApplicationServer.new({
        contactInformation: subject,
        vapidKeys,
    });
    cachedVapidFingerprint = fingerprint;
    return cachedAppServer;
}

serve(async (req: Request) => {
    const corsHeaders = getCorsHeaders(req);
    const jsonHeaders = { ...corsHeaders, "Content-Type": "application/json" };

    if (req.method === "OPTIONS") {
        return new Response("ok", { headers: corsHeaders });
    }

    if (req.method !== "POST") {
        return new Response(JSON.stringify({ error: "Method not allowed" }), {
            status: 405,
            headers: jsonHeaders,
        });
    }

    try {
        const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
        const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
        const dispatchSecret = Deno.env.get("PUSH_DISPATCH_SECRET") ?? "";

        const authHeader = req.headers.get("authorization") ?? "";
        const token = authHeader.replace(/^Bearer\s+/i, "").trim();

        if (!dispatchSecret || !timingSafeEqual(token, dispatchSecret)) {
            return new Response(JSON.stringify({ error: "Unauthorized" }), {
                status: 401,
                headers: jsonHeaders,
            });
        }

        const body = await req.json().catch(() => null);
        const notificationId = typeof body?.notification_id === "string" ? body.notification_id.trim() : "";

        if (!notificationId) {
            return new Response(JSON.stringify({ error: "notification_id is required" }), {
                status: 400,
                headers: jsonHeaders,
            });
        }

        const supabase = createClient(supabaseUrl, serviceRoleKey);

        // 1. Load notification row
        const { data: notification, error: notifErr } = await supabase
            .from("notifications")
            .select("id, profile_id, type, title, message, metadata, pushed_at")
            .eq("id", notificationId)
            .maybeSingle<NotificationRow>();

        if (notifErr) {
            throw notifErr;
        }
        if (!notification) {
            return new Response(JSON.stringify({ error: "Notification not found" }), {
                status: 404,
                headers: jsonHeaders,
            });
        }
        if (notification.pushed_at) {
            return new Response(
                JSON.stringify({ ok: true, skipped: "already_pushed", notification_id: notification.id }),
                { status: 200, headers: jsonHeaders },
            );
        }

        // 2. Atomically claim this notification so concurrent retries cannot double-send
        const claimedAt = new Date().toISOString();
        const { data: claimed, error: claimErr } = await supabase
            .from("notifications")
            .update({ pushed_at: claimedAt })
            .eq("id", notification.id)
            .is("pushed_at", null)
            .select("id");

        if (claimErr) {
            throw claimErr;
        }
        if (!claimed || claimed.length === 0) {
            return new Response(
                JSON.stringify({ ok: true, skipped: "already_claimed", notification_id: notification.id }),
                { status: 200, headers: jsonHeaders },
            );
        }

        // 3. Respect user's push preferences (absent row = enabled, nothing muted)
        const { data: prefs, error: prefsErr } = await supabase
            .from("push_preferences")
            .select("enabled, muted_types")
            .eq("profile_id", notification.profile_id)
            .maybeSingle<{ enabled: boolean; muted_types: string[] | null }>();

        if (prefsErr) {
            throw prefsErr;
        }

        if (prefs && prefs.enabled === false) {
            return new Response(
                JSON.stringify({ ok: true, skipped: "disabled_by_user", notification_id: notification.id }),
                { status: 200, headers: jsonHeaders },
            );
        }

        const mutedTypes = Array.isArray(prefs?.muted_types) ? prefs.muted_types : [];
        if (mutedTypes.includes(notification.type)) {
            return new Response(
                JSON.stringify({ ok: true, skipped: "type_muted", notification_id: notification.id }),
                { status: 200, headers: jsonHeaders },
            );
        }

        // 4. Resolve target app(s), URL, TTL, and replacement tag
        const route = resolvePushRoute(notification);

        const { data: subscriptions, error: subErr } = await supabase
            .from("push_subscriptions")
            .select("id, app, endpoint, p256dh, auth, failure_count")
            .eq("profile_id", notification.profile_id)
            .in("app", route.apps);

        if (subErr) {
            throw subErr;
        }

        const devices = (subscriptions || []) as PushSubscriptionRow[];
        if (devices.length === 0) {
            return new Response(
                JSON.stringify({ ok: true, sent: 0, skipped: "no_subscriptions", notification_id: notification.id }),
                { status: 200, headers: jsonHeaders },
            );
        }

        // 5. Send encrypted Web Push message to each subscribed device
        const appServer = await getApplicationServer();
        let sent = 0;
        let deleted = 0;
        let failed = 0;

        await Promise.allSettled(
            devices.map(async (device) => {
                const targetUrl =
                    route.urls[device.app] || (device.app === "merchant" ? "/dashboard" : "/notifications");

                const payload = JSON.stringify({
                    title: notification.title,
                    body: notification.message || "",
                    url: targetUrl,
                    tag: route.tag,
                    type: notification.type,
                    app: device.app,
                });

                const subscriber = appServer.subscribe({
                    endpoint: device.endpoint,
                    keys: {
                        p256dh: device.p256dh,
                        auth: device.auth,
                    },
                });

                try {
                    await subscriber.pushTextMessage(payload, {
                        ttl: route.ttl,
                        urgency: webpush.Urgency.Normal,
                    });

                    sent += 1;
                    await supabase
                        .from("push_subscriptions")
                        .update({ last_sent_at: new Date().toISOString(), failure_count: 0 })
                        .eq("id", device.id);
                } catch (err) {
                    const isGone =
                        err instanceof webpush.PushMessageError &&
                        (err.isGone() || err.response.status === 404);

                    if (isGone) {
                        deleted += 1;
                        await supabase.from("push_subscriptions").delete().eq("id", device.id);
                        return;
                    }

                    failed += 1;
                    const nextFailures = (device.failure_count || 0) + 1;
                    console.error(
                        `[push-dispatch] send failed for subscription ${device.id} (failure #${nextFailures}):`,
                        err instanceof Error ? err.toString() : String(err),
                    );

                    if (nextFailures >= MAX_CONSECUTIVE_FAILURES) {
                        deleted += 1;
                        await supabase.from("push_subscriptions").delete().eq("id", device.id);
                    } else {
                        await supabase
                            .from("push_subscriptions")
                            .update({ failure_count: nextFailures })
                            .eq("id", device.id);
                    }
                }
            }),
        );

        return new Response(
            JSON.stringify({
                ok: true,
                notification_id: notification.id,
                sent,
                deleted,
                failed,
            }),
            { status: 200, headers: jsonHeaders },
        );
    } catch (error) {
        console.error("[push-dispatch] unhandled error:", error);
        return new Response(
            JSON.stringify({ error: error instanceof Error ? error.message : "Internal error" }),
            { status: 500, headers: jsonHeaders },
        );
    }
});
