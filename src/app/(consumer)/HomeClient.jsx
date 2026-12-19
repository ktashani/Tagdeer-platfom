'use client';

import React, { useState, useMemo } from 'react';
import { useTagdeer } from '@/context/TagdeerContext';
import { Hero } from '@/components/Hero/Hero';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ShieldCheck, ThumbsUp, TrendingUp, TrendingDown, HeartHandshake, BadgeCheck, ChevronUp, ChevronDown, ArrowLeft, ArrowRight } from 'lucide-react';
import LeaderCard from '@/components/consumer/LeaderCard';
import HomeBlogShowcase from '@/components/consumer/HomeBlogShowcase';
import HomeTopBusinesses from '@/components/consumer/HomeTopBusinesses';
import HomePlatformDrawBanner from '@/components/consumer/HomePlatformDrawBanner';
import { buildFaqJsonLd, serializeJsonLd } from '@/lib/seo';

/**
 * Home page (client part). The heavy content (blog cards, top businesses,
 * category shortcuts, guide count) is built on the server in page.jsx and
 * passed in as small props, so it is in the first HTML and the full blog and
 * guide text never ships to the browser.
 *
 * Order: search → real businesses → this week's leaders → guides → blog →
 * why it matters → FAQ → one merchant section.
 */
export default function HomePage({ topBusinesses = [], categoryShortcuts = [], blogCards = null, guidesCount = 0 }) {
    const { t, lang, isRTL, businesses = [], setShowPreRegModal } = useTagdeer();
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
    const DirArrow = isRTL ? ArrowLeft : ArrowRight;
    const ar = lang === 'ar';

    const reasons = [
        {
            icon: HeartHandshake,
            tone: 'bg-emerald-100 text-emerald-700',
            title: ar ? 'مساعدة الآخرين' : 'Help others',
            text: ar ? 'تجربتك ترشد غيرك لاختيار أفضل وتدعم الأنشطة التي تستحق.' : 'Your experience helps others choose well and supports businesses that deserve it.',
        },
        {
            icon: ThumbsUp,
            tone: 'bg-emerald-100 text-emerald-700',
            title: ar ? 'تحسين مستوى الخدمة' : 'Better service',
            text: ar ? 'التقدير الحقيقي يعطي أصحاب الأعمال صورة واضحة عن أدائهم.' : 'Real Tagdeer gives business owners a clear picture of how they are doing.',
        },
        {
            icon: BadgeCheck,
            tone: 'bg-green-100 text-green-700',
            title: ar ? 'بيئة محمية وآمنة' : 'Protected from fakes',
            text: ar ? 'محرك الثقة يعطي وزناً أكبر للحسابات الموثّقة ويحدّ من التقييمات الوهمية.' : 'The Trust Engine gives verified accounts more weight and limits fake reviews.',
        },
    ];

    return (
        <>
            {homeFaqJsonLd && (
                <script
                    type="application/ld+json"
                    dangerouslySetInnerHTML={{ __html: serializeJsonLd(homeFaqJsonLd) }}
                />
            )}

            {/* 1. Search and category shortcuts */}
            <Hero
                t={t}
                lang={lang}
                isRTL={isRTL}
                searchQuery={searchQuery}
                setSearchQuery={setSearchQuery}
                navigateTo={navigateTo}
                categoryShortcuts={categoryShortcuts}
            />

            {/* 2. Real businesses, rendered on the server */}
            <HomeTopBusinesses businesses={topBusinesses} lang={lang} isRTL={isRTL} />

            {/* 2b. Tagdeer Verified Platform Draws (renders only when an active draw exists) */}
            <HomePlatformDrawBanner />

            {/* 3. Leader banners: 72-hour window, at least 3 businesses */}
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


            {/* 4. Guides and blog */}
            <div id="home-blogs-and-guides" className="pb-4">
                {/* Libya Trending Hangout, UNESCO Heritage & Women's Lifestyle Guides Strip */}
                <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-2" dir={isRTL ? 'rtl' : 'ltr'} aria-labelledby="home-guides-heading">
                    <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                        <div>
                            <h2 id="home-guides-heading" className="text-xl sm:text-2xl font-extrabold text-slate-900">
                                {lang === 'ar' ? 'أدلة تقدير' : 'Tagdeer Guides'}
                            </h2>
                            <p className="text-sm text-slate-500 mt-1">
                                {lang === 'ar'
                                    ? 'أفضل الأماكن في ليبيا مرتبة حسب مؤشر القَدْر، مع روابط الوصول'
                                    : 'The best places in Libya ranked by the Gader Index, with directions'}
                            </p>
                        </div>
                        <Link href={lang === 'en' ? '/guides?lang=en' : '/guides'} className="text-sm font-bold text-emerald-700 hover:text-emerald-800 hover:underline">
                            {lang === 'ar' ? `تصفح كل الأدلة (${guidesCount}) ←` : `Browse All Guides (${guidesCount}) →`}
                        </Link>
                    </div>

                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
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
                                className={`rounded-2xl border p-4 sm:p-5 transition-all hover:shadow-md flex flex-col justify-between ${card.badge}`}
                            >
                                <div>
                                    <span className="text-2xl mb-2 inline-block" aria-hidden="true">{card.emoji}</span>
                                    <h3 className="font-extrabold text-slate-900 text-base mb-1">
                                        {lang === 'ar' ? card.titleAr : card.titleEn}
                                    </h3>
                                    <p className="hidden sm:block text-xs text-slate-600 leading-relaxed">
                                        {lang === 'ar' ? card.descAr : card.descEn}
                                    </p>
                                </div>
                                <span className="text-xs font-extrabold text-emerald-700 mt-4 inline-block">
                                    {lang === 'ar' ? 'اقرأ الدليل ←' : 'Read the guide →'}
                                </span>
                            </Link>
                        ))}
                    </div>
                </section>

                <HomeBlogShowcase cards={blogCards} lang={lang} isRTL={isRTL} />
            </div>

            {/* 5. Why it matters */}
            <section className="py-12 sm:py-16 bg-white border-t border-slate-100" dir={isRTL ? 'rtl' : 'ltr'} aria-labelledby="home-why-heading">
                <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
                    <div className="text-center mb-8">
                        <h2 id="home-why-heading" className="text-2xl sm:text-3xl font-bold text-emerald-900 mb-2">{t('how_it_works')}</h2>
                        <p className="text-base text-slate-600 max-w-2xl mx-auto">{t('how_subtitle')}</p>
                    </div>
                    <ul className="grid md:grid-cols-3 gap-4 sm:gap-6">
                        {reasons.map(({ icon: Icon, tone, title, text }) => (
                            <li key={title} className="flex md:flex-col gap-4 bg-slate-50 rounded-2xl p-5 border border-slate-100">
                                <div className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${tone}`}>
                                    <Icon className="h-6 w-6" aria-hidden="true" />
                                </div>
                                <div>
                                    <h3 className="text-lg font-bold text-slate-800 mb-1">{title}</h3>
                                    <p className="text-slate-600 text-sm">{text}</p>
                                </div>
                            </li>
                        ))}
                    </ul>
                    <div className="text-center mt-6">
                        <Link href="/about#trust-engine" className="inline-flex items-center gap-1.5 text-sm font-bold text-emerald-700 hover:underline">
                            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                            <span>{ar ? 'كيف يعمل نظام تقدير؟' : 'How Tagdeer works'}</span>
                            <DirArrow className="w-4 h-4" aria-hidden="true" />
                        </Link>
                    </div>
                </div>
            </section>

      {/* 6. FAQ */}
      <div className="py-12 sm:py-16 bg-gradient-to-br from-indigo-50 via-white to-blue-50 border-t border-indigo-100" dir={isRTL ? 'rtl' : 'ltr'}>
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-10 sm:mb-12 relative">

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

            {/* 7. One merchant section (was three banners) */}
            <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12" dir={isRTL ? 'rtl' : 'ltr'} aria-labelledby="home-merchant-heading">
                <div className="rounded-3xl bg-gradient-to-br from-slate-900 to-emerald-900 p-6 sm:p-10 text-white">
                    <div className="flex flex-col md:flex-row md:items-center gap-6">
                        <div className="flex-1 space-y-3">
                            <p className="text-xs font-bold text-green-300">{ar ? 'لأصحاب الأعمال' : 'For business owners'}</p>
                            <h2 id="home-merchant-heading" className="text-2xl sm:text-3xl font-extrabold">
                                {ar ? 'نمّي نشاطك مع تقدير' : 'Grow your business with Tagdeer'}
                            </h2>
                            <p className="text-emerald-100 leading-relaxed">
                                {ar
                                    ? 'اعرف رأي زبائنك الحقيقي وزد ولاءهم بالكوبونات. قريباً: درع التقدير يوقف التصويت المجهول ويشترط إرفاق الفاتورة.'
                                    : 'See what your customers really think and grow loyalty with coupons. Coming soon: the Tagdeer Shield stops anonymous votes and asks for a receipt.'}
                            </p>
                        </div>
                        <div className="flex flex-col sm:flex-row md:flex-col gap-3 md:w-56 shrink-0">
                            <button
                                type="button"
                                onClick={() => setShowPreRegModal(true)}
                                className="min-h-[48px] bg-green-500 hover:bg-green-400 text-white px-6 rounded-xl font-bold transition-colors"
                            >
                                {ar ? 'التسجيل المسبق للشركات' : 'Pre-register your business'}
                            </button>
                            <Link
                                href="/pricing"
                                className="min-h-[48px] inline-flex items-center justify-center bg-white/10 hover:bg-white/20 border border-white/20 px-6 rounded-xl font-bold transition-colors"
                            >
                                {ar ? 'الباقات والأسعار' : 'Plans & pricing'}
                            </Link>
                        </div>
                    </div>
                </div>
            </section>
        </>
    );
}
