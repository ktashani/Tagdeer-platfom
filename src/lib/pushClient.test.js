import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
    subscribeCurrentDevice,
    detectPushState,
    releaseForeignDeviceSubscription,
    unsubscribeCurrentDevice,
} from './pushClient';

/**
 * Simulates a Supabase PostgREST builder: a custom thenable with `.then()`
 * and NO `.catch()` method (matching @supabase/postgrest-js runtime behavior).
 */
function postgrestThenable(result) {
    return {
        then(onFulfilled, onRejected) {
            return Promise.resolve(result).then(onFulfilled, onRejected);
        },
    };
}

describe('pushClient subscribeCurrentDevice & detectPushState', () => {
    const mockSub = {
        endpoint: 'https://web.push.apple.com/test-sub-1',
        toJSON: () => ({
            endpoint: 'https://web.push.apple.com/test-sub-1',
            keys: { p256dh: 'test-p256dh', auth: 'test-auth' },
        }),
        unsubscribe: vi.fn().mockResolvedValue(true),
    };

    beforeEach(() => {
        vi.unstubAllEnvs();
        vi.stubEnv('NEXT_PUBLIC_VAPID_PUBLIC_KEY', 'AQIDBA');

        Object.defineProperty(window, 'matchMedia', {
            configurable: true,
            value: vi.fn().mockReturnValue({ matches: true }), // standalone PWA mode
        });
        Object.defineProperty(window, 'PushManager', {
            configurable: true,
            value: function PushManager() {},
        });
        Object.defineProperty(window, 'Notification', {
            configurable: true,
            value: {
                permission: 'granted',
                requestPermission: vi.fn().mockResolvedValue('granted'),
            },
        });
        const registration = {
            pushManager: {
                getSubscription: vi.fn().mockResolvedValue(null),
                subscribe: vi.fn().mockResolvedValue(mockSub),
            },
        };
        Object.defineProperty(navigator, 'serviceWorker', {
            configurable: true,
            value: {
                getRegistration: vi.fn().mockResolvedValue(registration),
                register: vi.fn().mockResolvedValue(registration),
                ready: Promise.resolve(registration),
            },
        });
    });

    it('succeeds when Supabase push_preferences.upsert returns a PostgREST thenable without .catch()', async () => {
        const rpc = vi.fn().mockResolvedValue({ data: 'sub-uuid', error: null });
        const upsert = vi.fn().mockReturnValue(postgrestThenable({ data: null, error: null }));
        const supabase = {
            rpc,
            from: vi.fn(() => ({ upsert })),
        };

        const res = await subscribeCurrentDevice({
            supabase,
            app: 'public',
            profileId: 'user-1',
        });

        expect(res.ok).toBe(true);
        expect(rpc).toHaveBeenCalledWith(
            'save_push_subscription',
            expect.objectContaining({
                p_endpoint: 'https://web.push.apple.com/test-sub-1',
                p_p256dh: 'test-p256dh',
                p_auth: 'test-auth',
                p_app: 'public',
            })
        );
        expect(upsert).toHaveBeenCalled();
    });

    it('detectPushState falls back to getRegistration() when getRegistration("/") returns undefined', async () => {
        const reg = {
            pushManager: {
                getSubscription: vi.fn().mockResolvedValue(mockSub),
            },
        };
        navigator.serviceWorker.getRegistration = vi
            .fn()
            .mockResolvedValueOnce(undefined)
            .mockResolvedValueOnce(reg);

        const state = await detectPushState();
        expect(state.state).toBe('on');
        expect(state.subscription).toBe(mockSub);
    });

    describe('per-account state on a shared phone', () => {
        function ownershipClient(result) {
            const maybeSingle = vi.fn().mockResolvedValue(result);
            const eq = vi.fn(() => ({ maybeSingle }));
            const select = vi.fn(() => ({ eq }));
            return { from: vi.fn(() => ({ select })), eq, maybeSingle };
        }

        function withBrowserSubscription(sub) {
            const reg = { pushManager: { getSubscription: vi.fn().mockResolvedValue(sub) } };
            navigator.serviceWorker.getRegistration = vi.fn().mockResolvedValue(reg);
        }

        it('reads "on" only when the endpoint is saved for the signed-in account', async () => {
            withBrowserSubscription(mockSub);
            const supabase = ownershipClient({ data: { id: 'row-1' }, error: null });

            const res = await detectPushState({ supabase });
            expect(res.state).toBe('on');
            expect(supabase.from).toHaveBeenCalledWith('push_subscriptions');
            expect(supabase.eq).toHaveBeenCalledWith('endpoint', mockSub.endpoint);
        });

        it('reads "off" when another account on this phone owns the subscription', async () => {
            withBrowserSubscription(mockSub);
            const supabase = ownershipClient({ data: null, error: null });

            const res = await detectPushState({ supabase });
            expect(res.state).toBe('off');
            expect(res.linkedElsewhere).toBe(true);
        });

        it('keeps the browser answer when the ownership check fails', async () => {
            withBrowserSubscription(mockSub);
            const supabase = ownershipClient({ data: null, error: { message: 'offline' } });

            const res = await detectPushState({ supabase });
            expect(res.state).toBe('on');
        });

        it('stops another account\'s subscription in the browser after sign-in', async () => {
            const sub = { endpoint: 'https://web.push.apple.com/other', unsubscribe: vi.fn().mockResolvedValue(true) };
            withBrowserSubscription(sub);

            const res = await releaseForeignDeviceSubscription(ownershipClient({ data: null, error: null }));
            expect(res.released).toBe(true);
            expect(sub.unsubscribe).toHaveBeenCalled();
        });

        it('leaves the subscription alone when it is this account\'s or the check fails', async () => {
            const sub = { endpoint: 'https://web.push.apple.com/mine', unsubscribe: vi.fn().mockResolvedValue(true) };
            withBrowserSubscription(sub);

            expect((await releaseForeignDeviceSubscription(ownershipClient({ data: { id: 'x' }, error: null }))).released).toBe(false);
            expect((await releaseForeignDeviceSubscription(ownershipClient({ data: null, error: { message: 'offline' } }))).released).toBe(false);
            expect(sub.unsubscribe).not.toHaveBeenCalled();
        });

        it('unsubscribes the browser even while the database cleanup is still waiting', async () => {
            const sub = { endpoint: 'https://web.push.apple.com/slow', unsubscribe: vi.fn().mockResolvedValue(true) };
            withBrowserSubscription(sub);
            const never = new Promise(() => {});
            const supabase = { from: vi.fn(() => ({ delete: () => ({ eq: () => never }) })) };

            unsubscribeCurrentDevice({ supabase });
            await vi.waitFor(() => expect(sub.unsubscribe).toHaveBeenCalled());
        });
    });
});
