'use client';

import React, { useState, useMemo } from 'react';
import { useTagdeer } from '@/context/TagdeerContext';
import { Hero } from '@/components/Hero/Hero';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ShieldCheck, ArrowRight, Check, Crown, ShieldAlert, ThumbsUp, ThumbsDown, TrendingUp, TrendingDown, Store, MapPin, HeartHandshake, BadgeCheck, Sparkles, HelpCircle, ChevronUp, ChevronDown } from 'lucide-react';
import LeaderCard from '@/components/consumer/LeaderCard';
import HomeBlogShowcase from '@/components/consumer/HomeBlogShowcase';
import { Skeleton } from '@/components/ui/SkeletonLoaders';
import { formatBusinessLocation } from '@/lib/locationDisplay';
import { LIBYA_GUIDES } from '@/lib/libyaGuides';
import { buildFaqJsonLd, serializeJsonLd } from '@/lib/seo';

export default function HomePage() {
    const { t, lang, isRTL, businesses, isLoading, setShowPreRegModal } = useTagdeer();
    const [searchQuery, setSearchQuery] = useState('');
    const [openFaqIndex, setOpenFaqIndex] = useState(null);

    const router = useRouter();

    const navigateTo = (page) => {
        if (page === 'home') router.push('/');
        else router.push(`/${page}`);
    };

    const toggleFaq = (index) => {
        setOpenFaqIndex(openFaqIndex === index ? null : index);
    };

    // U1: only feature a business once it has real activity. A "top business"
    // with 0 Tagdeer reads as an empty site; below the minimum the section
    // shows the "explore the directory" card instead.
    const MIN_FEATURED_TAGDEER = 3;
    const topBusiness = [...businesses]
        .filter(b => !b.isShielded && ((b.recommends || 0) + (b.complains || 0)) >= MIN_FEATURED_TAGDEER)
        .sort((a, b) => ((b.recommends || 0) + (b.complains || 0)) - ((a.recommends || 0) + (a.complains || 0)))[0];

    // B: 72-hour leader banners
    const WINDOW = 72 * 3600000;
    const now = Date.now();

    const { topRecommended, topComplained } = useMemo(() => {
        const withRecentActivity = businesses.map(b => {
            const recentLogs = (b.logs || []).filter(l =>
                l.created_at && (now - new Date(l.created_at).getTime()) < WINDOW
            );
            const recentRecommends = recentLogs.filter(l => l.type === 'recommend').length;
            const recentComplains = recentLogs.filter(l => l.type === 'complain').length;
            const latestLog = recentLogs[0] || null;
            return { ...b, recentRecommends, recentComplains, latestLog };
        });

        return {
            topRecommended: withRecentActivity
                .filter(b => b.recentRecommends > 0)
                .sort((a, b) => b.recentRecommends - a.recentRecommends)
                .slice(0, 5),
            topComplained: withRecentActivity
                .filter(b => b.recentComplains > 0)
                .sort((a, b) => b.recentComplains - a.recentComplains)
                .slice(0, 5)
        };
    }, [businesses]);

    const faqItems = [
        { q: t('faq_q1'), a: t('faq_a1') },
        { q: t('faq_q2'), a: t('faq_a2') },
        { q: t('faq_q3'), a: t('faq_a3') },
        { q: t('faq_q4'), a: t('faq_a4') },
        { q: t('faq_q5'), a: t('faq_a5') }
    ];
    const homeFaqJsonLd = buildFaqJsonLd(faqItems);

    return (
        <>
            {homeFaqJsonLd && (
                <script
                    type="application/ld+json"
                    dangerouslySetInnerHTML={{ __html: serializeJsonLd(homeFaqJsonLd) }}
                />
            )}

            {/* 1st Sequence: Hero Search & Instant Value Prop */}
            <Hero
                t={t}
                lang={lang}
                isRTL={isRTL}
                searchQuery={searchQuery}
                setSearchQuery={setSearchQuery}
                navigateTo={navigateTo}
                topBusiness={topBusiness}
                setShowPreRegModal={setShowPreRegModal}
                faqItems={faqItems}
                openFaqIndex={openFaqIndex}
                toggleFaq={toggleFaq}
            />

            {/* B: Leader Banners — 72hr window, min 3 businesses */}
            {topRecommended.length >= 3 && (
                <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-10" dir={isRTL ? 'rtl' : 'ltr'}>
                    <div className="flex items-center gap-2 mb-4">
                        <div className="p-1.5 rounded-lg bg-green-100">
                            <TrendingUp className="w-5 h-5 text-green-600" />
                        </div>
                        <h2 className="text-xl font-bold text-slate-800">
                            {lang === 'ar' ? '🔥 الأكثر تقديراً هذا الأسبوع' : '🔥 Most Recommended This Week'}
                        </h2>
                    </div>
                    <div className="flex gap-4 overflow-x-auto pb-4 -mx-1 px-1 snap-x snap-mandatory">
                        {topRecommended.map(b => (
                            <LeaderCard key={b.id} business={b} type="recommend" lang={lang} isRTL={isRTL} />
                        ))}
                    </div>
                </section>
            )}

            {topComplained.length >= 3 && (
                <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-6" dir={isRTL ? 'rtl' : 'ltr'}>
                    <div className="flex items-center gap-2 mb-4">
                        <div className="p-1.5 rounded-lg bg-red-100">
                            <TrendingDown className="w-5 h-5 text-red-600" />
                        </div>
                        <h2 className="text-xl font-bold text-slate-800">
                            {lang === 'ar' ? '⚠️ الأكثر شكاوى هذا الأسبوع' : '⚠️ Most Complained This Week'}
                        </h2>
                    </div>
                    <div className="flex gap-4 overflow-x-auto pb-4 -mx-1 px-1 snap-x snap-mandatory">
                        {topComplained.map(b => (
                            <LeaderCard key={b.id} business={b} type="complain" lang={lang} isRTL={isRTL} />
                        ))}
                    </div>
                </section>
            )}

            {/* 2nd Sequence: Featured Top Business / Trust Ledger Discovery & Merchant Shield */}
            <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 sm:pt-12 pb-4" dir={isRTL ? 'rtl' : 'ltr'}>
                <div className="grid lg:grid-cols-2 gap-6 sm:gap-8">
                    {isLoading && !topBusiness ? (
                        <div className="bg-gradient-to-br from-white to-blue-50 p-6 sm:p-8 rounded-3xl border border-blue-100 shadow-sm space-y-5" aria-busy="true" aria-label={lang === 'ar' ? 'جارٍ تحميل أبرز نشاط...' : 'Loading featured business...'}>
                            <div className="space-y-2">
                                <Skeleton className="h-6 w-44 rounded-lg" />
                                <Skeleton className="h-4 w-64 rounded-md" />
                            </div>
                            <div className="bg-white p-5 sm:p-6 rounded-2xl shadow-sm border border-slate-100 space-y-5">
                                <div className="flex justify-between items-start gap-4">
                                    <div className="space-y-2 flex-1">
                                        <Skeleton className="h-7 w-3/4 rounded-lg" />
                                        <Skeleton className="h-4 w-28 rounded-md" />
                                    </div>
                                    <Skeleton className="h-9 w-24 rounded-lg shrink-0" />
                                </div>
                                <Skeleton className="h-12 w-full rounded-xl" />
                            </div>
                        </div>
                    ) : topBusiness ? (
                        <div className="bg-gradient-to-br from-white to-blue-50 p-6 sm:p-8 rounded-3xl border border-blue-100 shadow-sm relative overflow-hidden">
                            <div className="absolute -top-10 -end-10 text-blue-100 opacity-50 pointer-events-none" aria-hidden="true"><ThumbsUp className="h-40 w-40" /></div>
                            <div className="relative z-10">
                                <h3 className="text-xl font-bold text-blue-800 mb-1">{t('top_biz_title')}</h3>
                                <p className="text-sm text-slate-500 mb-6">{t('top_biz_subtitle')}</p>

                                <div className="bg-white p-5 sm:p-6 rounded-2xl shadow-sm border border-slate-100">
                                    <div className="flex flex-wrap justify-between items-start gap-3 mb-4">
                                        <div className="min-w-0 flex-1">
                                            <h4 className="text-xl sm:text-2xl font-bold text-slate-800 break-words">{topBusiness.name}</h4>
                                            <span className="text-sm text-slate-500 flex items-center gap-1 mt-1">
                                                <MapPin className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
                                                <span className="truncate">
                                                    {formatBusinessLocation({
                                                        region: topBusiness.region,
                                                        neighborhood: topBusiness.neighborhood,
                                                        neighborhoodAr: topBusiness.neighborhoodAr,
                                                        neighborhoodEn: topBusiness.neighborhoodEn,
                                                        seoMetadata: topBusiness.storefront?.seo_metadata,
                                                        contextRegion: null,
                                                        lang,
                                                        t,
                                                    }).fullLabel}
                                                </span>
                                            </span>
                                        </div>
                                        <div className="bg-blue-100 text-blue-800 font-bold px-3 py-1 rounded-lg text-sm sm:text-lg shrink-0">
                                            {(topBusiness.recommends || 0) + (topBusiness.complains || 0)} {lang === 'ar' ? 'تقدير' : 'Tagdeer'}
                                        </div>
                                    </div>
                                    <div className="flex gap-3">
                                        <Link
                                            href={topBusiness.storefront?.slug && topBusiness.storefront?.status === 'published'
                                                ? `/b/${topBusiness.storefront.slug}`
                                                : `/discover?q=${encodeURIComponent(topBusiness.name)}`}
                                            className="flex-1 bg-blue-600 hover:bg-blue-700 text-white py-3 rounded-xl font-medium transition-colors text-center"
                                        >
                                            {lang === 'ar' ? 'عرض الملف' : 'View Profile'}
                                        </Link>
                                    </div>
                                </div>
                            </div>
                        </div>
                    ) : (
                        <div className="bg-gradient-to-br from-white to-blue-50 p-6 sm:p-8 rounded-3xl border border-dashed border-blue-200 shadow-sm flex flex-col justify-between">
                            <div>
                                <h3 className="text-xl font-bold text-blue-800 mb-2">
                                    {lang === 'ar' ? 'اكتشف دليل الثقة الليبي' : 'Explore the Libyan Trust Ledger'}
                                </h3>
                                <p className="text-sm text-slate-600 leading-relaxed mb-6">
                                    {lang === 'ar'
                                        ? 'تصفح الأنشطة التجارية الموثّقة في ليبيا أو أضف نشاطاً تجارياً جديداً وشارك تجربتك الحقيقية مع المجتمع.'
                                        : 'Browse verified businesses across Libya or add a commercial listing and share your genuine experience with the community.'}
                                </p>
                            </div>
                            <div className="flex flex-col sm:flex-row gap-3">
                                <Link href="/discover" className="flex-1 bg-blue-600 hover:bg-blue-700 text-white py-3 rounded-xl font-bold text-center transition-colors">
                                    {lang === 'ar' ? 'تصفح الأنشطة' : 'Browse Directory'}
                                </Link>
                                <Link href="/add" className="px-5 py-3 rounded-xl font-bold text-blue-700 bg-white border border-blue-200 hover:bg-blue-50 text-center transition-colors">
                                    {lang === 'ar' ? 'أضف نشاطاً' : 'Add Business'}
                                </Link>
                            </div>
                        </div>
                    )}

                    <div className="bg-gradient-to-br from-slate-900 to-blue-900 p-6 sm:p-8 rounded-3xl border border-slate-800 shadow-lg relative overflow-hidden text-white">
                        <div className="absolute -bottom-10 -end-10 text-white/5 pointer-events-none" aria-hidden="true"><ShieldAlert className="h-48 w-48" /></div>
                        <div className="relative z-10">
                            <div className="w-12 h-12 bg-green-500/20 rounded-xl flex items-center justify-center mb-4 border border-green-500/30">
                                <BadgeCheck className="h-6 w-6 text-green-400" />
                            </div>
                            <h3 className="text-xl sm:text-2xl font-bold text-white mb-3">{t('promo_shield_title')}</h3>
                            <p className="text-blue-100 text-sm sm:text-base leading-relaxed mb-6">{t('promo_shield_desc')}</p>
                            <button
                                onClick={() => setShowPreRegModal(true)}
                                className="w-full sm:w-auto bg-green-500 hover:bg-green-400 text-white px-6 py-3 rounded-xl font-bold transition-all shadow-lg hover:shadow-green-500/30"
                            >
                                {lang === 'ar' ? 'التسجيل المسبق للشركات' : 'Pre-Register Business'}
                            </button>
                        </div>
                    </div>
                </div>
            </section>

            {/* 3rd Sequence: Blogs & Libya Guides Showcase */}
            <div id="home-blogs-and-guides" className="pt-4 pb-6">
                {/* Editorial Libya Travel, Culinary & Women's Lifestyle Blog Showcase */}
                <HomeBlogShowcase lang={lang} isRTL={isRTL} />

                {/* Libya Trending Hangout, UNESCO Heritage & Women's Lifestyle Guides Strip */}
                <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-6" dir={isRTL ? 'rtl' : 'ltr'} aria-labelledby="home-guides-heading">
                    <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                        <div>
                            <h2 id="home-guides-heading" className="text-xl sm:text-2xl font-extrabold text-slate-900">
                                {lang === 'ar' ? '📍 أدلة تقدير: معالم اليونسكو، عالم المرأة، المقاهي والمطاعم' : '📍 Tagdeer Guides: UNESCO Landmarks, Women’s Wellness, Cafés & Dining'}
                            </h2>
                            <p className="text-sm text-slate-500 mt-1">
                                {lang === 'ar'
                                    ? 'استكشف مواقع التراث العالمي وأكثر الأماكن زيارة في ليبيا مع روابط الوصول ومؤشر القَدْر'
                                    : 'Explore Libya’s UNESCO World Heritage Sites, ladies’ spas & salons, and top city hangouts with directions & live Gader Index'}
                            </p>
                        </div>
                        <Link href={lang === 'en' ? '/guides?lang=en' : '/guides'} className="text-sm font-bold text-emerald-700 hover:text-emerald-800 hover:underline">
                            {lang === 'ar' ? `تصفح كل الأدلة (${LIBYA_GUIDES.length}) ←` : `Browse All Guides (${LIBYA_GUIDES.length}) →`}
                        </Link>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                        {[
                            {
                                href: '/guides/unesco-heritage-tourist-landmarks-libya',
                                emoji: '🏛️',
                                titleAr: 'معالم اليونسكو والسياحة',
                                titleEn: 'UNESCO & Libya Landmarks',
                                descAr: 'لبدة، صبراتة، شحات، غدامس، أكاكوس، السرايا وأوباري',
                                descEn: 'Leptis Magna, Sabratha, Cyrene, Ghadames, Acacus & more',
                                badge: 'bg-amber-50 border-amber-300 hover:border-amber-500',
                            },
                            {
                                href: '/guides/best-ladies-salons-spas-boutiques-libya',
                                emoji: '✨',
                                titleAr: 'عالم المرأة والجمال والسبا',
                                titleEn: 'Women’s Salons, Spas & Bridal',
                                descAr: 'صالونات طرابلس وبنغازي، عيادات البشرة، سبا السيدات وسوق الذهب',
                                descEn: 'Ladies salons, private spas, dermatology clinics & Gold Souk',
                                badge: 'bg-rose-50 border-rose-200 hover:border-rose-400',
                            },
                            {
                                href: '/guides/best-cafes-tripoli',
                                emoji: '☕',
                                titleAr: 'أفضل مقاهي طرابلس',
                                titleEn: 'Best Cafés in Tripoli',
                                descAr: 'حي الأندلس، قرقارش وبن عاشور — قهوة مختصة وجلسات',
                                descEn: 'Hay Al-Andalus, Gargaresh & Ben Ashour specialty coffee',
                                badge: 'bg-orange-50 border-orange-200 hover:border-orange-400',
                            },
                            {
                                href: '/guides/best-international-restaurants-libya',
                                emoji: '🍽️',
                                titleAr: 'المطاعم العالمية والمحلية',
                                titleEn: 'International & Local Dining',
                                descAr: 'مطعم السفير الهندي، إيطالي، تركي، لبناني، سوشي وبحري',
                                descEn: 'Al-Safeer Indian, Italian, Turkish, Lebanese, Sushi & Seafood',
                                badge: 'bg-emerald-50 border-emerald-200 hover:border-emerald-400',
                            },
                        ].map((card) => (
                            <Link
                                key={card.href}
                                href={lang === 'en' ? `${card.href}?lang=en` : card.href}
                                className={`rounded-2xl border p-5 transition-all hover:shadow-md flex flex-col justify-between ${card.badge}`}
                            >
                                <div>
                                    <span className="text-2xl mb-2 inline-block" aria-hidden="true">{card.emoji}</span>
                                    <h3 className="font-extrabold text-slate-900 text-base mb-1">
                                        {lang === 'ar' ? card.titleAr : card.titleEn}
                                    </h3>
                                    <p className="text-xs text-slate-600 leading-relaxed">
                                        {lang === 'ar' ? card.descAr : card.descEn}
                                    </p>
                                </div>
                                <span className="text-xs font-extrabold text-emerald-700 mt-4 inline-block">
                                    {lang === 'ar' ? 'ابدأ الترتيب الآن ←' : 'Start Ranking →'}
                                </span>
                            </Link>
                        ))}
                    </div>
                </section>
            </div>

      {/* 4th Sequence: How It Works */}
      <div className="py-14 sm:py-20 bg-white border-t border-slate-100" dir={isRTL ? 'rtl' : 'ltr'}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-10 sm:mb-16">
            <h2 className="text-2xl sm:text-3xl font-bold text-blue-900 mb-3 sm:mb-4">{t('how_it_works')}</h2>
            <p className="text-base sm:text-lg text-slate-600 max-w-2xl mx-auto">{t('how_subtitle')}</p>
          </div>

          <div className="grid md:grid-cols-3 gap-6 sm:gap-10">
            <div className="bg-slate-50 rounded-2xl p-6 sm:p-8 border border-slate-100 shadow-sm relative overflow-hidden group">
              <div className="w-14 h-14 bg-blue-100 rounded-xl flex items-center justify-center mb-5 text-blue-700"><HeartHandshake className="h-7 w-7" /></div>
              <h3 className="text-xl font-bold text-slate-800 mb-3">{lang === 'ar' ? 'مساعدة الآخرين' : 'Help Others'}</h3>
              <p className="text-slate-600 text-sm sm:text-base">{lang === 'ar' ? 'ملاحظاتك ترشد الآخرين في مجتمعك لاتخاذ خيارات أفضل ودعم الشركات التي تستحق ذلك.' : 'Your feedback guides others in your community to make better choices and support deserving businesses.'}</p>
            </div>

            <div className="bg-slate-50 rounded-2xl p-6 sm:p-8 border border-slate-100 shadow-sm relative overflow-hidden group">
              <div className="w-14 h-14 bg-blue-100 rounded-xl flex items-center justify-center mb-5 text-blue-700"><ThumbsUp className="h-7 w-7" /></div>
              <h3 className="text-xl font-bold text-slate-800 mb-3">{lang === 'ar' ? 'تحسين مستوى الخدمة' : 'Elevate Service Quality'}</h3>
              <p className="text-slate-600 text-sm sm:text-base">{lang === 'ar' ? 'التصويت الحقيقي يعطي أصحاب الأعمال رؤية واضحة حول أدائهم، مما يدفعهم لتحسين خدماتهم.' : 'Authentic votes give business owners a clear view of their performance, pushing them to improve their services.'}</p>
            </div>

            <div className="bg-slate-50 rounded-2xl p-6 sm:p-8 border border-slate-100 shadow-sm relative overflow-hidden group">
              <div className={`absolute top-0 ${isRTL ? 'left-0 rounded-br-full' : 'right-0 rounded-bl-full'} w-24 h-24 bg-green-500 opacity-10 group-hover:scale-110 transition-transform pointer-events-none`}></div>
              <div className="w-14 h-14 bg-green-100 rounded-xl flex items-center justify-center mb-5 text-green-700"><BadgeCheck className="h-7 w-7" /></div>
              <h3 className="text-xl font-bold text-slate-800 mb-3">{lang === 'ar' ? 'بيئة محمية وآمنة' : 'Protected & Safe Environment'}</h3>
              <p className="text-slate-600 text-sm sm:text-base">{lang === 'ar' ? 'من خلال اشتراط التحقق من الهوية والفواتير في الشركات المحمية، نضمن خلو المجتمع من التقييمات الوهمية.' : 'By requiring verification and receipts for shielded companies, we ensure the community is free from fake reviews.'}</p>
            </div>
          </div>
        </div>
      </div>

      {/* 5th Sequence: FAQ Section */}
      <div className="py-14 sm:py-20 bg-gradient-to-br from-indigo-50 via-white to-blue-50 border-t border-indigo-100" dir={isRTL ? 'rtl' : 'ltr'}>
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-10 sm:mb-12 relative">
            <div className="absolute top-0 left-1/4 animate-bounce hidden md:block opacity-50"><Sparkles className="h-8 w-8 text-yellow-400" /></div>
            <div className="absolute top-10 right-1/4 animate-pulse hidden md:block opacity-50"><HelpCircle className="h-10 w-10 text-indigo-300" /></div>

            <h2 className="text-2xl sm:text-3xl md:text-4xl font-extrabold text-indigo-900 mb-3 sm:mb-4 tracking-tight">
              {t('faq_title')}
            </h2>
            <p className="text-base sm:text-lg text-indigo-600/80 max-w-2xl mx-auto font-medium">
              {t('faq_subtitle')}
            </p>
          </div>

          <div className="space-y-4">
            {faqItems.map((item, index) => {
              const isOpen = openFaqIndex === index;
              return (
                <div
                  key={index}
                  className={`bg-white rounded-2xl border transition-all duration-300 overflow-hidden shadow-sm hover:shadow-md ${isOpen ? 'border-indigo-400 ring-4 ring-indigo-50' : 'border-slate-200'}`}
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => toggleFaq(index)}
                    className="w-full flex justify-between items-center gap-3 p-4 sm:p-6 text-start focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                  >
                    <h3 className={`text-base sm:text-lg font-bold pe-2 leading-snug ${isOpen ? 'text-indigo-700' : 'text-slate-800'}`}>
                      {item.q}
                    </h3>
                    <div className={`shrink-0 w-10 h-10 rounded-full flex items-center justify-center transition-colors duration-300 ${isOpen ? 'bg-indigo-100 text-indigo-600' : 'bg-slate-100 text-slate-400'}`}>
                      {isOpen ? <ChevronUp className="h-5 w-5" aria-hidden="true" /> : <ChevronDown className="h-5 w-5" aria-hidden="true" />}
                    </div>
                  </button>

                  {isOpen && (
                    <div className="px-4 sm:px-6 pb-5 sm:pb-6">
                      <p className="text-sm sm:text-base text-slate-600 leading-relaxed border-t border-indigo-50 pt-4">
                        {item.a}
                      </p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>


            {/* Trust Engine Marketing Banner */}
            <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12" dir={isRTL ? 'rtl' : 'ltr'}>
                <div className="relative overflow-hidden rounded-[32px] bg-gradient-to-br from-indigo-600 via-blue-700 to-blue-900 p-8 md:p-12 shadow-xl">
                    {/* Decorative circles */}
                    <div className="absolute -top-16 -right-16 w-64 h-64 bg-white/5 rounded-full pointer-events-none" />
                    <div className="absolute -bottom-20 -left-20 w-80 h-80 bg-white/5 rounded-full pointer-events-none" />

                    <div className="relative z-10 flex flex-col md:flex-row items-center gap-8">
                        <div className="bg-white/10 backdrop-blur-sm p-5 rounded-2xl border border-white/20 shrink-0">
                            <ShieldCheck className="w-12 h-12 text-emerald-300" />
                        </div>

                        <div className="flex-1 text-center md:text-start">
                            <h2 className="text-2xl md:text-3xl font-extrabold text-white mb-3 leading-tight">
                                {lang === 'ar'
                                    ? 'صوتك له وزن، ومجتمعك يثق بك.'
                                    : 'Your Voice Shapes the City.'}
                            </h2>
                            <p className="text-blue-100 text-base md:text-lg leading-relaxed max-w-2xl">
                                {lang === 'ar'
                                    ? 'محرك الثقة الذكي من تقدير يضمن ملاحظات مجتمعية عادلة وحقيقية. وثّق حسابك اليوم لمضاعفة تأثير تصويتك حتى 2.5 ضعف وكن دليلاً محلياً!'
                                    : "Tagdeer's smart Trust Engine ensures fair, real community feedback. Verify your account today to multiply your voting impact up to 2.5x and become a Local Guide!"}
                            </p>
                        </div>

                        <Link
                            href="/about#trust-engine"
                            className="shrink-0 bg-white text-blue-800 px-7 py-3.5 rounded-2xl font-bold text-base hover:bg-blue-50 transition-colors flex items-center gap-2 shadow-lg"
                        >
                            {lang === 'ar' ? 'كيف يعمل نظام تقدير؟' : 'Discover How It Works'}
                            <ArrowRight className={`w-5 h-5 ${isRTL ? 'rotate-180' : ''}`} />
                        </Link>
                    </div>
                </div>
            </section>

            {/* Merchant CTA Section */}
            <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16" dir={isRTL ? 'rtl' : 'ltr'}>
                <div className="bg-gradient-to-r from-slate-900 to-indigo-900 rounded-[32px] p-8 md:p-12 shadow-2xl relative overflow-hidden text-center">
                    <div className="absolute top-0 right-0 w-64 h-64 bg-indigo-500 rounded-full mix-blend-multiply filter blur-3xl opacity-30 animate-blob pointer-events-none"></div>
                    <div className="absolute top-0 left-0 w-64 h-64 bg-purple-500 rounded-full mix-blend-multiply filter blur-3xl opacity-30 animate-blob animation-delay-2000 pointer-events-none"></div>

                    <div className="relative z-10">
                        <h2 className="text-3xl md:text-5xl font-extrabold text-white mb-6">
                            {lang === 'ar' ? 'نمّي نشاطك مع تقدير' : 'Grow Your Business with Tagdeer'}
                        </h2>
                        <p className="text-lg md:text-xl text-indigo-100 max-w-2xl mx-auto mb-10">
                            {lang === 'ar'
                                ? 'انضم إلى شبكة التجار الموثوقين. فعّل الدروع الأمنية لمنع التقييمات الوهمية وزد من ولاء عملائك.'
                                : 'Join the network of trusted merchants. Activate security shields to block fake reviews and boost customer loyalty.'}
                        </p>
                        <div className="flex flex-col sm:flex-row justify-center items-center gap-4">
                            <Link href="/pricing" className="bg-white hover:bg-slate-100 text-slate-900 px-8 py-4 rounded-full font-bold text-lg shadow-lg transition-transform hover:scale-105 w-full sm:w-auto">
                                {lang === 'ar' ? 'عرض الباقات والأسعار' : 'View Plans & Pricing'}
                            </Link>
                            <Link href="/merchant/login" className="bg-white/10 hover:bg-white/20 text-white border border-white/20 px-8 py-4 rounded-full font-bold text-lg backdrop-blur-sm transition-colors w-full sm:w-auto">
                                {lang === 'ar' ? 'سجل تفاصيل حسابك' : 'Create an Account'}
                            </Link>
                        </div>
                    </div>
                </div>
            </section>
        </>
    );
}

