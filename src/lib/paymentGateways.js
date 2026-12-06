/**
 * Unified Payment Gateway configuration helpers for Tagdeer Libya.
 * Single source of truth for `platform_config.key = 'payment_gateways'`.
 */

export const DEFAULT_PAYMENT_GATEWAYS = [
    {
        id: 'manual_bank',
        name: 'Bank Transfer',
        name_ar: 'تحويل بنكي',
        type: 'manual',
        currency: 'LYD',
        isActive: true,
        config: {
            bank_name: 'Bank of Commerce & Development',
            account_number: '',
            instructions: 'Transfer to the above account and upload your receipt.',
            instructions_ar: 'حوّل المبلغ إلى الحساب أعلاه وارفع صورة الإيصال.',
        },
    },
    {
        id: 'crypto_usdt',
        name: 'Crypto (USDT-TRC20)',
        name_ar: 'عملة رقمية (USDT)',
        type: 'crypto',
        currency: 'USDT',
        isActive: false,
        config: {
            wallet_address: '',
            network: 'TRC-20',
            exchange_rate_lyd_per_usdt: 6.2,
        },
    },
    {
        id: 'tlync_lyd',
        name: 'Tlync (Online Payment)',
        name_ar: 'تلينك (دفع إلكتروني)',
        type: 'api',
        currency: 'LYD',
        isActive: false,
        config: {
            merchant_id: '',
            api_base_url: '',
        },
    },
];

/**
 * Sanitizes and normalizes raw `platform_config.payment_gateways` JSON
 * for safe merchant-facing rendering (strips sensitive server fields like webhook_secret).
 */
export function normalizePaymentGateways(rawValue) {
    if (!Array.isArray(rawValue) || rawValue.length === 0) {
        return DEFAULT_PAYMENT_GATEWAYS;
    }

    return rawValue
        .filter((gw) => gw && typeof gw === 'object' && gw.id)
        .map((gw) => {
            const cfg = gw.config && typeof gw.config === 'object' ? gw.config : {};
            const { webhook_secret: _stripped, ...safeConfig } = cfg;
            return {
                id: gw.id,
                name: gw.name || gw.id,
                name_ar: gw.name_ar || gw.name || gw.id,
                type: gw.type || 'manual',
                currency: gw.currency || 'LYD',
                isActive: Boolean(gw.isActive),
                config: safeConfig,
            };
        });
}

/**
 * Returns only active gateways enabled by Admin Settings.
 */
export function getActivePaymentGateways(rawValue) {
    return normalizePaymentGateways(rawValue).filter((gw) => gw.isActive);
}

/**
 * Calculates the payable amount and currency label for a given LYD price and gateway.
 */
export function calculateGatewayAmount(lydPrice, gateway) {
    const amountLyd = Number(lydPrice) || 0;
    if (gateway?.type === 'crypto' && gateway?.currency === 'USDT') {
        const rate = Number(gateway?.config?.exchange_rate_lyd_per_usdt) || 6.2;
        const usdt = rate > 0 ? Number((amountLyd / rate).toFixed(2)) : amountLyd;
        return {
            amount: usdt,
            currency: 'USDT',
            rate,
            formatted: `${usdt} USDT`,
        };
    }

    return {
        amount: amountLyd,
        currency: gateway?.currency || 'LYD',
        rate: 1,
        formatted: `${amountLyd} ${gateway?.currency || 'LYD'}`,
    };
}

/**
 * Extracts a normalized private Cloudflare R2 object key from either
 * a bare key (`payment_receipts/abc.png`) or a legacy `*.r2.dev/<key>` URL.
 * Returns null for non-R2 external URLs or invalid inputs.
 */
export function extractR2ObjectKey(value) {
    if (!value || typeof value !== 'string') return null;
    const trimmed = value.trim();
    if (!trimmed) return null;

    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
        try {
            const parsed = new URL(trimmed);
            const r2Base = (process.env.NEXT_PUBLIC_R2_PUBLIC_URL || '').replace(/\/$/, '');
            const matchesConfiguredR2 = r2Base && trimmed.startsWith(`${r2Base}/`);
            if (parsed.hostname.endsWith('.r2.dev') || matchesConfiguredR2) {
                return parsed.pathname.replace(/^\/+/, '') || null;
            }
            return null;
        } catch {
            return null;
        }
    }

    return trimmed.replace(/^\/+/, '');
}

/**
 * Resolves a transaction receipt reference (`proof_url` or `screenshot_url`)
 * to a browser-viewable URL:
 * - Private R2 object keys & legacy `*.r2.dev` URLs → `/api/storage/view?key=...`
 * - External merchant-pasted `https://...` URLs → returned unchanged
 */
export function resolveReceiptHref(value) {
    if (!value || typeof value !== 'string') return '';
    const trimmed = value.trim();
    if (!trimmed) return '';

    const r2Key = extractR2ObjectKey(trimmed);
    if (r2Key) {
        return `/api/storage/view?key=${encodeURIComponent(r2Key)}`;
    }
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
        return trimmed;
    }
    return '';
}

/**
 * Builds public URL for an uploaded Cloudflare R2 object key.
 * @deprecated Prefer storing the bare objectKey and viewing via resolveReceiptHref().
 */
export function buildR2PublicUrl(objectKey) {
    if (!objectKey) return '';
    if (objectKey.startsWith('http://') || objectKey.startsWith('https://')) {
        return objectKey;
    }
    const base = (process.env.NEXT_PUBLIC_R2_PUBLIC_URL || '').replace(/\/$/, '');
    return base ? `${base}/${objectKey.replace(/^\//, '')}` : objectKey;
}
