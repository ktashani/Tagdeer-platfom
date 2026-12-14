import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Toast, resolveToast, guessToastType } from './Toast';

describe('Toast (U1)', () => {
    it('guesses the kind from Arabic as well as English wording', () => {
        expect(guessToastType('Error fetching profile')).toBe('error');
        expect(guessToastType('تعذر إرسال الرمز')).toBe('error');
        expect(guessToastType('لم يتم العثور على النشاط')).toBe('error');
        expect(guessToastType('تم التحقق من رقم هاتفك بنجاح! 🎉')).toBe('success');
        expect(guessToastType('Successfully logged in')).toBe('success');
        expect(guessToastType('سيتم إشعارك قريباً')).toBe('info');
    });

    it('accepts an explicit type', () => {
        expect(resolveToast({ text: 'Saved', type: 'info' })).toEqual({ text: 'Saved', type: 'info' });
        expect(resolveToast('')).toBeNull();
        expect(resolveToast(null)).toBeNull();
    });

    it('announces errors as alerts and has a labelled close button', () => {
        const onClose = vi.fn();
        render(<Toast message="Connection failed." onClose={onClose} closeLabel="إغلاق" />);
        expect(screen.getByRole('alert')).toHaveTextContent('Connection failed.');
        fireEvent.click(screen.getByRole('button', { name: 'إغلاق' }));
        expect(onClose).toHaveBeenCalled();
    });

    it('announces other messages politely', () => {
        render(<Toast message="تم نسخ الرمز" onClose={vi.fn()} />);
        expect(screen.getByRole('status')).toHaveTextContent('تم نسخ الرمز');
    });
});
