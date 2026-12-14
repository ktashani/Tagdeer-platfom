import AdminShell from './AdminShell';

export const metadata = {
    applicationName: 'Tagdeer Admin',
    title: {
        default: 'Tagdeer Admin Portal',
        template: '%s — Tagdeer Admin',
    },
    description: 'Mobile-friendly administration portal for the Tagdeer platform',
    manifest: '/admin.webmanifest',
    robots: { index: false, follow: false },
    appleWebApp: {
        capable: true,
        title: 'Tagdeer Admin',
        statusBarStyle: 'black-translucent',
    },
    icons: {
        icon: [
            { url: '/icons/admin-icon-192.png', sizes: '192x192', type: 'image/png' },
            { url: '/icons/admin-icon-512.png', sizes: '512x512', type: 'image/png' },
        ],
        apple: [
            { url: '/icons/admin-apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
        ],
    },
};

export default function AdminLayout({ children }) {
    return <AdminShell>{children}</AdminShell>;
}
