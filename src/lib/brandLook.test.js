import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

// Tagdeer's look: Readex Pro for all text, and one brand green for actions.
// Blue stays only where it means something else: Facebook links, the Google
// search preview, the "blue" ribbon colour an admin can pick, and the
// indigo-to-blue gradients on VIP and progress cards (left for a later pass).
const read = (rel) => fs.readFileSync(path.join(process.cwd(), rel), 'utf8');

function sourceFiles(dir) {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) return sourceFiles(p);
        return /\.(jsx?|tsx?)$/.test(e.name) && !/\.test\./.test(e.name) ? [p] : [];
    });
}

describe('brand look', () => {
    it('loads Readex Pro with Arabic and sets it on <html>', () => {
        const layout = read('src/app/layout.jsx');
        expect(layout).toMatch(/import \{ Readex_Pro \} from 'next\/font\/google'/);
        expect(layout).toMatch(/subsets:\s*\['arabic', 'latin'\]/);
        expect(layout).toMatch(/<html[^>]*className=\{readexPro\.variable\}/);
    });

    it('makes Readex Pro the first sans font in Tailwind', () => {
        expect(read('tailwind.config.js')).toMatch(/sans:\s*\["var\(--font-readex\)"/);
    });

    it('uses the brand green as the primary colour', () => {
        expect(read('src/app/globals.css')).toMatch(/--primary:\s*161 94% 30%/);
    });

    it('has no blue buttons or text outside the allowed spots', () => {
        const allowed = /facebook|seo_metadata|blue:\s*'|from-indigo-\d+[^"'`]*to-blue-/i;
        const blue = /\b(?:text|bg|border|ring|from|via|to)-blue-\d{2,3}\b/;
        const offenders = sourceFiles(path.join(process.cwd(), 'src')).flatMap((f) =>
            fs.readFileSync(f, 'utf8').split('\n')
                .map((line, i) => ({ line, at: `${path.relative(process.cwd(), f)}:${i + 1}` }))
                .filter(({ line }) => blue.test(line) && !allowed.test(line))
                .map(({ at }) => at),
        );
        expect(offenders).toEqual([]);
    });
});
