// G2 glossary guard: Gader is never called "points", and the coupon
// screen is "My coupons" (كوبوناتي), not a wallet. See AGENTS.md glossary
// and docs/releases/2026-12-15-terms-and-naming.md.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Travel guides and blog posts use نقاط for checkpoints and meeting spots.
const EXEMPT = new Set(['lib/libyaBlog.js', 'lib/libyaGuides.js']);

function uiFiles(dir) {
    const out = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            out.push(...uiFiles(full));
        } else if (/\.(js|jsx|ts|tsx)$/.test(entry.name) && !/\.test\./.test(entry.name)) {
            const rel = path.relative(SRC, full).split(path.sep).join('/');
            if (!EXEMPT.has(rel)) out.push({ rel, text: fs.readFileSync(full, 'utf8') });
        }
    }
    return out;
}

const files = uiFiles(SRC);

function offenders(pattern) {
    return files.filter((f) => pattern.test(f.text)).map((f) => f.rel);
}

describe('glossary guard (G2)', () => {
    it('scans the source tree', () => {
        expect(files.length).toBeGreaterThan(50);
    });

    it('never calls Gader "points" in Arabic', () => {
        expect(offenders(/نقاط|نقطة/)).toEqual([]);
    });

    it('never calls the coupon screen a wallet in Arabic', () => {
        expect(offenders(/المحفظة|محفظتي|محفظتك/)).toEqual([]);
    });

    it('uses "My coupons" for the coupon tab', async () => {
        const { ux } = await import('../i18n/uxStrings');
        expect(ux('en', 'tab_wallet')).toBe('My coupons');
        expect(ux('ar', 'tab_wallet')).toBe('كوبوناتي');
    });
});
