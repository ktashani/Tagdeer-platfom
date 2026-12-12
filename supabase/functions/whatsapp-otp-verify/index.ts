import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

import { getCorsHeaders } from "../_shared/cors.ts";
import { getRequestUser, linkVerifiedPhone } from "../_shared/linkVerifiedPhone.ts";

function normalizeInternationalPhone(raw: unknown): string | null {
    if (typeof raw !== "string") return null;
    const cleaned = raw
        .replace(/[\u200E\u200F\u202A-\u202E\s\-().]/g, "")
        .replace(/^00/, "+");
    const digitsOnly = cleaned.replace(/^\+/, "");
    if (!/^\d{8,15}$/.test(digitsOnly)) return null;
    return `+${digitsOnly}`;
}

function generateVipCode(): string {
    const randomBytes = new Uint8Array(4);
    crypto.getRandomValues(randomBytes);
    const randomAlphanumeric = Array.from(randomBytes)
        .map((b) => b.toString(36))
        .join("")
        .substring(0, 5)
        .toUpperCase();
    return `VIP-${randomAlphanumeric}`;
}

serve(async (req) => {
    const corsHeaders = getCorsHeaders(req);

    if (req.method === "OPTIONS") {
        return new Response("ok", { headers: corsHeaders });
    }

    try {
        const body = await req.json().catch(() => ({}));
        const normalizedPhone = normalizeInternationalPhone(body?.phone);
        const code = typeof body?.code === "string" ? body.code.replace(/\D/g, "") : "";
        const tosAccepted = body?.tos_accepted === true;
        // "link": a signed-in user (email / Google / Facebook) verifies a phone for
        // their OWN account. Default: WhatsApp login / sign-up.
        const linkMode = body?.mode === "link";

        if (!normalizedPhone || code.length !== 6) {
            return new Response(
                JSON.stringify({ error: "Phone and 6-digit code are required" }),
                { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
            );
        }

        const supabaseAdmin = createClient(
            Deno.env.get("SUPABASE_URL")!,
            Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
        );

        // Link mode needs a signed-in caller; check before the code is used up.
        let linkUserId: string | null = null;
        if (linkMode) {
            const linkUser = await getRequestUser(supabaseAdmin, req.headers.get("authorization"));
            if (!linkUser) {
                return new Response(
                    JSON.stringify({ error: "Sign in to verify a phone for your account" }),
                    { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
                );
            }
            linkUserId = linkUser.id;
        }

        // Rate limit — max 5 verify attempts per phone per 15 minutes
        const { data: verifyAllowed, error: rlError } = await supabaseAdmin.rpc(
            "check_otp_rate_limit",
            { p_phone: normalizedPhone, p_action: "verify", p_max_attempts: 5, p_window_minutes: 15 }
        );

        if (rlError || !verifyAllowed) {
            return new Response(
                JSON.stringify({ error: "Too many verification attempts. Please try again later." }),
                { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } }
            );
        }

        // Step 1: Check OTP in database
        const { data: otpRecord, error: selectErr } = await supabaseAdmin
            .from("otp_verifications")
            .select("*")
            .eq("phone", normalizedPhone)
            .eq("code", code)
            .eq("verified", false)
            .gt("expires_at", new Date().toISOString())
            .single();

        if (selectErr || !otpRecord) {
            return new Response(
                JSON.stringify({ error: "Invalid or expired code" }),
                { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
            );
        }

        // Step 2: Mark OTP as verified
        await supabaseAdmin
            .from("otp_verifications")
            .update({ verified: true })
            .eq("id", otpRecord.id);

        if (linkMode && linkUserId) {
            const linked = await linkVerifiedPhone(supabaseAdmin, linkUserId, normalizedPhone);
            return new Response(
                JSON.stringify(linked.body),
                { status: linked.status, headers: { ...corsHeaders, "Content-Type": "application/json" } }
            );
        }

        const phoneDigits = normalizedPhone.replace(/\D/g, "");
        const shadowEmail = `wa_${phoneDigits}@phone.tagdeer.app`;

        // Resolve active ToS version if user consented during signup/login
        let activeTosVersion: string | null = null;
        let tosAcceptedAt: string | null = null;
        if (tosAccepted) {
            const { data: tosCfg } = await supabaseAdmin
                .from("platform_config")
                .select("value")
                .eq("key", "tos_version")
                .maybeSingle();
            const rawVer = tosCfg?.value ? String(tosCfg.value).replace(/^"|"$/g, "").trim() : "1.0";
            activeTosVersion = rawVer || "1.0";
            tosAcceptedAt = new Date().toISOString();
        }

        // Step 3: Check/create user in auth.users and public.profiles
        let isNewUser = false;
        let authEmail = shadowEmail;

        let { data: profile, error: profileErr } = await supabaseAdmin
            .from("profiles")
            .select("*")
            .eq("phone", normalizedPhone)
            .single();

        if (profileErr && profileErr.code === "PGRST116") {
            isNewUser = true;
            let authUserId: string | null = null;

            const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
                phone: normalizedPhone,
                email: shadowEmail,
                phone_confirm: true,
                email_confirm: true,
                user_metadata: { signup_method: "whatsapp_otp" },
            });

            if (authError) {
                // Recover cleanly if auth user already existed from a prior partial attempt
                const { data: existingLink } = await supabaseAdmin.auth.admin.generateLink({
                    type: "magiclink",
                    email: shadowEmail,
                });
                if (existingLink?.user?.id) {
                    authUserId = existingLink.user.id;
                } else {
                    console.error("Error creating auth user:", authError);
                    return new Response(
                        JSON.stringify({ error: "Failed to create user account" }),
                        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
                    );
                }
            } else {
                authUserId = authData.user.id;
            }

            // Upsert profile (on_auth_user_created trigger already inserts a skeleton row)
            const { data: newProfile, error: upsertErr } = await supabaseAdmin
                .from("profiles")
                .upsert(
                    [
                        {
                            id: authUserId,
                            phone: normalizedPhone,
                            email: null,
                            phone_verified: true,
                            user_id: generateVipCode(),
                            gader_points: 20,
                            vip_tier: "Bronze",
                            role: "user",
                            status: "Active",
                            ...(tosAcceptedAt ? { tos_accepted_at: tosAcceptedAt, tos_version: activeTosVersion } : {}),
                        },
                    ],
                    { onConflict: "id" }
                )
                .select()
                .single();

            if (upsertErr) {
                console.error("Error upserting profile:", upsertErr);
                return new Response(
                    JSON.stringify({ error: "Failed to create user profile" }),
                    { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
                );
            }
            profile = newProfile;
        } else if (profileErr) {
            console.error("Error fetching profile:", profileErr);
            return new Response(
                JSON.stringify({ error: "Database error" }),
                { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
            );
        } else if (profile) {
            // Existing profile: ensure phone_verified = true and persist ToS consent if not yet recorded
            const profilePatch: Record<string, unknown> = {};
            if (!profile.phone_verified) {
                profilePatch.phone_verified = true;
            }
            if (tosAcceptedAt && (!profile.tos_accepted_at || profile.tos_version !== activeTosVersion)) {
                profilePatch.tos_accepted_at = tosAcceptedAt;
                profilePatch.tos_version = activeTosVersion;
            }
            if (Object.keys(profilePatch).length > 0) {
                const { data: updatedProfile } = await supabaseAdmin
                    .from("profiles")
                    .update(profilePatch)
                    .eq("id", profile.id)
                    .select()
                    .single();
                if (updatedProfile) profile = updatedProfile;
            }

            // Ensure auth user has an email so generateLink can mint a real JWT session
            const { data: authUserRes } = await supabaseAdmin.auth.admin.getUserById(profile.id);
            if (authUserRes?.user?.email) {
                authEmail = authUserRes.user.email;
            } else {
                await supabaseAdmin.auth.admin.updateUserById(profile.id, {
                    email: shadowEmail,
                    email_confirm: true,
                });
                authEmail = shadowEmail;
            }
        }

        // Step 4: Mint a real Supabase Auth magiclink token_hash so the client creates a real JWT session
        let sessionTokenHash: string | null = null;
        try {
            const { data: linkData, error: linkErr } = await supabaseAdmin.auth.admin.generateLink({
                type: "magiclink",
                email: authEmail,
            });
            if (!linkErr && linkData?.properties?.hashed_token) {
                sessionTokenHash = linkData.properties.hashed_token;
            } else if (linkErr) {
                console.error("generateLink error:", linkErr);
            }
        } catch (linkEx) {
            console.error("generateLink exception:", linkEx);
        }

        const publicEmail =
            profile.email && !String(profile.email).endsWith("@phone.tagdeer.app")
                ? profile.email
                : null;

        return new Response(
            JSON.stringify({
                success: true,
                isNewUser,
                session_token_hash: sessionTokenHash,
                profile: {
                    id: profile.id,
                    phone: profile.phone,
                    email: publicEmail,
                    phone_verified: true,
                    user_id: profile.user_id,
                    gader_points: profile.gader_points,
                    vip_tier: profile.vip_tier,
                    role: profile.role || "user",
                    full_name: profile.full_name,
                    city: profile.city,
                    gender: profile.gender,
                    birth_date: profile.birth_date,
                    weekly_log_count: profile.weekly_log_count || 0,
                    coupon_difficulty_level: profile.coupon_difficulty_level || 0,
                    tos_accepted_at: profile.tos_accepted_at || tosAcceptedAt,
                    tos_version: profile.tos_version || activeTosVersion,
                },
            }),
            { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
    } catch (err) {
        console.error("Function error:", err);
        return new Response(
            JSON.stringify({ error: (err as Error)?.message || "Internal function error" }),
            { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
    }
});
