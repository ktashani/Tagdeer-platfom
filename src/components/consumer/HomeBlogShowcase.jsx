'use client';

import React from 'react';
import Link from 'next/link';
import { BookOpen, Clock, MapPin, Sparkles, ArrowLeft, ArrowRight, Camera } from 'lucide-react';
import { LIBYA_BLOG_POSTS } from '@/lib/libyaBlog';

/**
 * Magazine-grade Editorial Journal & Travel Advisory section for the Landing Home Page.
 * Attracts international tourists, returning diaspora, and locals looking for
 * "what to do in Tripoli", "where to go in Libya", food, coffee, hotels, and visitor tips.
 */
export default function HomeBlogShowcase({ lang = 'ar', isRTL = true }) {
    const featured = LIBYA_BLOG_POSTS.find((p) => p.featured) || LIBYA_BLOG_POSTS[0];
    // Showcase a diverse mix across Travel, Women's Lifestyle, Coffee & Food on the homepage
    const preferredSideSlugs = [
        'best-ladies-salons-spas-skincare-tripoli-benghazi',
        'specialty-coffee-culture-tripoli-neighborhood-walk',
        'international-restaurants-libya-indian-italian-turkish-asian-guide',
    ];
    const sideStories = [
        ...preferredSideSlugs.map((slug) => LIBYA_BLOG_POSTS.find((p) => p.slug === slug)).filter(Boolean),
        ...LIBYA_BLOG_POSTS.filter((p) => p.slug !== featured.slug && !preferredSideSlugs.includes(p.slug)),
    ].slice(0, 3);
    const shownSlugs = new Set([featured.slug, ...sideStories.map((p) => p.slug)]);
    const moreStories = LIBYA_BLOG_POSTS.filter((p) => !shownSlugs.has(p.slug)).slice(0, 4);
    const DirArrow = isRTL ? ArrowLeft : ArrowRight;
    const langSuffix = lang === 'en' ? '?lang=en' : '';

    return (
        <section
            className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-14 pb-6"
            dir={isRTL ? 'rtl' : 'ltr'}
            aria-labelledby="home-blog-heading"
        >
            {/* Editorial Section Header */}
            <div className="flex flex-wrap items-end justify-between gap-4 mb-7">
                <div className="space-y-2 max-w-2xl">
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-extrabold">
                        <BookOpen className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                        <span>{isRTL ? 'مدونة تقدير • دليل الزوار والسياحة في ليبيا' : 'TAGDEER JOURNAL • LIBYA TRAVEL & ADVISORY'}</span>
                    </div>
                    <h2 id="home-blog-heading" className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                        {isRTL
                            ? 'تخطط لزيارة ليبيا أو تبحث أين تذهب في طرابلس؟'
                            : 'Visiting Libya or Wondering What to Do in Tripoli?'}
                    </h2>
                    <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                        {isRTL
                            ? 'مقالات وأدلة تحريرية متكاملة حول أجمل المعالم، المطبخ الليبي، القهوة المختصة، الفنادق ونصائح المسافرين — مرتبطة مباشرة بمؤشر القَدْر الموثّق.'
                            : 'Curated itineraries and practical visitor guides covering Tripoli’s Old City, Libyan cuisine, specialty coffee, coastal hotels, and local essentials — linked to live Gader Index scores.'}
                    </p>
                </div>

                <Link
                    href={`/blog${langSuffix}`}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-emerald-700 text-white font-bold text-sm transition-colors shadow-sm shrink-0"
                >
                    <span>{isRTL ? 'تصفح المدونة الكاملة' : 'Explore Full Journal'}</span>
                    <DirArrow className="w-4 h-4" aria-hidden="true" />
                </Link>
            </div>

            {/* Asymmetric Luxury Magazine Layout */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                {/* Flagship Hero Story (7 cols) */}
                <article className="lg:col-span-7 group relative rounded-3xl overflow-hidden bg-slate-950 border border-slate-200 shadow-lg flex flex-col justify-end min-h-[410px] sm:min-h-[450px]">
                    <Link
                        href={`/blog/${featured.slug}${langSuffix}`}
                        className="absolute inset-0 block"
                        aria-label={isRTL ? featured.titleAr : featured.titleEn}
                    >
                        <img
                            src={featured.coverImage}
                            alt={isRTL ? featured.coverAltAr : featured.coverAltEn}
                            width={1400}
                            height={781}
                            loading="lazy"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/65 to-slate-950/10" />
                    </Link>

                    <div className="relative z-10 p-5 sm:p-8 space-y-3 pointer-events-none">
                        <div className="flex flex-wrap items-center gap-2.5 text-xs font-bold">
                            <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-amber-400 text-slate-950 font-black shadow-sm">
                                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                                {isRTL ? featured.badgeAr : featured.badgeEn}
                            </span>
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/40 border border-white/15 text-white/95 backdrop-blur-sm">
                                <MapPin className="w-3 h-3 text-emerald-300" aria-hidden="true" />
                                {isRTL ? featured.cityTagAr : featured.cityTagEn}
                            </span>
                            <span className="inline-flex items-center gap-1 text-white/80">
                                <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                                {isRTL ? `${featured.readMinutes} دقائق قراءة` : `${featured.readMinutes} min read`}
                            </span>
                        </div>

                        <h3 className="text-2xl sm:text-3xl font-black text-white leading-snug group-hover:text-emerald-300 transition-colors">
                            <Link href={`/blog/${featured.slug}${langSuffix}`} className="pointer-events-auto">
                                {isRTL ? featured.titleAr : featured.titleEn}
                            </Link>
                        </h3>

                        <p className="text-sm sm:text-base text-slate-200 leading-relaxed line-clamp-2 max-w-2xl">
                            {isRTL ? featured.excerptAr : featured.excerptEn}
                        </p>

                        <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                            <Link
                                href={`/blog/${featured.slug}${langSuffix}`}
                                className="pointer-events-auto inline-flex items-center gap-2 text-sm font-extrabold text-emerald-300 group-hover:text-emerald-200 transition-colors"
                            >
                                <span>{isRTL ? 'اقرأ خطة 48 ساعة الكاملة' : 'Read the 48-Hour Guide'}</span>
                                <DirArrow className="w-4 h-4" aria-hidden="true" />
                            </Link>
                            {featured.photoCredit && (
                                <a
                                    href={featured.photoCredit.sourceUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="pointer-events-auto inline-flex items-center gap-1 text-[11px] font-medium text-slate-300 hover:text-white transition-colors"
                                >
                                    <Camera className="w-3 h-3 text-amber-300 shrink-0" aria-hidden="true" />
                                    <span>
                                        {isRTL
                                            ? `تصوير: ${featured.photoCredit.author} • ${featured.photoCredit.license}`
                                            : `Photo: ${featured.photoCredit.author} • ${featured.photoCredit.license}`}
                                    </span>
                                </a>
                            )}
                        </div>
                    </div>
                </article>

                {/* Stacked Editorial Advisory Stories (5 cols) */}
                <div className="lg:col-span-5 flex flex-col justify-between gap-4">
                    {sideStories.map((post) => (
                        <article
                            key={post.slug}
                            className="group flex-1 bg-white rounded-2xl border border-slate-200 hover:border-emerald-400 hover:shadow-md transition-all p-3.5 flex items-center gap-4"
                        >
                            <Link
                                href={`/blog/${post.slug}${langSuffix}`}
                                className="w-28 sm:w-32 h-24 sm:h-28 rounded-xl overflow-hidden bg-slate-900 shrink-0 block"
                            >
                                <img
                                    src={post.coverImage}
                                    alt={isRTL ? post.coverAltAr : post.coverAltEn}
                                    width={1400}
                                    height={781}
                                    loading="lazy"
                                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                                />
                            </Link>
                            <div className="min-w-0 flex-1 space-y-1.5">
                                <div className="flex items-center gap-2 text-[11px] font-bold">
                                    <span className="text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md truncate">
                                        {isRTL ? post.badgeAr : post.badgeEn}
                                    </span>
                                    <span className="text-slate-400 shrink-0">
                                        {isRTL ? `${post.readMinutes} د` : `${post.readMinutes} min`}
                                    </span>
                                </div>
                                <h3 className="font-extrabold text-slate-900 text-sm sm:text-base leading-snug line-clamp-2 group-hover:text-emerald-700 transition-colors">
                                    <Link href={`/blog/${post.slug}${langSuffix}`}>
                                        {isRTL ? post.titleAr : post.titleEn}
                                    </Link>
                                </h3>
                                <p className="text-xs text-slate-500 line-clamp-1">
                                    {isRTL ? post.excerptAr : post.excerptEn}
                                </p>
                            </div>
                        </article>
                    ))}
                </div>
            </div>

            {/* Secondary Crawlable Editorial Story Pills */}
            {moreStories.length > 0 && (
                <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-4">
                    {moreStories.map((post) => (
                        <Link
                            key={post.slug}
                            href={`/blog/${post.slug}${langSuffix}`}
                            className="group bg-white rounded-2xl border border-slate-200 hover:border-emerald-400 hover:shadow-sm px-4 sm:px-5 py-3.5 sm:py-4 flex items-center justify-between gap-3 sm:gap-4 transition-all"
                        >
                            <div className="min-w-0 flex items-center gap-3 sm:gap-3.5">
                                <div className="w-16 h-12 rounded-xl overflow-hidden bg-slate-900 shrink-0">
                                    <img
                                        src={post.coverImage}
                                        alt={isRTL ? post.coverAltAr : post.coverAltEn}
                                        width={1400}
                                        height={781}
                                        loading="lazy"
                                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                                    />
                                </div>
                                <div className="min-w-0">
                                    <span className="text-[11px] font-bold text-emerald-700 block truncate">
                                        {isRTL ? `${post.badgeAr} • ${post.cityTagAr}` : `${post.badgeEn} • ${post.cityTagEn}`}
                                    </span>
                                    <p className="font-extrabold text-slate-900 text-sm leading-snug line-clamp-2 group-hover:text-emerald-700 transition-colors">
                                        {isRTL ? post.titleAr : post.titleEn}
                                    </p>
                                </div>
                            </div>
                            <DirArrow className="w-4 h-4 text-slate-400 group-hover:text-emerald-600 shrink-0 transition-colors" aria-hidden="true" />
                        </Link>
                    ))}
                </div>
            )}
        </section>
    );
}
