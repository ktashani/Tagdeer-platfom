// odoo-sync: keeps a merchant's Odoo coupon program and Tagdeer in step.
//
// Two callers:
//  - the database schedule (pg_cron -> odoo_sync_kick), with
//    "Authorization: Bearer <ODOO_SYNC_SECRET>" and {"mode":"schedule"};
//  - the merchant portal, with the owner's own sign-in and
//    {"business_id": "...", "action": "test" | "preview" | "sync"}.
// The Odoo API key is read from Vault through odoo_sync_target and is never
// logged or sent back to the browser. Deploy with verify_jwt = false.

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.7.1";
import { getCorsHeaders } from "../_shared/cors.ts";
import { OdooClient, countAvailable } from "./odoo.ts";
import { safeError, syncIntegration, type SyncDb, type SyncTarget } from "./sync.ts";

const SCHEDULE_BATCH = 20;
const MANUAL_GAP_MS = 60_000;

function timingSafeEqual(a: string, b: string): boolean {
    const enc = new TextEncoder();
    const aBytes = enc.encode(a);
    const bBytes = enc.encode(b);
    if (aBytes.length !== bBytes.length || aBytes.length === 0) return false;
    let diff = 0;
    for (let i = 0; i < aBytes.length; i += 1) diff |= aBytes[i] ^ bBytes[i];
    return diff === 0;
}

function rpcOrThrow<T>(res: { data: T | null; error: { message: string } | null }): T {
    if (res.error) throw new Error(res.error.message);
    return res.data as T;
}

function serviceDb(admin: SupabaseClient): SyncDb {
    return {
        async target(integrationId: string): Promise<SyncTarget> {
            const t = rpcOrThrow(await admin.rpc("odoo_sync_target", { p_integration_id: integrationId })) as Record<string, unknown>;
            if (!t?.success) throw new Error("unknown connection");
            return {
                integration_id: String(t.integration_id),
                base_url: String(t.base_url ?? ""),
                db_name: String(t.db_name ?? ""),
                login: String(t.login ?? ""),
                api_key: String(t.api_key ?? ""),
                odoo_program_id: typeof t.program_id === "number" ? t.program_id : null,
                campaign_id: (t.campaign_id as string | null) ?? null,
            };
        },
        async apply(integrationId, cards, trigger) {
            const r = rpcOrThrow(await admin.rpc("odoo_apply_cards", {
                p_integration_id: integrationId, p_cards: cards, p_trigger: trigger,
            })) as Record<string, unknown>;
            if (!r?.success) throw new Error(String(r?.error ?? "apply failed"));
            return {
                run_id: String(r.run_id),
                stocked: Number(r.stocked) || 0,
                used_in_odoo: Number(r.used_in_odoo) || 0,
                removed: Number(r.removed) || 0,
                push_refs: Array.isArray(r.push_refs) ? (r.push_refs as unknown[]).map(Number).filter(Number.isInteger) : [],
            };
        },
        async finish(runId, sent, error) {
            rpcOrThrow(await admin.rpc("odoo_finish_run", { p_run_id: runId, p_sent: sent, p_error: error }));
        },
        async recordCheck(integrationId, ok, error, trigger) {
            rpcOrThrow(await admin.rpc("odoo_record_check", {
                p_integration_id: integrationId, p_ok: ok, p_error: error,
                p_trigger: trigger === "test" ? null : trigger,
            }));
        },
    };
}

serve(async (req: Request) => {
    const corsHeaders = getCorsHeaders(req);
    const json = (body: unknown, status = 200) =>
        new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

    if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
    if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
    const syncSecret = Deno.env.get("ODOO_SYNC_SECRET") ?? "";
    const admin = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false } });
    const db = serviceDb(admin);

    const authHeader = req.headers.get("authorization") ?? "";
    const token = authHeader.replace(/^Bearer\s+/i, "").trim();
    let body: Record<string, unknown> = {};
    try {
        body = await req.json();
    } catch {
        body = {};
    }

    try {
        // 1. The schedule.
        if (syncSecret && timingSafeEqual(token, syncSecret)) {
            const due = rpcOrThrow(await admin.rpc("odoo_due_integrations", { p_limit: SCHEDULE_BATCH })) as unknown;
            const ids = (Array.isArray(due) ? due : []).map((d) => (typeof d === "string" ? d : (d as Record<string, string>)?.odoo_due_integrations)).filter(Boolean) as string[];
            let ok = 0;
            for (const id of ids) {
                try {
                    const out = await syncIntegration(db, id, "schedule", fetch);
                    if (out.ok) ok += 1;
                } catch (err) {
                    console.error("odoo-sync schedule run failed", id, err instanceof Error ? err.message : "error");
                    await db.recordCheck(id, false, safeError(err), "schedule").catch(() => undefined);
                }
            }
            return json({ success: true, checked: ids.length, ok });
        }

        // 2. A merchant in the portal, signed in as themselves.
        if (!token || !anonKey) return json({ error: "Unauthorized" }, 401);
        const businessId = typeof body.business_id === "string" ? body.business_id : "";
        const action = typeof body.action === "string" ? body.action : "";
        if (!businessId || !["test", "preview", "sync"].includes(action)) {
            return json({ success: false, error: "Unknown request" }, 400);
        }
        const asUser = createClient(supabaseUrl, anonKey, {
            auth: { persistSession: false },
            global: { headers: { Authorization: `Bearer ${token}` } },
        });
        const statusRes = await asUser.rpc("odoo_connection_status", { p_business_id: businessId });
        const status = (statusRes.data ?? {}) as Record<string, unknown>;
        if (statusRes.error || !status.success) return json({ success: false, error: "Not allowed" }, 403);
        if (!status.connected) return json({ success: false, error: "Connect Odoo first." }, 400);
        if (!status.plan_ok) return json({ success: false, error: "Connecting Odoo needs the Enterprise plan." }, 403);
        const integrationId = String(status.integration_id);

        const target = await db.target(integrationId);

        if (action === "test") {
            try {
                const out = await new OdooClient(target, fetch).listCouponPrograms();
                await db.recordCheck(integrationId, true, null, "test");
                return json({ success: true, version: out.version, programs: out.programs });
            } catch (err) {
                const error = safeError(err);
                await db.recordCheck(integrationId, false, error, "test");
                return json({ success: false, error });
            }
        }

        if (!target.odoo_program_id) return json({ success: false, error: "Pick an Odoo coupon program first." });

        if (action === "preview") {
            try {
                const cards = await new OdooClient(target, fetch).fetchProgramCards(target.odoo_program_id);
                return json({ success: true, available: countAvailable(cards), total: cards.length });
            } catch (err) {
                return json({ success: false, error: safeError(err) });
            }
        }

        // action === "sync"
        const last = typeof status.last_sync_at === "string" ? Date.parse(status.last_sync_at) : NaN;
        if (Number.isFinite(last) && Date.now() - last < MANUAL_GAP_MS) {
            return json({ success: false, error: "Synced less than a minute ago. Try again in a minute." }, 429);
        }
        const out = await syncIntegration(db, integrationId, "manual", fetch);
        return json({ success: out.ok, ...out });
    } catch (err) {
        console.error("odoo-sync failed", err instanceof Error ? err.message : "error");
        return json({ success: false, error: "Something went wrong. Try again in a few minutes." }, 500);
    }
});
