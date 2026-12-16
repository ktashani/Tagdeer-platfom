import { describe, it, expect } from 'vitest';
import {
    isGiftVoucher, giftVoucherLabel, giftVoucherTerms, parseBillAmount, splitVoucher, giftVoucherError,
    GIFT_VOUCHER_VALIDITY_DAYS,
} from './giftVouchers';

describe('giftVouchers', () => {
    it('spots a gift voucher on a program, a wallet row or a scan result', () => {
        expect(isGiftVoucher({ rules: { gift_voucher: true } })).toBe(true);
        expect(isGiftVoucher({ merchant_coupons: { rules: { gift_voucher: true } } })).toBe(true);
        expect(isGiftVoucher({ coupon_details: { rules: { gift_voucher: true } } })).toBe(true);
        expect(isGiftVoucher({ rules: { gift_voucher: false } })).toBe(false);
        expect(isGiftVoucher({ rules: {} })).toBe(false);
        expect(isGiftVoucher(null)).toBe(false);
    });

    it('labels the voucher in both languages without "points"', () => {
        expect(giftVoucherLabel(50)).toBe('50 LYD gift voucher');
        expect(giftVoucherLabel('12.50')).toBe('12.5 LYD gift voucher');
        expect(giftVoucherLabel(50, 'ar')).toBe('قسيمة هدية بقيمة 50 د.ل');
        expect(giftVoucherTerms('ar')).not.toMatch(/نقاط/);
        expect(giftVoucherTerms()).toMatch(/No change or cash/);
    });

    it('reads the bill typed at the till', () => {
        expect(parseBillAmount('35')).toBe(35);
        expect(parseBillAmount(' 12,5 ')).toBe(12.5);
        expect(parseBillAmount('0')).toBeNull();
        expect(parseBillAmount('-4')).toBeNull();
        expect(parseBillAmount('abc')).toBeNull();
        expect(parseBillAmount('')).toBeNull();
    });

    it('splits the voucher: one visit, the rest is lost', () => {
        expect(splitVoucher(50, 35)).toEqual({ used: 35, unused: 15, toPay: 0 });
        expect(splitVoucher(30, 80)).toEqual({ used: 30, unused: 0, toPay: 50 });
        expect(splitVoucher(20, 20)).toEqual({ used: 20, unused: 0, toPay: 0 });
    });

    it('checks the merchant form', () => {
        expect(giftVoucherError({ offerType: 'fixed', mechanic: 'coupon', value: '50' })).toBeNull();
        expect(giftVoucherError({ offerType: 'percentage', mechanic: 'coupon', value: '10' })).toMatch(/fixed value/);
        expect(giftVoucherError({ offerType: 'fixed', mechanic: 'promotion', value: '10' })).toMatch(/plain coupon/);
        expect(giftVoucherError({ offerType: 'fixed', mechanic: 'coupon', value: '0' })).toMatch(/worth/);
        expect(giftVoucherError({ offerType: 'fixed', mechanic: 'coupon', value: '5000' })).toMatch(/up to 1000/);
        expect(GIFT_VOUCHER_VALIDITY_DAYS).toBe(60);
    });
});
