'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import {
    BookOpen,
    Clock,
    MapPin,
    Sparkles,
    Compass,
    ArrowLeft,
    ArrowRight,
    Globe,
    Camera,
} from 'lucide-react';
import { useTagdeer } from '@/context/TagdeerContext';
import { BLOG_CATEGORIES, LIBYA_BLOG_POSTS } from '@/lib/libyaBlog';
import { LIBYA_GUIDES } from '@/lib/libyaGuides';

export default function BlogIndexClient({ initialLang = null }) {
    const { lang: contextLang } = useTagdeer() || {};
    const effectiveLang = initialLang || contextLang || 'ar';
    const isRTL = effectiveLang !== 'en';
    const [activeCategory, setActiveCategory] = useState('all');

    const featuredPost = LIBYA_BLOG_POSTS.find((p) => p.featured) || LIBYA_BLOG_POSTS[0];
    const filteredPosts = useMemo(() => {
        if (activeCategory === 'all') {
            return LIBYA_BLOG_POSTS.filter((p) => p.slug !== featuredPost.slug);
        }
        return LIBYA_BLOG_POSTS.filter((p) => p.category === activeCategory);
    }, [activeCategory, featuredPost.slug]);

    const DirArrow = isRTL ? ArrowLeft : ArrowRight;
    const langSuffix = effectiveLang === 'en' ? '?lang=en' : '';

    return (
        <div className="min-h-screen bg-slate-50 pb-20" dir={isRTL ? 'rtl' : 'ltr'}>
            {/* Editorial Magazine Masthead */}
            <header className="relative bg-gradient-to-br from-slate-950 via-emerald-950 to-slate-900 text-white overflow-hidden">
                <div className="absolute inset-0 opacity-15 bg-[radial-gradient(#34d399_1px,transparent_1px)] [background-size:28px_28px]" />
                <div className="absolute -top-24 -end-24 w-96 h-96 rounded-full bg-emerald-500/15 blur-3xl pointer-events-none" />
                <div className="absolute -bottom-24 -start-24 w-80 h-80 rounded-full bg-amber-400/10 blur-3xl pointer-events-none" />

                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 md:py-20 relative z-10">
                    <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
                        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/10 border border-white/20 text-xs font-bold text-emerald-300 backdrop-blur-sm">
                            <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{isRTL ? 'مدونة تقدير ليبيا • مقالات وأدلة الزوار' : 'TAGDEER LIBYA JOURNAL • TRAVEL & LOCAL ADVISORY'}</span>
                        </div>

                        <Link
                            href={isRTL ? '/blog?lang=en' : '/blog'}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-bold text-white transition-colors"
                        >
                            <Globe className="w-3.5 h-3.5 text-emerald-300" aria-hidden="true" />
                            <span>{isRTL ? 'Visiting Libya? Read in English' : 'اقرأ المدونة بالعربية'}</span>
                        </Link>
                    </div>

                    <div className="max-w-3xl space-y-4">
                        <h1 className="text-3xl sm:text-5xl font-black tracking-tight leading-tight">
                            {isRTL
                                ? 'أين تذهب وماذا تفعل في ليبيا؟ أدلة ومقالات موثّقة'
                                : 'Where to Go & What to Do in Libya: The Editorial Guide'}
                        </h1>
                        <p className="text-slate-300 text-base sm:text-lg leading-relaxed">
                            {isRTL
                                ? 'مقالات استكشافية للزوار والسياح والمقيمين حول طرابلس وبنغازي ومصراتة — من خطط 48 ساعة في المدينة القديمة وأرقى مقاهي القهوة المختصة إلى نصائح السفر العملية، مرتبطة مباشرةً بمؤشر القَدْر الموثّق.'
                                : 'Magazine-grade itineraries and practical local advisory for travelers, returning diaspora, and residents — covering Tripoli’s Old City, coastal seafood, specialty coffee walks, hotels, and first-timer essentials backed by live Gader Index scores.'}
                        </p>
                    </div>
                </div>
            </header>

            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 -mt-10 relative z-20 space-y-12">
                {/* Featured Flagship Editorial Card */}
                {activeCategory === 'all' && featuredPost && (
                    <article className="group bg-white rounded-[2rem] border border-slate-200/90 shadow-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 hover:border-emerald-300 transition-all">
                        <Link
                            href={`/blog/${featuredPost.slug}${langSuffix}`}
                            className="lg:col-span-7 relative overflow-hidden bg-slate-900 min-h-[260px] sm:min-h-[360px]"
                        >
                            <img
                                src={featuredPost.coverImage}
                                alt={isRTL ? featuredPost.coverAltAr : featuredPost.coverAltEn}
                                width={1400}
                                height={781}
                                fetchPriority="high"
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/60 via-transparent to-transparent" />
                            <span className="absolute top-5 start-5 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-amber-400 text-slate-950 text-xs font-black shadow-md">
                                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                                {isRTL ? 'دليل مميز للزوار' : 'Featured Guide'}
                            </span>
                            {featuredPost.photoCredit && (
                                <span className="absolute bottom-3 end-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-black/60 text-white/90 text-[11px] font-semibold backdrop-blur-sm">
                                    <Camera className="w-3 h-3 text-amber-300 shrink-0" aria-hidden="true" />
                                    <span>
                                        {isRTL ? `تصوير: ${featuredPost.photoCredit.author}` : `Photo: ${featuredPost.photoCredit.author}`}
                                    </span>
                                </span>
                            )}
                        </Link>

                        <div className="lg:col-span-5 p-7 sm:p-10 flex flex-col justify-between gap-6">
                            <div className="space-y-4">
                                <div className="flex flex-wrap items-center gap-3 text-xs font-bold text-slate-500">
                                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200/70">
                                        <MapPin className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                                        {isRTL ? featuredPost.cityTagAr : featuredPost.cityTagEn}
                                    </span>
                                    <span className="inline-flex items-center gap-1">
                                        <Clock className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                                        {isRTL ? `${featuredPost.readMinutes} دقائق قراءة` : `${featuredPost.readMinutes} min read`}
                                    </span>
                                </div>

                                <h2 className="text-2xl sm:text-3xl font-black text-slate-900 leading-snug group-hover:text-emerald-700 transition-colors">
                                    <Link href={`/blog/${featuredPost.slug}${langSuffix}`}>
                                        {isRTL ? featuredPost.titleAr : featuredPost.titleEn}
                                    </Link>
                                </h2>

                                <p className="text-slate-600 text-sm sm:text-base leading-relaxed">
                                    {isRTL ? featuredPost.excerptAr : featuredPost.excerptEn}
                                </p>
                            </div>

                            <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
                                <Link
                                    href={`/blog/${featuredPost.slug}${langSuffix}`}
                                    className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-slate-900 hover:bg-emerald-700 text-white font-extrabold text-sm transition-colors shadow-sm"
                                >
                                    <span>{isRTL ? 'اقرأ الدليل الكامل' : 'Read Full Itinerary'}</span>
                                    <DirArrow className="w-4 h-4" aria-hidden="true" />
                                </Link>
                                <span className="text-xs font-bold text-slate-400">
                                    {isRTL ? `${featuredPost.featuredPlaceSlugs.length} عناوين موثّقة` : `${featuredPost.featuredPlaceSlugs.length} vetted spots`}
                                </span>
                            </div>
                        </div>
                    </article>
                )}

                {/* Category Filter Tabs */}
                <div className="flex flex-wrap items-center gap-2" role="region" aria-label={isRTL ? 'تصفية المقالات حسب الموضوع' : 'Filter articles by topic'}>
                    {BLOG_CATEGORIES.map((cat) => {
                        const isActive = activeCategory === cat.id;
                        return (
                                <button
                                key={cat.id}
                                type="button"
                                aria-pressed={isActive}
                                onClick={() => setActiveCategory(cat.id)}
                                className={`min-h-[40px] px-4 py-2 rounded-full text-xs sm:text-sm font-bold border transition-all ${
                                    isActive
                                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                                        : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-400 hover:text-emerald-700'
                                }`}
                            >
                                {isRTL ? cat.ar : cat.en}
                            </button>
                        );
                    })}
                </div>

                {/* Editorial Articles Grid */}
                <section aria-labelledby="blog-stories-heading">
                    <h2 id="blog-stories-heading" className="sr-only">
                        {isRTL ? 'أحدث المقالات والأدلة الاستكشافية' : 'Latest Editorial Guides & Stories'}
                    </h2>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
                        {filteredPosts.map((post) => (
                            <article
                                key={post.slug}
                                className="group bg-white rounded-3xl border border-slate-200 shadow-sm hover:shadow-xl hover:border-emerald-300 transition-all overflow-hidden flex flex-col"
                            >
                                <Link
                                    href={`/blog/${post.slug}${langSuffix}`}
                                    className="relative aspect-[16/9] overflow-hidden bg-slate-900 block"
                                >
                                    <img
                                        src={post.coverImage}
                                        alt={isRTL ? post.coverAltAr : post.coverAltEn}
                                        width={1400}
                                        height={781}
                                        loading="lazy"
                                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                                    />
                                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/50 via-transparent to-transparent" />
                                    <span className="absolute bottom-3 start-3 max-w-[44%] truncate inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/95 text-slate-900 text-[11px] font-extrabold shadow-sm backdrop-blur-sm">
                                        <MapPin className="w-3 h-3 text-emerald-600 shrink-0" aria-hidden="true" />
                                        <span className="truncate">{isRTL ? post.cityTagAr : post.cityTagEn}</span>
                                    </span>
                                    {post.photoCredit && (
                                        <span className="absolute bottom-3 end-3 max-w-[48%] inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-black/65 text-white/95 text-[10px] font-medium backdrop-blur-sm">
                                            <Camera className="w-2.5 h-2.5 text-amber-300 shrink-0" aria-hidden="true" />
                                            <span className="truncate">{post.photoCredit.author}</span>
                                        </span>
                                    )}
                                </Link>

                                <div className="p-6 flex-1 flex flex-col justify-between gap-4">
                                    <div className="space-y-3">
                                        <div className="flex items-center justify-between gap-2 text-xs font-bold">
                                            <span className="text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-md border border-emerald-100">
                                                {isRTL ? post.badgeAr : post.badgeEn}
                                            </span>
                                            <span className="inline-flex items-center gap-1 text-slate-400">
                                                <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                                                {isRTL ? `${post.readMinutes} د` : `${post.readMinutes} min`}
                                            </span>
                                        </div>

                                        <h3 className="text-lg font-black text-slate-900 leading-snug group-hover:text-emerald-700 transition-colors line-clamp-2">
                                            <Link href={`/blog/${post.slug}${langSuffix}`}>
                                                {isRTL ? post.titleAr : post.titleEn}
                                            </Link>
                                        </h3>

                                        <p className="text-sm text-slate-600 leading-relaxed line-clamp-3">
                                            {isRTL ? post.excerptAr : post.excerptEn}
                                        </p>
                                    </div>

                                    <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-xs font-extrabold">
                                        <span className="text-slate-400">
                                            {isRTL ? `${post.featuredPlaceSlugs.length} أماكن موثّقة` : `${post.featuredPlaceSlugs.length} vetted places`}
                                        </span>
                                        <Link
                                            href={`/blog/${post.slug}${langSuffix}`}
                                            className="inline-flex items-center gap-1 text-emerald-700 group-hover:text-emerald-800"
                                        >
                                            <span>{isRTL ? 'اقرأ المقال' : 'Read Story'}</span>
                                            <DirArrow className="w-3.5 h-3.5" aria-hidden="true" />
                                        </Link>
                                    </div>
                                </div>
                            </article>
                        ))}
                    </div>
                </section>

                {/* Bridge to Live Ranking Guides & Directory */}
                <section className="rounded-3xl bg-gradient-to-l from-emerald-900 via-slate-900 to-slate-950 text-white p-8 md:p-10 shadow-xl flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                    <div className="space-y-2 max-w-2xl">
                        <div className="inline-flex items-center gap-1.5 text-emerald-300 text-xs font-extrabold">
                            <Compass className="w-4 h-4" aria-hidden="true" />
                            <span>{isRTL ? 'أعطيهم تقديرك، واكسب قدرك' : 'Give Your Tagdeer, Earn Your Gader'}</span>
                        </div>
                        <h2 className="text-2xl sm:text-3xl font-black">
                            {isRTL ? 'هل زرت أحد هذه الأماكن في ليبيا؟' : 'Visited Any of These Places in Libya?'}
                        </h2>
                        <p className="text-slate-300 text-sm sm:text-base leading-relaxed">
                            {isRTL
                                ? 'تصفح أدلة الترتيب المجتمعي المباشر للمقاهي والمطاعم وصالونات التجميل والمعالم السياحية وشارك تقديرك الحقيقي ليساعد الزوار والمقيمين على اختيار الأفضل.'
                                : 'Jump into our live community ranking guides or browse 155+ verified businesses on Tagdeer to share your experience and guide fellow visitors.'}
                        </p>
                    </div>
                    <div className="flex flex-wrap gap-3 shrink-0">
                        <Link
                            href={`/guides${langSuffix}`}
                            className="px-5 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm transition-colors"
                        >
                            {isRTL ? `أدلة الترتيب المباشر (${LIBYA_GUIDES.length})` : `Live Ranking Guides (${LIBYA_GUIDES.length})`}
                        </Link>
                        <Link
                            href="/discover"
                            className="px-5 py-3 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/20 font-bold text-sm transition-colors"
                        >
                            {isRTL ? 'تصفح الدليل الكامل' : 'Explore Full Directory'}
                        </Link>
                    </div>
                </section>

                {/* Photographer Attribution Bar */}
                <section aria-label={isRTL ? 'حقوق التصوير الفوتوغرافي' : 'Photography Credits'} className="bg-white rounded-2xl border border-slate-200 px-5 py-4 text-xs text-slate-500 flex flex-wrap items-center gap-x-4 gap-y-2">
                    <span className="inline-flex items-center gap-1.5 font-bold text-slate-700">
                        <Camera className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                        {isRTL ? 'صور حقيقية لليبيا — حقوق المصوّرين:' : 'Authentic Libya Photography Credits:'}
                    </span>
                    {LIBYA_BLOG_POSTS.filter((p) => p.photoCredit).map((p) => (
                        <a
                            key={p.slug}
                            href={p.photoCredit.sourceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="hover:text-emerald-700 hover:underline transition-colors"
                        >
                            {p.photoCredit.author} ({p.photoCredit.license})
                        </a>
                    ))}
                </section>
            </div>
        </div>
    );
}
