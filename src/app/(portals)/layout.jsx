'use client';

import React from 'react';
import { useTagdeer } from '@/context/TagdeerContext';
import { usePathname } from 'next/navigation';
import { Toast } from '@/components/Toast';
import { useDocumentDirection } from '@/hooks/useDocumentDirection';

function isAdminSurface(pathname) {
    if (pathname?.startsWith('/admin')) return true;
    return typeof window !== 'undefined' && window.location.hostname.startsWith('admin.');
}

export default function PortalsLayout({ children }) {
    const { isRTL, lang, toastMessage, setToastMessage } = useTagdeer();
    const pathname = usePathname();
    // U1: the merchant portal follows the chosen language; the admin portal is English-only and stays LTR.
    useDocumentDirection(isAdminSurface(pathname) ? null : lang);

    return (
        <div
            className={`min-h-screen flex flex-col font-sans bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-200 ${isRTL ? 'text-right' : 'text-left'}`}
            dir={isRTL ? 'rtl' : 'ltr'}
        >
            <main className="flex-grow">
                {children}
            </main>

            <Toast message={toastMessage} onClose={() => setToastMessage('')} />
        </div>
    );
}
