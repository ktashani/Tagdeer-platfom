import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import PrintableQrKitModal, { buildMerchantQrUrl } from './PrintableQrKitModal';

describe('PrintableQrKitModal', () => {
    beforeEach(() => {
        vi.unstubAllEnvs();
        vi.stubEnv('NEXT_PUBLIC_ROOT_DOMAIN', 'tagdeer.app');
    });

    it('encodes published storefront slug with ?vote=true and falls back to discover search', () => {
        expect(buildMerchantQrUrl({ name: 'Koffee Haus', storefront: { slug: 'koffee-haus' } })).toBe(
            'https://tagdeer.app/b/koffee-haus?vote=true'
        );
        expect(buildMerchantQrUrl({ name: 'Koffee Haus' })).toBe(
            'https://tagdeer.app/discover?q=Koffee%20Haus'
        );
    });

    it('mounts standee preview with Tagdeer slogan and toggles Arabic/English', () => {
        const onClose = vi.fn();
        render(
            <PrintableQrKitModal
                isOpen={true}
                onClose={onClose}
                business={{ name: 'Koffee Haus', storefront: { slug: 'koffee-haus' } }}
            />
        );

        expect(screen.getByText('Koffee Haus')).toBeInTheDocument();
        expect(screen.getByText('أعطيهم تقديرك، واكسب قَدْرك')).toBeInTheDocument();
        expect(screen.getByText('https://tagdeer.app/b/koffee-haus?vote=true')).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'English' }));
        expect(screen.getByText('Give Your Tagdeer, Earn Your Gader')).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Close QR Kit' }));
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('renders nothing when closed', () => {
        const { container } = render(
            <PrintableQrKitModal isOpen={false} onClose={vi.fn()} business={{ name: 'Test' }} />
        );
        expect(container.firstChild).toBeNull();
    });
});
