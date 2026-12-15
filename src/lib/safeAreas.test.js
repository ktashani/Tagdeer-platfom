import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

// The root viewport uses viewport-fit=cover, so the page is drawn under the
// status bar / Dynamic Island and the home indicator. The admin app also uses
// the black-translucent status bar, and Android 15+ draws edge to edge. Every
// top and bottom bar must pad itself by the safe-area inset, or its buttons
// sit where the phone swallows taps.
const read = (rel) => fs.readFileSync(path.join(process.cwd(), rel), 'utf8');
const TOP = /pt-\[(calc\([^\]]*\+)?env\(safe-area-inset-top/;
const BOTTOM = /pb-\[(calc\([^\]]*\+|max\([^\]]*,)?env\(safe-area-inset-bottom/;

describe('safe areas on installed apps', () => {
    it('root viewport draws edge to edge', () => {
        expect(read('src/app/layout.jsx')).toMatch(/viewportFit:\s*'cover'/);
    });

    it.each([
        'src/components/Navigation/Navigation.jsx',
        'src/components/admin/AdminTopNav.jsx',
        'src/components/merchant/TopNav.jsx',
    ])('top bar in %s clears the status bar', (file) => {
        expect(read(file)).toMatch(TOP);
    });

    it('admin slide-out menu clears the status bar', () => {
        const nav = read('src/components/admin/AdminTopNav.jsx');
        expect(nav).toMatch(/id="admin-mobile-menu"[\s\S]{0,300}pt-\[env\(safe-area-inset-top/);
    });

    it.each([
        'src/components/Navigation/BottomTabBar.jsx',
        'src/components/admin/AdminBottomNav.jsx',
        'src/components/merchant/MerchantBottomNav.jsx',
    ])('bottom bar in %s clears the home indicator', (file) => {
        expect(read(file)).toMatch(BOTTOM);
    });

    it('anchor jumps land below the top bar and the status bar', () => {
        expect(read('src/app/globals.css')).toMatch(/scroll-padding-top:\s*calc\(5\.5rem \+ env\(safe-area-inset-top/);
    });
});
