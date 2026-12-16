import { describe, it, expect } from 'vitest';
import {
    resolvePushRoute,
    buildNotificationTag,
    urlBase64ToUint8Array,
    rawVapidToJwkPair,
    DEFAULT_TTL_SECONDS,
    SHORT_TTL_SECONDS,
    NOTIFICATION_PUSH_ROUTES,
} from './pushRouting';

describe('pushRouting notification type-to-app table', () => {
    it('routes customer coupon alerts to public /wallet with 24h TTL', () => {
        for (const type of ['coupon_granted', 'coupon_expiring']) {
            const route = resolvePushRoute({ id: 'n-1', type, metadata: { coupon_id: 'c-42' } });
            expect(route.apps).toEqual(['public']);
            expect(route.urls.public).toBe('/wallet');
            expect(route.ttl).toBe(DEFAULT_TTL_SECONDS);
            expect(route.tag).toBe(`${type}:c-42`);
        }
    });

    it('routes merchant dashboard, billing, campaign, and vote_milestone alerts accurately', () => {
        for (const type of [
            'vote_milestone',
            'claim_approved',
            'claim_rejected',
            'tier_upgrade_approved',
            'tier_upgrade_rejected',
        ]) {
            const route = resolvePushRoute({ id: 'n-2', type, metadata: { business_id: 'b-9' } });
            expect(route.apps, type).toEqual(['merchant']);
            expect(route.urls.merchant, type).toBe('/dashboard');
            expect(route.ttl, type).toBe(DEFAULT_TTL_SECONDS);
        }

        for (const type of [
            'payment_received',
            'payment_overdue',
            'subscription_expiring',
            'subscription_expired',
        ]) {
            const route = resolvePushRoute({ id: 'n-3', type });
            expect(route.apps, type).toEqual(['merchant']);
            expect(route.urls.merchant, type).toBe('/billing');
            expect(route.ttl, type).toBe(DEFAULT_TTL_SECONDS);
        }

        const expiredCamp = resolvePushRoute({ id: 'n-4', type: 'campaign_expired', metadata: { campaign_id: 'cmp-1' } });
        expect(expiredCamp.apps).toEqual(['merchant']);
        expect(expiredCamp.urls.merchant).toBe('/campaigns');
        expect(expiredCamp.tag).toBe('campaign_expired:cmp-1');
    });

    it('routes coupon_redeemed to merchant /coupons with 1 hour TTL', () => {
        const route = resolvePushRoute({
            id: 'n-5',
            type: 'coupon_redeemed',
            metadata: { coupon_id: 'uc-77' },
        });
        expect(route.apps).toEqual(['merchant']);
        expect(route.urls.merchant).toBe('/coupons');
        expect(route.ttl).toBe(SHORT_TTL_SECONDS);
        expect(route.tag).toBe('coupon_redeemed:uc-77');
    });

    it('routes codes_low_stock to merchant /coupons, one alert per campaign', () => {
        const route = resolvePushRoute({
            id: 'n-9',
            type: 'codes_low_stock',
            metadata: { business_id: 'b-1', campaign_id: 'mc-3', codes_left: 0 },
        });
        expect(route.apps).toEqual(['merchant']);
        expect(route.urls.merchant).toBe('/coupons');
        expect(route.tag).toBe('codes_low_stock:mc-3');
    });

    it('opens the business page for a follower offer push', () => {
        const route = resolvePushRoute({
            id: 'n-f1',
            type: 'loyalty_offer',
            metadata: { source: 'FOLLOW', business_id: 'b-9', url: '/b/cafe-one' },
        });
        expect(route.apps).toEqual(['public']);
        expect(route.urls).toEqual({ public: '/b/cafe-one' });
        expect(route.tag).toBe('loyalty_offer:b-9');

        const unsafe = resolvePushRoute({ id: 'n-f2', type: 'loyalty_offer', metadata: { url: '//evil.test' } });
        expect(unsafe.urls).toEqual({ public: '/wallet?tab=near' });
    });

    it('routes system_announcement to both public and merchant apps', () => {
        const route = resolvePushRoute({ id: 'n-6', type: 'system_announcement' });
        expect(route.apps).toEqual(['public', 'merchant']);
        expect(route.urls).toEqual({ public: '/notifications', merchant: '/dashboard' });
        expect(route.tag).toBe('system_announcement:n-6');
    });

    it('honors safe relative metadata.url and optional target_app on system_announcement', () => {
        const route = resolvePushRoute({
            id: 'n-6b',
            type: 'system_announcement',
            metadata: { url: '/wallet', target_app: 'public' },
        });
        expect(route.apps).toEqual(['public']);
        expect(route.urls.public).toBe('/wallet');

        const merchantOnly = resolvePushRoute({
            id: 'n-6c',
            type: 'system_announcement',
            metadata: { url: '/campaigns', target_app: 'merchant' },
        });
        expect(merchantOnly.apps).toEqual(['merchant']);
        expect(merchantOnly.urls.merchant).toBe('/campaigns');

        // Reject external / protocol-relative URLs and unknown target_app
        const unsafe = resolvePushRoute({
            id: 'n-6d',
            type: 'system_announcement',
            metadata: { url: 'https://evil.example/phish', target_app: 'admin' },
        });
        expect(unsafe.apps).toEqual(['public', 'merchant']);
        expect(unsafe.urls).toEqual({ public: '/notifications', merchant: '/dashboard' });

        const protoRel = resolvePushRoute({
            id: 'n-6e',
            type: 'system_announcement',
            metadata: { url: '//evil.example/phish' },
        });
        expect(protoRel.urls).toEqual({ public: '/notifications', merchant: '/dashboard' });
    });

    it('falls back unknown notification types to public /notifications', () => {
        const route = resolvePushRoute({ id: 'n-7', type: 'future_unmapped_type' });
        expect(route.apps).toEqual(['public']);
        expect(route.urls.public).toBe('/notifications');
        expect(route.ttl).toBe(DEFAULT_TTL_SECONDS);
    });

    it('covers all 15 notification types routed for push (codes_low_stock added in P5)', () => {
        expect(Object.keys(NOTIFICATION_PUSH_ROUTES)).toHaveLength(15);
    });

    it('replaces alerts for the same item with deterministic tag', () => {
        expect(buildNotificationTag('coupon_expiring', { coupon_id: 'abc' }, 'id-1')).toBe('coupon_expiring:abc');
        expect(buildNotificationTag('coupon_expiring', { coupon_id: 'abc' }, 'id-2')).toBe('coupon_expiring:abc');
        expect(buildNotificationTag('system_announcement', null, 'id-3')).toBe('system_announcement:id-3');
    });
});

describe('VAPID base64url and JWK conversion', () => {
    it('decodes base64url VAPID public keys to Uint8Array', () => {
        const bytes = urlBase64ToUint8Array('AQIDBA');
        expect(Array.from(bytes)).toEqual([1, 2, 3, 4]);
    });

    it('converts raw P-256 base64url VAPID keys to usable Web Crypto ECDSA JWK key pairs', async () => {
        // Generate a real ephemeral P-256 key pair, export as raw/JWK to simulate `web-push generate-vapid-keys`
        const kp = await globalThis.crypto.subtle.generateKey(
            { name: 'ECDSA', namedCurve: 'P-256' },
            true,
            ['sign', 'verify']
        );
        const rawPub = new Uint8Array(await globalThis.crypto.subtle.exportKey('raw', kp.publicKey));
        const origPrivJwk = await globalThis.crypto.subtle.exportKey('jwk', kp.privateKey);
        const rawPubB64Url = Buffer.from(rawPub).toString('base64url');
        const rawPrivB64Url = origPrivJwk.d;

        const converted = rawVapidToJwkPair(rawPubB64Url, rawPrivB64Url);

        const importedPub = await globalThis.crypto.subtle.importKey(
            'jwk',
            converted.publicKey,
            { name: 'ECDSA', namedCurve: 'P-256' },
            true,
            ['verify']
        );
        const importedPriv = await globalThis.crypto.subtle.importKey(
            'jwk',
            converted.privateKey,
            { name: 'ECDSA', namedCurve: 'P-256' },
            false,
            ['sign']
        );

        const data = new TextEncoder().encode('tagdeer-vapid-check');
        const sig = await globalThis.crypto.subtle.sign(
            { name: 'ECDSA', hash: 'SHA-256' },
            importedPriv,
            data
        );
        const valid = await globalThis.crypto.subtle.verify(
            { name: 'ECDSA', hash: 'SHA-256' },
            importedPub,
            sig,
            data
        );
        expect(valid).toBe(true);
    });
});
