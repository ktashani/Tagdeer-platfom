import '../app/globals.css';
import { TagdeerProvider } from '../context/TagdeerContext';
import {
    buildOrganizationJsonLd,
    buildSiteNavigationJsonLd,
    buildWebsiteJsonLd,
    getSiteUrl,
    serializeJsonLd,
} from '@/lib/seo';

const siteUrl = getSiteUrl();
const isNonProdSite = siteUrl.includes('staging.') || siteUrl.includes('.vercel.app');
const googleVerification = process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION || undefined;
const defaultOgImage = `${siteUrl}/api/og?name=${encodeURIComponent('تقدير ليبيا')}&region=${encodeURIComponent('ليبيا')}&category=${encodeURIComponent('سجل الثقة الموثّق')}`;

export const viewport = {
    themeColor: '#059669',
};

export const metadata = {
    metadataBase: new URL(siteUrl),
    applicationName: 'تقدير ليبيا | Tagdeer Libya',
    manifest: '/site.webmanifest',
    icons: {
        icon: [
            { url: '/favicon.ico', sizes: 'any' },
            { url: '/icon.svg', type: 'image/svg+xml' },
            { url: '/favicon-48x48.png', sizes: '48x48', type: 'image/png' },
            { url: '/icon-96x96.png', sizes: '96x96', type: 'image/png' },
            { url: '/icon-192x192.png', sizes: '192x192', type: 'image/png' },
        ],
        shortcut: ['/favicon.ico'],
        apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
    },
    robots: isNonProdSite
        ? {
              index: false,
              follow: false,
              nocache: true,
              googleBot: { index: false, follow: false, noimageindex: true },
          }
        : {
              index: true,
              follow: true,
              googleBot: {
                  index: true,
                  follow: true,
                  'max-image-preview': 'large',
                  'max-snippet': -1,
                  'max-video-preview': -1,
              },
          },
    title: {
        default: 'تقدير ليبيا | تقييم الشركات، المصحات، المصارف والمطاعم — مؤشر القَدْر',
        template: '%s',
    },
    description:
        'أعطيهم تقديرك، واكسب قدرك — سجل الثقة الليبي الموثّق لتقييم الشركات، المصحات والعيادات، المصارف، شركات الشحن، الطيران، المقاهي والمطاعم في طرابلس وبنغازي ومصراتة عبر مؤشر القَدْر.',
    keywords: [
        'تقدير ليبيا',
        'تقييم شركات ليبيا',
        'أفضل مقاهي طرابلس',
        'أفضل مطاعم طرابلس وبنغازي',
        'تقييم مصحات طرابلس',
        'تقييم عيادات بنغازي',
        'مؤشر القَدْر',
        'شركات الشحن ليبيا',
        'تقييم المصارف الليبية',
        'Tagdeer Libya',
    ],
    alternates: {
        canonical: siteUrl,
    },
    openGraph: {
        type: 'website',
        locale: 'ar_LY',
        url: siteUrl,
        siteName: 'تقدير ليبيا | Tagdeer Libya',
        title: 'تقدير ليبيا — أعطيهم تقديرك، واكسب قدرك',
        description:
            'اطلع على مؤشر القَدْر وتجارب العملاء الحقيقية لأشهر الشركات، المقاهي، المطاعم، المصحات، والمصارف في ليبيا قبل ما تدفع.',
        images: [{ url: defaultOgImage, width: 1200, height: 630, alt: 'تقدير ليبيا — مؤشر القَدْر' }],
    },
    twitter: {
        card: 'summary_large_image',
        title: 'تقدير ليبيا — سجل الثقة الموثّق',
        description: 'تقييمات حقيقية وموثّقة للشركات، المقاهي، المطاعم والخدمات في ليبيا عبر مؤشر القَدْر.',
        images: [defaultOgImage],
    },
    ...(googleVerification ? { verification: { google: googleVerification } } : {}),
};

export default function RootLayout({ children }) {
    const websiteJsonLd = buildWebsiteJsonLd();
    const orgJsonLd = buildOrganizationJsonLd();
    const navJsonLd = buildSiteNavigationJsonLd();

    return (
        <html lang="ar" suppressHydrationWarning>
            <body suppressHydrationWarning>
                <script
                    type="application/ld+json"
                    dangerouslySetInnerHTML={{ __html: serializeJsonLd(websiteJsonLd) }}
                />
                <script
                    type="application/ld+json"
                    dangerouslySetInnerHTML={{ __html: serializeJsonLd(orgJsonLd) }}
                />
                <script
                    type="application/ld+json"
                    dangerouslySetInnerHTML={{ __html: serializeJsonLd(navJsonLd) }}
                />
                <TagdeerProvider>
                    {children}
                </TagdeerProvider>
            </body>
        </html>
    );
}
