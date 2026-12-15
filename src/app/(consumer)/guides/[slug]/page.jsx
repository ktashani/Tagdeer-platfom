import Link from 'next/link';
import { notFound } from 'next/navigation';
import { createClient } from '@supabase/supabase-js';
import {
    MapPin,
    ChevronLeft,
    ChevronRight,
    ThumbsUp,
    ThumbsDown,
    Sparkles,
    Zap,
    BadgeCheck,
    Store,
    PlusCircle,
    HelpCircle,
    Info,
    Trophy,
    Compass,
    Globe,
    Navigation as NavigationIcon,
    Landmark,
    Camera,
} from 'lucide-react';
import {
    LIBYA_GUIDES,
    getGuideBySlug,
    sortGuidePlacesByCommunityRank,
    buildGuideMetadata,
    buildGuideJsonLd,
} from '@/lib/libyaGuides';
import { getSiteUrl, serializeJsonLd } from '@/lib/seo';
import { formatBusinessLocation } from '@/lib/locationDisplay';
import GuideShareButton from '@/components/consumer/GuideShareButton';

export const revalidate = 60;

const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } }
);

export function generateStaticParams() {
    return LIBYA_GUIDES.map((g) => ({ slug: g.slug }));
}

export async function generateMetadata({ params, searchParams }) {
    const slug = (await params).slug;
    const lang = (await searchParams)?.lang === 'en' ? 'en' : 'ar';
    const guide = getGuideBySlug(slug);

    if (!guide) {
        return {
            title: lang === 'en' ? 'Guide Not Found | Tagdeer' : 'الدليل غير موجود | تقدير',
            robots: { index: false, follow: true },
        };
    }

    return buildGuideMetadata(guide, lang);
}

const HERO_ACCENT = {
    amber: 'from-amber-600 via-orange-600 to-slate-900',
    emerald: 'from-emerald-700 via-teal-700 to-slate-900',
    blue: 'from-emerald-700 via-teal-800 to-slate-900',
    teal: 'from-teal-700 via-cyan-800 to-slate-900',
    rose: 'from-rose-700 via-pink-800 to-slate-900',
    orange: 'from-orange-700 via-red-800 to-slate-900',
    indigo: 'from-indigo-700 via-violet-800 to-slate-900',
    gold: 'from-amber-700 via-yellow-800 to-slate-950',
};

export default async function LibyaGuideDetailPage({ params, searchParams }) {
    const slug = (await params).slug;
    const lang = (await searchParams)?.lang === 'en' ? 'en' : 'ar';
    const isRTL = lang === 'ar';
    const langSuffix = isRTL ? '' : '?lang=en';
    const guide = getGuideBySlug(slug);

    if (!guide) {
        notFound();
    }

    // Single batched query for all storefronts in this guide (zero N+1 waterfalls)
    const placeSlugs = guide.places.map((p) => p.slug);
    let storefrontMap = new Map();

    try {
        const { data: rows } = await supabase
            .from('storefronts')
            .select(`
                slug,
                logo_url,
                banner_url,
                description,
                seo_metadata,
                businesses!inner (
                    id, name, region, neighborhood, category, google_maps_url, recommends, complains, display_score, claimed_by, status
                )
            `)
            .eq('status', 'published')
            .in('slug', placeSlugs);

        if (Array.isArray(rows)) {
            rows.forEach((row) => {
                if (row?.slug && row?.businesses) {
                    storefrontMap.set(row.slug, row);
                }
            });
        }
    } catch (err) {
        console.error(`[guides/${slug}] Failed to fetch live guide venues:`, err);
    }

    // Merge curated editorial tips with LIVE Gader Index & community vote counts
    const enrichedPlaces = guide.places
        .map((editorial, editorialIndex) => {
            const sf = storefrontMap.get(editorial.slug);
            const biz = sf?.businesses;
            if (!biz) return null;

            const recommends = biz.recommends || 0;
            const complains = biz.complains || 0;
            const totalVotes = recommends + complains;
            const gaderScore =
                biz.display_score != null && totalVotes > 0
                    ? Math.round(biz.display_score)
                    : totalVotes > 0
                        ? Math.round((recommends / totalVotes) * 100)
                        : null;

            const seoMeta = sf?.seo_metadata || {};
            const fallbackMapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
                [seoMeta.english_name || biz.name, biz.neighborhood, biz.region || 'Libya', 'Libya'].filter(Boolean).join(', ')
            )}`;

            return {
                ...editorial,
                editorialIndex,
                id: biz.id,
                name: biz.name,
                englishName: editorial.englishName || seoMeta.english_name || null,
                region: biz.region,
                neighborhood: biz.neighborhood || null,
                seoMetadata: seoMeta,
                category: biz.category,
                logoUrl: sf.logo_url || null,
                photoUrl: editorial.photoUrl || sf.banner_url || seoMeta.cover_image || null,
                photoCredit: editorial.photoCredit || seoMeta.photo_credit || null,
                isUnesco: Boolean(editorial.isUnesco || seoMeta.is_unesco),
                unescoYear: editorial.unescoYear || seoMeta.unesco_year || null,
                gettingThereAr: editorial.gettingThereAr || seoMeta.getting_there_ar || null,
                gettingThereEn: editorial.gettingThereEn || seoMeta.getting_there_en || null,
                mapsUrl: biz.google_maps_url || editorial.mapsUrl || fallbackMapsUrl,
                isClaimed: Boolean(biz.claimed_by),
                recommends,
                complains,
                totalVotes,
                gaderScore,
            };
        })
        .filter(Boolean);

    const rankedPlaces = sortGuidePlacesByCommunityRank(enrichedPlaces);
    const totalGuideVotes = rankedPlaces.reduce((sum, p) => sum + p.totalVotes, 0);
    const rankedCount = rankedPlaces.filter((p) => p.totalVotes > 0).length;

    const { collectionJsonLd, breadcrumbJsonLd, faqJsonLd } = buildGuideJsonLd(guide, rankedPlaces, lang);
    const siteUrl = getSiteUrl();
    const shareUrl = `${siteUrl}/guides/${guide.slug}${langSuffix}`;
    const BreadcrumbSep = isRTL ? ChevronLeft : ChevronRight;
    const otherGuides = LIBYA_GUIDES.filter((g) => g.slug !== guide.slug).slice(0, 4);
    const heroGradient = HERO_ACCENT[guide.accent] || HERO_ACCENT.emerald;

    return (
        <div className="min-h-screen bg-slate-50 pb-20" dir={isRTL ? 'rtl' : 'ltr'}>
            {/* Structured Data JSON-LD */}
            <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(collectionJsonLd) }} />
            <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbJsonLd) }} />
            {faqJsonLd && (
                <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(faqJsonLd) }} />
            )}

            {/* Editorial Hero */}
            <header className={`relative bg-gradient-to-br ${heroGradient} text-white overflow-hidden pt-10 pb-16`}>
                <div className="absolute inset-0 opacity-15 bg-[radial-gradient(#ffffff_1px,transparent_1px)] [background-size:24px_24px]" />

                <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 space-y-6">
                    {/* Semantic Breadcrumb + Bilingual Switch */}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <nav aria-label="Breadcrumb">
                            <ol className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-white/80">
                                <li>
                                    <Link href="/" className="hover:text-white transition-colors">
                                        {isRTL ? 'الرئيسية' : 'Home'}
                                    </Link>
                                </li>
                                <li aria-hidden="true"><BreadcrumbSep className="w-3.5 h-3.5" /></li>
                                <li>
                                    <Link href={`/guides${langSuffix}`} className="hover:text-white transition-colors">
                                        {isRTL ? 'أدلة ليبيا' : 'Libya Guides'}
                                    </Link>
                                </li>
                                <li aria-hidden="true"><BreadcrumbSep className="w-3.5 h-3.5" /></li>
                                <li aria-current="page" className="text-white truncate max-w-[240px]">
                                    {isRTL ? guide.titleAr : guide.titleEn}
                                </li>
                            </ol>
                        </nav>
                        <Link
                            href={isRTL ? `/guides/${guide.slug}?lang=en` : `/guides/${guide.slug}`}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs font-extrabold transition-colors backdrop-blur-sm"
                        >
                            <Globe className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                            <span>{isRTL ? 'Read in English' : 'عرض بالعربية'}</span>
                        </Link>
                    </div>

                    <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/15 border border-white/25 text-xs font-bold backdrop-blur-sm">
                        <Sparkles className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                        <span>{isRTL ? guide.badgeAr : guide.badgeEn}</span>
                    </div>

                    <div className="space-y-3">
                        <h1 className="text-3xl sm:text-4xl md:text-5xl font-black leading-tight">
                            {isRTL ? guide.titleAr : guide.titleEn}
                        </h1>
                        <p className="text-white/90 text-base sm:text-lg max-w-3xl leading-relaxed">
                            {isRTL ? guide.subtitleAr : guide.subtitleEn}
                        </p>
                    </div>

                    {/* Featured Neighborhood Chips */}
                    <div className="flex flex-wrap items-center gap-2">
                        {(isRTL ? guide.districtsAr : guide.districtsEn).map((district) => (
                            <span
                                key={district}
                                className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-black/25 border border-white/15 text-xs font-semibold text-white/95"
                            >
                                <MapPin className="w-3 h-3 text-emerald-300" aria-hidden="true" />
                                {district}
                            </span>
                        ))}
                    </div>

                    {/* Viral Share & Live Stats */}
                    <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-white/15">
                        <GuideShareButton
                            title={isRTL ? guide.titleAr : guide.titleEn}
                            shareUrl={shareUrl}
                            isRTL={isRTL}
                        />
                        <div className="flex items-center gap-4 text-xs font-bold text-white/90">
                            <span className="px-3 py-1.5 rounded-xl bg-black/25 border border-white/10">
                                {isRTL ? `${rankedPlaces.length} عنواناً موثّقاً` : `${rankedPlaces.length} Curated Places`}
                            </span>
                            <span className="px-3 py-1.5 rounded-xl bg-black/25 border border-white/10">
                                {totalGuideVotes > 0
                                    ? isRTL
                                        ? `${totalGuideVotes} تقدير مجتمعي`
                                        : `${totalGuideVotes} Community Tagdeer`
                                    : isRTL
                                        ? 'الترتيب مفتوح الآن 🔥'
                                        : 'Live Ranking Open 🔥'}
                            </span>
                        </div>
                    </div>
                </div>
            </header>

            <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 -mt-6 relative z-20 space-y-10">
                {/* Community Ranking Challenge Banner */}
                <section className="bg-white rounded-2xl border border-emerald-200 shadow-md p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-start gap-3">
                        <div className="w-11 h-11 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                            <Trophy className="w-5 h-5" aria-hidden="true" />
                        </div>
                        <div>
                            <p className="font-extrabold text-slate-900 text-sm sm:text-base">
                                {isRTL ? guide.rankingHookAr : guide.rankingHookEn}
                            </p>
                            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                                {isRTL
                                    ? 'يتحدث الترتيب تلقائياً حسب مؤشر القَدْر — كلما شاركت تقديرك، صعدت الأماكن الأفضل وتكسب رصيد قَدْر (حتى 2.5x تأثير للمستخدمين الموثقين).'
                                    : 'Rankings update automatically via the Gader Index — share your genuine Tagdeer to push top spots to #1 and earn Gader (up to 2.5x weight for verified members).'}
                            </p>
                        </div>
                    </div>
                    <Link
                        href="/add"
                        className="shrink-0 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs transition-colors"
                    >
                        <PlusCircle className="w-4 h-4" aria-hidden="true" />
                        <span>{isRTL ? 'أضف مكاناً ناقصاً' : 'Suggest a Place'}</span>
                    </Link>
                </section>

                {/* Live Community Ranked Venues List */}
                <section aria-labelledby="guide-places-heading" className="space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <h2 id="guide-places-heading" className="text-2xl font-black text-slate-900 flex items-center gap-2">
                            <Compass className="w-6 h-6 text-emerald-600" aria-hidden="true" />
                            <span>
                                {rankedCount > 0
                                    ? isRTL
                                        ? 'الترتيب المجتمعي المباشر حسب مؤشر القَدْر'
                                        : 'Live Community Ranking by Gader Index'
                                    : isRTL
                                        ? 'أبرز العناوين المختارة — ابدأ الترتيب بتقديرك الآن'
                                        : 'Featured Addresses — Be the First to Rank Them'}
                            </span>
                        </h2>
                        <Link
                            href={`/discover/${guide.citySlug}/${guide.categorySlug}${langSuffix}`}
                            className="text-sm font-bold text-emerald-600 hover:underline"
                        >
                            {isRTL ? 'عرض الدليل الكامل ←' : 'View Full Sector Directory →'}
                        </Link>
                    </div>

                    <ol className="space-y-4">
                        {rankedPlaces.map((place, idx) => {
                            const rank = idx + 1;
                            const isTopMedal = place.totalVotes > 0 && rank <= 3;
                            const medalStyle =
                                rank === 1
                                    ? 'bg-amber-400 text-amber-950 border-amber-500'
                                    : rank === 2
                                        ? 'bg-slate-200 text-slate-800 border-slate-300'
                                        : 'bg-orange-200 text-orange-900 border-orange-300';

                            const placeLocation = formatBusinessLocation({
                                region: place.region,
                                neighborhood: place.neighborhood,
                                neighborhoodAr: place.seoMetadata?.neighborhood_ar || place.neighborhoodAr,
                                neighborhoodEn: place.seoMetadata?.neighborhood_en || place.neighborhoodEn,
                                contextRegion: guide.citySlug === 'libya' ? null : guide.citySlug,
                                lang,
                            });

                            const primaryTitle = isRTL ? place.name : (place.englishName || place.name);
                            const secondaryTitle = isRTL ? place.englishName : (place.englishName && place.englishName !== place.name ? place.name : null);
                            const gettingThereText = isRTL ? place.gettingThereAr : place.gettingThereEn;

                            return (
                                <li
                                    key={place.slug}
                                    className="bg-white rounded-3xl border border-slate-200 shadow-sm hover:shadow-md hover:border-emerald-300 transition-all overflow-hidden"
                                >
                                    {/* Real Landmark Photography Banner (when present — e.g. UNESCO & Tourist Sites) */}
                                    {place.photoUrl && (
                                        <figure className="relative h-56 sm:h-64 w-full bg-slate-900 overflow-hidden m-0">
                                            <img
                                                src={place.photoUrl}
                                                alt={isRTL ? `${place.name} — ليبيا` : `${primaryTitle}, Libya`}
                                                width={1400}
                                                height={933}
                                                loading={idx < 2 ? 'eager' : 'lazy'}
                                                fetchPriority={idx === 0 ? 'high' : 'auto'}
                                                decoding="async"
                                                className="w-full h-full object-cover"
                                            />
                                            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-transparent to-black/20" />
                                            {place.isUnesco && (
                                                <div className="absolute top-3 start-3 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400 text-slate-950 text-xs font-black shadow-md">
                                                    <Landmark className="w-3.5 h-3.5" aria-hidden="true" />
                                                    <span>
                                                        {isRTL
                                                            ? `تراث عالمي — اليونسكو${place.unescoYear ? ` (${place.unescoYear})` : ''}`
                                                            : `UNESCO World Heritage${place.unescoYear ? ` (${place.unescoYear})` : ''}`}
                                                    </span>
                                                </div>
                                            )}
                                            {place.photoCredit && (
                                                <figcaption className="absolute bottom-2.5 end-3 max-w-[85%]">
                                                    <a
                                                        href={place.photoCredit.sourceUrl}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-950/75 hover:bg-slate-950/90 text-white/90 text-xs font-medium backdrop-blur-sm transition-colors"
                                                    >
                                                        <Camera className="w-3 h-3 text-amber-300 shrink-0" aria-hidden="true" />
                                                        <span className="truncate">
                                                            {isRTL
                                                                ? `تصوير: ${place.photoCredit.authorAr || place.photoCredit.author} (${place.photoCredit.license})`
                                                                : `Photo: ${place.photoCredit.author} (${place.photoCredit.license})`}
                                                        </span>
                                                    </a>
                                                </figcaption>
                                            )}
                                        </figure>
                                    )}

                                    <div className="p-5 sm:p-6 flex flex-col md:flex-row md:items-start justify-between gap-5">
                                        {/* Left / Start: Rank + Place Identity + Editorial Tip */}
                                        <div className="flex items-start gap-4 flex-1 min-w-0">
                                            {/* Rank / Pick Number */}
                                            <div
                                                className={`w-12 h-12 rounded-2xl border flex flex-col items-center justify-center shrink-0 font-black ${
                                                    isTopMedal
                                                        ? medalStyle
                                                        : 'bg-slate-100 text-slate-700 border-slate-200'
                                                }`}
                                                aria-label={isRTL ? `الترتيب ${rank}` : `Rank ${rank}`}
                                            >
                                                <span className="text-lg leading-none">#{rank}</span>
                                            </div>

                                            <div className="flex-1 min-w-0 space-y-2">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <h3 className="text-xl font-black text-slate-900 leading-snug">
                                                        <Link href={`/b/${place.slug}${langSuffix}`} className="hover:text-emerald-700 transition-colors">
                                                            {primaryTitle}
                                                        </Link>
                                                    </h3>
                                                    {place.isUnesco && !place.photoUrl && (
                                                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-amber-100 text-amber-900 border border-amber-300 text-xs font-extrabold">
                                                            <Landmark className="w-3.5 h-3.5" aria-hidden="true" />
                                                            {isRTL ? 'تراث عالمي — اليونسكو' : 'UNESCO Heritage'}
                                                        </span>
                                                    )}
                                                    {place.isClaimed && (
                                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-100 text-xs font-bold">
                                                            <BadgeCheck className="w-3.5 h-3.5" aria-hidden="true" />
                                                            {isRTL ? 'موثّق' : 'Verified'}
                                                        </span>
                                                    )}
                                                </div>

                                                {secondaryTitle && (
                                                    <p
                                                        className="text-xs font-semibold text-slate-400"
                                                        lang={isRTL ? 'en' : 'ar'}
                                                        dir={isRTL ? 'ltr' : 'rtl'}
                                                    >
                                                        {secondaryTitle}
                                                    </p>
                                                )}

                                                <div className="flex flex-wrap items-center gap-2 text-xs">
                                                    {placeLocation.primary && (
                                                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-semibold">
                                                            <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
                                                            <span>{placeLocation.primary}</span>
                                                            {placeLocation.secondary && (
                                                                <span className="text-slate-500 font-medium">
                                                                    {isRTL ? `، ${placeLocation.secondary}` : `, ${placeLocation.secondary}`}
                                                                </span>
                                                            )}
                                                        </span>
                                                    )}
                                                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-100 font-semibold">
                                                        {isRTL ? place.vibeAr : place.vibeEn}
                                                    </span>
                                                </div>

                                                <p className="text-sm text-slate-600 leading-relaxed pt-1">
                                                    {isRTL ? place.tipAr : place.tipEn}
                                                </p>

                                                {gettingThereText && (
                                                    <p className="text-xs text-slate-600 bg-amber-50/70 border border-amber-200/70 rounded-xl px-3 py-2 flex items-start gap-2 leading-relaxed">
                                                        <NavigationIcon className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
                                                        <span>
                                                            <strong className="text-amber-900">
                                                                {isRTL ? 'كيف تصل: ' : 'How to reach: '}
                                                            </strong>
                                                            {gettingThereText}
                                                        </span>
                                                    </p>
                                                )}
                                            </div>
                                        </div>

                                        {/* Right / End: Live Gader Index + Migdar Bar + Direct Ranking & Navigation CTAs */}
                                        <div className="md:w-72 shrink-0 flex flex-col justify-between gap-3 bg-slate-50 rounded-2xl p-4 border border-slate-100">
                                            <div>
                                                <div className="flex items-center justify-between gap-2 mb-2">
                                                    <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-700">
                                                        <Zap className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                                                        {isRTL ? 'مؤشر القَدْر' : 'Gader Index'}
                                                    </span>
                                                    {place.gaderScore != null ? (
                                                        <span
                                                            className={`px-2.5 py-0.5 rounded-full text-xs font-black ${
                                                                place.gaderScore >= 60
                                                                    ? 'bg-emerald-100 text-emerald-800'
                                                                    : 'bg-rose-100 text-rose-800'
                                                            }`}
                                                        >
                                                            {place.gaderScore}%
                                                        </span>
                                                    ) : (
                                                        <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-800">
                                                            {isRTL ? 'كن أول من يقيّمه!' : 'Be first to rank!'}
                                                        </span>
                                                    )}
                                                </div>

                                                {/* Migdar Progress Bar */}
                                                {place.totalVotes > 0 ? (
                                                    <>
                                                        <div className="w-full h-2.5 rounded-full overflow-hidden flex bg-slate-200 mb-2">
                                                            <div
                                                                className="bg-emerald-500 h-full"
                                                                style={{ width: `${Math.max(place.gaderScore ?? 50, 8)}%` }}
                                                            />
                                                            <div
                                                                className="bg-rose-500 h-full"
                                                                style={{ width: `${Math.max(100 - (place.gaderScore ?? 50), 8)}%` }}
                                                            />
                                                        </div>
                                                        <div className="flex items-center justify-between text-xs font-bold">
                                                            <span className="text-emerald-700 inline-flex items-center gap-1">
                                                                <ThumbsUp className="w-3 h-3" aria-hidden="true" />
                                                                {place.recommends} {isRTL ? 'أنصح به' : 'Rec'}
                                                            </span>
                                                            <span className="text-rose-700 inline-flex items-center gap-1">
                                                                {place.complains} {isRTL ? 'لا أنصح' : 'Comp'}
                                                                <ThumbsDown className="w-3 h-3" aria-hidden="true" />
                                                            </span>
                                                        </div>
                                                    </>
                                                ) : (
                                                    <p className="text-xs text-slate-500 leading-relaxed">
                                                        {isRTL
                                                            ? 'لم تُسجّل تجارب بعد — شارك تقديرك الحقيقي ليرتفع مؤشر القَدْر لهذا المكان.'
                                                            : 'No Tagdeer logs yet — share your real experience to start its live Gader Index.'}
                                                    </p>
                                                )}
                                            </div>

                                            <div className="flex flex-col gap-2 pt-1">
                                                <Link
                                                    href={`/b/${place.slug}${langSuffix}#storefront-vote-section`}
                                                    className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs sm:text-sm text-center shadow-sm transition-colors flex items-center justify-center gap-1.5"
                                                >
                                                    <ThumbsUp className="w-4 h-4" aria-hidden="true" />
                                                    <span>{isRTL ? 'أعطِ تقديرك الآن' : 'Give Your Tagdeer'}</span>
                                                </Link>
                                                <div className="grid grid-cols-2 gap-2">
                                                    <Link
                                                        href={`/b/${place.slug}${langSuffix}`}
                                                        className="py-2 px-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 font-bold text-xs text-center transition-colors flex items-center justify-center gap-1"
                                                    >
                                                        <Store className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                                        <span className="truncate">{isRTL ? 'الصفحة' : 'Profile'}</span>
                                                    </Link>
                                                    <a
                                                        href={place.mapsUrl}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="py-2 px-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 font-bold text-xs text-center transition-colors flex items-center justify-center gap-1"
                                                    >
                                                        <NavigationIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                                        <span className="truncate">{isRTL ? 'الاتجاهات' : 'Directions'}</span>
                                                    </a>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </li>
                            );
                        })}
                    </ol>
                </section>

                {/* Native FAQ Accordion (matches FAQPage JSON-LD) */}
                {guide.faqs?.length > 0 && (
                    <section aria-labelledby="guide-faq-heading" className="space-y-4">
                        <h2 id="guide-faq-heading" className="text-2xl font-black text-slate-900 flex items-center gap-2">
                            <HelpCircle className="w-6 h-6 text-emerald-600" aria-hidden="true" />
                            <span>{isRTL ? 'أسئلة شائعة حول هذا الدليل' : 'Frequently Asked Questions'}</span>
                        </h2>
                        <div className="space-y-3">
                            {guide.faqs.map((faq, idx) => (
                                <details
                                    key={idx}
                                    open={idx === 0}
                                    className="group bg-white rounded-2xl border border-slate-200 p-5 shadow-sm"
                                >
                                    <summary className="cursor-pointer font-bold text-slate-900 text-sm sm:text-base list-none flex items-center justify-between gap-3">
                                        <span>{isRTL ? faq.qAr : faq.qEn}</span>
                                        <span className="text-emerald-600 font-black transition-transform group-open:rotate-45" aria-hidden="true">+</span>
                                    </summary>
                                    <p className="mt-3 text-sm text-slate-600 leading-relaxed">
                                        {isRTL ? faq.aAr : faq.aEn}
                                    </p>
                                </details>
                            ))}
                        </div>
                    </section>
                )}

                {/* Explore Other Libya Guides (Strong Internal SEO Cross-Linking) */}
                <section aria-labelledby="more-guides-heading" className="space-y-4">
                    <div className="flex items-center justify-between gap-3">
                        <h2 id="more-guides-heading" className="text-2xl font-black text-slate-900">
                            {isRTL ? 'أدلة أخرى في ليبيا' : 'Explore More Libya Guides'}
                        </h2>
                        <Link href={`/guides${langSuffix}`} className="text-sm font-bold text-emerald-600 hover:underline">
                            {isRTL ? 'كل الأدلة ←' : 'All Guides →'}
                        </Link>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {otherGuides.map((og) => (
                            <Link
                                key={og.slug}
                                href={`/guides/${og.slug}${langSuffix}`}
                                className="bg-white rounded-2xl border border-slate-200 p-5 hover:border-emerald-400 hover:shadow-md transition-all"
                            >
                                <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full">
                                    {isRTL ? og.badgeAr : og.badgeEn}
                                </span>
                                <h3 className="font-extrabold text-slate-900 mt-3 leading-snug">
                                    {isRTL ? og.titleAr : og.titleEn}
                                </h3>
                                <p className="text-xs text-slate-500 mt-1.5 line-clamp-2">
                                    {isRTL ? og.subtitleAr : og.subtitleEn}
                                </p>
                            </Link>
                        ))}
                    </div>
                </section>

                {/* Neutrality & Anti-Defamation Notice */}
                <div className="bg-slate-100 rounded-2xl p-4 border border-slate-200 flex items-start gap-2.5 text-xs text-slate-600 leading-relaxed">
                    <Info className="w-4 h-4 shrink-0 mt-0.5 text-slate-400" aria-hidden="true" />
                    <span>
                        {isRTL ? (
                            <>
                                هذا الدليل جزء من دليل الثقة المجتمعي للأنشطة التجارية في ليبيا ولا يمثّل إعلاناً مدفوعاً أو شراكة مع الأماكن المدرجة. جميع التقديرات تعكس تجارب أصحابها بحسن نية وفق{' '}
                                <Link href="/terms" className="text-emerald-700 underline font-semibold">شروط الاستخدام وسياسة منع التشهير</Link>. هل تدير أحد هذه الأماكن؟{' '}
                                <Link href="/merchant/login" className="text-emerald-700 underline font-semibold">وثّق صفحتك مجاناً عبر بوابة التاجر</Link>.
                            </>
                        ) : (
                            <>
                                This guide is part of Tagdeer’s public commercial directory and does not represent paid ads or endorsements. Evaluations reflect good-faith community experiences under our{' '}
                                <Link href="/terms" className="text-emerald-700 underline font-semibold">Terms of Service &amp; Anti-Defamation Policy</Link>. Own one of these venues?{' '}
                                <Link href="/merchant/login" className="text-emerald-700 underline font-semibold">Claim your page for free</Link>.
                            </>
                        )}
                    </span>
                </div>
            </div>
        </div>
    );
}
