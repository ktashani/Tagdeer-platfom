import MerchantShell from './MerchantShell';

export const metadata = {
    applicationName: 'تقدير للأعمال | Tagdeer Business',
    title: {
        default: 'تقدير للأعمال | Tagdeer Business',
        template: '%s — تقدير للأعمال',
    },
    description: 'بوابة التاجر في تقدير — تابع مؤشر القَدْر وأدر حملات الكوبونات والردود على العملاء.',
    manifest: '/merchant.webmanifest',
    robots: {
        index: false,
        follow: false,
    },
    appleWebApp: {
        capable: true,
        title: 'تقدير للأعمال',
        statusBarStyle: 'default',
    },
    icons: {
        icon: [
            { url: '/icons/merchant-icon-192.png', sizes: '192x192', type: 'image/png' },
            { url: '/icons/merchant-icon-512.png', sizes: '512x512', type: 'image/png' },
        ],
        apple: [
            { url: '/icons/merchant-apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
        ],
    },
};

export default function MerchantLayout({ children }) {
    return <MerchantShell>{children}</MerchantShell>;
}
