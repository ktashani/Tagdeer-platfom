import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { staleCssGuard, STALE_CSS_GUARD_SCRIPT } from './staleCssGuard';

function fakeWindow({ marker = '', onLine = true, stored = null } = {}) {
    const store = new Map(stored ? [['tg-css-reload-at', stored]] : []);
    return {
        document: { documentElement: {}, readyState: 'complete' },
        navigator: { onLine },
        getComputedStyle: () => ({ getPropertyValue: () => marker }),
        sessionStorage: {
            getItem: (k) => (store.has(k) ? store.get(k) : null),
            setItem: (k, v) => store.set(k, v),
        },
        location: { reload: vi.fn() },
        addEventListener: vi.fn(),
    };
}

describe('stale stylesheet guard', () => {
    it('does nothing when the stylesheet loaded', () => {
        const win = fakeWindow({ marker: ' 1' });
        expect(staleCssGuard(win, { runNow: true })).toBe(false);
        expect(win.location.reload).not.toHaveBeenCalled();
    });

    it('reloads once when the stylesheet is missing', () => {
        const win = fakeWindow();
        expect(staleCssGuard(win, { runNow: true })).toBe(true);
        expect(win.location.reload).toHaveBeenCalledTimes(1);
        // A second miss right after does not loop.
        expect(staleCssGuard(win, { runNow: true })).toBe(false);
        expect(win.location.reload).toHaveBeenCalledTimes(1);
    });

    it('does not reload while offline', () => {
        const win = fakeWindow({ onLine: false });
        expect(staleCssGuard(win, { runNow: true })).toBe(false);
        expect(win.location.reload).not.toHaveBeenCalled();
    });

    it('checks again when a page comes back from the back/forward cache', () => {
        const win = fakeWindow({ marker: '1' });
        staleCssGuard(win);
        expect(win.addEventListener).toHaveBeenCalledWith('pageshow', expect.any(Function));
    });

    it('ships as a self-contained script', () => {
        expect(STALE_CSS_GUARD_SCRIPT.startsWith('(function')).toBe(true);
        expect(STALE_CSS_GUARD_SCRIPT.endsWith(')(window);')).toBe(true);
        // Parses as plain JavaScript.
        expect(() => new Function(STALE_CSS_GUARD_SCRIPT)).not.toThrow();
    });

    it('globals.css defines the marker the guard reads', () => {
        const css = fs.readFileSync(path.join(process.cwd(), 'src/app/globals.css'), 'utf8');
        expect(css).toMatch(/--tg-css-ok:\s*1;/);
    });
});
