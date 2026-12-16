import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import PrintableQrKitModal, {
    buildMerchantQrUrl,
    buildMerchantShareUrl,
    buildMerchantDisplayUrl,
    buildMerchantWhatsAppUrl,
    buildMerchantFacebookUrl,
    buildMerchantShareMessage,
} from './PrintableQrKitModal';

const koffee = { name: 'Koffee Haus', storefront: { slug: 'koffee-haus' } };

describe('PrintableQrKitModal', () => {
    beforeEach(() => {
        vi.unstubAllEnvs();
        vi.stubEnv('NEXT_PUBLIC_ROOT_DOMAIN', 'tagdeer.app');
    });

    it('encodes the storefront with ?vote=true and QR tags, and falls back to discover search', () => {
        expect(buildMerchantQrUrl(koffee)).toBe(
            'https://tagdeer.app/b/koffee-haus?vote=true&utm_source=qr&utm_medium=print&utm_campaign=merchant_kit'
        );
        expect(buildMerchantQrUrl({ name: 'Koffee Haus' })).toBe(
            'https://tagdeer.app/discover?q=Koffee%20Haus&utm_source=qr&utm_medium=print&utm_campaign=merchant_kit'
        );
    });

    it('tags each share channel apart and keeps vote=true for the QR only', () => {
        expect(buildMerchantShareUrl(koffee, 'whatsapp')).toBe(
            'https://tagdeer.app/b/koffee-haus?utm_source=whatsapp&utm_medium=social&utm_campaign=merchant_kit'
        );
        expect(buildMerchantShareUrl(koffee, 'facebook')).toContain('utm_source=facebook');
        expect(buildMerchantShareUrl(koffee)).toBe(
            'https://tagdeer.app/b/koffee-haus?utm_source=merchant&utm_medium=link&utm_campaign=merchant_kit'
        );
        expect(buildMerchantDisplayUrl(koffee)).toBe('https://tagdeer.app/b/koffee-haus');
    });

    it('builds WhatsApp and Facebook share links with the tagged address', () => {
        const wa = buildMerchantWhatsAppUrl(koffee, 'ar');
        expect(wa.startsWith('https://wa.me/?text=')).toBe(true);
        const text = decodeURIComponent(wa.slice('https://wa.me/?text='.length));
        expect(text).toContain('قيّمونا على تقدير');
        expect(text).toContain('Koffee Haus');
        expect(text).toContain('utm_source=whatsapp');

        const fb = buildMerchantFacebookUrl(koffee);
        expect(fb.startsWith('https://www.facebook.com/sharer/sharer.php?u=')).toBe(true);
        expect(decodeURIComponent(fb.split('u=')[1])).toContain('utm_source=facebook');
    });

    it('never calls Gader points in the share message', () => {
        const ar = buildMerchantShareMessage(koffee, 'ar');
        const en = buildMerchantShareMessage(koffee, 'en');
        expect(ar).not.toContain('نقاط');
        expect(en.toLowerCase()).not.toContain('points');
    });

    it('mounts the standee with slogan, comment line and short address, and toggles Arabic/English', () => {
        const onClose = vi.fn();
        render(<PrintableQrKitModal isOpen={true} onClose={onClose} business={koffee} />);

        expect(screen.getByText('Koffee Haus')).toBeInTheDocument();
        expect(screen.getByText('أعطيهم تقديرك، واكسب قَدْرك')).toBeInTheDocument();
        expect(screen.getByText('اكتب تعليقاً مفصّلاً عن تجربتك واكسب قَدْراً إضافياً')).toBeInTheDocument();
        expect(screen.getByText('tagdeer.app/b/koffee-haus')).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'English' }));
        expect(screen.getByText('Give Your Tagdeer, Earn Your Gader')).toBeInTheDocument();
        expect(screen.getByText('Write a detailed comment about your visit for extra Gader')).toBeInTheDocument();

        expect(screen.getByRole('link', { name: 'WhatsApp' })).toHaveAttribute(
            'href',
            expect.stringContaining('https://wa.me/?text=')
        );
        expect(screen.getByRole('link', { name: 'Facebook' })).toHaveAttribute(
            'href',
            expect.stringContaining('facebook.com/sharer')
        );
        expect(screen.getByRole('button', { name: 'Download PNG' })).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Close QR Kit' }));
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('shows the kit controls in Arabic for an Arabic merchant', () => {
        render(<PrintableQrKitModal isOpen={true} onClose={vi.fn()} business={koffee} lang="ar" />);
        expect(screen.getByText('مجموعة كود QR للمتجر', { selector: 'h2' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'اطبع الملصق' })).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'واتساب' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'إغلاق مجموعة QR' })).toBeInTheDocument();
    });

    it('renders nothing when closed', () => {
        const { container } = render(
            <PrintableQrKitModal isOpen={false} onClose={vi.fn()} business={{ name: 'Test' }} />
        );
        expect(container.firstChild).toBeNull();
    });
});
