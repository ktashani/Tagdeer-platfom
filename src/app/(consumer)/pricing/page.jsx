"use client";

import React, { useState } from 'react';
import { useTagdeer } from '@/context/TagdeerContext';
import Link from 'next/link';
import {
    Check,
    Crown,
    ShieldCheck,
    ArrowRight,
    TrendingUp,
    Users,
    MessageSquare,
    ChevronDown,
    ChevronUp,
    Sparkles,
    Store
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { planLabel, yearlyPrice } from '@/lib/plans';

export default function PricingPage() {
    const { t, lang, isRTL, tierPricing = [] } = useTagdeer();
    const [openFaqIndex, setOpenFaqIndex] = useState(null);

    const toggleFaq = (index) => {
        setOpenFaqIndex(openFaqIndex === index ? null : index);
    };

    const rawTiers = tierPricing || [];

    // Active tiers only, deduplicated by id
    const seenIds = new Map();
    rawTiers
        .filter(t => t.isActive !== false)
        .forEach(t => {
            if (t.id) seenIds.set(t.id, t);
        });
    const uniqueActiveTiers = Array.from(seenIds.values());

    const allTiers = [...uniqueActiveTiers].sort((a, b) => (a.price || 0) - (b.price || 0));

    const benefits = [
        {
            icon: <TrendingUp className="w-6 h-6 text-emerald-700" />,
            title: lang === 'ar' ? 'نمو مبني على البيانات' : 'Data-Driven Growth',
            desc: lang === 'ar' ? 'احصل على تحليلات دقيقة لزوار ملفك التجاري وتفاعلهم لزيادة مبيعاتك.' : 'Get accurate analytics on your profile visitors and interactions to boost sales.'
        },
        {
            icon: <MessageSquare className="w-6 h-6 text-emerald-600" />,
            title: lang === 'ar' ? 'إدارة السمعة' : 'Reputation Management',
            desc: lang === 'ar' ? 'تفاعل مع آراء عملائك، حل الشكاوى بسرعة، واشكرهم على تقييماتهم الإيجابية.' : 'Engage with customer reviews, resolve complaints quickly, and thank them for positive feedback.'
        },
        {
            icon: <Users className="w-6 h-6 text-purple-600" />,
            title: lang === 'ar' ? 'كوبونات الولاء وجذب الزوار الجدد' : 'Loyalty Coupons & New Foot Traffic',
            desc: lang === 'ar'
                ? 'ابدأ مجاناً بحملة حتى 25 كوبوناً في صندوق اكتشاف المجتمع لجذب زوار لم يجربوا نشاطك بعد وزيادة مبيعاتك بحيادية تامة.'
                : 'Start free with a 25-coupon Starter Campaign in Tagdeer’s neutral Community Discovery Pool to attract brand-new verified visitors and grow sales.'
        }
    ];

    const faqs = [
        {
            q: lang === 'ar' ? 'هل يمكنني الترقية أو الإلغاء في أي وقت؟' : 'Can I upgrade or cancel at any time?',
            a: lang === 'ar' ? 'نعم. تدفع شهرياً أو سنوياً (12 شهراً بسعر 10) بدون التزامات طويلة. عند انتهاء الاشتراك تعود إلى الباقة المجانية ولا يُحذف شيء من بياناتك.' : 'Yes. Pay monthly or yearly (12 months for the price of 10) with no long-term commitment. When a plan ends you move to Free and nothing of yours is deleted.'
        },
        {
            q: lang === 'ar' ? 'هل يمكنني شراء حماية من الشكاوى؟' : 'Can I pay to be protected from complaints?',
            a: lang === 'ar' ? 'لا. التحقق بالفاتورة مجاني لكل محل، ويُطبَّق بنفس الطريقة على المديح والشكاوى، حتى تبقى التقديرات عادلة. الباقات المدفوعة تبيع أدوات النمو فقط.' : 'No. Receipt checks are free for every shop and apply the same way to praise and complaints, so reviews stay fair. Paid plans sell growth tools only.'
        },
        {
            q: lang === 'ar' ? 'لدي سلسلة مطاعم، ما هي الباقة الأنسب لي؟' : 'I own a restaurant chain. Which plan is best for me?',
            a: lang === 'ar' ? 'باقة برو تكفي حتى 3 فروع مع أعضاء فريق. للسلاسل الأكبر اختر باقة أعمال: فروع وحملات غير محدودة وربط أودو. ويمكنك إضافة فرع واحد إضافي لأي باقة.' : 'Pro covers up to 3 branches with team members. For larger chains, Business gives unlimited branches and campaigns plus the Odoo connector. Any plan can also add an extra branch.'
        },
        {
            q: lang === 'ar' ? 'هل يشمل الحساب المجاني حملة كوبونات ولاء لجذب الزوار؟' : 'Does the free account include loyalty coupons to attract visitors?',
            a: lang === 'ar'
                ? 'نعم! فور توثيق نشاطك مجاناً تحصل على فرع واحد، استقبال والرد على التقديرات، وحملة كوبونات ولاء مجانية للبدء (حتى 25 كوبوناً لجميع الأعضاء الموثّقين) لجذب زوار جدد إلى فرعك. للترقية إلى 3 حملات نشطة واستهداف فئات VIP يمكنك اختيار باقة برو في أي وقت.'
                : 'Yes! Once verified on the Free tier, you manage 1 location, reply to community Tagdeer, and unlock 1 Free Starter Loyalty Campaign (up to 25 coupons for all unlocked members) to bring new visitors to your door. Upgrade to Pro anytime for up to 3 active campaigns and VIP tier targeting.'
        }
    ];

    // Tier description helper — reads from admin `description` or `description_ar`, falls back to defaults
    const getTierDescription = (tier, idx) => {
        if (lang === 'ar' && tier.description_ar) return tier.description_ar;
        if (tier.description) return tier.description;
        // Fallback
        const defaults = [
            { en: 'Perfect for single-location businesses getting started.', ar: 'مثالي للأنشطة التجارية ذات الفرع الواحد.' },
            { en: 'For growing brands managing multiple branches.', ar: 'للعلامات التجارية المتنامية التي تدير عدة فروع.' },
            { en: 'For large-scale operations and enterprise chains.', ar: 'للعمليات الكبيرة وسلاسل الشركات.' }
        ];
        const d = defaults[idx] || defaults[0];
        return lang === 'ar' ? d.ar : d.en;
    };

    // Feature list helper — reads `features_ar` if available for Arabic
    const getTierFeatures = (tier) => {
        if (lang === 'ar' && tier.features_ar?.length > 0) return tier.features_ar;
        return tier.features || [];
    };

    return (
        <div className="min-h-screen bg-slate-50 dark:bg-slate-950 pb-20" dir={isRTL ? 'rtl' : 'ltr'}>

            {/* Hero */}
            <section className="bg-gradient-to-br from-indigo-900 via-emerald-900 to-slate-900 pt-16 pb-20 sm:pt-28 sm:pb-24 px-4 relative overflow-hidden">
                <div className="absolute top-0 left-0 w-full h-full bg-[radial-gradient(circle_at_top_right,rgba(16,185,129,0.18),transparent_55%)] pointer-events-none"></div>
                <div className="max-w-4xl mx-auto text-center relative z-10">
                    <h1 className="text-3xl sm:text-4xl md:text-6xl font-black text-white mb-5 sm:mb-6 leading-tight">
                        {lang === 'ar' ? 'تحكم في سمعة نشاطك التجاري.' : 'Take Control of Your Business Reputation.'}
                    </h1>
                    <p className="text-base sm:text-xl md:text-2xl text-emerald-200 mb-8 sm:mb-10 max-w-3xl mx-auto leading-relaxed">
                        {lang === 'ar'
                            ? 'انضم إلى منصة تقدير للشركاء. تفاعل مع العملاء، امنع التقييمات الوهمية، وزد من مبيعاتك من خلال أدوات مبنية خصيصاً لنجاحك.'
                            : 'Join the Tagdeer Merchant Platform. Engage customers, block fake reviews, and boost sales with tools built for your success.'}
                    </p>
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 sm:gap-4 max-w-md sm:max-w-none mx-auto">
                        <Button asChild size="lg" className="h-14 px-8 text-base sm:text-lg font-bold bg-white text-emerald-900 hover:bg-slate-100 shadow-xl rounded-full w-full sm:w-auto">
                            <Link href="/merchant/login">
                                {lang === 'ar' ? 'سجل كشريك الآن' : 'Sign up as a Merchant'}
                            </Link>
                        </Button>
                        <Button asChild size="lg" className="h-14 px-8 text-base sm:text-lg font-bold bg-white/10 border-2 border-white/40 text-white hover:bg-white/20 backdrop-blur-sm rounded-full w-full sm:w-auto">
                            <Link href="#pricing">
                                {lang === 'ar' ? 'عرض الباقات' : 'View Pricing Plans'}
                            </Link>
                        </Button>
                    </div>
                </div>
            </section>

            {/* Benefits Row */}
            <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 -mt-12 relative z-20">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    {benefits.map((benefit, i) => (
                        <div key={i} className="bg-white dark:bg-slate-900 p-8 rounded-3xl shadow-xl shadow-slate-200/50 dark:shadow-none border border-slate-100 dark:border-slate-800">
                            <div className="w-14 h-14 bg-slate-50 dark:bg-slate-800 rounded-2xl flex items-center justify-center mb-6">
                                {benefit.icon}
                            </div>
                            <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-3">{benefit.title}</h3>
                            <p className="text-slate-600 dark:text-slate-400">{benefit.desc}</p>
                        </div>
                    ))}
                </div>
            </section>

            {/* ═══════════════════════════════════════
                PRICING TIERS — Dynamic from Admin
            ═══════════════════════════════════════ */}
            <section id="pricing" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-24">
                <div className="text-center mb-16">
                    <h2 className="text-3xl md:text-5xl font-extrabold text-slate-900 dark:text-white mb-6">
                        {lang === 'ar' ? 'اختر قوة حسابك الشريك' : 'Choose Your Merchant Power'}
                    </h2>
                    <p className="text-xl text-slate-600 dark:text-slate-400 max-w-2xl mx-auto">
                        {lang === 'ar'
                            ? 'باقات مرنة تناسب مشروعك الأول، أو سلسلة فروعك الكبيرة. يمكنك الترقية وقتما تشاء.'
                            : 'Flexible tiers that fit your first startup, or your massive chain. Upgrade whenever you need.'}
                    </p>
                </div>

                <div className={`grid grid-cols-1 gap-8 mb-16 max-w-7xl mx-auto ${
                    allTiers.length === 1
                        ? 'md:grid-cols-1 lg:max-w-2xl'
                        : allTiers.length === 2
                            ? 'md:grid-cols-2 lg:max-w-4xl'
                            : allTiers.length === 3
                                ? 'md:grid-cols-3'
                                : 'md:grid-cols-2 lg:grid-cols-4'
                }`}>
                    {allTiers.map((tier, idx) => {
                        const isPopular = tier.isPopular;
                        const isFree = tier.isFree || tier.price === 0;
                        const features = getTierFeatures(tier);

                        return (
                            <div
                                key={tier.id}
                                className={`rounded-3xl border p-6 sm:p-10 transition-all relative flex flex-col ${isPopular
                                    ? 'bg-gradient-to-b from-indigo-900 to-slate-900 border-indigo-500 shadow-2xl shadow-indigo-500/20 transform md:-translate-y-6'
                                    : isFree
                                        ? 'bg-white dark:bg-slate-900 border-emerald-200 dark:border-emerald-900 shadow-sm hover:shadow-xl'
                                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-sm hover:shadow-xl'
                                    }`}
                            >
                                {isPopular && (
                                    <div className={`absolute top-0 ${isRTL ? 'left-6 sm:left-10' : 'right-6 sm:right-10'} -translate-y-1/2 bg-gradient-to-r from-purple-500 to-indigo-500 text-white px-4 sm:px-5 py-1.5 rounded-full text-xs sm:text-sm font-bold flex items-center gap-1 shadow-lg`}>
                                        <Crown className="w-4 h-4" /> {lang === 'ar' ? 'الأكثر رواجاً' : 'MOST POPULAR'}
                                    </div>
                                )}
                                {isFree && (
                                    <div className={`absolute top-0 ${isRTL ? 'left-6 sm:left-10' : 'right-6 sm:right-10'} -translate-y-1/2 bg-gradient-to-r from-emerald-500 to-teal-500 text-white px-4 sm:px-5 py-1.5 rounded-full text-xs sm:text-sm font-bold flex items-center gap-1 shadow-lg`}>
                                        <Sparkles className="w-4 h-4" /> {lang === 'ar' ? 'ابدأ مجاناً' : 'START FREE'}
                                    </div>
                                )}

                                <div className="mb-6">
                                    <h3 className={`text-2xl font-bold mb-2 ${isPopular ? 'text-white' : 'text-slate-900 dark:text-white'}`}>
                                        {planLabel(tier, lang)}
                                    </h3>
                                    <p className={`${isPopular ? 'text-indigo-200' : 'text-slate-500 dark:text-slate-400'} text-sm`}>
                                        {getTierDescription(tier, idx)}
                                    </p>
                                </div>

                                <div className={`mb-8 pb-8 border-b ${isPopular ? 'border-indigo-500/30' : 'border-slate-100 dark:border-slate-800'}`}>
                                    {isFree ? (
                                        <span className={`text-5xl font-black ${isPopular ? 'text-white' : 'text-emerald-600 dark:text-emerald-400'}`}>
                                            {lang === 'ar' ? 'مجاني' : 'Free'}
                                        </span>
                                    ) : tier.isFreebie ? (
                                        <div className="flex items-baseline gap-3 flex-wrap">
                                            <span className={`text-3xl font-bold line-through ${isPopular ? 'text-indigo-300/50' : 'text-slate-400 dark:text-slate-600'}`}>
                                                {tier.originalPrice || tier.price} <span className="text-lg">{lang === 'ar' ? 'د.ل' : 'LYD'}</span>
                                            </span>
                                            <span className={`text-5xl font-black ${isPopular ? 'text-white' : 'text-emerald-600 dark:text-emerald-400'}`}>
                                                {lang === 'ar' ? 'مجاني' : 'Free'}
                                            </span>
                                            <span className="bg-gradient-to-r from-emerald-500 to-teal-500 text-white text-xs font-bold px-3 py-1 rounded-full shadow-lg">
                                                🎁 {lang === 'ar' ? 'عرض خاص' : 'LIMITED OFFER'}
                                            </span>
                                        </div>
                                    ) : (
                                        <>
                                            <span className={`text-5xl font-black ${isPopular ? 'text-white' : 'text-slate-900 dark:text-white'}`}>
                                                {tier.price} <span className="text-2xl font-bold">{lang === 'ar' ? 'د.ل' : 'LYD'}</span>
                                            </span>
                                            <span className={isPopular ? 'text-indigo-200' : 'text-slate-500'}>
                                                {' '}/{tier.duration === 'yearly'
                                                    ? (lang === 'ar' ? ' سنوياً' : ' yr')
                                                    : (lang === 'ar' ? ' شهرياً' : ' mo')}
                                            </span>
                                            {tier.duration !== 'yearly' && yearlyPrice(tier) > 0 && (
                                                <p className={`mt-2 text-sm ${isPopular ? 'text-indigo-200' : 'text-slate-500'}`}>
                                                    {lang === 'ar'
                                                        ? `أو ${yearlyPrice(tier)} د.ل سنوياً (شهران مجاناً)`
                                                        : `or ${yearlyPrice(tier)} LYD a year (2 months free)`}
                                                </p>
                                            )}
                                        </>
                                    )}
                                </div>

                                <ul className="space-y-5 mb-10 flex-1">
                                    {features.map((feature, fIdx) => (
                                        <li key={fIdx} className="flex items-start gap-4">
                                            <Check className={`w-6 h-6 shrink-0 ${isPopular ? 'text-emerald-400' : 'text-emerald-500'}`} />
                                            <span className={isPopular ? 'text-slate-100' : 'text-slate-700 dark:text-slate-300'}>
                                                {feature}
                                            </span>
                                        </li>
                                    ))}
                                </ul>

                                <Button asChild className={`w-full py-6 text-lg rounded-xl font-bold transition-colors shadow-lg border-0 ${isPopular
                                        ? 'bg-gradient-to-r from-purple-500 to-indigo-500 hover:from-purple-600 hover:to-indigo-600 text-white shadow-indigo-500/30'
                                        : isFree
                                            ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-500/20'
                                            : 'bg-slate-100 hover:bg-slate-200 text-slate-900 dark:bg-slate-800 dark:text-white dark:hover:bg-slate-700'
                                        }`}>
                                    <Link href="/merchant/login">
                                        {lang === 'ar'
                                            ? (isFree ? 'سجل مجاناً' : 'ابدأ الآن')
                                            : (isFree ? 'Get Started Free' : `Go ${planLabel(tier, 'en')}`)}
                                    </Link>
                                </Button>
                            </div>
                        );
                    })}
                </div>

                {/* ═══════════════════════════════
                    FAIR FOR EVERYONE + ADD-ONS
                ═══════════════════════════════ */}
                <div className="max-w-4xl mx-auto bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-8 md:p-12 shadow-sm">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                        <div className="flex flex-col gap-4 p-8 rounded-3xl bg-emerald-50/50 dark:bg-emerald-950/20 border-2 border-emerald-100 dark:border-emerald-900">
                            <div className="w-16 h-16 bg-emerald-100 dark:bg-emerald-900 text-emerald-700 rounded-2xl flex items-center justify-center shrink-0">
                                <ShieldCheck className="w-8 h-8" />
                            </div>
                            <h3 className="text-xl font-bold text-slate-900 dark:text-white">
                                {lang === 'ar' ? 'تحقق بالفاتورة، مجاناً لكل محل' : 'Receipt checks, free for every shop'}
                            </h3>
                            <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                                {lang === 'ar'
                                    ? 'يمكنك طلب رقم هاتف موثّق أو صورة فاتورة لكل تقدير على محلك. القاعدة نفسها تُطبَّق على المديح والشكاوى، ولا تُباع الحماية من الشكاوى في أي باقة.'
                                    : 'You can ask for a verified phone or a receipt photo on every review of your shop. The same rule applies to praise and complaints, and no plan sells protection from complaints.'}
                            </p>
                        </div>
                        <div className="flex flex-col gap-4 p-8 rounded-3xl bg-indigo-50/50 dark:bg-indigo-950/20 border-2 border-indigo-100 dark:border-indigo-900">
                            <div className="w-16 h-16 bg-indigo-100 dark:bg-indigo-900 text-indigo-700 rounded-2xl flex items-center justify-center shrink-0">
                                <Sparkles className="w-8 h-8" />
                            </div>
                            <h3 className="text-xl font-bold text-slate-900 dark:text-white">
                                {lang === 'ar' ? 'إضافات عند الحاجة' : 'Add-ons when you need them'}
                            </h3>
                            <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                                {lang === 'ar'
                                    ? 'أضف فرعاً أو حملة أو شريطاً إلى باقتك دون الترقية. اطلبها من صفحة الفوترة وسيتواصل معك فريق تقدير.'
                                    : 'Add a branch, a campaign or a ribbon to your plan without upgrading. Ask from your billing page and the Tagdeer team will contact you.'}
                            </p>
                        </div>
                    </div>
                </div>
            </section>

            {/* ═══════════════════
                FAQ SECTION
            ═══════════════════ */}
            <section className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
                <h2 className="text-2xl md:text-3xl font-bold text-center text-slate-900 dark:text-white mb-10">
                    {lang === 'ar' ? 'أسئلة شائعة' : 'Frequently Asked Questions'}
                </h2>

                <div className="space-y-4">
                    {faqs.map((faq, index) => (
                        <div
                            key={index}
                            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm"
                        >
                            <button
                                className={`w-full px-6 py-5 ${isRTL ? 'text-right' : 'text-left'} flex justify-between items-center focus:outline-none`}
                                onClick={() => toggleFaq(index)}
                            >
                                <span className={`font-semibold text-slate-800 dark:text-slate-200 ${openFaqIndex === index ? 'text-emerald-700 dark:text-emerald-400' : ''}`}>
                                    {faq.q}
                                </span>
                                {openFaqIndex === index ? (
                                    <ChevronUp className="w-5 h-5 text-emerald-700 shrink-0" />
                                ) : (
                                    <ChevronDown className="w-5 h-5 text-slate-400 shrink-0" />
                                )}
                            </button>

                            {openFaqIndex === index && (
                                <div className={`px-6 pb-6 pt-0 ${isRTL ? 'text-right' : 'text-left'} text-slate-600 dark:text-slate-400 animate-in slide-in-from-top-2 duration-200`}>
                                    {faq.a}
                                </div>
                            )}
                        </div>
                    ))}
                </div>

                {/* CTA Bottom */}
                <div className="mt-16 text-center bg-emerald-50 dark:bg-emerald-900/10 border border-emerald-100 dark:border-emerald-900 p-8 rounded-3xl">
                    <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-3">
                        {lang === 'ar' ? 'مستعد لتحويل الزبائن إلى سفراء علامتك التجارية؟' : 'Ready to turn customers into brand ambassadors?'}
                    </h3>
                    <p className="text-slate-600 dark:text-slate-400 mb-6">
                        {lang === 'ar' ? 'أنشئ حسابك الشريك الآن، وأثبت ملكية نشاطك لتبدأ في بضع دقائق.' : 'Create your merchant account now, verify your business ownership, and get started in minutes.'}
                    </p>
                    <Button asChild size="lg" className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-full px-10">
                        <Link href="/merchant/login">
                            {lang === 'ar' ? 'ابدأ كشريك بحساب مجاني' : 'Sign up for a Tagdeer Account'} <ArrowRight className={`${isRTL ? 'rotate-180 me-2' : 'ms-2'} w-4 h-4`} />
                        </Link>
                    </Button>
                </div>
            </section>

        </div>
    );
}
