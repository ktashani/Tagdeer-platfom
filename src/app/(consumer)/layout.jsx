import ConsumerShell from './ConsumerShell';

export const metadata = {
    manifest: '/site.webmanifest',
    appleWebApp: {
        capable: true,
        title: 'تقدير ليبيا',
        statusBarStyle: 'default',
    },
};

export default function ConsumerLayout({ children }) {
    return <ConsumerShell>{children}</ConsumerShell>;
}
