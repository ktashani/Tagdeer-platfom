import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

// iOS shrinks the whole page to fit when anything is wider than the phone,
// which made the installed app look zoomed out and cut. The root layout stops
// sideways overflow inline, so it holds even if the CSS file fails to load.
const read = (rel) => fs.readFileSync(path.join(process.cwd(), rel), 'utf8');

describe('no sideways scroll on phones', () => {
    it('root layout clips sideways overflow on <html> and <body>', () => {
        const layout = read('src/app/layout.jsx');
        expect(layout).toMatch(/<html[^>]*style=\{\{\s*overflowX:\s*'hidden'\s*\}\}/);
        expect(layout).toMatch(/<body[^>]*style=\{\{\s*overflowX:\s*'clip'\s*\}\}/);
    });

    it('no component overwrites the body overflow shorthand', () => {
        const lightbox = read('src/components/consumer/GalleryLightbox.jsx');
        expect(lightbox).not.toMatch(/body\.style\.overflow\s*=/);
    });
});
