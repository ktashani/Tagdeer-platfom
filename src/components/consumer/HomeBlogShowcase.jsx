'use client';

import React from 'react';
import Link from 'next/link';
import { BookOpen, Clock, MapPin, ArrowLeft, ArrowRight, Camera } from 'lucide-react';

/**
 * Blog stories on the home page: one featured story and two side stories.
 *
 * `cards` comes from buildHomeBlogCards() in src/lib/homeContent.js, run on the
 * server, so the full article text never reaches the home page's JavaScript.
 * Photos are small WebP copies (scripts/build-cover-thumbs.py) with the original
 * JPEG as a fallback, loaded lazily since the section is below the fold.
 */
function CoverImage({ cover, alt, sizes, className }) {
    if (!cover?.src) return null;
    return (
        <picture>
            {cover.small && cover.large && (
                <source
                    type="image/webp"
                    srcSet={`${cover.small} 480w, ${cover.large} 960w`}
                    sizes={sizes}
                />
            )}
            <img
                src={cover.src}
                alt={alt}
                width={960}
                height={536}
                loading="lazy"
                decoding="async"
                className={className}
            />
        </picture>
    );
}

export default function HomeBlogShowcase({ cards, lang = 'ar', isRTL = true }) {
    if (!cards?.featured) return null;
    const { featured, side = [] } = cards;
    const DirArrow = isRTL ? ArrowLeft : ArrowRight;
    const langSuffix = lang === 'en' ? '?lang=en' : '';

    return (
        <section
            className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-6"
            dir={isRTL ? 'rtl' : 'ltr'}
            aria-labelledby="home-blog-heading"
        >
            <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
                <div className="space-y-1.5 max-w-2xl">
                    <div className="inline-flex items-center gap-1.5 text-emerald-700 text-xs font-extrabold">
                        <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{isRTL ? 'مدونة تقدير' : 'Tagdeer Journal'}</span>
                    </div>
                    <h2 id="home-blog-heading" className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                        {isRTL
                            ? 'تخطط لزيارة ليبيا أو تبحث أين تذهب في طرابلس؟'
                            : 'Visiting Libya or Wondering What to Do in Tripoli?'}
                    </h2>
                </div>

                <Link
                    href={`/blog${langSuffix}`}
                    className="inline-flex items-center gap-1.5 text-sm font-bold text-emerald-700 hover:text-emerald-800 hover:underline"
                >
                    <span>{isRTL ? 'تصفح المدونة الكاملة' : 'Browse the Journal'}</span>
                    <DirArrow className="w-4 h-4" aria-hidden="true" />
                </Link>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
                <article className="lg:col-span-7 group relative rounded-3xl overflow-hidden bg-slate-900 border border-slate-200 shadow-sm flex flex-col justify-end min-h-[320px] sm:min-h-[400px]">
                    <Link
                        href={`/blog/${featured.slug}${langSuffix}`}
                        className="absolute inset-0 block"
                        aria-label={isRTL ? featured.titleAr : featured.titleEn}
                        tabIndex={-1}
                    >
                        <CoverImage
                            cover={featured.cover}
                            alt={isRTL ? featured.coverAltAr : featured.coverAltEn}
                            sizes="(min-width: 1024px) 700px, 100vw"
                            className="w-full h-full object-cover"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/60 to-transparent" />
                    </Link>

                    <div className="relative z-10 p-5 sm:p-7 space-y-2.5 pointer-events-none">
                        <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-white/90">
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/40 border border-white/15">
                                <MapPin className="w-3 h-3 text-emerald-300" aria-hidden="true" />
                                {isRTL ? featured.cityTagAr : featured.cityTagEn}
                            </span>
                            <span className="inline-flex items-center gap-1">
                                <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                                {isRTL ? `${featured.readMinutes} دقائق قراءة` : `${featured.readMinutes} min read`}
                            </span>
                        </div>

                        <h3 className="text-xl sm:text-2xl font-black text-white leading-snug">
                            <Link href={`/blog/${featured.slug}${langSuffix}`} className="pointer-events-auto hover:text-emerald-300">
                                {isRTL ? featured.titleAr : featured.titleEn}
                            </Link>
                        </h3>

                        <p className="text-sm text-slate-200 leading-relaxed line-clamp-2 max-w-2xl">
                            {isRTL ? featured.excerptAr : featured.excerptEn}
                        </p>

                        {featured.photoCredit && (
                            <a
                                href={featured.photoCredit.sourceUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="pointer-events-auto inline-flex items-center gap-1 text-xs text-slate-300 hover:text-white"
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
                </article>

                <div className="lg:col-span-5 flex flex-col gap-4">
                    {side.map((post) => (
                        <article
                            key={post.slug}
                            className="group flex-1 bg-white rounded-2xl border border-slate-200 hover:border-emerald-400 hover:shadow-sm transition-colors p-3 flex items-center gap-3.5"
                        >
                            <Link
                                href={`/blog/${post.slug}${langSuffix}`}
                                className="w-24 sm:w-32 h-20 sm:h-24 rounded-xl overflow-hidden bg-slate-200 shrink-0 block"
                                tabIndex={-1}
                                aria-hidden="true"
                            >
                                <CoverImage
                                    cover={post.cover}
                                    alt=""
                                    sizes="128px"
                                    className="w-full h-full object-cover"
                                />
                            </Link>
                            <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex items-center gap-2 text-xs font-bold">
                                    <span className="text-emerald-700 truncate">{isRTL ? post.badgeAr : post.badgeEn}</span>
                                    <span className="text-slate-400 shrink-0">
                                        {isRTL ? `${post.readMinutes} د` : `${post.readMinutes} min`}
                                    </span>
                                </div>
                                <h3 className="font-extrabold text-slate-900 text-sm sm:text-base leading-snug line-clamp-2 group-hover:text-emerald-700 transition-colors">
                                    <Link href={`/blog/${post.slug}${langSuffix}`}>
                                        {isRTL ? post.titleAr : post.titleEn}
                                    </Link>
                                </h3>
                            </div>
                        </article>
                    ))}
                </div>
            </div>
        </section>
    );
}
