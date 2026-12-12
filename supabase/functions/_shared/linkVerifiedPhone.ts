// Link a WhatsApp-verified phone to the SIGNED-IN user's own profile.
// Used by whatsapp-otp-verify in `mode: "link"` (email / Google / Facebook users
// who add a phone). Kept free of Deno-only imports so it can be unit tested.

type Result = { status: number; body: Record<string, unknown> };

// deno-lint-ignore no-explicit-any
type AdminClient = any;

/** Resolve the caller from the request's user JWT. Returns null for anon/invalid tokens. */
export async function getRequestUser(admin: AdminClient, authorizationHeader: string | null) {
    const token = (authorizationHeader || "").replace(/^Bearer\s+/i, "").trim();
    if (!token) return null;
    try {
        const { data, error } = await admin.auth.getUser(token);
        if (error || !data?.user?.id) return null;
        return data.user as { id: string };
    } catch {
        return null;
    }
}

export async function linkVerifiedPhone(admin: AdminClient, userId: string, phone: string): Promise<Result> {
    const { data: owners, error: lookupErr } = await admin
        .from("profiles")
        .select("id")
        .eq("phone", phone)
        .neq("id", userId)
        .limit(1);

    if (lookupErr) {
        return { status: 500, body: { error: "Database error" } };
    }
    if (Array.isArray(owners) && owners.length > 0) {
        return {
            status: 409,
            body: {
                error: "This phone number is already linked to another Tagdeer account.",
                error_ar: "رقم الهاتف هذا مرتبط بحساب تقدير آخر.",
            },
        };
    }

    // Service role: allowed past the profile guard that blocks users from
    // setting phone_verified themselves.
    const { data: profile, error: updateErr } = await admin
        .from("profiles")
        .update({ phone, phone_verified: true })
        .eq("id", userId)
        .select("id, phone, phone_verified")
        .single();

    if (updateErr) {
        if (updateErr.code === "23505") {
            return {
                status: 409,
                body: {
                    error: "This phone number is already linked to another Tagdeer account.",
                    error_ar: "رقم الهاتف هذا مرتبط بحساب تقدير آخر.",
                },
            };
        }
        return { status: 500, body: { error: "Failed to update profile" } };
    }

    return { status: 200, body: { success: true, linked: true, profile } };
}
