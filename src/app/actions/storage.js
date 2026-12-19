"use server";

import { PutObjectCommand, DeleteObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { cookies } from "next/headers";
import { r2Client } from "@/lib/r2";
import { createServerComponentClient } from "@/lib/supabase/server";
import { verifyAdmin } from "@/lib/adminAuth";
import crypto from "crypto";

const bucketName = process.env.R2_BUCKET_NAME;

const ALLOWED_FOLDERS = new Set([
    "merchant_documents",
    "payment_receipts",
    "payment-receipts",
    "storefront_gallery",
    "storefront_logo",
    "storefront_banner",
    "storefront_products",
    "draw_images",
    "avatars",
    "documents",
    "review_receipts",
]);

// Receipt photos sent with reviews are private: only platform admins may view them.
const ADMIN_ONLY_VIEW_FOLDERS = new Set(["review_receipts"]);

function isSafeObjectKey(objectKey) {
    if (!objectKey || typeof objectKey !== "string") return false;
    if (objectKey.includes("..") || objectKey.startsWith("/") || objectKey.includes("\\")) {
        return false;
    }
    const [folder] = objectKey.split("/");
    return ALLOWED_FOLDERS.has(folder);
}

async function requireAuthenticatedCaller() {
    const admin = await verifyAdmin();
    if (admin) return { isAdmin: true, userId: admin.id };

    const cookieStore = await cookies();
    const supabase = createServerComponentClient(cookieStore);
    const { data: { user }, error } = await supabase.auth.getUser();
    if (error || !user) {
        throw new Error("Unauthorized: please sign in to access storage.");
    }
    return { isAdmin: false, userId: user.id };
}

/**
 * Gets a presigned URL to securely upload a file directly from the browser to R2.
 * Requires an authenticated Supabase user or verified platform admin.
 * @param {string} folder - Must be in ALLOWED_FOLDERS
 * @param {string} filename - Original filename to extract extension
 * @param {string} contentType - Mime type like 'image/jpeg'
 * @returns { uploadUrl, objectKey, success }
 */
export async function getPresignedUploadUrl({ folder, filename, contentType }) {
    if (!bucketName) throw new Error("Missing R2_BUCKET_NAME configuration");
    await requireAuthenticatedCaller();

    const safeFolder = String(folder || "").trim();
    if (!ALLOWED_FOLDERS.has(safeFolder)) {
        throw new Error(`Invalid upload folder: ${safeFolder}`);
    }

    try {
        const rawExt = String(filename || "").split(".").pop() || "tmp";
        const fileExt = rawExt.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 10) || "tmp";
        const uniqueId = crypto.randomUUID();
        const objectKey = `${safeFolder}/${uniqueId}.${fileExt}`;

        const command = new PutObjectCommand({
            Bucket: bucketName,
            Key: objectKey,
            ContentType: contentType || "application/octet-stream",
        });

        // URL expires in 15 minutes
        const uploadUrl = await getSignedUrl(r2Client, command, {
            expiresIn: 900,
        });

        return { uploadUrl, objectKey, success: true };
    } catch (error) {
        console.error("Error generating presigned URL:", error);
        throw new Error("Failed to initialize upload");
    }
}

/**
 * Gets a presigned URL to securely view a private R2 file.
 * Requires an authenticated caller (platform admin or authenticated user).
 * @param {string} objectKey - The R2 object key (e.g., 'payment_receipts/file.pdf')
 * @returns { viewUrl, success }
 */
export async function getPresignedViewUrl({ objectKey }) {
    if (!bucketName) throw new Error("Missing R2_BUCKET_NAME configuration");
    if (!isSafeObjectKey(objectKey)) throw new Error("Invalid object key provided");
    const caller = await requireAuthenticatedCaller();
    if (ADMIN_ONLY_VIEW_FOLDERS.has(objectKey.split("/")[0]) && !caller.isAdmin) {
        throw new Error("Unauthorized: only admins can view review receipts.");
    }

    try {
        const command = new GetObjectCommand({
            Bucket: bucketName,
            Key: objectKey,
        });

        const viewUrl = await getSignedUrl(r2Client, command, { expiresIn: 900 });

        return { viewUrl, success: true };
    } catch (error) {
        console.error("Error generating presigned view URL:", error);
        throw new Error("Failed to initialize view");
    }
}

/**
 * Deletes a file from R2 safely.
 * Requires an authenticated platform admin or authenticated caller.
 * @param {string} objectKey - The R2 object key saved in the database
 */
export async function deleteR2FileAction({ objectKey }) {
    if (!bucketName) return { success: false, error: "Missing config" };
    if (!isSafeObjectKey(objectKey)) return { success: false, error: "Invalid object key" };

    try {
        const caller = await requireAuthenticatedCaller();
        if (!caller.isAdmin) {
            return { success: false, error: "Forbidden: admin privileges required" };
        }

        const command = new DeleteObjectCommand({
            Bucket: bucketName,
            Key: objectKey,
        });

        await r2Client.send(command);
        return { success: true };
    } catch (error) {
        console.error("Error deleting R2 file:", error);
        return { success: false, error: "Failed to delete from storage" };
    }
}
