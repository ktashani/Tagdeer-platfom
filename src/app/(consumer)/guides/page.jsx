import Link from 'next/link';
import {
    Coffee,
    Utensils,
    Sparkles,
    Compass,
    CakeSlice,
    Flame,
    ShoppingBag,
    Landmark,
    Globe,
    MapPin,
    ArrowLeft,
    ArrowRight,
    PlusCircle,
    Zap,
} from 'lucide-react';
import { LIBYA_GUIDES } from '@/lib/libyaGuides';
import { getSiteUrl, serializeJsonLd } from '@/lib/seo';

export const revalidate = 300;

export async function generateMetadata({ searchParams }) {
    const lang = (await searchParams)?.lang === 'en' ? 'en' : 'ar';
    const isAr = lang !== 'en';
    const siteUrl = getSiteUrl();

    const title = isAr
        ? 'أدلة ليبيا — المعالم السياحية واليونسكو، أشهر المقاهي والمطاعم | تقدير'
        : 'Libya Travel & City Guides — UNESCO Heritage, Landmarks, Cafés & Dining | Tagdeer';
    const description = isAr
        ? 'تصفّح أدلة تقدير لأبرز المعالم السياحية ومواقع اليونسكو وأشهر المقاهي والمطاعم في طرابلس وبنغازي ومصراتة وعموم ليبيا — اعرف كيف تصل إليها وشارك تقديرك.'
        : 'Explore Tagdeer’s bilingual English & Arabic guides to Libya’s UNESCO World Heritage Sites, tourist landmarks, cafés, and restaurants — with direct Google Maps navigation and live community Gader Index rankings.';

    const baseUrl = `${siteUrl}/guides`;
    const selfCanonical = isAr ? baseUrl : `${baseUrl}?lang=en`;
    const ogImage = `${siteUrl}/api/og?name=${encodeURIComponent(isAr ? 'أدلة ليبيا — اليونسكو والمعالم والمطاعم' : 'Libya Guides — UNESCO, Landmarks & Dining')}&region=${encodeURIComponent(isAr ? 'طرابلس • لبدة • شحات • غدامس' : 'Tripoli • Leptis Magna • Cyrene • Ghadames')}&category=${encodeURIComponent(isAr ? 'تقدير ليبيا' : 'Tagdeer Libya')}`;

    return {
        title,
        description,
        keywords: [
            'أدلة ليبيا',
            'مواقع اليونسكو في ليبيا',
            'أفضل مقاهي طرابلس',
            'أفضل مطاعم طرابلس وبنغازي',
            'أفضل صالونات التجميل وسبا السيدات ليبيا',
            'المطاعم العالمية في ليبيا',
            'Libya travel guides',
            'UNESCO World Heritage Sites Libya',
            'best cafes restaurants Tripoli Benghazi',
            'best ladies salons spas Tripoli Libya',
        ],
        alternates: {
            canonical: selfCanonical,
            languages: {
                'ar-LY': baseUrl,
                ar: baseUrl,
                'en-LY': `${baseUrl}?lang=en`,
                en: `${baseUrl}?lang=en`,
                'x-default': baseUrl,
            },
        },
        openGraph: {
            title,
            description,
            url: selfCanonical,
            siteName: 'تقدير ليبيا | Tagdeer Libya',
            locale: isAr ? 'ar_LY' : 'en_US',
            alternateLocale: isAr ? ['en_US'] : ['ar_LY'],
            type: 'website',
            images: [{ url: ogImage, width: 1200, height: 630, alt: title }],
        },
        twitter: {
            card: 'summary_large_image',
            title,
            description,
            images: [ogImage],
        },
        robots: { index: true, follow: true },
    };
}

const ICON_MAP = {
    coffee: Coffee,
    utensils: Utensils,
    sparkles: Sparkles,
    compass: Compass,
    cake: CakeSlice,
    flame: Flame,
    shopping: ShoppingBag,
    landmark: Landmark,
    globe: Globe,
};

const ACCENT_MAP = {
    amber: 'from-amber-500 to-orange-600 bg-amber-50 text-amber-800 border-amber-200',
    emerald: 'from-emerald-500 to-teal-600 bg-emerald-50 text-emerald-800 border-emerald-200',
    blue: 'from-emerald-600 to-teal-700 bg-emerald-50 text-emerald-800 border-emerald-200',
    teal: 'from-teal-500 to-cyan-600 bg-teal-50 text-teal-800 border-teal-200',
    rose: 'from-rose-500 to-pink-600 bg-rose-50 text-rose-800 border-rose-200',
    orange: 'from-orange-500 to-red-600 bg-orange-50 text-orange-800 border-orange-200',
    indigo: 'from-indigo-600 to-violet-700 bg-indigo-50 text-indigo-800 border-indigo-200',
    gold: 'from-amber-500 to-yellow-600 bg-amber-50 text-amber-900 border-amber-300',
};

export default async function LibyaGuidesIndexPage({ searchParams }) {
    const lang = (await searchParams)?.lang === 'en' ? 'en' : 'ar';
    const isRTL = lang === 'ar';
    const langSuffix = isRTL ? '' : '?lang=en';
    const siteUrl = getSiteUrl();
    const ArrowIcon = isRTL ? ArrowLeft : ArrowRight;

    const totalPlacesFeatured = new Set(LIBYA_GUIDES.flatMap((g) => g.places.map((p) => p.slug))).size;

    const indexJsonLd = {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: isRTL ? 'أدلة تقدير لأشهر العناوين وأماكن الخروج في ليبيا' : 'Tagdeer Libya City & Hangout Guides',
        url: `${siteUrl}/guides`,
        inLanguage: isRTL ? 'ar-LY' : 'en',
        mainEntity: {
            '@type': 'ItemList',
            numberOfItems: LIBYA_GUIDES.length,
            itemListElement: LIBYA_GUIDES.map((g, idx) => ({
                '@type': 'ListItem',
                position: idx + 1,
                name: isRTL ? g.titleAr : g.titleEn,
                url: `${siteUrl}/guides/${g.slug}`,
            })),
        },
    };

    return (
        <div className="min-h-screen bg-slate-50 pb-20" dir={isRTL ? 'rtl' : 'ltr'}>
            <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(indexJsonLd) }} />

            {/* Hero Header */}
            <section className="relative bg-slate-900 text-white overflow-hidden py-16 md:py-20">
                <div className="absolute inset-0 opacity-15 bg-[radial-gradient(#ffffff_1px,transparent_1px)] [background-size:24px_24px]" />
                <div className="absolute -top-24 -end-24 w-96 h-96 bg-emerald-500/20 rounded-full blur-3xl pointer-events-none" />
                <div className="absolute -bottom-24 -start-24 w-96 h-96 bg-emerald-500/20 rounded-full blur-3xl pointer-events-none" />

                <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 text-center space-y-5">
                    <div className="flex flex-wrap items-center justify-center gap-3">
                        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-200 text-xs font-bold">
                            <Zap className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>
                                {isRTL
                                    ? `${LIBYA_GUIDES.length} أدلة محدثة • أكثر من ${totalPlacesFeatured} معلماً وعنواناً في ليبيا`
                                    : `${LIBYA_GUIDES.length} Bilingual Guides • ${totalPlacesFeatured}+ Landmarks & Venues Across Libya`}
                            </span>
                        </div>
                        <Link
                            href={isRTL ? '/guides?lang=en' : '/guides'}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/25 text-white text-xs font-extrabold transition-colors"
                        >
                            <Globe className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                            <span>{isRTL ? 'Read in English' : 'عرض بالعربية'}</span>
                        </Link>
                    </div>

                    <h1 className="text-3xl sm:text-5xl font-black tracking-tight leading-tight max-w-4xl mx-auto">
                        {isRTL
                            ? 'أدلة تقدير للمعالم السياحية واليونسكو وأشهر المقاهي والمطاعم في ليبيا'
                            : 'Libya Travel & City Guides: UNESCO Heritage, Landmarks, Cafés & Dining'}
                    </h1>

                    <p className="text-slate-300 text-base sm:text-lg max-w-2xl mx-auto leading-relaxed">
                        {isRTL
                            ? 'اكتشف مواقع التراث العالمي في ليبيا وأكثر المقاهي والمطاعم زيارة في طرابلس وبنغازي ومصراتة — اعرف كيف تصل إليها وشارك تقديرك عبر مؤشر القَدْر.'
                            : 'Explore Libya’s 5 UNESCO World Heritage Sites, historic landmarks, and top city hangouts across Tripoli, Benghazi, and Misrata — with direct Google Maps directions and live community Gader Index rankings.'}
                    </p>

                    <div className="flex flex-wrap justify-center gap-3 pt-2">
                        <Link
                            href={`/guides/unesco-heritage-tourist-landmarks-libya${langSuffix}`}
                            className="px-4 sm:px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs sm:text-sm transition-colors shadow-lg"
                        >
                            {isRTL ? '🏛️ معالم اليونسكو والسياحة' : '🏛️ UNESCO & Landmarks'}
                        </Link>
                        <Link
                            href={`/guides/best-ladies-salons-spas-boutiques-libya${langSuffix}`}
                            className="px-4 sm:px-5 py-2.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-extrabold text-xs sm:text-sm transition-colors shadow-lg"
                        >
                            {isRTL ? '✨ عالم المرأة والجمال' : '✨ Women & Beauty'}
                        </Link>
                        <Link
                            href={`/guides/best-gold-jewelry-stores-libya${langSuffix}`}
                            className="px-4 sm:px-5 py-2.5 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-slate-950 font-extrabold text-xs sm:text-sm transition-colors shadow-lg"
                        >
                            {isRTL ? '💍 أسواق الذهب' : '💍 Gold & Jewelry'}
                        </Link>
                        <Link
                            href={`/guides/best-gyms-fitness-clubs-libya${langSuffix}`}
                            className="px-4 sm:px-5 py-2.5 rounded-xl bg-teal-400 hover:bg-teal-300 text-slate-950 font-extrabold text-xs sm:text-sm transition-colors shadow-lg"
                        >
                            {isRTL ? '🏋️ صالات الرياضة' : '🏋️ Gyms & Fitness'}
                        </Link>
                        <Link
                            href={`/guides/best-car-rental-companies-libya${langSuffix}`}
                            className="px-4 sm:px-5 py-2.5 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-extrabold text-xs sm:text-sm transition-colors shadow-lg"
                        >
                            {isRTL ? '🚗 تأجير السيارات' : '🚗 Rent a Car'}
                        </Link>
                        <Link
                            href={`/guides/best-cafes-tripoli${langSuffix}`}
                            className="px-4 sm:px-5 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white border border-white/25 font-bold text-xs sm:text-sm transition-colors"
                        >
                            {isRTL ? '☕ مقاهي طرابلس' : '☕ Tripoli Cafés'}
                        </Link>
                        <Link
                            href={`/guides/best-restaurants-tripoli${langSuffix}`}
                            className="px-4 sm:px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs sm:text-sm transition-colors shadow-lg"
                        >
                            {isRTL ? '🍽️ مطاعم طرابلس' : '🍽️ Tripoli Dining'}
                        </Link>
                        <Link
                            href={`/guides/best-international-restaurants-libya${langSuffix}`}
                            className="px-4 sm:px-5 py-2.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white font-extrabold text-xs sm:text-sm transition-colors shadow-lg"
                        >
                            {isRTL ? '🌍 المطاعم العالمية' : '🌍 International Dining'}
                        </Link>
                        <Link
                            href={`/guides/best-cafes-restaurants-benghazi${langSuffix}`}
                            className="px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/20 font-bold text-sm transition-colors"
                        >
                            {isRTL ? '✨ دليل بنغازي' : '✨ Benghazi Guide'}
                        </Link>
                        <Link
                            href={`/guides/best-cafes-restaurants-misrata${langSuffix}`}
                            className="px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/20 font-bold text-sm transition-colors"
                        >
                            {isRTL ? '🧭 دليل مصراتة' : '🧭 Misrata Guide'}
                        </Link>
                    </div>
                </div>
            </section>

            {/* Guides Grid */}
            <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 -mt-8 relative z-20">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {LIBYA_GUIDES.map((guide) => {
                        const Icon = ICON_MAP[guide.icon] || Compass;
                        const accentTokens = (ACCENT_MAP[guide.accent] || ACCENT_MAP.emerald).split(' ');
                        const gradClasses = `${accentTokens[0]} ${accentTokens[1]}`;
                        const chipClasses = `${accentTokens[2]} ${accentTokens[3]} ${accentTokens[4]}`;
                        const districts = isRTL ? guide.districtsAr : guide.districtsEn;

                        return (
                            <Link
                                key={guide.slug}
                                href={`/guides/${guide.slug}${langSuffix}`}
                                className="group bg-white rounded-3xl border border-slate-200 shadow-sm hover:shadow-xl hover:border-emerald-300 transition-all overflow-hidden flex flex-col"
                            >
                                <div className={`h-2 bg-gradient-to-r ${gradClasses}`} />
                                <div className="p-6 flex-1 flex flex-col">
                                    <div className="flex items-start justify-between gap-3 mb-4">
                                        <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${chipClasses}`}>
                                            {isRTL ? guide.badgeAr : guide.badgeEn}
                                        </span>
                                        <div className={`w-11 h-11 rounded-2xl bg-gradient-to-br ${gradClasses} text-white flex items-center justify-center shrink-0 shadow-sm group-hover:scale-105 transition-transform`}>
                                            <Icon className="w-5 h-5" aria-hidden="true" />
                                        </div>
                                    </div>

                                    <h2 className="text-xl font-black text-slate-900 group-hover:text-emerald-700 transition-colors leading-snug mb-2">
                                        {isRTL ? guide.titleAr : guide.titleEn}
                                    </h2>

                                    <p className="text-sm text-slate-600 leading-relaxed mb-4 line-clamp-3">
                                        {isRTL ? guide.subtitleAr : guide.subtitleEn}
                                    </p>

                                    <div className="flex flex-wrap gap-1.5 mb-5">
                                        {districts.slice(0, 4).map((d) => (
                                            <span
                                                key={d}
                                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600 text-xs font-medium"
                                            >
                                                <MapPin className="w-3 h-3 text-slate-400 shrink-0" aria-hidden="true" />
                                                {d}
                                            </span>
                                        ))}
                                    </div>

                                    <div className="mt-auto pt-4 border-t border-slate-100 flex items-center justify-between text-sm font-extrabold">
                                        <span className="text-slate-500">
                                            {isRTL
                                                ? `${guide.places.length} عنواناً جاهزاً للتقدير`
                                                : `${guide.places.length} Places to Rank`}
                                        </span>
                                        <span className="inline-flex items-center gap-1.5 text-emerald-600 group-hover:translate-x-0.5 transition-transform">
                                            {isRTL ? 'ابدأ الترتيب' : 'Start Ranking'}
                                            <ArrowIcon className="w-4 h-4" aria-hidden="true" />
                                        </span>
                                    </div>
                                </div>
                            </Link>
                        );
                    })}
                </div>
            </section>

            {/* Suggest a Missing Place CTA */}
            <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 mt-14">
                <div className="bg-gradient-to-br from-emerald-600 to-teal-700 rounded-3xl p-8 md:p-10 text-white shadow-lg flex flex-col md:flex-row items-center justify-between gap-6">
                    <div className="space-y-2 text-center md:text-start">
                        <h2 className="text-2xl font-black">
                            {isRTL ? 'مقهاك أو مطعمك المفضل غير موجود بعد؟' : 'Missing your favorite café or restaurant?'}
                        </h2>
                        <p className="text-emerald-50 text-sm md:text-base max-w-xl leading-relaxed">
                            {isRTL
                                ? 'أضفه الآن إلى دليل الثقة المجتمعي في ثوانٍ (للأنشطة التجارية فقط) وكن أول من يمنحه تقديره ويكسب رصيد قَدْر!'
                                : 'Add any commercial venue to the community trust ledger in seconds and be the first to give your Tagdeer and earn Gader!'}
                        </p>
                    </div>
                    <Link
                        href="/add"
                        className="shrink-0 inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl bg-white text-emerald-800 hover:bg-emerald-50 font-extrabold text-sm shadow-md transition-colors"
                    >
                        <PlusCircle className="w-5 h-5" aria-hidden="true" />
                        <span>{isRTL ? 'أضف نشاطاً تجارياً' : 'Add a Business'}</span>
                    </Link>
                </div>
            </section>
        </div>
    );
}
