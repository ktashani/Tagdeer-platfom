import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

import { getCorsHeaders } from "../_shared/cors.ts";

function normalizeInternationalPhone(raw: unknown): string | null {
    if (typeof raw !== "string") return null;
    // Strip spaces, dashes, parentheses, and RTL marks; convert leading 00 to +
    const cleaned = raw
        .replace(/[\u200E\u200F\u202A-\u202E\s\-().]/g, "")
        .replace(/^00/, "+");
    const digitsOnly = cleaned.replace(/^\+/, "");
    if (!/^\d{8,15}$/.test(digitsOnly)) return null;
    return `+${digitsOnly}`;
}

serve(async (req) => {
    const corsHeaders = getCorsHeaders(req);

    if (req.method === "OPTIONS") {
        return new Response("ok", { headers: corsHeaders });
    }

    try {
        const body = await req.json().catch(() => ({}));
        const normalizedPhone = normalizeInternationalPhone(body?.phone);

        if (!normalizedPhone) {
            return new Response(
                JSON.stringify({ error: "Invalid phone number. Include country code (e.g. +218... or +90...)." }),
                { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
            );
        }

        const supabaseUrl = Deno.env.get("SUPABASE_URL");
        const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

        if (!supabaseUrl || !supabaseKey) {
            throw new Error("Missing Supabase configuration");
        }

        const supabaseAdmin = createClient(supabaseUrl, supabaseKey);

        // Rate limit — max 3 OTP sends per phone per 60 minutes
        const { data: sendAllowed, error: rlError } = await supabaseAdmin.rpc(
            "check_otp_rate_limit",
            { p_phone: normalizedPhone, p_action: "send", p_max_attempts: 3, p_window_minutes: 60 }
        );

        if (rlError || !sendAllowed) {
            return new Response(
                JSON.stringify({ error: "Too many OTP requests. Please try again later." }),
                { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } }
            );
        }

        // Generate cryptographically secure 6-digit OTP
        const randomBuffer = new Uint32Array(1);
        crypto.getRandomValues(randomBuffer);
        const code = String(100000 + (randomBuffer[0] % 900000));
        const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();

        const { error: dbError } = await supabaseAdmin
            .from("otp_verifications")
            .upsert(
                { phone: normalizedPhone, code, expires_at: expiresAt, verified: false },
                { onConflict: "phone" }
            );

        if (dbError) {
            console.error("DB upsert error:", dbError);
            throw new Error(`Failed to store OTP: ${dbError.message}`);
        }

        const metaAccessToken = Deno.env.get("META_ACCESS_TOKEN");
        const phoneNumberId = Deno.env.get("META_PHONE_NUMBER_ID");
        const templateName = Deno.env.get("META_TEMPLATE_NAME") || "tagdeer_otp";
        const templateLang = Deno.env.get("META_TEMPLATE_LANG") || "ar";

        if (!metaAccessToken || !phoneNumberId) {
            throw new Error("Missing Meta configuration (Token or Phone ID)");
        }

        const recipientPhone = normalizedPhone.replace("+", "");
        console.log(`Sending WhatsApp OTP to ${recipientPhone} using template ${templateName} (${templateLang})`);

        const metaResponse = await fetch(
            `https://graph.facebook.com/v21.0/${phoneNumberId}/messages`,
            {
                method: "POST",
                headers: {
                    "Authorization": `Bearer ${metaAccessToken}`,
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    messaging_product: "whatsapp",
                    to: recipientPhone,
                    type: "template",
                    template: {
                        name: templateName,
                        language: { code: templateLang },
                        components: [
                            {
                                type: "body",
                                parameters: [{ type: "text", text: code }],
                            },
                            {
                                type: "button",
                                sub_type: "url",
                                index: "0",
                                parameters: [{ type: "text", text: code }],
                            },
                        ],
                    },
                }),
            }
        );

        const metaResult = await metaResponse.json();

        if (!metaResponse.ok) {
            console.error("Meta API error details:", JSON.stringify(metaResult));
            const metaCode = metaResult?.error?.code;
            const metaMsg = metaResult?.error?.message || "WhatsApp provider rejected the request";
            return new Response(
                JSON.stringify({
                    error: "Meta API rejected the request",
                    meta_code: metaCode,
                    meta_message: metaMsg,
                }),
                { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
            );
        }

        return new Response(
            JSON.stringify({ success: true, phone: normalizedPhone, message: "OTP sent via WhatsApp" }),
            { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
    } catch (err) {
        console.error("Function exception:", err);
        return new Response(
            JSON.stringify({ error: (err as Error)?.message || "Internal function error" }),
            { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
    }
});
