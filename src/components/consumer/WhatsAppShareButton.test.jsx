import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import WhatsAppShareButton, { buildWhatsAppShareUrl } from './WhatsAppShareButton';

describe('WhatsAppShareButton', () => {
    beforeEach(() => {
        Object.assign(navigator, {
            clipboard: { writeText: vi.fn(() => Promise.resolve()) },
        });
    });

    it('builds Arabic Tagdeer Protocol WhatsApp URL including Gader Index', () => {
        const href = buildWhatsAppShareUrl({
            businessName: 'Koffee Haus',
            url: 'https://tagdeer.app/b/koffee-haus',
            gaderScore: 94,
            lang: 'ar',
        });

        expect(href).toContain('https://wa.me/?text=');
        const decoded = decodeURIComponent(href.split('?text=')[1]);
        expect(decoded).toContain('Koffee Haus');
        expect(decoded).toContain('94%');
        expect(decoded).toContain('أعطيهم تقديرك، واكسب قدرك');
        expect(decoded).toContain('https://tagdeer.app/b/koffee-haus');
    });

    it('renders WhatsApp share link and copies URL on Copy click', async () => {
        render(
            <WhatsAppShareButton
                businessName="Koffee Haus"
                shareUrl="https://tagdeer.app/b/koffee-haus"
                gaderScore={90}
                lang="en"
            />
        );

        const shareLink = screen.getByRole('link', { name: /Share on WhatsApp/i });
        expect(shareLink).toHaveAttribute('href', expect.stringContaining('https://wa.me/?text='));

        fireEvent.click(screen.getByRole('button', { name: /Copy link/i }));
        await waitFor(() => {
            expect(navigator.clipboard.writeText).toHaveBeenCalledWith('https://tagdeer.app/b/koffee-haus');
            expect(screen.getByText('Copied')).toBeInTheDocument();
        });
    });
});
