import { describe, it, expect, afterEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useDocumentDirection, directionFor } from './useDocumentDirection';

describe('useDocumentDirection (U1)', () => {
    afterEach(() => {
        document.documentElement.removeAttribute('dir');
        document.documentElement.setAttribute('lang', 'ar');
    });

    it('maps languages to directions', () => {
        expect(directionFor('ar')).toBe('rtl');
        expect(directionFor('en')).toBe('ltr');
    });

    it('sets <html> lang and dir, and follows language changes', () => {
        const { rerender } = renderHook(({ lang }) => useDocumentDirection(lang), { initialProps: { lang: 'ar' } });
        expect(document.documentElement.getAttribute('dir')).toBe('rtl');
        expect(document.documentElement.getAttribute('lang')).toBe('ar');

        rerender({ lang: 'en' });
        expect(document.documentElement.getAttribute('dir')).toBe('ltr');
        expect(document.documentElement.getAttribute('lang')).toBe('en');
    });

    it('leaves the document alone when given null', () => {
        renderHook(() => useDocumentDirection(null));
        expect(document.documentElement.hasAttribute('dir')).toBe(false);
    });
});
