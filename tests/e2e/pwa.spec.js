import { test, expect } from '@playwright/test';

test.describe('PWA manifests, headers, and service worker registration (W1)', () => {
    test('public host serves /site.webmanifest with valid metadata, icons, and manifest header', async ({ request }) => {
        const res = await request.get('/site.webmanifest');
        expect(res.status()).toBe(200);
        expect(res.headers()['content-type']).toMatch(/application\/manifest\+json/i);

        const manifest = await res.json();
        expect(manifest.id).toBe('/');
        expect(manifest.start_url).toBe('/?source=pwa');
        expect(manifest.display).toBe('standalone');
        expect(manifest.dir).toBe('rtl');
        expect(manifest.lang).toBe('ar-LY');

        const anyIcons = manifest.icons.filter((i) => i.purpose === 'any');
        const maskableIcons = manifest.icons.filter((i) => i.purpose === 'maskable');
        expect(anyIcons.length).toBeGreaterThanOrEqual(2);
        expect(maskableIcons.length).toBeGreaterThanOrEqual(2);
        expect(manifest.screenshots.length).toBeGreaterThanOrEqual(2);
    });

    test('merchant host serves /merchant.webmanifest and /sw.js without redirecting to /login', async ({ request }) => {
        const manifestRes = await request.get('/merchant.webmanifest', {
            headers: { host: 'merchant.localhost:3000' },
            maxRedirects: 0,
        });
        expect(manifestRes.status()).toBe(200);
        expect(manifestRes.headers()['content-type']).toMatch(/application\/manifest\+json/i);

        const manifest = await manifestRes.json();
        expect(manifest.id).toBe('/merchant');
        expect(manifest.start_url).toBe('/dashboard?source=pwa');
        expect(manifest.name).toContain('Tagdeer Business');

        const swRes = await request.get('/sw.js', {
            headers: { host: 'merchant.localhost:3000' },
            maxRedirects: 0,
        });
        expect(swRes.status()).toBe(200);
        expect(swRes.headers()['content-type']).toMatch(/javascript/i);
        expect(swRes.headers()['cache-control']).toMatch(/no-store/i);
        expect(swRes.headers()['content-security-policy']).toMatch(/default-src 'self'/i);
    });

    test('admin host serves /admin.webmanifest without redirecting to /login', async ({ request }) => {
        const manifestRes = await request.get('/admin.webmanifest', {
            headers: { host: 'admin.localhost:3000' },
            maxRedirects: 0,
        });
        expect(manifestRes.status()).toBe(200);
        expect(manifestRes.headers()['content-type']).toMatch(/application\/manifest\+json/i);

        const manifest = await manifestRes.json();
        expect(manifest.id).toBe('/admin');
        expect(manifest.start_url).toBe('/?source=pwa');
        expect(manifest.display).toBe('standalone');
        expect(manifest.name).toContain('Tagdeer Admin');
        expect(manifest.icons.filter((i) => i.purpose === 'any').length).toBeGreaterThanOrEqual(2);
        expect(manifest.icons.filter((i) => i.purpose === 'maskable').length).toBeGreaterThanOrEqual(2);
    });

    test('public page links /site.webmanifest and registers /sw.js; merchant page links /merchant.webmanifest', async ({ browser }) => {
        // Local plain-http dev needs bypassCSP because next.config.js sends upgrade-insecure-requests
        const context = await browser.newContext({ bypassCSP: true });
        const page = await context.newPage();

        await page.goto('/', { waitUntil: 'domcontentloaded' });
        const publicManifestHref = await page
            .locator('link[rel="manifest"]')
            .first()
            .getAttribute('href');
        expect(publicManifestHref).toBe('/site.webmanifest');

        const swRegistered = await page.evaluate(async () => {
            if (!('serviceWorker' in navigator)) return false;
            const reg = await navigator.serviceWorker.ready;
            return Boolean(reg && reg.active && reg.active.scriptURL.endsWith('/sw.js'));
        });
        expect(swRegistered).toBe(true);

        await page.goto('/merchant/login', { waitUntil: 'domcontentloaded' });
        const merchantManifestHref = await page
            .locator('link[rel="manifest"]')
            .last()
            .getAttribute('href');
        expect(merchantManifestHref).toBe('/merchant.webmanifest');

        await page.goto('/admin/login', { waitUntil: 'domcontentloaded' });
        const adminManifestHref = await page
            .locator('link[rel="manifest"]')
            .last()
            .getAttribute('href');
        expect(adminManifestHref).toBe('/admin.webmanifest');

        await context.close();
    });
});
