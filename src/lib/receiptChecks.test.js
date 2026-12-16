import { describe, it, expect } from 'vitest';
import { receiptCheckLevel, needsReceipt, needsSignIn, isReceiptKey, receiptFileProblem } from './receiptChecks';

describe('receiptChecks', () => {
    it('reads the level from the business', () => {
        expect(receiptCheckLevel({ shield_level: 0 })).toBe(0);
        expect(receiptCheckLevel({ shield_level: 1 })).toBe(1);
        expect(receiptCheckLevel({ shield_level: 2 })).toBe(2);
        expect(receiptCheckLevel({ isShielded: true })).toBe(1);
        expect(receiptCheckLevel(null)).toBe(0);
    });

    it('applies the same rule whatever the review type', () => {
        expect(needsSignIn({ shield_level: 1 })).toBe(true);
        expect(needsReceipt({ shield_level: 1 })).toBe(false);
        expect(needsReceipt({ shield_level: 2 })).toBe(true);
    });

    it('accepts only uploaded review receipt keys', () => {
        expect(isReceiptKey('review_receipts/11111111-2222-4333-8444-555555555555.jpg')).toBe(true);
        expect(isReceiptKey('payment_receipts/11111111-2222-4333-8444-555555555555.jpg')).toBe(false);
        expect(isReceiptKey('https://x.test/a.jpg')).toBe(false);
    });

    it('checks the picked file', () => {
        expect(receiptFileProblem(null)).toBe('missing');
        expect(receiptFileProblem({ type: 'application/pdf', name: 'a.pdf', size: 10 })).toBe('type');
        expect(receiptFileProblem({ type: 'image/jpeg', name: 'a.jpg', size: 9 * 1024 * 1024 })).toBe('size');
        expect(receiptFileProblem({ type: '', name: 'IMG_1.HEIC', size: 1000 })).toBeNull();
    });
});
