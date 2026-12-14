import type { ExportedVapidKeys } from "jsr:@negrel/webpush@0.5.0";

function decodeBase64Url(input: string): Uint8Array {
    const clean = input.trim();
    const padding = "=".repeat((4 - (clean.length % 4)) % 4);
    const base64 = (clean + padding).replace(/-/g, "+").replace(/_/g, "/");
    const raw = atob(base64);
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i += 1) {
        bytes[i] = raw.charCodeAt(i);
    }
    return bytes;
}

function encodeBase64Url(bytes: Uint8Array): string {
    let binary = "";
    for (let i = 0; i < bytes.length; i += 1) {
        binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/**
 * Accepts either:
 *  - Raw base64url VAPID strings (standard output of `npx web-push generate-vapid-keys`), OR
 *  - Serialized EC P-256 JWK JSON strings.
 * Returns the ExportedVapidKeys object expected by `@negrel/webpush`'s `importVapidKeys`.
 */
export function parseVapidKeysToJwk(
    publicKeyInput: string,
    privateKeyInput: string,
): ExportedVapidKeys {
    const pubStr = publicKeyInput.trim();
    const privStr = privateKeyInput.trim();
    if (!pubStr || !privStr) {
        throw new Error("VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY secrets must be set");
    }

    if (pubStr.startsWith("{") && privStr.startsWith("{")) {
        return {
            publicKey: JSON.parse(pubStr) as JsonWebKey,
            privateKey: JSON.parse(privStr) as JsonWebKey,
        };
    }

    const pubBytes = decodeBase64Url(pubStr);
    if (pubBytes.length !== 65 || pubBytes[0] !== 0x04) {
        throw new Error(`Invalid uncompressed P-256 VAPID public key (length=${pubBytes.length})`);
    }

    const x = encodeBase64Url(pubBytes.slice(1, 33));
    const y = encodeBase64Url(pubBytes.slice(33, 65));
    const d = privStr.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

    return {
        publicKey: {
            kty: "EC",
            crv: "P-256",
            x,
            y,
            ext: true,
        },
        privateKey: {
            kty: "EC",
            crv: "P-256",
            x,
            y,
            d,
            ext: true,
        },
    };
}
