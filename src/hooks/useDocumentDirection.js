'use client';
import { useEffect } from 'react';

/**
 * Keep <html lang> and <html dir> in step with the chosen language (U1).
 *
 * The root layout renders `<html lang="ar">` without a `dir`, so browser
 * features that read the document direction (scrollbars, native form
 * controls, `dir`-aware CSS such as `[dir="rtl"] .rtl-flip`, screen readers)
 * fell back to left-to-right. Each surface's navigation calls this hook.
 * Pass `null` to leave the document alone (the English-only admin portal).
 */
export function directionFor(lang) {
    return lang === 'en' ? 'ltr' : 'rtl';
}

export function useDocumentDirection(lang) {
    useEffect(() => {
        if (typeof document === 'undefined' || !lang) return;
        const root = document.documentElement;
        const nextLang = lang === 'en' ? 'en' : 'ar';
        if (root.getAttribute('lang') !== nextLang) root.setAttribute('lang', nextLang);
        const dir = directionFor(lang);
        if (root.getAttribute('dir') !== dir) root.setAttribute('dir', dir);
    }, [lang]);
}

export default useDocumentDirection;
