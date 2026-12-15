import '../app/globals.css';
import { Readex_Pro } from 'next/font/google';
import { TagdeerProvider } from '../context/TagdeerContext';
import GoogleAnalytics from '@/components/analytics/GoogleAnalytics';
import { STALE_CSS_GUARD_SCRIPT } from '@/lib/staleCssGuard';
import {
    buildOrganizationJsonLd,
    buildSiteNavigationJsonLd,
    buildWebsiteJsonLd,
    getSiteUrl,
    serializeJsonLd,
} from '@/lib/seo';

// Readex Pro: one variable file holds every weight (about 22 KB for Arabic).
// next/font downloads it at build time and serves it from our own domain,
// so visitors never call Google and no font flashes in late.
const readexPro = Readex_Pro({
    subsets: ['arabic', 'latin'],
    display: 'swap',
    variable: '--font-readex',
});

const siteUrl = getSiteUrl();
const isNonProdSite = siteUrl.includes('staging.') || siteUrl.includes('.vercel.app');
const googleVerification =
    process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION || 'MlGJ3Bj1HpfNlL97Pu57slChopPSNnXUNvI2p-W_Yrc';
const defaultOgImage = `${siteUrl}/api/og?name=${encodeURIComponent('تقدير ليبيا')}&region=${encodeURIComponent('ليبيا')}&category=${encodeURIComponent('سجل الثقة الموثّق')}`;

export const viewport = {
    width: 'device-width',
    initialScale: 1,
    viewportFit: 'cover',
    themeColor: '#059669',
};

export const metadata = {
    metadataBase: new URL(siteUrl),
    applicationName: 'تقدير ليبيا | Tagdeer Libya',
    manifest: '/site.webmanifest',
    appleWebApp: {
        capable: true,
        title: 'تقدير ليبيا',
        statusBarStyle: 'default',
    },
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
        'مطاعم عالمية في ليبيا',
        'تقييم مصحات طرابلس',
        'تقييم عيادات بنغازي',
        'أفضل صالونات التجميل طرابلس',
        'سبا سيدات طرابلس وبنغازي',
        'عيادات تجميل وجلدية ليبيا',
        'دليل العروس الليبية سوق الذهب',
        'السياحة في ليبيا مواقع اليونسكو',
        'مؤشر القَدْر',
        'شركات الشحن ليبيا',
        'تقييم المصارف الليبية',
        'Tagdeer Libya',
        'Libya travel guide',
        'what to do in Tripoli Libya',
        'best cafes restaurants Tripoli Benghazi',
        'UNESCO World Heritage Sites Libya',
        'best beauty salons spas Tripoli Libya',
        'Gader Index Libya',
    ],
    // No site-wide canonical: every indexable page sets its own (a canonical here would be
    // inherited by pages without one and point Google at the home page instead).
    openGraph: {
        type: 'website',
        locale: 'ar_LY',
        alternateLocale: ['en_US'],
        url: siteUrl,
        siteName: 'تقدير ليبيا | Tagdeer Libya',
        title: 'تقدير ليبيا — أعطيهم تقديرك، واكسب قدرك',
        description:
            'اطلع على مؤشر القَدْر وتجارب العملاء الحقيقية لأشهر الشركات، المقاهي، المطاعم، المصحات، صالونات التجميل، ومعالم اليونسكو في ليبيا قبل ما تدفع.',
        images: [{ url: defaultOgImage, width: 1200, height: 630, alt: 'تقدير ليبيا — مؤشر القَدْر' }],
    },
    twitter: {
        card: 'summary_large_image',
        title: 'تقدير ليبيا — سجل الثقة الموثّق',
        description: 'تقييمات حقيقية وموثّقة للشركات، المقاهي، المطاعم، صالونات التجميل والسياحة في ليبيا عبر مؤشر القَدْر.',
        images: [defaultOgImage],
    },
    other: {
        'geo.region': 'LY',
        'geo.placename': 'Tripoli, Libya',
        'geo.position': '32.8872;13.1913',
        ICBM: '32.8872, 13.1913',
    },
    ...(googleVerification && !isNonProdSite ? { verification: { google: googleVerification } } : {}),
};

export default function RootLayout({ children }) {
    const websiteJsonLd = buildWebsiteJsonLd();
    const orgJsonLd = buildOrganizationJsonLd();
    const navJsonLd = buildSiteNavigationJsonLd();

    return (
        // overflow-x hidden on <html> (it applies to the whole screen): nothing on
        // the page may be wider than the phone, so iOS never shrinks the page to
        // fit. <body> uses clip, not hidden, so the sticky header keeps working.
        // Kept inline so it holds even when the CSS file fails to load.
        <html lang="ar" className={readexPro.variable} suppressHydrationWarning style={{ overflowX: 'hidden' }}>
            <body suppressHydrationWarning style={{ overflowX: 'clip' }}>
                {/* Reloads once if an installed app brought back an old page whose stylesheet is gone. */}
                <script dangerouslySetInnerHTML={{ __html: STALE_CSS_GUARD_SCRIPT }} />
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
                <GoogleAnalytics />
            </body>
        </html>
    );
}
