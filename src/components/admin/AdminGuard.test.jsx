import { describe, it, expect } from 'vitest';
import { isRouteAllowedForRole } from './AdminGuard';

describe('AdminGuard RBAC policy', () => {
    it('allows super_admin and admin on all routes including financials and settings', () => {
        for (const role of ['super_admin', 'admin']) {
            expect(isRouteAllowedForRole('/financials', role)).toBe(true);
            expect(isRouteAllowedForRole('/admin/financials', role)).toBe(true);
            expect(isRouteAllowedForRole('/settings', role)).toBe(true);
            expect(isRouteAllowedForRole('/admin/settings', role)).toBe(true);
            expect(isRouteAllowedForRole('/disputes', role)).toBe(true);
        }
    });

    it('blocks support_agent and assistant_admin from financials and settings', () => {
        for (const role of ['support_agent', 'assistant_admin']) {
            expect(isRouteAllowedForRole('/financials', role)).toBe(false);
            expect(isRouteAllowedForRole('/admin/financials', role)).toBe(false);
            expect(isRouteAllowedForRole('/settings', role)).toBe(false);
            expect(isRouteAllowedForRole('/admin/settings', role)).toBe(false);
            expect(isRouteAllowedForRole('/disputes', role)).toBe(true);
            expect(isRouteAllowedForRole('/users', role)).toBe(true);
            expect(isRouteAllowedForRole('/', role)).toBe(true);
        }
    });
});
