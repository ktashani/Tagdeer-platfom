import { describe, it, expect } from 'vitest';
import {
    DEFAULT_TIER_WEIGHTS,
    ENTRY_MODES,
    drawLimitForPlan,
    describeEntryMode,
    describeChanceRules,
    describeMinTier,
    formatCountdown,
    mapDrawRpcError,
    drawImageFileProblem,
    resolveDrawImageUrl,
} from './verifiedDraws';

describe('verifiedDraws domain helpers (D-25)', () => {
    it('enforces D-02 separation between business and platform entry modes', () => {
        expect(ENTRY_MODES.business).toEqual(['follow_opt_in', 'walk_in_scan']);
        expect(ENTRY_MODES.business).not.toContain('community_votes');
        expect(ENTRY_MODES.platform).toEqual(['free_opt_in', 'community_votes']);
    });

    it('maps subscription tiers to active draw quotas', () => {
        expect(drawLimitForPlan('Free')).toBe(0);
        expect(drawLimitForPlan(null)).toBe(0);
        expect(drawLimitForPlan('Pro')).toBe(1);
        expect(drawLimitForPlan('Business')).toBe(3);
        expect(drawLimitForPlan('Enterprise')).toBe(3);
    });

    it('describes entry modes and configurable chance rules in Arabic and English without spending Gader', () => {
        expect(describeEntryMode('follow_opt_in', 'ar')).toContain('متابعة النشاط');
        expect(describeEntryMode('walk_in_scan', 'en')).toContain('Gader Pass');
        expect(describeEntryMode('community_votes', 'ar')).toContain('تقدير');
        expect(describeEntryMode('free_opt_in', 'en')).toContain('Free entry');

        expect(describeChanceRules({ chance_mode: 'equal' }, 'en')).toContain('Equal chances');
        expect(describeChanceRules({ chance_mode: 'equal' }, 'ar')).toContain('بدون خصم قَدْر');

        const custom = describeChanceRules(
            { chance_mode: 'tier_weighted', tier_weights: { ...DEFAULT_TIER_WEIGHTS, VIP: 8 } },
            'en'
        );
        expect(custom).toContain('Bronze 1×');
        expect(custom).toContain('VIP 8×');
        expect(custom).toContain('Zero Gader spent');
    });

    it('describes min tiers and formats countdowns accurately', () => {
        expect(describeMinTier('ALL', 'en')).toBe('All verified members');
        expect(describeMinTier('VIP_ONLY', 'ar')).toContain('VIP');

        const now = Date.parse('2026-12-20T10:00:00Z');
        expect(formatCountdown('2026-12-22T13:00:00Z', 'en', now)).toBe('2d 3h left');
        expect(formatCountdown('2026-12-20T12:15:00Z', 'en', now)).toBe('2h 15m left');
        expect(formatCountdown('2026-12-20T09:59:00Z', 'en', now)).toContain('auto-draw');
        expect(formatCountdown('2026-12-20T09:59:00Z', 'ar', now)).toContain('السحب التلقائي');
    });

    it('maps Postgres RPC error prefixes to clear user-facing copy', () => {
        expect(mapDrawRpcError('PHONE_NOT_VERIFIED: verify', 'ar')).toContain('واتساب');
        expect(mapDrawRpcError('SCAN_ONLY: visit counter', 'en')).toContain('Gader Pass');
        expect(mapDrawRpcError('PLAN_REQUIRED: pro needed', 'en')).toContain('Pro');
        expect(mapDrawRpcError('OWNER_CANNOT_JOIN: own shop', 'en')).toContain('owners cannot enter');
        expect(mapDrawRpcError('BAD_IMAGE_URL: invalid', 'ar')).toContain('https://');
        expect(mapDrawRpcError('UNKNOWN_ERR', 'en')).toContain('Please try again');
    });

    it('validates and resolves optional draw images safely', () => {
        expect(resolveDrawImageUrl('draw_images/prize-1.jpg')).toBe('/api/storage/view?key=draw_images%2Fprize-1.jpg');
        expect(resolveDrawImageUrl('/api/storage/view?key=draw_images/prize-1.jpg')).toBe('/api/storage/view?key=draw_images/prize-1.jpg');
        expect(resolveDrawImageUrl('https://cdn.tagdeer.app/prize.webp')).toBe('https://cdn.tagdeer.app/prize.webp');
        expect(resolveDrawImageUrl('javascript:alert(1)')).toBeNull();
        expect(resolveDrawImageUrl('http://insecure.example/a.jpg')).toBeNull();

        expect(drawImageFileProblem({ type: 'image/jpeg', size: 1024 })).toBeNull();
        expect(drawImageFileProblem({ type: 'image/svg+xml', size: 1024 })).toBe('type');
        expect(drawImageFileProblem({ type: 'image/png', size: 6 * 1024 * 1024 })).toBe('size');
    });
});
