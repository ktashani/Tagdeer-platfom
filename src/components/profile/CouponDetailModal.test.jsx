import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

vi.mock('qrcode.react', () => ({
    QRCodeSVG: ({ value }) => <div data-testid="qr-svg" data-value={value} />,
}));
vi.mock('./GaderPassModal', () => ({
    GaderPassModal: () => <div data-testid="gader-pass-modal" />,
}));

import CouponDetailModal, { isScanOnlyCoupon } from './CouponDetailModal';

const tagdeerCoupon = {
    id: 'uc-1', serial_code: 'TAG-CAF-111111', code_inventory_id: null,
    merchant_coupons: { offer_type: 'percentage', discount_value: 20, businesses: { name: 'Cafe One' } },
};
const importedCoupon = { ...tagdeerCoupon, id: 'uc-2', serial_code: 'SHOP-123', code_inventory_id: 'ci-1' };

describe('CouponDetailModal', () => {
    it('knows which coupons hide their code', () => {
        expect(isScanOnlyCoupon(tagdeerCoupon)).toBe(true);
        expect(isScanOnlyCoupon(tagdeerCoupon, false)).toBe(false);
        expect(isScanOnlyCoupon(importedCoupon)).toBe(false);
        expect(isScanOnlyCoupon(null)).toBe(false);
    });

    it('hides a Tagdeer coupon code and opens the Gader Pass', () => {
        render(<CouponDetailModal coupon={tagdeerCoupon} user={{ id: 'u1' }} lang="en" onClose={() => {}} />);
        expect(screen.getByText('Show your Gader Pass at the till')).toBeInTheDocument();
        expect(screen.queryByText('TAG-CAF-111111')).not.toBeInTheDocument();
        expect(screen.queryByTestId('qr-svg')).not.toBeInTheDocument();
        fireEvent.click(screen.getByTestId('open-gader-pass'));
        expect(screen.getByTestId('gader-pass-modal')).toBeInTheDocument();
    });

    it('still shows an imported code, which the shop till takes', () => {
        render(<CouponDetailModal coupon={importedCoupon} user={{ id: 'u1' }} lang="en" onClose={() => {}} />);
        expect(screen.getByText('SHOP-123')).toBeInTheDocument();
        expect(screen.getByTestId('qr-svg')).toBeInTheDocument();
    });

    it('writes Arabic', () => {
        render(<CouponDetailModal coupon={tagdeerCoupon} user={{ id: 'u1' }} lang="ar" onClose={() => {}} />);
        expect(screen.getByText('أظهر بطاقة القَدْر عند الكاشير')).toBeInTheDocument();
    });

    it('shows a gift voucher with its one-visit terms, in Arabic too', () => {
        const gift = { ...tagdeerCoupon, id: 'uc-3', merchant_coupons: { offer_type: 'fixed', discount_value: 50, rules: { gift_voucher: true }, businesses: { name: 'Cafe One' } } };
        const { unmount } = render(<CouponDetailModal coupon={gift} user={{ id: 'u1' }} lang="en" onClose={() => {}} />);
        expect(screen.getByText('50 LYD gift voucher')).toBeInTheDocument();
        expect(screen.getByTestId('gift-voucher-terms')).toHaveTextContent('One visit only. No change or cash back.');
        unmount();
        render(<CouponDetailModal coupon={gift} user={{ id: 'u1' }} lang="ar" onClose={() => {}} />);
        expect(screen.getByText('قسيمة هدية بقيمة 50 د.ل')).toBeInTheDocument();
    });
});
