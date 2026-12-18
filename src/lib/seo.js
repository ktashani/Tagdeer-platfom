/**
 * SEO & Structured Data helpers for Tagdeer Libya.
 * Builds Google-crawlable Schema.org JSON-LD (LocalBusiness/subtype with Gader Index
 * AggregateRating, BreadcrumbList, FAQPage, ItemList, WebSite SearchAction),
 * high-CTR Arabic-default metadata, and safe serialization preventing </script> injection.
 */

import {
    getRegionGeoCoordinates,
    getSchemaTypeForBusiness,
    resolveCategoryByDbName,
    resolveRegionByDbName,
} from './seoTaxonomy';
import { extractCleanNeighborhood, formatBusinessLocation } from './locationDisplay';

export function getSiteUrl() {
    const rootDomain = process.env.NEXT_PUBLIC_ROOT_DOMAIN || 'tagdeer.app';
    if (rootDomain.startsWith('http://') || rootDomain.startsWith('https://')) {
        return rootDomain.replace(/\/$/, '');
    }
    const protocol = rootDomain.includes('localhost') || rootDomain.includes('127.0.0.1') ? 'http' : 'https';
    return `${protocol}://${rootDomain.replace(/\/$/, '')}`;
}

/**
 * Generates Arabic-first, search-intent optimized metadata for /b/[slug] storefronts.
 * Targets high-volume Libyan Google queries ("تقييم ...", "آراء وتجارب ...", "مؤشر القَدْر").
 */
export function buildStorefrontMetadata({ slug, storefront, business, lang = 'ar' }) {
    const seo = storefront?.seo_metadata || {};
    const siteUrl = getSiteUrl();
    const canonicalUrl = `${siteUrl}/b/${slug}`;
    const name = business?.name || slug;
    const englishName = typeof seo.english_name === 'string' && seo.english_name.trim() ? seo.english_name.trim() : null;
    const regionInfo = resolveRegionByDbName(business?.region);
    const categoryInfo = resolveCategoryByDbName(business?.category);
    const arLocation = formatBusinessLocation({
        region: business?.region,
        neighborhood: business?.neighborhood,
        seoMetadata: seo,
        contextRegion: null,
        lang: 'ar',
    });
    const enLocation = formatBusinessLocation({
        region: business?.region,
        neighborhood: business?.neighborhood,
        seoMetadata: seo,
        contextRegion: null,
        lang: 'en',
    });

    const totalVotes = (business?.recommends || 0) + (business?.complains || 0);
    const hasScore = business?.display_score != null && totalVotes > 0;
    const roundedScore = hasScore ? Math.round(Number(business.display_score)) : null;

    const dynamicOgParams = new URLSearchParams({
        name,
        region: (lang === 'en' ? enLocation.fullLabel : arLocation.fullLabel) || business?.region || 'Libya',
        category: business?.category || 'Business',
        votes: String(totalVotes),
    });
    if (business?.display_score != null) {
        dynamicOgParams.set('score', String(Math.round(business.display_score)));
    }
    const coverOgUrl =
        typeof seo.cover_image === 'string' && seo.cover_image.trim()
            ? (seo.cover_image.startsWith('http') ? seo.cover_image : `${siteUrl}${seo.cover_image}`)
            : null;
    const ogImageUrl = seo.og_image || coverOgUrl || `${siteUrl}/api/og?${dynamicOgParams.toString()}`;

    const isEn = lang === 'en';
    const displayNameWithAlias = englishName && !name.toLowerCase().includes(englishName.toLowerCase())
        ? `${name} (${englishName})`
        : name;

    const defaultArTitle = hasScore
        ? `تقييم ${name} ${arLocation.seoInPhrase} — مؤشر القَدْر ${roundedScore}%، الهاتف وتجارب الزبائن | تقدير`
        : `${displayNameWithAlias} ${arLocation.seoInPhrase} — الهاتف، العنوان وتجارب الزبائن | تقدير`;

    const defaultEnTitle = hasScore
        ? `${displayNameWithAlias} ${enLocation.seoInPhrase} — ${roundedScore}% Gader Index, Phone & Tagdeer | Tagdeer`
        : `${displayNameWithAlias} ${enLocation.seoInPhrase} — Phone, Location & Customer Tagdeer | Tagdeer`;

    const defaultArDesc =
        storefront?.description ||
        `رقم الهاتف، الموقع وطرق التواصل مع ${displayNameWithAlias}${categoryInfo ? ` (${categoryInfo.ar})` : ''} ${arLocation.seoInPhrase}. اقرأ تجارب الزبائن الحقيقية ومؤشر القَدْر وشارك تقديرك على تقدير ليبيا.`;

    const defaultEnDesc =
        seo.description_en ||
        storefront?.description ||
        `Find contact info, location, and real customer Tagdeer for ${displayNameWithAlias} ${enLocation.seoInPhrase}. Check its live Gader Index and share your experience on Tagdeer Libya.`;

    const title = seo.title || (isEn ? defaultEnTitle : defaultArTitle);
    const description = seo.description || (isEn ? defaultEnDesc : defaultArDesc);
    const selfCanonical = isEn ? `${canonicalUrl}?lang=en` : canonicalUrl;

    const autoKeywords = Array.from(
        new Set(
            [
                name,
                englishName,
                `تقييم ${name}`,
                `${name} ${arLocation.primary || regionInfo.ar}`,
                categoryInfo ? `${categoryInfo.ar} ${regionInfo.arIn}` : null,
                categoryInfo ? `best ${categoryInfo.en} ${regionInfo.enIn}` : null,
                englishName ? `${englishName} ${regionInfo.en} reviews` : null,
                'مؤشر القَدْر',
                'تقدير ليبيا',
                'Tagdeer Libya',
                'Gader Index',
            ].filter(Boolean)
        )
    );

    const meta = {
        title,
        description,
        keywords: autoKeywords,
        alternates: {
            canonical: selfCanonical,
            languages: {
                'ar-LY': canonicalUrl,
                ar: canonicalUrl,
                'en-LY': `${canonicalUrl}?lang=en`,
                en: `${canonicalUrl}?lang=en`,
                'x-default': canonicalUrl,
            },
        },
        openGraph: {
            title,
            description,
            url: selfCanonical,
            siteName: 'تقدير ليبيا | Tagdeer Libya',
            locale: isEn ? 'en_US' : 'ar_LY',
            alternateLocale: isEn ? ['ar_LY'] : ['en_US'],
            images: [{ url: ogImageUrl, width: 1200, height: 630, alt: `${name} - مؤشر القَدْر | تقدير` }],
            type: 'website',
        },
        twitter: {
            card: 'summary_large_image',
            title,
            description,
            images: [ogImageUrl],
        },
    };

    if (seo.search_console_id) {
        meta.verification = { google: seo.search_console_id };
    }

    return meta;
}

export function buildStorefrontJsonLd({
    slug,
    storefront,
    business,
    contacts = {},
    gaderScore = null,
    totalVotes = 0,
    logs = [],
}) {
    const siteUrl = getSiteUrl();
    const canonicalUrl = `${siteUrl}/b/${slug}`;
    const seo = storefront?.seo_metadata || {};
    const regionInfo = resolveRegionByDbName(business?.region);
    const schemaType = getSchemaTypeForBusiness(business);
    const streetAddress = extractCleanNeighborhood({
        neighborhood: business?.neighborhood,
        seoMetadata: seo,
        region: business?.region,
        lang: 'ar',
    });
    const arLocation = formatBusinessLocation({
        region: business?.region,
        neighborhood: business?.neighborhood,
        seoMetadata: seo,
        contextRegion: null,
        lang: 'ar',
    });

    const sameAs = [];
    if (contacts.website) sameAs.push(contacts.website);
    if (contacts.instagram) {
        const ig = String(contacts.instagram);
        sameAs.push(ig.startsWith('http') ? ig : `https://instagram.com/${ig.replace(/^@/, '')}`);
    }
    if (contacts.facebook) {
        const fb = String(contacts.facebook);
        sameAs.push(fb.startsWith('http') ? fb : `https://facebook.com/${fb}`);
    }

    const rawImage = storefront?.logo_url || storefront?.banner_url || undefined;
    const resolvedImage = rawImage
        ? rawImage.startsWith('/')
            ? `${siteUrl}${rawImage}`
            : rawImage
        : undefined;

    const validReviews = (Array.isArray(logs) ? logs : [])
        .filter((l) => l && !l.is_flagged && typeof l.reason_text === 'string' && l.reason_text.trim().length >= 8)
        .slice(0, 5)
        .map((l) => ({
            '@type': 'Review',
            reviewBody: l.reason_text.trim(),
            datePublished: l.created_at ? new Date(l.created_at).toISOString().split('T')[0] : undefined,
            author: {
                '@type': 'Person',
                name: 'عضو في مجتمع تقدير',
            },
            reviewRating: {
                '@type': 'Rating',
                ratingValue: l.interaction_type === 'recommend' ? 100 : 20,
                bestRating: 100,
                worstRating: 0,
            },
        }));

    const regionGeo = getRegionGeoCoordinates(business?.region);
    const jsonLd = {
        '@context': 'https://schema.org',
        '@type': schemaType,
        '@id': `${canonicalUrl}#entity`,
        name: business?.name || storefront?.slug || 'Tagdeer Business',
        ...(seo.english_name ? { alternateName: seo.english_name } : {}),
        description:
            storefront?.description ||
            (business?.name
                ? `تقييمات وتجارب عملاء ${business.name} ${arLocation.seoInPhrase} ومؤشر القَدْر الموثّق على منصة تقدير ليبيا.`
                : undefined),
        image: resolvedImage,
        url: canonicalUrl,
        inLanguage: ['ar-LY', 'en'],
        address: {
            '@type': 'PostalAddress',
            ...(streetAddress ? { streetAddress } : {}),
            addressLocality: business?.region || 'Tripoli',
            addressRegion: business?.region || 'Tripoli',
            addressCountry: 'LY',
        },
        geo: {
            '@type': 'GeoCoordinates',
            latitude: regionGeo.latitude,
            longitude: regionGeo.longitude,
        },
        areaServed: {
            '@type': 'City',
            name: regionInfo.en,
        },
        ...(contacts.phone ? { telephone: contacts.phone } : {}),
        ...(sameAs.length > 0 ? { sameAs } : {}),
        ...(gaderScore != null && totalVotes > 0
            ? {
                  aggregateRating: {
                      '@type': 'AggregateRating',
                      ratingValue: Math.max(0, Math.min(100, Math.round(Number(gaderScore)))),
                      bestRating: 100,
                      worstRating: 0,
                      ratingCount: totalVotes,
                  },
              }
            : {}),
        ...(validReviews.length > 0 ? { review: validReviews } : {}),
    };

    return jsonLd;
}

export function buildStorefrontBreadcrumbJsonLd({ slug, business, lang = 'ar' }) {
    const siteUrl = getSiteUrl();
    const isEn = lang === 'en';
    const regionInfo = resolveRegionByDbName(business?.region);
    const categoryInfo = resolveCategoryByDbName(business?.category);

    const items = [
        {
            '@type': 'ListItem',
            position: 1,
            name: isEn ? 'Tagdeer Libya' : 'الرئيسية — تقدير',
            item: siteUrl,
        },
        {
            '@type': 'ListItem',
            position: 2,
            name: isEn ? regionInfo.en : regionInfo.ar,
            item: `${siteUrl}/discover/${regionInfo.slug}`,
        },
    ];

    if (categoryInfo) {
        items.push({
            '@type': 'ListItem',
            position: 3,
            name: isEn ? categoryInfo.en : categoryInfo.ar,
            item: `${siteUrl}/discover/${regionInfo.slug}/${categoryInfo.slug}`,
        });
    }

    items.push({
        '@type': 'ListItem',
        position: items.length + 1,
        name: business?.name || slug,
        item: `${siteUrl}/b/${slug}`,
    });

    return {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: items,
    };
}

export function buildStorefrontFaqItems({ business, gaderScore = null, totalVotes = 0, isClaimed = false, lang = 'ar' }) {
    const name = business?.name || '';
    const regionInfo = resolveRegionByDbName(business?.region);
    const categoryInfo = resolveCategoryByDbName(business?.category);

    if (lang === 'en') {
        return [
            {
                q: `What is the current Gader Index for ${name} ${regionInfo.enIn}?`,
                a:
                    gaderScore != null && totalVotes > 0
                        ? `${name} currently holds a Gader Index of ${Math.round(gaderScore)}% based on ${totalVotes} community Tagdeer logs on Tagdeer Libya.`
                        : `${name} does not have enough community evaluations yet. If you have used their services, share the first Tagdeer to establish its Gader Index.`,
            },
            {
                q: `How can I share my experience with ${name}?`,
                a: `Choose Recommend or Complain directly on this page to leave your Tagdeer. Verified phone accounts carry higher Migdar weight (1.0x to 2.5x) and earn Gader.`,
            },
            {
                q: `Is ${name} officially verified on Tagdeer?`,
                a: isClaimed
                    ? `Yes, ${name} has been claimed by its official management on Tagdeer to reply directly to community feedback.`
                    : `This is currently an open community ledger profile. If you represent ${name}, you can claim and verify it for free via Tagdeer Merchant Portal.`,
            },
        ];
    }

    return [
        {
            q: `ما هو مؤشر القَدْر الحالي لـ ${name} ${regionInfo.arIn}؟`,
            a:
                gaderScore != null && totalVotes > 0
                    ? `حصل ${name}${categoryInfo ? ` (${categoryInfo.ar})` : ''} على مؤشر قَدْر يبلغ ${Math.round(gaderScore)}% بناءً على ${totalVotes} تقديراً موثّقاً من أعضاء مجتمع تقدير في ليبيا.`
                    : `لم يسجّل ${name} تقييمات كافية لحساب مؤشر القَدْر بعد. إذا سبق لك التعامل معه ${regionInfo.arIn}، كن أول من يشارك تقديره ليساعد غيره قبل الدفع.`,
        },
        {
            q: `كيف أضيف تقييمي أو تجربتي مع ${name}؟`,
            a: `يمكنك الضغط مباشرة على «أنصح به» أو «لا أنصح به» في هذه الصفحة وكتابة تجربتك الحقيقية. التقييمات الموثّقة برقم واتساب تحمل وزناً أعلى في مقدار الثقة (من 1.0x حتى 2.5x) وتمنحك قَدْراً.`,
        },
        {
            q: `هل صفحة ${name} موثّقة من قبل إدارة النشاط على تقدير؟`,
            a: isClaimed
                ? `نعم، قام صاحب أو إدارة ${name} بتوثيق الصفحة رسمياً على منصة تقدير للرد المباشر على تجارب العملاء وحماية مصداقية التقييمات.`
                : `هذه الصفحة مدرجة حالياً ضمن دليل الثقة المجتمعي المفتوح على تقدير. إذا كنت صاحب أو مدير ${name} يمكنك توثيق الصفحة مجاناً وإضافة بيانات التواصل الرسمية عبر بوابة التجار.`,
        },
    ];
}

export function buildFaqJsonLd(faqItems = []) {
    if (!Array.isArray(faqItems) || faqItems.length === 0) return null;
    return {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: faqItems.map((item) => ({
            '@type': 'Question',
            name: item.q,
            acceptedAnswer: {
                '@type': 'Answer',
                text: item.a,
            },
        })),
    };
}

export function buildHubItemListJsonLd({ title, url, items = [] }) {
    const siteUrl = getSiteUrl();
    return {
        '@context': 'https://schema.org',
        '@type': 'ItemList',
        name: title,
        url,
        numberOfItems: items.length,
        itemListElement: items.map((item, idx) => ({
            '@type': 'ListItem',
            position: idx + 1,
            name: item.name,
            url: `${siteUrl}/b/${item.slug}`,
        })),
    };
}

export function buildOrganizationJsonLd() {
    const siteUrl = getSiteUrl();
    const logoUrl = `${siteUrl}/icon-512x512.png`;
    return {
        '@context': 'https://schema.org',
        '@type': 'Organization',
        '@id': `${siteUrl}/#organization`,
        name: 'تقدير ليبيا | Tagdeer Libya',
        legalName: 'Tagdeer Libya — Verified Trust Ledger',
        alternateName: ['تقدير ليبيا', 'Tagdeer Libya', 'Tagdeer.app', 'منصة تقدير ليبيا', 'Tagdeer'],
        url: siteUrl,
        slogan: 'أعطيهم تقديرك، واكسب قدرك',
        description:
            'تقدير ليبيا (tagdeer.app) — سجل الثقة المجتمعي الليبي المستقل لتقييم الشركات، المقاهي، المطاعم، المصحات، المصارف، وأدلة السياحة ومواقع اليونسكو في ليبيا عبر مؤشر القَدْر.',
        logo: {
            '@type': 'ImageObject',
            '@id': `${siteUrl}/#logo`,
            url: logoUrl,
            contentUrl: logoUrl,
            width: 512,
            height: 512,
            caption: 'تقدير ليبيا | Tagdeer Libya Logo',
        },
        image: logoUrl,
        address: {
            '@type': 'PostalAddress',
            addressLocality: 'Tripoli',
            addressCountry: 'LY',
        },
        areaServed: [
            { '@type': 'Country', name: 'Libya' },
            { '@type': 'City', name: 'Tripoli' },
            { '@type': 'City', name: 'Benghazi' },
            { '@type': 'City', name: 'Misrata' },
            { '@type': 'Place', name: 'Leptis Magna' },
            { '@type': 'Place', name: 'Sabratha' },
            { '@type': 'Place', name: 'Cyrene' },
            { '@type': 'Place', name: 'Ghadames' },
            { '@type': 'Place', name: 'Tadrart Acacus' },
        ],
        knowsAbout: [
            'Libya Business Directory',
            'Gader Index Trust Ledger',
            'Tripoli, Benghazi & Misrata Cafes and Restaurants',
            'Libya UNESCO World Heritage Travel Guides',
            'Libyan Traditional Food & Street Food Culture',
            'International Restaurants in Tripoli & Benghazi',
            'Libya Ladies Beauty Salons, Spas & Skincare Clinics',
            'Libyan Bridal Shopping, Gold Souk & Traditional Rida',
            'Merchant Loyalty Coupons & Digital Gader Card',
        ],
        publishingPrinciples: `${siteUrl}/terms`,
        contactPoint: {
            '@type': 'ContactPoint',
            email: 'support@tagdeer.app',
            contactType: 'customer support',
            availableLanguage: ['Arabic', 'English'],
        },
    };
}

export function buildWebsiteJsonLd() {
    const siteUrl = getSiteUrl();
    return {
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        '@id': `${siteUrl}/#website`,
        name: 'تقدير ليبيا',
        alternateName: ['Tagdeer Libya', 'Tagdeer.app', 'تقدير | Tagdeer Libya', 'Tagdeer'],
        url: siteUrl,
        inLanguage: ['ar-LY', 'en'],
        publisher: {
            '@id': `${siteUrl}/#organization`,
        },
        description:
            'أعطيهم تقديرك، واكسب قدرك — سجل الثقة الليبي الموثّق لتقييم الشركات، المصحات، المصارف، شركات الشحن، المطاعم وأدلة السياحة في ليبيا عبر مؤشر القَدْر.',
        potentialAction: {
            '@type': 'SearchAction',
            target: {
                '@type': 'EntryPoint',
                urlTemplate: `${siteUrl}/discover?q={search_term_string}`,
            },
            'query-input': 'required name=search_term_string',
        },
    };
}

/**
 * Emits Schema.org SiteNavigationElement graph reinforcing top organic Google Sitelinks
 * for tagdeer.app across Libyan directory search, city guides, UNESCO landmarks, and blog.
 */
export function buildSiteNavigationJsonLd() {
    const siteUrl = getSiteUrl();
    const sitelinks = [
        {
            name: 'اكتشف الأنشطة في ليبيا | Discover Libya',
            description: 'تصفّح وقارن تقييمات الشركات، المصحات، المصارف والمطاعم في طرابلس وبنغازي ومصراتة عبر مؤشر القَدْر.',
            url: `${siteUrl}/discover`,
        },
        {
            name: 'أدلة ليبيا والسياحة | Libya Guides',
            description: 'أدلة تقدير المحدثة للمقاهي، المطاعم، المعالم السياحية ومواقع اليونسكو في ليبيا بالعربية والإنجليزية.',
            url: `${siteUrl}/guides`,
        },
        {
            name: 'مواقع اليونسكو والمعالم السياحية في ليبيا',
            description: 'دليل مواقع التراث العالمي في ليبيا (لبدة الكبرى، صبراتة، شحات، غدامس، أكاكوس) مع اتجاهات الوصول.',
            url: `${siteUrl}/guides/unesco-heritage-tourist-landmarks-libya`,
        },
        {
            name: 'مدونة تقدير ليبيا | Libya Travel Blog',
            description: 'مقالات وأدلة الزوار حول أين تذهب في طرابلس، ثقافة الأكل الليبي الشعبي، والمطاعم العالمية في ليبيا.',
            url: `${siteUrl}/blog`,
        },
        {
            name: 'عالم المرأة والجمال في ليبيا | Women & Beauty Guide',
            description: 'أفضل صالونات التجميل، سبا السيدات، عيادات العناية بالبشرة، والمقاهي النسائية الراقية في طرابلس وبنغازي.',
            url: `${siteUrl}/guides/best-ladies-salons-spas-boutiques-libya`,
        },
        {
            name: 'أضف نشاطاً تجارياً أو وثّق صفحتك',
            description: 'أضف نشاطاً تجارياً لدليل الثقة المجتمعي أو وثّق صفحتك مجاناً واحصل على حملة 25 كوبون ولاء.',
            url: `${siteUrl}/add`,
        },
    ];

    return {
        '@context': 'https://schema.org',
        '@type': 'ItemList',
        '@id': `${siteUrl}/#sitelinks`,
        name: 'تقدير ليبيا — الروابط الرئيسية',
        itemListElement: sitelinks.map((link, idx) => ({
            '@type': 'SiteNavigationElement',
            position: idx + 1,
            name: link.name,
            description: link.description,
            url: link.url,
        })),
    };
}

/**
 * Safely serializes JSON-LD so `</script>` sequences inside merchant text cannot break out of script tags.
 */
export function serializeJsonLd(data) {
    return JSON.stringify(data).replace(/</g, '\\u003c');
}

const META_PIXEL_RE = /^\d{5,20}$/;
const GOOGLE_ADS_RE = /^(?:AW|G|GT)-[A-Z0-9]{5,20}$/i;
const GTM_RE = /^GTM-[A-Z0-9]{4,12}$/i;

/**
 * Strictly validates merchant-supplied tracking IDs before embedding into inline <Script> blocks
 * to prevent stored XSS on public /b/[slug] storefronts.
 */
export function sanitizeTrackingIds(seo = {}) {
    const rawMeta = typeof seo?.meta_pixel_id === 'string' ? seo.meta_pixel_id.trim() : '';
    const rawAds = typeof seo?.google_ads_id === 'string' ? seo.google_ads_id.trim() : '';
    const rawGtm = typeof seo?.gtm_id === 'string' ? seo.gtm_id.trim() : '';

    return {
        metaPixelId: META_PIXEL_RE.test(rawMeta) ? rawMeta : null,
        googleAdsId: GOOGLE_ADS_RE.test(rawAds) ? rawAds : null,
        gtmId: GTM_RE.test(rawGtm) ? rawGtm : null,
    };
}

/**
 * Metadata for a plain public page (home, about, pricing, …): its own canonical, so it
 * never inherits another page's. These pages switch language in the browser, so the
 * Arabic URL is the only indexed version.
 */
export function buildStaticPageMetadata({ path = '/', title, description, ogTitle, ogDescription }) {
    const siteUrl = getSiteUrl();
    const url = path === '/' ? siteUrl : `${siteUrl}${path}`;
    const image = `${siteUrl}/api/og?name=${encodeURIComponent(ogTitle || title)}&region=${encodeURIComponent('ليبيا')}&category=${encodeURIComponent('مؤشر القَدْر')}`;
    return {
        title,
        description,
        alternates: { canonical: url },
        openGraph: {
            type: 'website',
            locale: 'ar_LY',
            url,
            siteName: 'تقدير ليبيا | Tagdeer Libya',
            title: ogTitle || title,
            description: ogDescription || description,
            images: [{ url: image, width: 1200, height: 630, alt: ogTitle || title }],
        },
        twitter: {
            card: 'summary_large_image',
            title: ogTitle || title,
            description: ogDescription || description,
            images: [image],
        },
    };
}

/** Utility and signed-in pages: keep out of the index, still follow their links. */
export const NOINDEX_METADATA = {
    robots: { index: false, follow: true, googleBot: { index: false, follow: true } },
};
