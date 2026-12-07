import Link from 'next/link';
import { notFound } from 'next/navigation';
import { createClient } from '@supabase/supabase-js';
import {
    ChevronLeft,
    ChevronRight,
    Clock,
    MapPin,
    Sparkles,
    Globe,
    Lightbulb,
    Zap,
    ThumbsUp,
    Store,
    BadgeCheck,
    BookOpen,
    Compass,
    HelpCircle,
    Info,
    ArrowLeft,
    ArrowRight,
    Camera,
    ExternalLink,
    Navigation as NavigationIcon,
    Utensils,
} from 'lucide-react';
import {
    LIBYA_BLOG_POSTS,
    getBlogPostBySlug,
    getRelatedBlogPosts,
    buildBlogPostMetadata,
    buildBlogPostJsonLd,
} from '@/lib/libyaBlog';
import { getGuideBySlug } from '@/lib/libyaGuides';
import { formatBusinessLocation } from '@/lib/locationDisplay';
import { getSiteUrl, serializeJsonLd } from '@/lib/seo';
import GuideShareButton from '@/components/consumer/GuideShareButton';

export const revalidate = 120;

const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } }
);

export function generateStaticParams() {
    return LIBYA_BLOG_POSTS.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params, searchParams }) {
    const slug = (await params).slug;
    const lang = (await searchParams)?.lang === 'en' ? 'en' : 'ar';
    const post = getBlogPostBySlug(slug);

    if (!post) {
        return {
            title: lang === 'en' ? 'Article Not Found | Tagdeer' : 'المقال غير موجود | تقدير',
            robots: { index: false, follow: true },
        };
    }

    return buildBlogPostMetadata(post, lang);
}

export default async function LibyaBlogArticlePage({ params, searchParams }) {
    const slug = (await params).slug;
    const lang = (await searchParams)?.lang === 'en' ? 'en' : 'ar';
    const isRTL = lang !== 'en';
    const post = getBlogPostBySlug(slug);

    if (!post) {
        notFound();
    }

    // Collect all unique place slugs from top-level featuredPlaceSlugs AND inline section tryAtPlaces (single batched query)
    const sectionPlaceSlugs = (post.sections || []).flatMap((sec) =>
        Array.isArray(sec.tryAtPlaces) ? sec.tryAtPlaces.map((p) => p.slug).filter(Boolean) : []
    );
    const allQuerySlugs = Array.from(
        new Set([...(Array.isArray(post.featuredPlaceSlugs) ? post.featuredPlaceSlugs : []), ...sectionPlaceSlugs])
    );

    let featuredPlaces = [];
    const placeBySlug = new Map();
    if (allQuerySlugs.length > 0) {
        try {
            const { data: rows } = await supabase
                .from('storefronts')
                .select(`
                    slug,
                    logo_url,
                    seo_metadata,
                    businesses!inner (
                        id, name, region, neighborhood, category, google_maps_url, recommends, complains, display_score, claimed_by
                    )
                `)
                .eq('status', 'published')
                .in('slug', allQuerySlugs);

            if (Array.isArray(rows)) {
                rows.forEach((row) => {
                    if (!row?.slug || !row?.businesses) return;
                    const biz = row.businesses;
                    const recommends = biz.recommends || 0;
                    const complains = biz.complains || 0;
                    const totalVotes = recommends + complains;
                    const gaderScore =
                        biz.display_score != null && totalVotes > 0
                            ? Math.round(biz.display_score)
                            : totalVotes > 0
                                ? Math.round((recommends / totalVotes) * 100)
                                : null;
                    const loc = formatBusinessLocation({
                        region: biz.region,
                        neighborhood: biz.neighborhood,
                        seoMetadata: row.seo_metadata,
                        contextRegion: null,
                        lang,
                    });
                    const englishName = row.seo_metadata?.english_name || null;
                    const mapsUrl =
                        biz.google_maps_url ||
                        `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
                            [englishName || biz.name, biz.neighborhood, biz.region || 'Libya', 'Libya'].filter(Boolean).join(', ')
                        )}`;
                    placeBySlug.set(row.slug, {
                        slug: row.slug,
                        name: biz.name,
                        englishName,
                        locationLabel: loc.fullLabel,
                        mapsUrl,
                        isClaimed: Boolean(biz.claimed_by),
                        recommends,
                        complains,
                        totalVotes,
                        gaderScore,
                    });
                });

                featuredPlaces = (post.featuredPlaceSlugs || [])
                    .map((s) => placeBySlug.get(s))
                    .filter(Boolean);
            }
        } catch (err) {
            console.error(`[blog/${slug}] Failed to fetch featured places:`, err);
        }
    }

    const { articleJsonLd, breadcrumbJsonLd, faqJsonLd } = buildBlogPostJsonLd(post, featuredPlaces, lang);
    const relatedPosts = getRelatedBlogPosts(post.slug, 3);
    const relatedGuides = (post.relatedGuideSlugs || []).map((g) => getGuideBySlug(g)).filter(Boolean);

    const siteUrl = getSiteUrl();
    const shareUrl = `${siteUrl}/blog/${post.slug}${lang === 'en' ? '?lang=en' : ''}`;
    const BreadcrumbSep = isRTL ? ChevronLeft : ChevronRight;
    const DirArrow = isRTL ? ArrowLeft : ArrowRight;
    const langSuffix = lang === 'en' ? '?lang=en' : '';

    return (
        <div className="min-h-screen bg-slate-50 pb-20" dir={isRTL ? 'rtl' : 'ltr'}>
            {/* Structured Data JSON-LD */}
            <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(articleJsonLd) }} />
            <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbJsonLd) }} />
            {faqJsonLd && (
                <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(faqJsonLd) }} />
            )}

            {/* Magazine Hero Header */}
            <header className="relative bg-slate-950 text-white overflow-hidden">
                <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-12 space-y-6">
                    {/* Breadcrumbs + Bilingual Switch */}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <nav aria-label="Breadcrumbs">
                            <ol className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-slate-400">
                                <li>
                                    <Link href="/" className="hover:text-emerald-300 transition-colors">
                                        {isRTL ? 'الرئيسية' : 'Home'}
                                    </Link>
                                </li>
                                <li aria-hidden="true"><BreadcrumbSep className="w-3.5 h-3.5" /></li>
                                <li>
                                    <Link href={`/blog${langSuffix}`} className="hover:text-emerald-300 transition-colors">
                                        {isRTL ? 'المدونة' : 'Blog'}
                                    </Link>
                                </li>
                                <li aria-hidden="true"><BreadcrumbSep className="w-3.5 h-3.5" /></li>
                                <li aria-current="page" className="text-emerald-300 font-bold truncate max-w-[220px] sm:max-w-xs">
                                    {isRTL ? post.badgeAr : post.badgeEn}
                                </li>
                            </ol>
                        </nav>

                        <Link
                            href={isRTL ? `/blog/${post.slug}?lang=en` : `/blog/${post.slug}`}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-bold text-white transition-colors"
                        >
                            <Globe className="w-3.5 h-3.5 text-emerald-300" aria-hidden="true" />
                            <span>{isRTL ? 'Read in English' : 'اقرأ بالعربية'}</span>
                        </Link>
                    </div>

                    {/* Meta Pills */}
                    <div className="flex flex-wrap items-center gap-3 text-xs font-bold">
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-300">
                            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                            {isRTL ? post.badgeAr : post.badgeEn}
                        </span>
                        <span className="inline-flex items-center gap-1 text-slate-300">
                            <MapPin className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                            {isRTL ? post.cityTagAr : post.cityTagEn}
                        </span>
                        <span className="inline-flex items-center gap-1 text-slate-300">
                            <Clock className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                            {isRTL ? `${post.readMinutes} دقائق قراءة` : `${post.readMinutes} min read`}
                        </span>
                    </div>

                    <h1 className="text-3xl sm:text-4xl md:text-5xl font-black leading-tight tracking-tight">
                        {isRTL ? post.titleAr : post.titleEn}
                    </h1>

                    <p className="text-slate-300 text-base sm:text-lg leading-relaxed max-w-3xl">
                        {isRTL ? post.excerptAr : post.excerptEn}
                    </p>

                    {/* Cover Photography Frame with Authentic Photographer Attribution */}
                    <figure className="pt-2 space-y-2.5">
                        <div className="relative rounded-3xl overflow-hidden border border-white/10 shadow-2xl aspect-[16/9] bg-slate-900">
                            <img
                                src={post.coverImage}
                                alt={isRTL ? post.coverAltAr : post.coverAltEn}
                                width={1400}
                                height={781}
                                fetchPriority="high"
                                className="w-full h-full object-cover"
                            />
                        </div>
                        {post.photoCredit && (
                            <figcaption className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-slate-400">
                                <span className="inline-flex items-center gap-1.5">
                                    <MapPin className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
                                    <span>{isRTL ? post.photoCredit.locationAr : post.photoCredit.locationEn}</span>
                                </span>
                                <a
                                    href={post.photoCredit.sourceUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 text-slate-300 hover:text-emerald-300 transition-colors"
                                >
                                    <Camera className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
                                    <span>
                                        {isRTL
                                            ? `تصوير: ${post.photoCredit.authorAr} • ${post.photoCredit.license}`
                                            : `Photo by ${post.photoCredit.author} • ${post.photoCredit.license} (${post.photoCredit.sourceLabel})`}
                                    </span>
                                    <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                                </a>
                            </figcaption>
                        )}
                    </figure>
                </div>
            </header>

            {/* Editorial Body + Sticky Sidebar */}
            <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 mt-10">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                    {/* Main Article Column */}
                    <article className="lg:col-span-8 space-y-10">
                        {/* Key Takeaways / At a Glance */}
                        <section id="article-highlights" className="bg-gradient-to-br from-emerald-50 to-amber-50/60 rounded-3xl border border-emerald-200/80 p-5 sm:p-7 space-y-3">
                            <h2 className="text-base font-black text-emerald-950 flex items-center gap-2">
                                <Sparkles className="w-5 h-5 text-emerald-600" aria-hidden="true" />
                                <span>{isRTL ? 'خلاصة سريعة للزائر' : 'Traveler Quick Takeaways'}</span>
                            </h2>
                            <ul className="space-y-2.5 text-sm text-slate-700 leading-relaxed">
                                {(isRTL ? post.highlightsAr : post.highlightsEn).map((item, idx) => (
                                    <li key={idx} className="flex items-start gap-2.5">
                                        <span className="w-2 h-2 rounded-full bg-emerald-500 mt-2 shrink-0" aria-hidden="true" />
                                        <span>{item}</span>
                                    </li>
                                ))}
                            </ul>
                        </section>

                        {/* Long-Form Editorial Sections */}
                        <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-5 sm:p-10 space-y-9 sm:space-y-10">
                            {post.sections.map((section) => (
                                <section key={section.id} id={section.id} className="scroll-mt-24 space-y-4">
                                    <h2 className="text-2xl sm:text-3xl font-black text-slate-900 leading-snug">
                                        {isRTL ? section.headingAr : section.headingEn}
                                    </h2>

                                    {(isRTL ? section.paragraphsAr : section.paragraphsEn).map((para, pIdx) => (
                                        <p key={pIdx} className="text-slate-700 text-base sm:text-lg leading-8">
                                            {para}
                                        </p>
                                    ))}

                                    {(isRTL ? section.proTipAr : section.proTipEn) && (
                                        <aside className="mt-4 rounded-2xl bg-amber-50/80 border border-amber-200/80 p-4 flex items-start gap-3">
                                            <Lightbulb className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
                                            <p className="text-sm font-semibold text-amber-950 leading-relaxed">
                                                {isRTL ? section.proTipAr : section.proTipEn}
                                            </p>
                                        </aside>
                                    )}

                                    {/* Inline "Where to Try This Experience" Place Cards */}
                                    {Array.isArray(section.tryAtPlaces) && section.tryAtPlaces.length > 0 && (() => {
                                        const resolved = section.tryAtPlaces
                                            .map((item) => {
                                                const live = placeBySlug.get(item.slug);
                                                return live ? { ...live, dishNoteAr: item.dishNoteAr, dishNoteEn: item.dishNoteEn } : null;
                                            })
                                            .filter(Boolean);
                                        if (resolved.length === 0) return null;
                                        return (
                                            <div className="mt-5 rounded-2xl bg-emerald-50/60 border border-emerald-200/80 p-4 sm:p-5 space-y-3">
                                                <div className="flex items-center gap-2 text-xs font-black text-emerald-900 uppercase tracking-wide">
                                                    <Utensils className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                                                    <span>
                                                        {isRTL
                                                            ? 'أين تجرّب هذه التجربة الآن؟'
                                                            : 'Where to Try This Experience Now'}
                                                    </span>
                                                </div>
                                                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3 list-none p-0 m-0">
                                                    {resolved.map((p) => {
                                                        const pName = isRTL ? p.name : (p.englishName || p.name);
                                                        const dishNote = isRTL ? p.dishNoteAr : p.dishNoteEn;
                                                        return (
                                                            <li
                                                                key={p.slug}
                                                                className="bg-white rounded-xl border border-emerald-100 p-3.5 shadow-xs flex flex-col justify-between gap-2.5"
                                                            >
                                                                <div>
                                                                    <div className="flex items-start justify-between gap-2">
                                                                        <Link
                                                                            href={`/b/${p.slug}${langSuffix}`}
                                                                            className="font-extrabold text-sm text-slate-900 hover:text-emerald-700 leading-snug transition-colors"
                                                                        >
                                                                            {pName}
                                                                        </Link>
                                                                        {p.gaderScore != null ? (
                                                                            <span className="shrink-0 px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[11px] font-black">
                                                                                {p.gaderScore}%
                                                                            </span>
                                                                        ) : (
                                                                            <span className="shrink-0 px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold">
                                                                                {isRTL ? 'قيّمه' : 'Rate'}
                                                                            </span>
                                                                        )}
                                                                    </div>
                                                                    <p className="text-[11px] font-semibold text-emerald-700 inline-flex items-center gap-1 mt-1">
                                                                        <MapPin className="w-3 h-3 shrink-0" aria-hidden="true" />
                                                                        <span>{p.locationLabel}</span>
                                                                    </p>
                                                                    {dishNote && (
                                                                        <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                                                                            {dishNote}
                                                                        </p>
                                                                    )}
                                                                </div>
                                                                <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                                                                    <Link
                                                                        href={`/b/${p.slug}${langSuffix}#storefront-vote-section`}
                                                                        className="flex-1 py-1.5 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] text-center transition-colors"
                                                                    >
                                                                        {isRTL ? 'أعطِ تقديرك' : 'Give Tagdeer'}
                                                                    </Link>
                                                                    <a
                                                                        href={p.mapsUrl}
                                                                        target="_blank"
                                                                        rel="noopener noreferrer"
                                                                        className="py-1.5 px-2.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-[11px] inline-flex items-center gap-1 transition-colors"
                                                                    >
                                                                        <NavigationIcon className="w-3 h-3" aria-hidden="true" />
                                                                        <span>{isRTL ? 'خريطة' : 'Maps'}</span>
                                                                    </a>
                                                                </div>
                                                            </li>
                                                        );
                                                    })}
                                                </ul>
                                            </div>
                                        );
                                    })()}
                                </section>
                            ))}
                        </div>

                        {/* Live Vetted Tagdeer Venues Mentioned in This Article */}
                        {featuredPlaces.length > 0 && (
                            <section aria-labelledby="article-places-heading" className="space-y-4">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <h2 id="article-places-heading" className="text-2xl font-black text-slate-900 flex items-center gap-2">
                                        <Store className="w-6 h-6 text-emerald-600" aria-hidden="true" />
                                        <span>
                                            {isRTL ? 'الأماكن المذكورة في المقال — مؤشر القَدْر المباشر' : 'Places Featured in This Guide — Live Gader Index'}
                                        </span>
                                    </h2>
                                </div>

                                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    {featuredPlaces.map((place) => (
                                        <li
                                            key={place.slug}
                                            className="bg-white rounded-2xl border border-slate-200 p-5 hover:border-emerald-400 hover:shadow-md transition-all flex flex-col justify-between gap-4"
                                        >
                                            <div className="flex items-start justify-between gap-3">
                                                <div className="min-w-0">
                                                    <h3 className="font-extrabold text-slate-900 leading-snug flex items-center gap-1.5 flex-wrap">
                                                        <Link href={`/b/${place.slug}${langSuffix}`} className="hover:text-emerald-700 transition-colors">
                                                            {isRTL ? place.name : (place.englishName || place.name)}
                                                        </Link>
                                                        {place.isClaimed && (
                                                            <BadgeCheck className="w-4 h-4 text-blue-600 shrink-0" aria-hidden="true" />
                                                        )}
                                                    </h3>
                                                    {(isRTL ? place.englishName : (place.englishName && place.englishName !== place.name ? place.name : null)) && (
                                                        <p
                                                            className="text-xs font-semibold text-slate-400 mt-0.5"
                                                            lang={isRTL ? 'en' : 'ar'}
                                                            dir={isRTL ? 'ltr' : 'rtl'}
                                                        >
                                                            {isRTL ? place.englishName : place.name}
                                                        </p>
                                                    )}
                                                    <p className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 mt-2">
                                                        <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                                        <span>{place.locationLabel}</span>
                                                    </p>
                                                </div>

                                                {place.gaderScore != null ? (
                                                    <div className="shrink-0 text-center px-2.5 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200">
                                                        <div className="text-base font-black text-emerald-700 leading-none">{place.gaderScore}%</div>
                                                        <div className="text-[10px] font-bold text-emerald-600 mt-0.5">
                                                            {isRTL ? 'القَدْر' : 'Gader'}
                                                        </div>
                                                    </div>
                                                ) : (
                                                    <span className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                                                        <Zap className="w-3 h-3" aria-hidden="true" />
                                                        {isRTL ? 'قيّمه أولاً' : 'Rate first'}
                                                    </span>
                                                )}
                                            </div>

                                            <div className="flex items-center gap-2 pt-3 border-t border-slate-100">
                                                <Link
                                                    href={`/b/${place.slug}${langSuffix}#storefront-vote-section`}
                                                    className="flex-1 py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs text-center inline-flex items-center justify-center gap-1.5 transition-colors"
                                                >
                                                    <ThumbsUp className="w-3.5 h-3.5" aria-hidden="true" />
                                                    <span>{isRTL ? 'أعطِ تقديرك' : 'Give Tagdeer'}</span>
                                                </Link>
                                                <Link
                                                    href={`/b/${place.slug}${langSuffix}`}
                                                    className="py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-colors"
                                                >
                                                    {isRTL ? 'التفاصيل' : 'Profile'}
                                                </Link>
                                                <a
                                                    href={place.mapsUrl}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    aria-label={isRTL ? 'الاتجاهات' : 'Directions'}
                                                    className="p-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 transition-colors"
                                                >
                                                    <NavigationIcon className="w-3.5 h-3.5" aria-hidden="true" />
                                                </a>
                                            </div>
                                        </li>
                                    ))}
                                </ul>
                            </section>
                        )}

                        {/* FAQ Accordion (Matches FAQPage JSON-LD) */}
                        {post.faqs?.length > 0 && (
                            <section aria-labelledby="blog-faq-heading" className="space-y-4">
                                <h2 id="blog-faq-heading" className="text-2xl font-black text-slate-900 flex items-center gap-2">
                                    <HelpCircle className="w-6 h-6 text-emerald-600" aria-hidden="true" />
                                    <span>{isRTL ? 'أسئلة شائعة للزوار' : 'Visitor FAQs'}</span>
                                </h2>
                                <div className="space-y-3">
                                    {post.faqs.map((faq, idx) => (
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

                        {/* Editorial Neutrality & Authentic Libyan Photography Attribution Notice */}
                        <div className="bg-slate-100 rounded-2xl p-4 border border-slate-200 flex items-start gap-2.5 text-xs text-slate-600 leading-relaxed">
                            <Info className="w-4 h-4 shrink-0 mt-0.5 text-slate-400" aria-hidden="true" />
                            <div className="space-y-1.5">
                                <p>
                                    {isRTL
                                        ? 'هذا المقال التحريري مستقل بالكامل ولا يتضمن إعلانات مدفوعة. جميع الأماكن المذكورة مرتبطة بسجل الثقة العام ومؤشر القَدْر الموثّق على منصة تقدير ليبيا.'
                                        : 'This editorial guide is 100% independent with zero paid placements. Every featured venue links directly to its live community Gader Index profile on Tagdeer Libya.'}
                                </p>
                                <p className="text-slate-500">
                                    {isRTL
                                        ? 'تعتمد أدلة تقدير صوراً حقيقية لليبيا مع حفظ كامل حقوق المصوّرين الليبيين والدوليين. هل أنت مصوّر ليبي وتود مشاركة صورك الموثّقة باسمك في أدلة ليبيا؟ تواصل معنا عبر support@tagdeer.app.'
                                        : 'Tagdeer guides feature authentic photographs of Libya with full photographer attribution. Are you a Libyan photographer who wants your work featured with credit? Reach us at support@tagdeer.app.'}
                                </p>
                            </div>
                        </div>
                    </article>

                    {/* Sticky Editorial Sidebar */}
                    <aside className="lg:col-span-4 space-y-6 lg:sticky lg:top-24">
                        {/* Table of Contents */}
                        <nav aria-label={isRTL ? 'محتويات المقال' : 'Article contents'} className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-3">
                            <h2 className="text-sm font-black text-slate-900 flex items-center gap-2 uppercase tracking-wide">
                                <BookOpen className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                                <span>{isRTL ? 'محتويات الدليل' : 'In This Guide'}</span>
                            </h2>
                            <ol className="space-y-2 text-sm">
                                {post.sections.map((section, idx) => (
                                    <li key={section.id}>
                                        <a
                                            href={`#${section.id}`}
                                            className="flex items-start gap-2 text-slate-600 hover:text-emerald-700 font-semibold leading-snug transition-colors py-1"
                                        >
                                            <span className="text-emerald-600 font-black">{idx + 1}.</span>
                                            <span>{isRTL ? section.headingAr : section.headingEn}</span>
                                        </a>
                                    </li>
                                ))}
                            </ol>
                        </nav>

                        {/* Share Card */}
                        <div className="bg-slate-900 text-white rounded-3xl p-6 shadow-md space-y-4">
                            <h2 className="text-base font-black">
                                {isRTL ? 'شارك الدليل مع أصدقائك أو ضيوفك' : 'Share With Fellow Travelers'}
                            </h2>
                            <p className="text-xs text-slate-300 leading-relaxed">
                                {isRTL
                                    ? 'هل تعرف صديقاً يزور ليبيا قريباً أو يسأل أين يذهب في طرابلس؟ أرسل له هذا الدليل مباشرة.'
                                    : 'Know someone visiting Tripoli, Benghazi, or Misrata soon? Send them this guide directly.'}
                            </p>
                            <GuideShareButton
                                title={isRTL ? post.titleAr : post.titleEn}
                                shareUrl={shareUrl}
                                isRTL={isRTL}
                            />
                        </div>

                        {/* Cross-Link to Live Ranking Guides */}
                        {relatedGuides.length > 0 && (
                            <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-4">
                                <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
                                    <Compass className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                                    <span>{isRTL ? 'أدلة الترتيب المباشر' : 'Live Community Rankings'}</span>
                                </h2>
                                <div className="space-y-3">
                                    {relatedGuides.map((g) => (
                                        <Link
                                            key={g.slug}
                                            href={`/guides/${g.slug}${langSuffix}`}
                                            className="block rounded-2xl border border-slate-200 hover:border-emerald-400 p-4 transition-all hover:bg-emerald-50/40"
                                        >
                                            <span className="text-[11px] font-bold text-emerald-700">
                                                {isRTL ? g.badgeAr : g.badgeEn}
                                            </span>
                                            <p className="text-sm font-extrabold text-slate-900 mt-1 leading-snug">
                                                {isRTL ? g.titleAr : g.titleEn}
                                            </p>
                                        </Link>
                                    ))}
                                </div>
                            </div>
                        )}
                    </aside>
                </div>

                {/* Keep Reading — Related Blog Articles */}
                {relatedPosts.length > 0 && (
                    <section aria-labelledby="related-blog-heading" className="mt-16 pt-10 border-t border-slate-200 space-y-6">
                        <div className="flex items-center justify-between gap-3">
                            <h2 id="related-blog-heading" className="text-2xl font-black text-slate-900">
                                {isRTL ? 'مقالات وأدلة أخرى من مدونة تقدير' : 'More From Tagdeer Libya Journal'}
                            </h2>
                            <Link href={`/blog${langSuffix}`} className="text-sm font-bold text-emerald-700 hover:underline inline-flex items-center gap-1">
                                <span>{isRTL ? 'كل المقالات' : 'All Articles'}</span>
                                <DirArrow className="w-4 h-4" aria-hidden="true" />
                            </Link>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                            {relatedPosts.map((rp) => (
                                <Link
                                    key={rp.slug}
                                    href={`/blog/${rp.slug}${langSuffix}`}
                                    className="group bg-white rounded-3xl border border-slate-200 overflow-hidden hover:border-emerald-400 hover:shadow-md transition-all flex flex-col"
                                >
                                    <div className="aspect-[16/9] overflow-hidden bg-slate-900">
                                        <img
                                            src={rp.coverImage}
                                            alt={isRTL ? rp.coverAltAr : rp.coverAltEn}
                                            width={1400}
                                            height={781}
                                            loading="lazy"
                                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                                        />
                                    </div>
                                    <div className="p-5 flex-1 flex flex-col justify-between gap-3">
                                        <div>
                                            <span className="text-[11px] font-bold text-emerald-700">
                                                {isRTL ? rp.badgeAr : rp.badgeEn}
                                            </span>
                                            <h3 className="font-extrabold text-slate-900 text-base mt-1.5 leading-snug group-hover:text-emerald-700 transition-colors line-clamp-2">
                                                {isRTL ? rp.titleAr : rp.titleEn}
                                            </h3>
                                        </div>
                                        <span className="text-xs font-bold text-slate-400">
                                            {isRTL ? `${rp.readMinutes} دقائق قراءة` : `${rp.readMinutes} min read`}
                                        </span>
                                    </div>
                                </Link>
                            ))}
                        </div>
                    </section>
                )}
            </div>
        </div>
    );
}
