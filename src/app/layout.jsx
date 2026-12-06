import '../app/globals.css';
import { TagdeerProvider } from '../context/TagdeerContext';
import { buildWebsiteJsonLd, getSiteUrl, serializeJsonLd } from '@/lib/seo';

const siteUrl = getSiteUrl();
const isNonProdSite = siteUrl.includes('staging.') || siteUrl.includes('.vercel.app');
const googleVerification = process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION || undefined;

export const metadata = {
    metadataBase: new URL(siteUrl),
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
          },
    title: {
        default: 'تقدير ليبيا | تقييم الشركات، المصحات، المصارف والمطاعم — مؤشر القَدْر',
        template: '%s',
    },
    description:
        'أعطيهم تقديرك، واكسب قدرك — سجل الثقة الليبي الموثّق لتقييم الشركات، المصحات والعيادات، المصارف، شركات الشحن، الطيران والمطاعم في طرابلس وبنغازي ومصراتة عبر مؤشر القَدْر.',
    keywords: [
        'تقدير ليبيا',
        'تقييم شركات ليبيا',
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
        siteName: 'تقدير | Tagdeer Libya',
        title: 'تقدير ليبيا — أعطيهم تقديرك، واكسب قدرك',
        description:
            'اطلع على مؤشر القَدْر وتجارب العملاء الحقيقية لأشهر الشركات، المصحات، المصارف، وشركات الشحن في ليبيا قبل ما تدفع.',
    },
    twitter: {
        card: 'summary_large_image',
        title: 'تقدير ليبيا — سجل الثقة الموثّق',
        description: 'تقييمات حقيقية وموثّقة للشركات والخدمات في ليبيا عبر مؤشر القَدْر.',
    },
    ...(googleVerification ? { verification: { google: googleVerification } } : {}),
};

export default function RootLayout({ children }) {
    const websiteJsonLd = buildWebsiteJsonLd();

    return (
        <html lang="ar" suppressHydrationWarning>
            <body suppressHydrationWarning>
                <script
                    type="application/ld+json"
                    dangerouslySetInnerHTML={{ __html: serializeJsonLd(websiteJsonLd) }}
                />
                <TagdeerProvider>
                    {children}
                </TagdeerProvider>
            </body>
        </html>
    );
}
