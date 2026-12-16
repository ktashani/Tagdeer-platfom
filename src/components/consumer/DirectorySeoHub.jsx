import Link from 'next/link';
import { ChevronLeft, ChevronRight, MapPin, ShieldCheck, Store, PlusCircle, Sparkles, Globe, Trophy, Lightbulb, HelpCircle } from 'lucide-react';
import { SEO_CATEGORIES, SEO_REGIONS, resolveCategoryByDbName, resolveRegionByDbName } from '@/lib/seoTaxonomy';
import { buildHubItemListJsonLd, getSiteUrl, serializeJsonLd } from '@/lib/seo';
import { formatBusinessLocation } from '@/lib/locationDisplay';
import { formatGaderPercent } from '@/lib/gaderScore';
import { buildHubContent } from '@/lib/hubContent';

export default function DirectorySeoHub({ region, category = null, storefronts = [], lang = 'ar' }) {
    const isRTL = lang !== 'en';
    const langSuffix = isRTL ? '' : '?lang=en';
    const siteUrl = getSiteUrl();
    const BreadcrumbSep = isRTL ? ChevronLeft : ChevronRight;

    const hubBasePath = category
        ? `/discover/${region.slug}/${category.slug}`
        : `/discover/${region.slug}`;
    const hubUrl = `${siteUrl}${hubBasePath}${langSuffix}`;

    const h1Text = category
        ? isRTL
            ? `أفضل ${category.ar} ${region.arIn}`
            : `Top ${category.en} ${region.enIn}`
        : isRTL
            ? `دليل وتقييم أفضل الشركات والأنشطة ${region.arIn}`
            : `Top Rated Businesses & Services ${region.enIn}`;

    const introText = category
        ? isRTL
            ? `${category.introAr} تصفّح تقييمات المجتمع ومؤشر القَدْر الموثّق ${region.arIn} على منصة تقدير ليبيا.`
            : `${category.introEn} Browse verified community evaluations and Gader Index ${region.enIn} on Tagdeer Libya.`
        : isRTL
            ? region.introAr
            : region.introEn;

    const content = buildHubContent({ region, category, storefronts, lang });

    const breadcrumbItems = [
        { '@type': 'ListItem', position: 1, name: isRTL ? 'الرئيسية — تقدير' : 'Tagdeer Libya', item: siteUrl },
        { '@type': 'ListItem', position: 2, name: isRTL ? 'اكتشف الأنشطة' : 'Discover', item: `${siteUrl}/discover` },
        { '@type': 'ListItem', position: 3, name: isRTL ? region.ar : region.en, item: `${siteUrl}/discover/${region.slug}` },
    ];
    if (category) {
        breadcrumbItems.push({
            '@type': 'ListItem',
            position: 4,
            name: isRTL ? category.ar : category.en,
            item: hubUrl,
        });
    }

    const breadcrumbJsonLd = {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: breadcrumbItems,
    };

    const itemListJsonLd = buildHubItemListJsonLd({
        title: h1Text,
        url: hubUrl,
        items: storefronts.map((sf) => ({
            slug: sf.slug,
            name: sf.businesses?.name || sf.slug,
        })),
    });

    return (
        <div className="min-h-screen bg-slate-50 pb-20" dir={isRTL ? 'rtl' : 'ltr'}>
            <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbJsonLd) }} />
            <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(itemListJsonLd) }} />

            {/* Hero Header */}
            <section className="bg-slate-900 text-white border-b border-slate-800">
                <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 md:py-14">
                    <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                        <nav aria-label="Breadcrumb">
                            <ol className="flex flex-wrap items-center gap-1.5 text-xs text-slate-400">
                                <li>
                                    <Link href="/" className="hover:text-emerald-400 transition-colors">
                                        {isRTL ? 'الرئيسية' : 'Home'}
                                    </Link>
                                </li>
                                <li aria-hidden="true"><BreadcrumbSep className="w-3.5 h-3.5" /></li>
                                <li>
                                    <Link href="/discover" className="hover:text-emerald-400 transition-colors">
                                        {isRTL ? 'اكتشف' : 'Discover'}
                                    </Link>
                                </li>
                                <li aria-hidden="true"><BreadcrumbSep className="w-3.5 h-3.5" /></li>
                                {category ? (
                                    <>
                                        <li>
                                            <Link href={`/discover/${region.slug}${langSuffix}`} className="hover:text-emerald-400 transition-colors">
                                                {isRTL ? region.ar : region.en}
                                            </Link>
                                        </li>
                                        <li aria-hidden="true"><BreadcrumbSep className="w-3.5 h-3.5" /></li>
                                        <li aria-current="page" className="text-emerald-300 font-semibold">
                                            {isRTL ? category.ar : category.en}
                                        </li>
                                    </>
                                ) : (
                                    <li aria-current="page" className="text-emerald-300 font-semibold">
                                        {isRTL ? region.ar : region.en}
                                    </li>
                                )}
                            </ol>
                        </nav>
                        <Link
                            href={isRTL ? `${hubBasePath}?lang=en` : hubBasePath}
                            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-bold text-white transition-colors"
                        >
                            <Globe className="w-3.5 h-3.5 text-emerald-300" aria-hidden="true" />
                            <span>{isRTL ? 'English' : 'العربية'}</span>
                        </Link>
                    </div>

                    <h1 className="text-3xl md:text-4xl font-black tracking-tight leading-tight">
                        {h1Text}
                    </h1>
                    <p className="text-slate-300 mt-3 max-w-3xl text-base md:text-lg leading-relaxed">
                        {introText}
                    </p>

                    {/* Region Switcher (Internal SEO Links) */}
                    <nav aria-label={isRTL ? 'تصفح حسب المدينة' : 'Browse by city'} className="mt-6">
                        <ul className="flex flex-wrap gap-2">
                            {SEO_REGIONS.map((r) => {
                                const active = r.slug === region.slug;
                                const href = category ? `/discover/${r.slug}/${category.slug}${langSuffix}` : `/discover/${r.slug}${langSuffix}`;
                                return (
                                    <li key={r.slug}>
                                        <Link
                                            href={href}
                                            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors ${
                                                active
                                                    ? 'bg-emerald-500 text-slate-950'
                                                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white'
                                            }`}
                                        >
                                            <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                                            {isRTL ? r.ar : r.en}
                                        </Link>
                                    </li>
                                );
                            })}
                        </ul>
                    </nav>
                </div>
            </section>

            <div className="max-w-5xl mx-auto px-4 sm:px-6 mt-8 space-y-10">
                {/* Category Cross-Links */}
                <section aria-labelledby="hub-categories-heading">
                    <h2 id="hub-categories-heading" className="text-sm font-bold text-slate-500 mb-3">
                        {isRTL ? `تصفح القطاعات ${region.arIn}` : `Browse categories ${region.enIn}`}
                    </h2>
                    <ul className="flex flex-wrap gap-2">
                        <li>
                            <Link
                                href={`/discover/${region.slug}${langSuffix}`}
                                className={`inline-block px-3.5 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                                    !category
                                        ? 'bg-emerald-600 text-white border-emerald-600'
                                        : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-400'
                                }`}
                            >
                                {isRTL ? 'جميع القطاعات' : 'All Categories'}
                            </Link>
                        </li>
                        {SEO_CATEGORIES.map((c) => {
                            const active = category?.slug === c.slug;
                            return (
                                <li key={c.slug}>
                                    <Link
                                        href={`/discover/${region.slug}/${c.slug}${langSuffix}`}
                                        className={`inline-block px-3.5 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                                            active
                                                ? 'bg-emerald-600 text-white border-emerald-600'
                                                : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-400'
                                        }`}
                                    >
                                        {isRTL ? c.ar : c.en}
                                    </Link>
                                </li>
                            );
                        })}
                    </ul>
                </section>

                {/* Top rated (only once businesses have ratings) */}
                {content.topRated.length > 0 && (
                    <section aria-labelledby="hub-top-heading" className="bg-white rounded-2xl border border-emerald-200 p-5 md:p-6">
                        <h2 id="hub-top-heading" className="text-lg font-black text-slate-900 flex items-center gap-2 mb-3">
                            <Trophy className="w-5 h-5 text-emerald-600 shrink-0" aria-hidden="true" />
                            <span>{isRTL ? `الأعلى تقديراً ${region.arIn}` : `Highest rated ${region.enIn}`}</span>
                        </h2>
                        <ol className="space-y-2">
                            {content.topRated.map((sf, idx) => {
                                const b = sf.businesses;
                                const votes = (b.recommends || 0) + (b.complains || 0);
                                const score = formatGaderPercent(b.display_score, !!b.claimed_by);
                                return (
                                    <li key={sf.slug} className="flex items-center justify-between gap-3 text-sm">
                                        <Link href={`/b/${sf.slug}${langSuffix}`} className="font-bold text-slate-800 hover:text-emerald-700 transition-colors">
                                            {`${idx + 1}. ${b.name}`}
                                        </Link>
                                        <span className="shrink-0 text-xs font-bold text-emerald-700" dir={isRTL ? 'rtl' : 'ltr'}>
                                            {isRTL ? `مؤشر القَدْر ${score} · ${votes} تقدير` : `Gader Index ${score} · ${votes} ratings`}
                                        </span>
                                    </li>
                                );
                            })}
                        </ol>
                    </section>
                )}

                {/* Business Directory Results */}
                <section aria-labelledby="hub-results-heading">
                    <div className="flex items-center justify-between gap-3 mb-4">
                        <h2 id="hub-results-heading" className="text-xl font-black text-slate-900">
                            {isRTL
                                ? `الأنشطة المدرجة (${storefronts.length})`
                                : `Listed Businesses (${storefronts.length})`}
                        </h2>
                        <Link
                            href="/discover"
                            className="text-sm font-bold text-emerald-600 hover:underline"
                        >
                            {isRTL ? 'بحث متقدم في الدليل ←' : 'Advanced directory search →'}
                        </Link>
                    </div>

                    {storefronts.length === 0 ? (
                        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-4">
                            <Store className="w-10 h-10 text-slate-300 mx-auto" aria-hidden="true" />
                            <p className="text-slate-600 font-medium">
                                {isRTL
                                    ? `لم تُضَف أنشطة في هذا القسم ${region.arIn} بعد — يمكنك إضافة أول نشاط ومشاركة تقديرك.`
                                    : `No businesses listed here ${region.enIn} yet. Add the first listing and share your Tagdeer.`}
                            </p>
                            <Link
                                href="/add"
                                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm transition-colors"
                            >
                                <PlusCircle className="w-4 h-4" aria-hidden="true" />
                                {isRTL ? 'أضف نشاطاً تجارياً' : 'Add a Business'}
                            </Link>
                        </div>
                    ) : (
                        <ul className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {storefronts.map((sf) => {
                                const b = sf.businesses;
                                const totalVotes = (b.recommends || 0) + (b.complains || 0);
                                const score =
                                    b.display_score != null && totalVotes > 0 ? formatGaderPercent(b.display_score, !!b.claimed_by) : null;
                                const bizRegion = resolveRegionByDbName(b.region);
                                const bizCat = resolveCategoryByDbName(b.category);
                                const englishName = sf.seo_metadata?.english_name;
                                const location = formatBusinessLocation({
                                    region: b.region,
                                    neighborhood: b.neighborhood,
                                    seoMetadata: sf.seo_metadata,
                                    contextRegion: region.slug,
                                    lang,
                                });

                                return (
                                    <li key={sf.slug}>
                                        <article className="h-full bg-white rounded-2xl border border-slate-200 p-5 hover:border-emerald-400 hover:shadow-md transition-all flex flex-col justify-between gap-4">
                                            <div>
                                                <div className="flex items-start justify-between gap-3">
                                                    <div className="min-w-0">
                                                        <h3 className="text-lg font-extrabold text-slate-900 leading-snug">
                                                            <Link
                                                                href={`/b/${sf.slug}`}
                                                                className="hover:text-emerald-700 transition-colors inline-flex items-center gap-1.5"
                                                            >
                                                                <span>{b.name}</span>
                                                                {b.is_shielded && (
                                                                    <ShieldCheck className="w-4 h-4 text-amber-500 shrink-0" aria-hidden="true" />
                                                                )}
                                                            </Link>
                                                        </h3>
                                                        {englishName && (
                                                            <p className="text-xs font-semibold text-slate-400 mt-0.5" lang="en" dir="ltr">
                                                                {englishName}
                                                            </p>
                                                        )}
                                                        <div className="flex flex-wrap items-center gap-2 mt-2">
                                                            {location.primary && (
                                                                <span
                                                                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-xs font-semibold ${
                                                                        location.neighborhood
                                                                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/70'
                                                                            : 'bg-slate-100 text-slate-600'
                                                                    }`}
                                                                >
                                                                    <MapPin className={`w-3 h-3 shrink-0 ${location.neighborhood ? 'text-emerald-600' : 'text-slate-400'}`} aria-hidden="true" />
                                                                    <span>{location.primary}</span>
                                                                    {location.secondary && (
                                                                        <span className="opacity-75 font-medium">
                                                                            {isRTL ? `، ${location.secondary}` : `, ${location.secondary}`}
                                                                        </span>
                                                                    )}
                                                                </span>
                                                            )}
                                                            <span className="text-xs font-bold text-slate-500">
                                                                {isRTL ? (bizCat ? bizCat.ar : b.category) : (bizCat ? bizCat.en : b.category)}
                                                            </span>
                                                        </div>
                                                    </div>

                                                    {score != null ? (
                                                        <div className="shrink-0 text-center px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200">
                                                            <div className="text-lg font-black text-emerald-700 leading-none" dir="ltr">{score}</div>
                                                            <div className="text-xs font-bold text-emerald-600 mt-0.5">
                                                                {isRTL ? 'مؤشر القَدْر' : 'Gader Index'}
                                                            </div>
                                                        </div>
                                                    ) : (
                                                        <span className="shrink-0 px-2.5 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-600">
                                                            {isRTL ? 'بانتظار أول تقدير' : 'Awaiting Tagdeer'}
                                                        </span>
                                                    )}
                                                </div>

                                                {sf.description && (
                                                    <p className="text-sm text-slate-600 mt-3 line-clamp-2 leading-relaxed">
                                                        {sf.description}
                                                    </p>
                                                )}
                                            </div>

                                            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 text-xs">
                                                <span className="text-slate-500 font-medium">
                                                    {totalVotes > 0
                                                        ? isRTL
                                                            ? `${totalVotes} تقدير موثّق`
                                                            : `${totalVotes} verified logs`
                                                        : isRTL
                                                            ? 'كن أول من يقيّم'
                                                            : 'Be the first to rate'}
                                                </span>
                                                <Link
                                                    href={`/b/${sf.slug}${langSuffix}`}
                                                    className="font-bold text-emerald-600 hover:text-emerald-700"
                                                >
                                                    {isRTL ? 'عرض التقييمات وإضافة تقديرك ←' : 'View & Share Tagdeer →'}
                                                </Link>
                                            </div>
                                        </article>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </section>

                {/* About this hub, choosing tips and common questions (crawlable text) */}
                <section aria-labelledby="hub-about-heading" className="bg-white rounded-2xl border border-slate-200 p-5 md:p-6 space-y-4">
                    <h2 id="hub-about-heading" className="text-lg font-black text-slate-900">
                        {isRTL ? `عن ${h1Text}` : `About ${h1Text.charAt(0).toLowerCase()}${h1Text.slice(1)}`}
                    </h2>
                    {content.paragraphs.map((text) => (
                        <p key={text} className="text-sm md:text-base text-slate-700 leading-relaxed">
                            {text}
                        </p>
                    ))}
                    {content.tips.length > 0 && (
                        <div className="pt-2">
                            <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2 mb-2">
                                <Lightbulb className="w-4 h-4 text-amber-500 shrink-0" aria-hidden="true" />
                                <span>{content.tipsHeading}</span>
                            </h3>
                            <ul className="list-disc ps-5 space-y-1.5 text-sm md:text-base text-slate-700 leading-relaxed">
                                {content.tips.map((tip) => (
                                    <li key={tip}>{tip}</li>
                                ))}
                            </ul>
                        </div>
                    )}
                </section>

                <section aria-labelledby="hub-faq-heading" className="space-y-3">
                    <h2 id="hub-faq-heading" className="text-lg font-black text-slate-900 flex items-center gap-2">
                        <HelpCircle className="w-5 h-5 text-emerald-600 shrink-0" aria-hidden="true" />
                        <span>{isRTL ? 'أسئلة شائعة' : 'Common questions'}</span>
                    </h2>
                    <div className="space-y-3">
                        {content.faqs.map((item) => (
                            <div key={item.q} className="bg-white rounded-2xl border border-slate-200 p-4">
                                <h3 className="text-sm md:text-base font-extrabold text-slate-900">{item.q}</h3>
                                <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">{item.a}</p>
                            </div>
                        ))}
                    </div>
                </section>

                {/* Bottom Community & Merchant CTA */}
                <section className="rounded-2xl bg-gradient-to-l from-emerald-900 to-slate-900 text-white p-6 md:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                    <div className="space-y-1.5">
                        <h2 className="text-xl font-black flex items-center gap-2">
                            <Sparkles className="w-5 h-5 text-emerald-400 shrink-0" aria-hidden="true" />
                            <span>
                                {isRTL
                                    ? 'أعطيهم تقديرك، واكسب قدرك'
                                    : 'Give them your Tagdeer, earn your Gader'}
                            </span>
                        </h2>
                        <p className="text-sm text-slate-300 max-w-2xl">
                            {isRTL
                                ? 'لم تجد النشاط الذي تبحث عنه؟ أضفه مجاناً لدليل الثقة الليبي، أو وثّق نشاطك كصاحب عمل للرد رسمياً على عملائك.'
                                : 'Missing a business? Add it to the Libyan community ledger for free, or claim your business page as an owner.'}
                        </p>
                    </div>
                    <div className="flex flex-wrap gap-3 shrink-0">
                        <Link
                            href="/add"
                            className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm transition-colors"
                        >
                            {isRTL ? '+ أضف نشاطاً' : '+ Add Business'}
                        </Link>
                        <Link
                            href="/merchant/login"
                            className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-sm border border-white/20 transition-colors"
                        >
                            {isRTL ? 'بوابة التجار' : 'Merchant Portal'}
                        </Link>
                    </div>
                </section>
            </div>
        </div>
    );
}
