import { describe, it, expect } from 'vitest';
import { checkStagingBasicAuth, isNonProductionHost } from './stagingGuard';

describe('stagingGuard (Staging Blindness & Playground Lock)', () => {
    it('identifies staging and vercel preview hosts while leaving production and localhost untouched', () => {
        expect(isNonProductionHost('staging.tagdeer.app')).toBe(true);
        expect(isNonProductionHost('merchant.staging.tagdeer.app')).toBe(true);
        expect(isNonProductionHost('admin.staging.tagdeer.app')).toBe(true);
        expect(isNonProductionHost('tagdeer-abc123.vercel.app')).toBe(true);

        expect(isNonProductionHost('tagdeer.app')).toBe(false);
        expect(isNonProductionHost('merchant.tagdeer.app')).toBe(false);
        expect(isNonProductionHost('admin.tagdeer.app')).toBe(false);
        expect(isNonProductionHost('localhost:3000')).toBe(false);
    });

    it('validates HTTP Basic Auth cleanly when STAGING_ACCESS_PASSWORD is set', () => {
        const validHeader = `Basic ${btoa('tagdeer:SecretPlayground!2026')}`;
        const wrongPass = `Basic ${btoa('tagdeer:WrongPassword')}`;
        const wrongUser = `Basic ${btoa('other:SecretPlayground!2026')}`;

        expect(checkStagingBasicAuth(validHeader, 'SecretPlayground!2026', 'tagdeer')).toBe(true);
        expect(checkStagingBasicAuth(wrongPass, 'SecretPlayground!2026', 'tagdeer')).toBe(false);
        expect(checkStagingBasicAuth(wrongUser, 'SecretPlayground!2026', 'tagdeer')).toBe(false);
        expect(checkStagingBasicAuth(null, 'SecretPlayground!2026', 'tagdeer')).toBe(false);
        expect(checkStagingBasicAuth('Basic !!!notbase64!!!', 'SecretPlayground!2026', 'tagdeer')).toBe(false);
        // When no password is configured, allow access
        expect(checkStagingBasicAuth(null, '', 'tagdeer')).toBe(true);
    });
});
