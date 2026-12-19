import { Suspense } from 'react';
import { createClient } from '@supabase/supabase-js';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import Script from 'next/script';
import { InstagramBlock } from './SocialEmbeds';
import StorefrontLiveScore from './StorefrontLiveScore';
import { InlineReviewBlock } from './InlineReviewBlock';
import RelatedBusinessesSection, { RelatedBusinessesSkeleton } from './RelatedBusinessesSection';
import {
    Store, MapPin, Phone, Globe, ShieldCheck,
    MessageCircle, Instagram, Facebook, ChevronLeft, ChevronRight,
    AlertTriangle, Info, Sparkles, HelpCircle, Landmark, Navigation as NavigationIcon, Camera
} from 'lucide-react';
import StorefrontGalleryUI from '@/components/consumer/StorefrontGalleryUI';
import StorefrontProductsUI from '@/components/consumer/StorefrontProductsUI';
import WhatsAppShareButton from '@/components/consumer/WhatsAppShareButton';
import ReportListingButton from '@/components/consumer/ReportListingButton';
import StampCardOffer from '@/components/consumer/StampCardOffer';
import PromotionOffers from '@/components/consumer/PromotionOffers';
import BusinessDraws from '@/components/consumer/BusinessDraws';
import FollowButton from '@/components/consumer/FollowButton';
import {
    buildFaqJsonLd,
    buildStorefrontBreadcrumbJsonLd,
    buildStorefrontFaqItems,
    buildStorefrontJsonLd,
    buildStorefrontMetadata,
    getSiteUrl,
    sanitizeTrackingIds,
    serializeJsonLd,
} from '@/lib/seo';
import { resolveCategoryByDbName, resolveRegionByDbName } from '@/lib/seoTaxonomy';
import { formatBusinessLocation } from '@/lib/locationDisplay';

// Supabase Server Client
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const supabase = createClient(supabaseUrl, supabaseAnonKey);

// ISR: revalidate every 60 seconds
export const revalidate = 60;

// ─── Bilingual Labels ────────────────────────────────────────
const labels = {
    en: {
        recommend: 'Recommend',
        complain: 'Complain',
        gaderScore: 'Gader Index',
        gallery: 'Gallery',
        products: 'Products',
        communityReviews: 'Community Tagdeer',
        rateExperience: 'Rate Your Experience',
        rateDesc: 'Help {name} improve by leaving a verified public tagdeer through Tagdeer.',
        leaveReview: 'Share Your Tagdeer',
        callNow: 'Call Now',
        directions: 'Directions',
        whatsapp: 'WhatsApp',
        poweredBy: 'Powered by',
        recommended: 'Recommended',
        complained: 'Complained',
        like: 'Like',
        dislike: 'Dislike',
        menu: 'Menu',
        call: 'Call',
        socialConnect: 'Connect With Us',
        noLogsYet: 'No logs have been added for this business yet.',
        faqTitle: 'Frequently Asked Questions',
        relatedTitle: 'Similar Businesses',
        home: 'Home',
        firstTagdeerTitle: 'Have you dealt with {name}?',
        firstTagdeerDesc: 'Be the first to share your real Tagdeer and help others in {region} decide before they pay.',
        firstTagdeerCta: 'Give Your Tagdeer Now',
    },
    ar: {
        recommend: 'أنصح به',
        complain: 'لا أنصح به',
        gaderScore: 'مؤشر القَدْر',
        gallery: 'المعرض',
        products: 'المنتجات',
        communityReviews: 'تجارب المجتمع',
        rateExperience: 'شاركنا تقديرك',
        rateDesc: 'ساعد {name} على التحسن بترك تقييم موثق عبر تقدير.',
        leaveReview: 'أضف تقديرك',
        callNow: 'اتصل الآن',
        directions: 'الاتجاهات',
        whatsapp: 'واتساب',
        poweredBy: 'مدعوم بواسطة',
        recommended: 'أنصح به',
        complained: 'لا أنصح به',
        like: 'أعجبني',
        dislike: 'لم يعجبني',
        menu: 'القائمة',
        call: 'اتصل',
        socialConnect: 'تواصل معنا',
        noLogsYet: 'لم تتم إضافة أي تجارب لهذا النشاط بعد.',
        faqTitle: 'أسئلة شائعة',
        relatedTitle: 'أنشطة مشابهة',
        home: 'الرئيسية',
        firstTagdeerTitle: 'هل سبق لك التعامل مع {name}؟',
        firstTagdeerDesc: 'كن أول من يشارك تقديره الحقيقي ويساعد الآخرين {regionIn} قبل ما يدفعوا.',
        firstTagdeerCta: 'أعطِ تقديرك الآن',
    },
};

// ─── SEO Metadata ────────────────────────────────────────────
export async function generateMetadata({ params, searchParams }) {
    const slug = (await params).slug;
    const lang = (await searchParams)?.lang === 'en' ? 'en' : 'ar';

    const { data: storefront } = await supabase
        .from('storefronts')
        .select(`description, seo_metadata, businesses ( name, category, region, neighborhood, display_score, recommends, complains )`)
        .eq('slug', slug)
        .eq('status', 'published')
        .maybeSingle();

    if (!storefront) {
        return {
            title: lang === 'en' ? 'Business Not Found | Tagdeer' : 'النشاط غير موجود | تقدير',
            robots: { index: false, follow: true },
        };
    }

    return buildStorefrontMetadata({
        slug,
        storefront,
        business: storefront.businesses,
        lang,
    });
}

// ─── Helper Functions ──────────────────────────────────────────
const ensureAbsoluteUrl = (url) => {
    if (!url) return '';
    if (url.startsWith('http://') || url.startsWith('https://')) return url;
    return `https://${url}`;
};

// ─── Page Component ──────────────────────────────────────────
export default async function PublicStorefront({ params, searchParams }) {
    const slug = (await params).slug;
    const lang = (await searchParams)?.lang === 'en' ? 'en' : 'ar';
    const t = labels[lang];
    const isRTL = lang === 'ar';

    const { data: storefront, error } = await supabase
        .from('storefronts')
        .select(`
            *,
            businesses (
                id, name, category, region, neighborhood, external_url, website, google_maps_url, recommends, complains, display_score, claimed_by,
                feature_allocations ( feature_type, status ),
                logs ( id, interaction_type, reason_text, created_at, profile_id, fingerprint, helpful_votes, unhelpful_votes, weight, is_flagged )
            ),
            catalog_items ( id, name, description, price, image_url, category, sku, is_active, likes, dislikes, display_order )
        `)
        .eq('slug', slug)
        .eq('status', 'published')
        .order('created_at', { foreignTable: 'businesses.logs', ascending: false })
        .limit(10, { foreignTable: 'businesses.logs' })
        .maybeSingle();

    if (error || !storefront || !storefront.businesses) {
        if (error) console.error('PublicStorefront Error:', error);
        notFound();
    }

    const business = storefront.businesses;
    const theme = storefront.theme_config || { primaryColor: '#10b981', secondaryColor: '#0f172a' };
    const contacts = storefront.contact_overrides || {};
    const seo = storefront.seo_metadata || {};
    const { metaPixelId, googleAdsId, gtmId } = sanitizeTrackingIds(seo);
    const regionInfo = resolveRegionByDbName(business.region);
    const categoryInfo = resolveCategoryByDbName(business.category);
    const location = formatBusinessLocation({
        region: business.region,
        neighborhood: business.neighborhood,
        seoMetadata: seo,
        contextRegion: null,
        lang,
    });
    const englishAlias =
        typeof seo.english_name === 'string' &&
        seo.english_name.trim() &&
        !business.name.toLowerCase().includes(seo.english_name.trim().toLowerCase())
            ? seo.english_name.trim()
            : null;

    // Exclude flagged logs from public display and JSON-LD
    const recentLogs = (business.logs || [])
        .filter((l) => !l.is_flagged)
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
        .slice(0, 10);

    const hasTrustShield = business.feature_allocations?.some(
        (f) => f.feature_type === 'shield' && f.status === 'active'
    );

    const products = (storefront.catalog_items || [])
        .filter((item) => item.is_active)
        .sort((a, b) => (a.display_order || 0) - (b.display_order || 0));

    const groupedProducts = products.reduce((acc, item) => {
        const cat = item.category || (isRTL ? 'عام' : 'General');
        if (!acc[cat]) acc[cat] = [];
        acc[cat].push(item);
        return acc;
    }, {});

    const langSuffix = isRTL ? '' : '?lang=en';
    const displayPrimaryName = !isRTL && englishAlias ? englishAlias : business.name;
    const displaySecondaryName = !isRTL && englishAlias ? business.name : englishAlias;
    const displayDescription = !isRTL && seo.description_en ? seo.description_en : storefront.description;
    const isUnesco = Boolean(seo.is_unesco);
    const gettingThereText = isRTL ? seo.getting_there_ar : seo.getting_there_en;
    const bannerPhotoCredit = seo.photo_credit || null;

    const mapsUrl =
        business.google_maps_url ||
        `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
            [englishAlias || business.name, location.neighborhood, business.region || 'Libya', 'Libya'].filter(Boolean).join(', ')
        )}`;

    const totalVotes = (business.recommends || 0) + (business.complains || 0);
    const gaderScore =
        business.display_score != null && totalVotes > 0
            ? Math.round(business.display_score)
            : totalVotes > 0
                ? Math.round(((business.recommends || 0) / totalVotes) * 100)
                : null;

    // Structured Data (LocalBusiness/subtype + BreadcrumbList + FAQPage)
    const entityJsonLd = buildStorefrontJsonLd({
        slug,
        storefront,
        business,
        contacts: { ...contacts, website: contacts.website || business.website || business.external_url },
        gaderScore,
        totalVotes,
        logs: recentLogs,
    });
    const breadcrumbJsonLd = buildStorefrontBreadcrumbJsonLd({ slug, business, lang });
    const faqItems = buildStorefrontFaqItems({
        business,
        gaderScore,
        totalVotes,
        isClaimed: Boolean(business.claimed_by),
        lang,
    });
    const faqJsonLd = buildFaqJsonLd(faqItems);

    const BreadcrumbSep = isRTL ? ChevronLeft : ChevronRight;
    const websiteUrl = contacts.website || business.website || business.external_url;

    return (
        <div className="min-h-screen bg-[#f0f2f5] dark:bg-black/95 pb-28 md:pb-20" dir={isRTL ? 'rtl' : 'ltr'}>
            {/* Structured Data JSON-LD */}
            <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(entityJsonLd) }} />
            <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbJsonLd) }} />
            {faqJsonLd && (
                <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(faqJsonLd) }} />
            )}

            {/* ─── Tracking Pixels (strictly validated against XSS) ──── */}
            {metaPixelId && (
                <Script id="fb-pixel" strategy="afterInteractive">{`
                    !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?
                    n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;
                    n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;
                    t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}
                    (window,document,'script','https://connect.facebook.net/en_US/fbevents.js');
                    fbq('init','${metaPixelId}');fbq('track','PageView');
                `}</Script>
            )}
            {googleAdsId && (
                <>
                    <Script src={`https://www.googletagmanager.com/gtag/js?id=${googleAdsId}`} strategy="afterInteractive" />
                    <Script id="gtag-ads">{`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${googleAdsId}');`}</Script>
                </>
            )}
            {gtmId && !googleAdsId && (
                <>
                    <Script src={`https://www.googletagmanager.com/gtag/js?id=${gtmId}`} strategy="afterInteractive" />
                    <Script id="gtag-gtm">{`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${gtmId}');`}</Script>
                </>
            )}

            {/* ─── Banner ────────────────────────────────────── */}
            <div
                className="w-full h-56 md:h-72 bg-slate-200 dark:bg-slate-800 relative"
                style={{
                    backgroundImage: storefront.banner_url ? `url(${storefront.banner_url})` : 'none',
                    backgroundSize: 'cover',
                    backgroundPosition: 'center',
                }}
            >
                <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
                {bannerPhotoCredit?.sourceUrl && (
                    <a
                        href={bannerPhotoCredit.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="absolute bottom-3 end-3 z-20 max-w-[55%] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-950/75 hover:bg-slate-950/90 text-white/90 text-xs font-medium backdrop-blur-sm transition-colors"
                    >
                        <Camera className="w-3 h-3 text-amber-300 shrink-0" aria-hidden="true" />
                        <span className="truncate">
                            {isRTL
                                ? `تصوير: ${bannerPhotoCredit.authorAr || bannerPhotoCredit.author} (${bannerPhotoCredit.license})`
                                : `Photo: ${bannerPhotoCredit.author} (${bannerPhotoCredit.license})`}
                        </span>
                    </a>
                )}
                <div className="max-w-3xl mx-auto h-full relative px-4 md:px-8">
                    <div className="absolute -bottom-12 start-4 md:start-8 w-28 h-28 md:w-32 md:h-32 rounded-full border-4 border-[#f0f2f5] dark:border-black/95 bg-white dark:bg-slate-800 overflow-hidden shadow-md flex items-center justify-center z-10">
                        {storefront.logo_url ? (
                            <img
                                src={storefront.logo_url}
                                width={128}
                                height={128}
                                loading="eager"
                                fetchPriority="high"
                                decoding="async"
                                className="w-full h-full object-cover"
                                alt={`${business.name} Logo`}
                            />
                        ) : (
                            <Store className="w-12 h-12 text-slate-300" aria-hidden="true" />
                        )}
                    </div>
                </div>
            </div>

            <div className="max-w-3xl mx-auto px-4 md:px-8 pt-16">
                {/* ─── Semantic Breadcrumb Nav + Language Switcher ─── */}
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <nav aria-label="Breadcrumb">
                    <ol className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                        <li>
                            <Link href="/" className="hover:text-emerald-600 transition-colors">
                                {t.home}
                            </Link>
                        </li>
                        <li aria-hidden="true">
                            <BreadcrumbSep className="w-3.5 h-3.5" />
                        </li>
                        <li>
                            <Link
                                href={`/discover/${regionInfo.slug}${langSuffix}`}
                                className="hover:text-emerald-600 transition-colors"
                            >
                                {isRTL ? regionInfo.ar : regionInfo.en}
                            </Link>
                        </li>
                        {categoryInfo && (
                            <>
                                <li aria-hidden="true">
                                    <BreadcrumbSep className="w-3.5 h-3.5" />
                                </li>
                                <li>
                                    <Link
                                        href={`/discover/${regionInfo.slug}/${categoryInfo.slug}${langSuffix}`}
                                        className="hover:text-emerald-600 transition-colors"
                                    >
                                        {isRTL ? categoryInfo.ar : categoryInfo.en}
                                    </Link>
                                </li>
                            </>
                        )}
                        <li aria-hidden="true">
                            <BreadcrumbSep className="w-3.5 h-3.5" />
                        </li>
                        <li aria-current="page" className="text-slate-700 dark:text-slate-200 font-semibold truncate max-w-[200px]">
                            {displayPrimaryName}
                        </li>
                    </ol>
                </nav>
                <Link
                    href={isRTL ? `/b/${slug}?lang=en` : `/b/${slug}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-emerald-400 text-xs font-bold transition-colors shadow-sm"
                >
                    <Globe className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                    <span>{isRTL ? 'English' : 'العربية'}</span>
                </Link>
                </div>

                {/* ─── Header ─────────────────────────────────── */}
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                    <div>
                        {isUnesco && (
                            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100 text-amber-950 border border-amber-300 text-xs font-black mb-2">
                                <Landmark className="w-3.5 h-3.5 text-amber-700" aria-hidden="true" />
                                <span>
                                    {isRTL
                                        ? `موقع تراث عالمي مسجّل في اليونسكو${seo.unesco_year ? ` (${seo.unesco_year})` : ''}`
                                        : `UNESCO World Heritage Site${seo.unesco_year ? ` (${seo.unesco_year})` : ''}`}
                                </span>
                            </div>
                        )}
                        <h1 className="text-3xl md:text-4xl font-black text-slate-900 dark:text-white flex items-center gap-2 flex-wrap">
                            <span>{displayPrimaryName}</span>
                            {hasTrustShield && (
                                <span aria-label="Receipt checks on: reviewers are verified" className="inline-flex pt-1">
                                    <ShieldCheck className="w-6 h-6 text-amber-500" aria-hidden="true" />
                                </span>
                            )}
                        </h1>
                        {displaySecondaryName && (
                            <p
                                className="text-sm font-semibold text-slate-500 dark:text-slate-400 mt-1"
                                lang={isRTL ? 'en' : 'ar'}
                                dir={isRTL ? 'ltr' : 'rtl'}
                            >
                                {displaySecondaryName}
                            </p>
                        )}
                        <div className="flex flex-wrap items-center gap-2.5 mt-2">
                            <span className="font-bold text-base" style={{ color: theme.primaryColor }}>
                                {isRTL
                                    ? (categoryInfo ? categoryInfo.ar : business.category)
                                    : (categoryInfo ? categoryInfo.en : business.category)}
                            </span>
                            <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">•</span>
                            <Link
                                href={`/discover/${regionInfo.slug}`}
                                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-sm font-semibold transition-colors ${
                                    location.neighborhood
                                        ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/60 hover:bg-emerald-100'
                                        : 'text-slate-600 dark:text-slate-300 hover:text-emerald-600'
                                }`}
                            >
                                <MapPin className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                                <span>{location.fullLabel}</span>
                            </Link>
                        </div>
                    </div>
                </div>

                {/* ─── Social CTA Bar ─────────────────────────── */}
                <div className="flex gap-2 items-center flex-wrap mt-5">
                    <FollowButton businessId={business.id} isRTL={isRTL} />
                    {contacts.phone && (
                        <a href={`tel:${contacts.phone}`} aria-label={t.callNow} className="p-2.5 rounded-full bg-white dark:bg-slate-900 shadow-sm border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:text-emerald-600 hover:border-emerald-300 transition-all">
                            <Phone className="w-5 h-5" aria-hidden="true" />
                        </a>
                    )}
                    {seo.whatsapp && (
                        <a href={`https://wa.me/${seo.whatsapp.replace(/\D/g, '')}`} target="_blank" rel="noopener noreferrer" aria-label={t.whatsapp} className="p-2.5 rounded-full bg-white dark:bg-slate-900 shadow-sm border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:text-green-600 hover:border-green-300 transition-all">
                            <MessageCircle className="w-5 h-5" aria-hidden="true" />
                        </a>
                    )}
                    {contacts.instagram && (
                        <a href={ensureAbsoluteUrl(contacts.instagram)} target="_blank" rel="noopener noreferrer" aria-label="Instagram" className="p-2.5 rounded-full bg-white dark:bg-slate-900 shadow-sm border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:text-pink-600 hover:border-pink-300 transition-all">
                            <Instagram className="w-5 h-5" aria-hidden="true" />
                        </a>
                    )}
                    {contacts.facebook && (
                        <a href={ensureAbsoluteUrl(contacts.facebook)} target="_blank" rel="noopener noreferrer" aria-label="Facebook" className="p-2.5 rounded-full bg-white dark:bg-slate-900 shadow-sm border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:text-blue-600 hover:border-blue-300 transition-all">
                            <Facebook className="w-5 h-5" aria-hidden="true" />
                        </a>
                    )}
                    {websiteUrl && (
                        <a href={ensureAbsoluteUrl(websiteUrl)} target="_blank" rel="noopener noreferrer" aria-label="Website" className="p-2.5 rounded-full bg-white dark:bg-slate-900 shadow-sm border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:text-indigo-600 hover:border-indigo-300 transition-all">
                            <Globe className="w-5 h-5" aria-hidden="true" />
                        </a>
                    )}
                    <a
                        href={mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs sm:text-sm shadow-sm transition-colors"
                    >
                        <NavigationIcon className="w-4 h-4" aria-hidden="true" />
                        <span>{t.directions}</span>
                    </a>
                    <WhatsAppShareButton
                        businessName={displayPrimaryName}
                        shareUrl={`${getSiteUrl()}/b/${slug}${langSuffix}`}
                        gaderScore={gaderScore}
                        lang={lang}
                    />
                </div>

                {/* ─── Description & How to Reach ──────────────── */}
                {displayDescription && (
                    <div className="mt-8 space-y-4">
                        <p className="text-slate-600 dark:text-slate-300 leading-relaxed text-lg whitespace-pre-wrap">
                            {displayDescription}
                        </p>
                        {gettingThereText && (
                            <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 p-4 flex items-start gap-3">
                                <NavigationIcon className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
                                <div className="space-y-1 text-sm">
                                    <p className="font-extrabold text-amber-950 dark:text-amber-200">
                                        {isRTL ? 'كيف تصل إلى هذا المعلم؟' : 'How to Reach This Landmark'}
                                    </p>
                                    <p className="text-amber-900/90 dark:text-amber-300/90 leading-relaxed">
                                        {gettingThereText}
                                    </p>
                                </div>
                            </div>
                        )}
                    </div>
                )}

                {/* ─── Zero-Log First-Tagdeer Hook (Converts Google Organic Landers) ─── */}
                {totalVotes === 0 && (
                    <div className="mt-6 rounded-2xl bg-gradient-to-l from-emerald-50 to-teal-50 dark:from-emerald-950/40 dark:to-teal-950/30 border border-emerald-200 dark:border-emerald-800/60 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="space-y-1">
                            <p className="font-extrabold text-emerald-900 dark:text-emerald-200 flex items-center gap-2">
                                <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                                {t.firstTagdeerTitle.replace('{name}', business.name)}
                            </p>
                            <p className="text-sm text-emerald-800/90 dark:text-emerald-300/80">
                                {t.firstTagdeerDesc
                                    .replace('{region}', isRTL ? regionInfo.ar : regionInfo.en)
                                    .replace('{regionIn}', regionInfo.arIn)}
                            </p>
                        </div>
                        <a
                            href="#storefront-vote-section"
                            className="shrink-0 inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-sm transition-colors"
                        >
                            {t.firstTagdeerCta}
                        </a>
                    </div>
                )}

                {/* ═══ LEGAL DISCLAIMER & REPORT PERSON-BASED RECORD ═══ */}
                <div className="mt-6 bg-slate-100 dark:bg-slate-800/50 rounded-xl p-4 border border-slate-200 dark:border-slate-700">
                    <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed flex items-start gap-2">
                        <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                        <span>
                            {isRTL ? (
                                <>
                                    منصة تقدير وسيط تقني محايد مخصّص للأنشطة التجارية والمؤسسات فقط (يُمنع إدراج الأشخاص الطبيعيين)، وتحتفظ بالحق في إزالة أي سجل مخالف أو تشهيري فور الإبلاغ عنه. التقديرات المعروضة تمثل آراء أصحابها وحدهم ويتحمل كاتبها كامل المسؤولية القانونية وفقاً{' '}
                                    <Link href="/terms" className="text-emerald-700 dark:text-emerald-400 underline font-semibold">لشروط الاستخدام وسياسة منع التشهير</Link>.
                                </>
                            ) : (
                                <>
                                    Tagdeer is a neutral technical intermediary strictly for commercial businesses and institutions (never real persons) and reserves the right to remove any violating or defamatory record upon reporting. Displayed evaluations represent sole user opinions under the author&apos;s exclusive legal responsibility per our{' '}
                                    <Link href="/terms" className="text-emerald-700 dark:text-emerald-400 underline font-semibold">Terms of Service &amp; Anti-Defamation Policy</Link>.
                                </>
                            )}
                        </span>
                    </p>
                    <ReportListingButton businessId={business.id} businessName={business.name} isRTL={isRTL} />
                </div>

                {/* Community listing notice for unclaimed businesses */}
                {!business.claimed_by && (
                    <div className="mt-3 bg-amber-50 dark:bg-amber-900/10 rounded-xl p-4 border border-amber-200 dark:border-amber-800">
                        <div className="flex items-start gap-2.5">
                            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
                            <div>
                                <p className="text-xs text-amber-700 dark:text-amber-400 leading-relaxed">
                                    {isRTL
                                        ? 'هذه القائمة مدرجة ضمن دليل الثقة المجتمعي. هل أنت صاحب أو مدير هذا النشاط؟ وثّق صفحتك مجاناً لإضافة أرقام التواصل الرسمية وإطلاق حملة كوبونات ولاء مجانية (حتى 25 كوبوناً) لجذب زوار جدد ورفع مبيعاتك.'
                                        : 'This listing is part of the Tagdeer community ledger. Own or manage this business? Claim your page for free to add official contacts, reply to customers, and launch a free 25-coupon loyalty campaign to attract new visitors.'}
                                </p>
                                <Link href={`/claim/${encodeURIComponent(slug)}${lang === 'en' ? '?lang=en' : ''}`} rel="nofollow" className="text-xs text-amber-800 dark:text-amber-300 font-bold hover:underline mt-1 inline-block">
                                    {isRTL ? 'وثّق نشاطك التجاري مجاناً ←' : 'Claim your business for free →'}
                                </Link>
                            </div>
                        </div>
                    </div>
                )}

                {/* ─── Action CTAs ────────────────────────────── */}
                <div className={`grid gap-3 sm:gap-4 mt-8 ${[contacts.phone, seo.whatsapp, websiteUrl && !contacts.phone, true].filter(Boolean).length === 1 ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'}`}>
                    {contacts.phone && (
                        <a
                            href={`tel:${contacts.phone}`}
                            className="py-3.5 sm:py-4 rounded-xl text-center text-white font-bold text-base sm:text-lg shadow-sm hover:opacity-90 transition-opacity flex items-center justify-center gap-2"
                            style={{ backgroundColor: theme.primaryColor }}
                        >
                            <Phone className="w-5 h-5" aria-hidden="true" /> {t.callNow}
                        </a>
                    )}
                    {seo.whatsapp && (
                        <a
                            href={`https://wa.me/${seo.whatsapp.replace(/\D/g, '')}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="py-3.5 sm:py-4 rounded-xl text-center bg-green-500 text-white font-bold text-base sm:text-lg shadow-sm hover:bg-green-600 transition-colors flex items-center justify-center gap-2"
                        >
                            <MessageCircle className="w-5 h-5" aria-hidden="true" /> {t.whatsapp}
                        </a>
                    )}
                    {websiteUrl && !contacts.phone && (
                        <a
                            href={ensureAbsoluteUrl(websiteUrl)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="py-3.5 sm:py-4 rounded-xl text-center bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-bold text-base sm:text-lg shadow-sm hover:opacity-90 transition-opacity flex items-center justify-center gap-2"
                        >
                            <Globe className="w-5 h-5" aria-hidden="true" /> {isRTL ? 'الموقع الرسمي' : 'Official Website'}
                        </a>
                    )}
                    <a
                        href={mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="py-3.5 sm:py-4 rounded-xl text-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-white font-bold text-base sm:text-lg shadow-sm hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors flex items-center justify-center gap-2"
                    >
                        <MapPin className="w-5 h-5" aria-hidden="true" /> {t.directions}
                    </a>
                </div>

                {/* ─── Community Trust & Rating — LIVE via Realtime ── */}
                <StorefrontLiveScore
                    initialBusiness={business}
                    initialLogs={recentLogs || []}
                    isRTL={isRTL}
                    theme={theme}
                    labels={{ ...t, rateDesc: t.rateDesc.replace('{name}', business.name) }}
                />

                {/* ─── Stamp cards, promotions & verified draws ── */}
                <BusinessDraws businessId={business.id} isRTL={isRTL} />
                <PromotionOffers businessId={business.id} isRTL={isRTL} />
                <StampCardOffer businessId={business.id} isRTL={isRTL} />

                {/* ─── Inline Review Block (remains separate for vote form) ── */}
                <div id="storefront-vote-section" className="mt-4 [&>div]:shadow-none [&>div]:border-0 [&>div]:p-0 [&>div]:rounded-none">
                    <InlineReviewBlock businessId={business.id} business={business} isRTL={isRTL} theme={theme} />
                </div>

                {/* ─── Products & Services ────────────────────── */}
                <StorefrontProductsUI
                    title={t.products}
                    allProducts={products}
                    groupedProducts={groupedProducts}
                    theme={theme}
                    isRTL={isRTL}
                />

                {/* ─── Gallery ─────────────────────────────────── */}
                <StorefrontGalleryUI
                    title={t.gallery}
                    images={storefront.gallery_urls || storefront.gallery_images || []}
                    theme={theme}
                    isRTL={isRTL}
                />

                {/* ─── Social Connect Section ─────────────────── */}
                {contacts.instagram && (
                    <section className="mt-12" aria-labelledby="social-connect-heading">
                        <h2 id="social-connect-heading" className="text-2xl font-black mb-6 flex items-center gap-3">
                            <span className="w-2 h-8 rounded-full" style={{ backgroundColor: theme.primaryColor }} />
                            {t.socialConnect}
                        </h2>
                        <div className="max-w-md mx-auto">
                            <InstagramBlock url={ensureAbsoluteUrl(contacts.instagram)} isRTL={isRTL} />
                        </div>
                    </section>
                )}

                {/* ─── Native HTML FAQ Accordion (Matches FAQPage JSON-LD) ─── */}
                <section className="mt-12" aria-labelledby="storefront-faq-heading">
                    <h2 id="storefront-faq-heading" className="text-2xl font-black text-slate-900 dark:text-white mb-4 flex items-center gap-2.5">
                        <HelpCircle className="w-6 h-6 text-emerald-600 shrink-0" aria-hidden="true" />
                        <span>{t.faqTitle}</span>
                    </h2>
                    <div className="space-y-3">
                        {faqItems.map((item, idx) => (
                            <details
                                key={idx}
                                name="storefront-faq"
                                open={idx === 0}
                                className="group bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm"
                            >
                                <summary className="cursor-pointer font-bold text-slate-900 dark:text-white text-sm md:text-base list-none flex items-center justify-between gap-3">
                                    <span>{item.q}</span>
                                    <span className="text-emerald-600 font-black transition-transform group-open:rotate-45" aria-hidden="true">+</span>
                                </summary>
                                <p className="mt-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                                    {item.a}
                                </p>
                            </details>
                        ))}
                    </div>
                </section>

                {/* ─── Related Businesses Internal SEO Cross-Links (Streamed via Suspense — zero waterfall) ─── */}
                <Suspense fallback={<RelatedBusinessesSkeleton />}>
                    <RelatedBusinessesSection
                        businessId={business.id}
                        businessCategory={business.category}
                        businessRegion={business.region}
                        categoryInfo={categoryInfo}
                        regionInfo={regionInfo}
                        isRTL={isRTL}
                        relatedTitle={t.relatedTitle}
                    />
                </Suspense>
            </div>

            {/* ─── Tagdeer Branding ───────────────────────────── */}
            <div className="mt-20 pb-8 text-center">
                <Link href="/" className="inline-flex flex-col items-center gap-1 opacity-60 hover:opacity-100 transition-opacity">
                    <span className="text-xs font-semibold tracking-widest uppercase text-slate-400">{t.poweredBy}</span>
                    <span className="font-black text-xl tracking-tighter text-slate-900 dark:text-white">TAGDEER</span>
                </Link>
            </div>

            {/* ─── Mobile Sticky Footer (with iOS Safe Area Inset) ──── */}
            <div className="fixed bottom-0 inset-x-0 px-4 pt-3 pb-[max(0.875rem,env(safe-area-inset-bottom))] bg-white/90 dark:bg-slate-900/90 backdrop-blur-xl border-t border-slate-200 dark:border-slate-800 md:hidden z-50">
                <div className="flex gap-2.5 max-w-sm mx-auto">
                    {contacts.phone && (
                        <a
                            href={`tel:${contacts.phone}`}
                            className="flex-1 min-h-[46px] py-3 rounded-xl text-center text-white font-bold shadow-md hover:opacity-90 flex items-center justify-center gap-1.5 text-sm"
                            style={{ backgroundColor: theme.primaryColor }}
                        >
                            <Phone className="w-4 h-4 shrink-0" aria-hidden="true" /> {t.call}
                        </a>
                    )}
                    {seo.whatsapp && (
                        <a
                            href={`https://wa.me/${seo.whatsapp.replace(/\D/g, '')}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={t.whatsapp}
                            className="min-w-[48px] min-h-[46px] px-3.5 py-3 rounded-xl text-center bg-green-500 text-white font-bold shadow-md hover:bg-green-600 flex items-center justify-center"
                        >
                            <MessageCircle className="w-5 h-5" aria-hidden="true" />
                        </a>
                    )}
                    <a
                        href="#storefront-vote-section"
                        className="flex-1 min-h-[46px] py-3 px-3 rounded-xl text-center bg-emerald-600 text-white font-bold shadow-md hover:bg-emerald-700 flex items-center justify-center gap-1.5 text-sm"
                    >
                        {t.leaveReview}
                    </a>
                    <a
                        href={mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={t.directions}
                        className="min-w-[48px] min-h-[46px] px-3.5 py-3 rounded-xl text-center bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-white font-bold shadow-sm flex items-center justify-center"
                    >
                        <MapPin className="w-5 h-5" aria-hidden="true" />
                    </a>
                </div>
            </div>
        </div>
    );
}
