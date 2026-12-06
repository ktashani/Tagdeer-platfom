import { describe, it, expect } from 'vitest';
import {
    DEFAULT_PAYMENT_GATEWAYS,
    normalizePaymentGateways,
    getActivePaymentGateways,
    calculateGatewayAmount,
    buildR2PublicUrl,
} from './paymentGateways';

describe('paymentGateways helpers', () => {
    it('falls back to DEFAULT_PAYMENT_GATEWAYS when raw value is empty', () => {
        const result = normalizePaymentGateways(null);
        expect(result.length).toBe(DEFAULT_PAYMENT_GATEWAYS.length);
        expect(result[0].id).toBe('manual_bank');
    });

    it('strips sensitive webhook_secret from merchant-facing gateway configs', () => {
        const normalized = normalizePaymentGateways([
            {
                id: 'tlync_lyd',
                name: 'Tlync',
                type: 'api',
                currency: 'LYD',
                isActive: true,
                config: {
                    merchant_id: 'M-123',
                    webhook_secret: 'super-secret-token',
                },
            },
        ]);

        expect(normalized[0].config.merchant_id).toBe('M-123');
        expect(normalized[0].config.webhook_secret).toBeUndefined();
    });

    it('filters active gateways only', () => {
        const active = getActivePaymentGateways([
            { id: 'manual_bank', name: 'Bank', type: 'manual', currency: 'LYD', isActive: true, config: {} },
            { id: 'crypto_usdt', name: 'USDT', type: 'crypto', currency: 'USDT', isActive: false, config: {} },
        ]);
        expect(active.map((g) => g.id)).toEqual(['manual_bank']);
    });

    it('calculates USDT conversion accurately for crypto gateway', () => {
        const res = calculateGatewayAmount(62, {
            id: 'crypto_usdt',
            type: 'crypto',
            currency: 'USDT',
            config: { exchange_rate_lyd_per_usdt: 6.2 },
        });
        expect(res.amount).toBe(10);
        expect(res.currency).toBe('USDT');
        expect(res.formatted).toBe('10 USDT');
    });

    it('preserves full http URLs in buildR2PublicUrl', () => {
        expect(buildR2PublicUrl('https://cdn.example.com/receipt.png')).toBe(
            'https://cdn.example.com/receipt.png'
        );
    });
});
