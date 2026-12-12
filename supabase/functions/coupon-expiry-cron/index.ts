import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.7.1";

serve(async (req) => {
    if (req.method !== "POST") {
        return new Response(JSON.stringify({ error: "Method not allowed" }), {
            status: 405,
            headers: { "Content-Type": "application/json" },
        });
    }

    try {
        const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
        const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
        const cronSecret = Deno.env.get("CRON_SECRET") ?? "";

        // Require either a valid CRON_SECRET or the SUPABASE_SERVICE_ROLE_KEY Bearer token
        const authHeader = req.headers.get("authorization") ?? "";
        const token = authHeader.replace(/^Bearer\s+/i, "").trim();
        const isAuthorized =
            (serviceRoleKey && token === serviceRoleKey) ||
            (cronSecret && token === cronSecret);

        if (!isAuthorized) {
            return new Response(JSON.stringify({ error: "Unauthorized" }), {
                status: 401,
                headers: { "Content-Type": "application/json" },
            });
        }

        const supabase = createClient(supabaseUrl, serviceRoleKey);

        // Single batch RPC replaces N+1 loop
        const { data, error } = await supabase.rpc("expire_coupons_batch");

        if (error) {
            throw error;
        }

        console.log("Coupon expiry batch result:", data);

        // Wallet reminders 3 days and 1 day before a coupon expires (each sent once).
        const { data: reminders, error: reminderError } = await supabase.rpc("notify_expiring_coupons");
        if (reminderError) {
            console.error("Coupon reminder error:", reminderError);
        }

        return new Response(
            JSON.stringify({
                message: "Successfully processed expired coupons.",
                ...data,
                reminders: reminders ?? null,
            }),
            {
                status: 200,
                headers: { "Content-Type": "application/json" },
            }
        );
    } catch (error) {
        console.error("Cron Job Error:", error);
        return new Response(JSON.stringify({ error: error.message }), {
            status: 500,
            headers: { "Content-Type": "application/json" },
        });
    }
});
