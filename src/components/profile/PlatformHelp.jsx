"use client";

import React, { useState } from 'react';
import { usePlatformConfig } from '@/hooks/usePlatformConfig';
import { useTagdeer } from '@/context/TagdeerContext';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { 
    Shield, Coins, QrCode, Award, Flame, User, Briefcase, 
    HelpCircle, ChevronRight, CheckCircle2, XCircle, AlertTriangle 
} from 'lucide-react';

const dict = {
  ar: {
    title: "دليل منصة تقدير | قواعد وجدارة المنصة",
    subtitle: "أعطهم تقديرك، واكسب قدرك • اكتشف القوانين، الحدود، وحوافز الجدارة",
    tabConsumer: "دليل الزبون",
    tabMerchant: "دليل التاجر",
    
    // Consumer Guide
    consumerGaderTitle: "قَدْرك وكوبوناتك",
    consumerGaderDesc: "الحد الأدنى لفتح كوبوناتك واستقبال قسائم صندوق اكتشاف المجتمع هو {min} قَدْر مع تفعيل الحساب بالهاتف. كل تقييم صادق (تقدير) يمنحك حتى +10 قَدْر، وأقل عند تكرار تقييم نفس المكان خلال 30 يوماً. المكافآت تصل تلقائياً (من مكافأة إلى 4 أسبوعياً حسب مستواك وتوفر عروض الشركاء، ويرى الذهبي وVIP العروض الجديدة أولاً) لأماكن جديدة ولا تُمنح أبداً مقابل تقييم نفس النشاط.",
    
    consumerScanTitle: "مسح الكود (QR Scanning)",
    consumerScanDesc: "امسح رمز المحل لتكسب قَدْرك فوراً: محل باشتراك مجاني (+5 قَدْر)، محل باشتراك برو (+15 قَدْر)، محل باشتراك مؤسسة (+30 قَدْر وكوبون فوري).",
    
    consumerAntiCheatTitle: "إرشادات الاستخدام العادل وأمان المنصة",
    consumerAntiCheatDesc: "لضمان تجربة عادلة وموثوقة لجميع الأعضاء، يرجى مراعاة حدود الاستخدام التالية:",
    cooldownSameBiz: "فترة انتظار المتجر الواحد (7 أيام): لا يمكنك مسح كود نفس المتجر أكثر من مرة كل 7 أيام.",
    cooldownFarming: "حماية التجوال (60 دقيقة): يجب الانتظار 60 دقيقة بين مسح أكواد متاجر مختلفة لمنع مسح الأكواد من المنزل.",
    dailyScanLimit: "الحد اليومي العام: حد أقصى 5 عمليات مسح ناجحة يومياً على مستوى المنصة.",
    selfScanPrevention: "منع المسح الذاتي: أصحاب المحلات والموظفين لا يمكنهم مسح أكواد محلاتهم الخاصة.",
    
    consumerRatingTitle: "قوانين التقييم (تقدير)",
    consumerRatingDesc: "لحماية مؤشر القدر الخاص بالشركات وضمان نزاهة التقييمات:",
    ratingCooldownSameBiz: "التقييم اليومي: يمكنك تقييم نفس المتجر مرة واحدة كل 24 ساعة كحد أقصى.",
    diminishingReturnsTitle: "تأثير العوائد المتناقصة:",
    diminishingReturnsDesc: "التقييم المتكرر لنفَس المحل خلال 30 يوماً يقلل من وزن تأثيره (المرة 1: وزن كامل 1.0x، المرة 2: وزن 0.5x، المرة 3+: وزن ضئيل 0.25x).",
    verifiedMultiplierTitle: "مستويات الجدارة (للأعضاء الموثقين):",
    verifiedMultiplierDesc: "البرونزي (1.0x)، الفضي (1.5x)، الذهبي (2.0x)، والـ VIP (2.5x). التقييمات غير الموثقة (Anonymous) وزنها ثابت 0.25 ولا تمنح قَدْر أو مكافآت.",
    anonRatingLimit: "الحد اليومي للزوار: الزوار غير المسجلين لهم حد أقصى 5 تقييمات كل 24 ساعة.",

    // Merchant Guide
    merchantIndexTitle: "مؤشر القدر (Gader Index)",
    merchantIndexDesc: "سمعة محلك مبنية على جودة خدماتك. التقييمات محميّة ضد حملات التشويه المنظمة، حيث يحمل رأي العضو الموثق (ذهبي أو VIP) وزناً أعلى من الزوار المجهولين.",
    
    merchantTiersTitle: "مقارنة الباقات والاشتراكات",
    featureName: "الميزة / القدرة",
    freeTierName: "الباقة المجانية",
    proTierName: "باقة برو",
    enterpriseTierName: "باقة أعمال",
    
    tierListings: "مواقع الفروع",
    tierListingsFree: "فرع واحد فقط",
    tierListingsPro: "حتى 3 فروع",
    tierListingsEnterprise: "فروع غير محدودة",
    
    tierCampaigns: "الحملات النشطة",
    tierCampaignsFree: "حملة بداية مجانية (1)",
    tierCampaignsPro: "حتى 3 حملات نشطة",
    tierCampaignsEnterprise: "حملات غير محدودة",
    
    tierCoupons: "الكوبونات والفئات المستهدفة",
    tierCouponsFree: "حتى 25 كوبوناً (جميع الأعضاء ALL)",
    tierCouponsPro: "غير محدود + استهداف فئات VIP",
    tierCouponsEnterprise: "غير محدود + استهداف فئات VIP",
    
    tierPoints: "قَدْر الزبون لكل مسح",
    tierPointsFree: "5 قَدْر لكل مسح",
    tierPointsPro: "15 قَدْر لكل مسح",
    tierPointsEnterprise: "30 قَدْر لكل مسح",
    
    tierMandatoryReward: "جائزة مسح إجبارية",
    tierMandatoryRewardFree: "غير متاح",
    tierMandatoryRewardPro: "غير متاح",
    tierMandatoryRewardEnterprise: "متاح (كوبون فوري تلقائي)",
    
    tierShield: "التحقق بالفاتورة (نفس القاعدة للمديح والشكاوى)",
    tierShieldFree: "مجاناً",
    tierShieldPro: "مجاناً",
    tierShieldEnterprise: "مجاناً",
    
    merchantShieldTitle: "فحص الفواتير والرد على الزبائن",
    merchantShieldDesc: "مجاني لكل المحلات. اختر من يمكنه تقييم محلك: رقم هاتف موثّق، أو رقم هاتف وصورة الفاتورة. القاعدة نفسها تنطبق على المدح والشكوى، ولا تُخفى أي شكوى مقابل اشتراك. يمكنك مراسلة الزبون بشكل خاص وحل المشكلة، وقد يعدّل الزبون تقديره بعد ذلك."
  },
  en: {
    title: "Tagdeer Guide | Platform Rules & Equity",
    subtitle: "Give your Tagdeer, earn your Gader • Discover the rules, boundaries, and trust incentives",
    tabConsumer: "Consumer Guide",
    tabMerchant: "Merchant Guide",
    
    // Consumer Guide
    consumerGaderTitle: "Your Gader and coupons",
    consumerGaderDesc: "To unlock the neutral Community Discovery reward pool, you need at least {min} Gader and a verified phone. Every honest evaluation (Tagdeer) earns up to +10 Gader, less when you rate the same place again within 30 days. Pool coupons drop automatically (1 to 4 a week depending on your tier and partner availability; Gold and VIP see new ones first) for businesses you haven’t visited yet — never in exchange for a Tagdeer on a store.",
    
    consumerScanTitle: "QR Code Scanning",
    consumerScanDesc: "Scan the in-store placard to earn Gader instantly: Free tier store (+5 Gader), Pro tier store (+15 Gader), Business tier store (+30 Gader & instant coupon drop).",
    
    consumerAntiCheatTitle: "Fair Use & Platform Integrity",
    consumerAntiCheatDesc: "To ensure absolute fairness and a reliable experience for all members, please note the following usage guidelines:",
    cooldownSameBiz: "7-Day Same-Business Cooldown: You can scan the QR code of the same business at most once every 7 days.",
    cooldownFarming: "60-Minute Farming Cooldown: You must wait at least 60 minutes between scanning different businesses.",
    dailyScanLimit: "Global Daily Cap: Limit of 5 unique scans per 24 hours across the entire platform.",
    selfScanPrevention: "Self-Scan Restriction: Business owners and cashiers cannot scan their own business code.",
    
    consumerRatingTitle: "Evaluation (Tagdeer) Rules",
    consumerRatingDesc: "To protect the Gader Index and keep evaluations honest:",
    ratingCooldownSameBiz: "Daily Evaluation Limit: You can evaluate the same business at most once every 24 hours.",
    diminishingReturnsTitle: "Diminishing Returns:",
    diminishingReturnsDesc: "Repeated evaluations on the same store within 30 days have reduced impact: 1st Vote is 1.0x, 2nd is 0.5x, and 3rd+ is 0.25x weight.",
    verifiedMultiplierTitle: "Power Tiers (Verified Accounts):",
    verifiedMultiplierDesc: "Bronze (1.0x), Silver (1.5x), Gold (2.0x), and VIP (2.5x). Anonymous evaluations have a fixed weight of 0.25 and do not earn Gader or coupons.",
    anonRatingLimit: "Unverified Device Limit: Unregistered devices are capped at 5 anonymous votes per 24 hours.",

    // Merchant Guide
    merchantIndexTitle: "Gader Index",
    merchantIndexDesc: "Your reputation index is built on mathematically weighted community feedback. Verified Gold or VIP users carry more weight than anonymous profiles, protecting you from coordinated smear reviews.",
    
    merchantTiersTitle: "Subscription Tiers & Capabilities",
    featureName: "Feature / Capability",
    freeTierName: "Free",
    proTierName: "Pro",
    enterpriseTierName: "Business",
    
    tierListings: "Listings Locations",
    tierListingsFree: "1 branch only",
    tierListingsPro: "Up to 3 branches",
    tierListingsEnterprise: "Unlimited branches",
    
    tierCampaigns: "Active Campaigns",
    tierCampaignsFree: "1 Free Starter Campaign",
    tierCampaignsPro: "Up to 3 active campaigns",
    tierCampaignsEnterprise: "Unlimited campaigns",
    
    tierCoupons: "Coupons & VIP Targeting",
    tierCouponsFree: "Up to 25 coupons (ALL tier)",
    tierCouponsPro: "Unlimited + VIP tier targeting",
    tierCouponsEnterprise: "Unlimited + VIP tier targeting",
    
    tierPoints: "Customer Gader per Scan",
    tierPointsFree: "5 Gader",
    tierPointsPro: "15 Gader",
    tierPointsEnterprise: "30 Gader",
    
    tierMandatoryReward: "Mandatory Scan Reward",
    tierMandatoryRewardFree: "Disabled",
    tierMandatoryRewardPro: "Disabled",
    tierMandatoryRewardEnterprise: "Enabled (Instant coupon drop)",
    
    tierShield: "Receipt checks (same rule for praise and complaints)",
    tierShieldFree: "Free",
    tierShieldPro: "Free",
    tierShieldEnterprise: "Free",
    
    merchantShieldTitle: "Receipt checks & talking to customers",
    merchantShieldDesc: "Free for every shop. Choose who can review you: a verified phone, or a verified phone plus a receipt photo. The same rule applies to praise and complaints, and no plan hides a complaint. You can message the customer privately to put things right, and they may update their Tagdeer afterwards."
  }
};

export function PlatformHelp({ defaultTab = 'consumer', role = 'both' }) {
    const { lang } = useTagdeer();
    const currentLang = lang === 'ar' ? 'ar' : 'en';
    const t = dict[currentLang];
    const { minGaderForRewards } = usePlatformConfig();
    const isRTL = currentLang === 'ar';

    const initialTab = role !== 'both' ? role : defaultTab;
    const [activeTab, setActiveTab] = useState(initialTab);

    React.useEffect(() => {
        if (role !== 'both') {
            setActiveTab(role);
        }
    }, [role]);

    return (
        <Card className="w-full bg-slate-50/50 dark:bg-slate-900/30 border border-slate-200 dark:border-slate-800 shadow-sm rounded-3xl mt-8 overflow-hidden" dir={isRTL ? 'rtl' : 'ltr'}>
            <div className="bg-gradient-to-r from-emerald-50/50 to-teal-50/50 dark:from-slate-850 dark:to-slate-900 border-b border-slate-250 p-6 md:p-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                    <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400">
                        <HelpCircle className="w-5 h-5" />
                        <h2 className="text-xl font-bold tracking-tight">{t.title}</h2>
                    </div>
                    <p className="text-slate-500 text-xs font-medium md:text-sm">{t.subtitle}</p>
                </div>
                
                {/* Tab switcher */}
                {role === 'both' && (
                    <div className="flex bg-slate-200/60 dark:bg-slate-800/80 p-1 rounded-xl self-start md:self-auto border border-slate-300/40">
                        <button
                            onClick={() => setActiveTab('consumer')}
                            className={`flex items-center gap-1.5 px-4 py-2 text-xs md:text-sm font-semibold rounded-lg transition-all ${
                                activeTab === 'consumer'
                                    ? 'bg-white dark:bg-slate-950 text-emerald-700 dark:text-emerald-400 shadow-sm font-bold'
                                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                            }`}
                        >
                            <User className="w-3.5 h-3.5" />
                            <span>{t.tabConsumer}</span>
                        </button>
                        <button
                            onClick={() => setActiveTab('merchant')}
                            className={`flex items-center gap-1.5 px-4 py-2 text-xs md:text-sm font-semibold rounded-lg transition-all ${
                                activeTab === 'merchant'
                                    ? 'bg-white dark:bg-slate-950 text-emerald-700 dark:text-emerald-400 shadow-sm font-bold'
                                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                            }`}
                        >
                            <Briefcase className="w-3.5 h-3.5" />
                            <span>{t.tabMerchant}</span>
                        </button>
                    </div>
                )}
            </div>

            <CardContent className="p-6 md:p-8 space-y-6">
                {activeTab === 'consumer' ? (
                    /* CONSUMER PORTION */
                    <div className="space-y-6 animate-in fade-in duration-300">
                        {/* Two core cards */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div className="bg-white dark:bg-slate-900/60 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2.5">
                                <div className="flex items-center gap-2">
                                    <div className="p-1.5 bg-amber-50 dark:bg-amber-950/20 text-amber-600 dark:text-amber-400 rounded-lg">
                                        <Coins className="w-4 h-4" />
                                    </div>
                                    <h4 className="font-bold text-slate-800 dark:text-slate-200 text-sm">{t.consumerGaderTitle}</h4>
                                </div>
                                <p className="text-slate-600 dark:text-slate-400 text-xs leading-relaxed">{t.consumerGaderDesc.replace('{min}', String(minGaderForRewards))}</p>
                            </div>

                            <div className="bg-white dark:bg-slate-900/60 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2.5">
                                <div className="flex items-center gap-2">
                                    <div className="p-1.5 bg-emerald-50 dark:bg-emerald-950/20 text-emerald-700 dark:text-emerald-400 rounded-lg">
                                        <QrCode className="w-4 h-4" />
                                    </div>
                                    <h4 className="font-bold text-slate-800 dark:text-slate-200 text-sm">{t.consumerScanTitle}</h4>
                                </div>
                                <p className="text-slate-600 dark:text-slate-400 text-xs leading-relaxed">{t.consumerScanDesc}</p>
                            </div>
                        </div>

                        {/* Anti-cheat Box */}
                        <div className="bg-amber-50/50 dark:bg-amber-950/10 border border-amber-200/70 dark:border-amber-900/40 p-5 rounded-2xl space-y-3">
                            <div className="flex items-center gap-2 text-amber-700 dark:text-amber-400">
                                <Shield className="w-4.5 h-4.5" />
                                <h4 className="font-bold text-sm">{t.consumerAntiCheatTitle}</h4>
                            </div>
                            <p className="text-slate-600 dark:text-slate-400 text-xs">{t.consumerAntiCheatDesc}</p>
                            <ul className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs text-slate-600 dark:text-slate-400 pl-4 pr-4">
                                <li className="flex items-start gap-2">
                                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500 mt-1.5 shrink-0" />
                                    <span>{t.cooldownSameBiz}</span>
                                </li>
                                <li className="flex items-start gap-2">
                                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500 mt-1.5 shrink-0" />
                                    <span>{t.cooldownFarming}</span>
                                </li>
                                <li className="flex items-start gap-2">
                                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500 mt-1.5 shrink-0" />
                                    <span>{t.dailyScanLimit}</span>
                                </li>
                                <li className="flex items-start gap-2">
                                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500 mt-1.5 shrink-0" />
                                    <span>{t.selfScanPrevention}</span>
                                </li>
                            </ul>
                        </div>

                        {/* Rating (Tagdeer) rules details */}
                        <div className="bg-white dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800/80 p-5 rounded-2xl space-y-4">
                            <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400">
                                <Award className="w-4.5 h-4.5" />
                                <h4 className="font-bold text-sm">{t.consumerRatingTitle}</h4>
                            </div>
                            <p className="text-slate-600 dark:text-slate-400 text-xs">{t.consumerRatingDesc}</p>
                            
                            <div className="grid grid-cols-1 gap-4 text-xs">
                                <div className="border-l-2 border-indigo-200 dark:border-indigo-800 pl-3 pr-3 py-1 space-y-1">
                                    <span className="font-bold text-slate-850 dark:text-slate-200">{t.ratingCooldownSameBiz}</span>
                                </div>
                                <div className="border-l-2 border-indigo-200 dark:border-indigo-800 pl-3 pr-3 py-1 space-y-1">
                                    <span className="font-bold text-slate-850 dark:text-slate-200">{t.diminishingReturnsTitle}</span>
                                    <p className="text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">{t.diminishingReturnsDesc}</p>
                                </div>
                                <div className="border-l-2 border-indigo-200 dark:border-indigo-800 pl-3 pr-3 py-1 space-y-1">
                                    <span className="font-bold text-slate-850 dark:text-slate-200">{t.verifiedMultiplierTitle}</span>
                                    <p className="text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">{t.verifiedMultiplierDesc}</p>
                                </div>
                                <div className="border-l-2 border-indigo-200 dark:border-indigo-800 pl-3 pr-3 py-1 space-y-1">
                                    <span className="font-bold text-slate-850 dark:text-slate-200">{t.anonRatingLimit}</span>
                                </div>
                            </div>
                        </div>
                    </div>
                ) : (
                    /* MERCHANT PORTION */
                    <div className="space-y-6 animate-in fade-in duration-300">
                        {/* Core Gader Index Description */}
                        <div className="bg-white dark:bg-slate-900/60 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2.5">
                            <div className="flex items-center gap-2">
                                <div className="p-1.5 bg-emerald-50 dark:bg-emerald-950/20 text-emerald-700 dark:text-emerald-400 rounded-lg">
                                    <Award className="w-4 h-4" />
                                </div>
                                <h4 className="font-bold text-slate-800 dark:text-slate-200 text-sm">{t.merchantIndexTitle}</h4>
                            </div>
                            <p className="text-slate-600 dark:text-slate-400 text-xs leading-relaxed">{t.merchantIndexDesc}</p>
                        </div>

                        {/* Table of Subscription Tiers */}
                        <div className="space-y-3">
                            <h4 className="font-bold text-sm text-slate-850 dark:text-slate-200 flex items-center gap-1.5">
                                <Flame className="w-4 h-4 text-orange-500" />
                                <span>{t.merchantTiersTitle}</span>
                            </h4>
                            
                            <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-2xl bg-white dark:bg-slate-900/40">
                                <table className="w-full text-xs text-left min-w-[550px] border-collapse" dir={isRTL ? 'rtl' : 'ltr'}>
                                    <thead className="bg-slate-50 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 font-bold">
                                        <tr>
                                            <th className="px-4 py-3 text-right">{t.featureName}</th>
                                            <th className="px-4 py-3 text-center text-emerald-600 font-bold">{t.freeTierName}</th>
                                            <th className="px-4 py-3 text-center text-emerald-700 font-bold">{t.proTierName}</th>
                                            <th className="px-4 py-3 text-center text-indigo-600 font-bold">{t.enterpriseTierName}</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-150 dark:divide-slate-800 text-slate-700 dark:text-slate-350">
                                        <tr className="hover:bg-slate-50/50">
                                            <td className="px-4 py-3 font-semibold text-slate-800 dark:text-slate-250 text-right">{t.tierListings}</td>
                                            <td className="px-4 py-3 text-center">{t.tierListingsFree}</td>
                                            <td className="px-4 py-3 text-center font-medium">{t.tierListingsPro}</td>
                                            <td className="px-4 py-3 text-center font-medium">{t.tierListingsEnterprise}</td>
                                        </tr>
                                        <tr className="hover:bg-slate-50/50">
                                            <td className="px-4 py-3 font-semibold text-slate-800 dark:text-slate-250 text-right">{t.tierCampaigns}</td>
                                            <td className="px-4 py-3 text-center font-semibold text-emerald-700">{t.tierCampaignsFree}</td>
                                            <td className="px-4 py-3 text-center font-medium">{t.tierCampaignsPro}</td>
                                            <td className="px-4 py-3 text-center font-medium">{t.tierCampaignsEnterprise}</td>
                                        </tr>
                                        <tr className="hover:bg-slate-50/50">
                                            <td className="px-4 py-3 font-semibold text-slate-800 dark:text-slate-250 text-right">{t.tierCoupons}</td>
                                            <td className="px-4 py-3 text-center font-medium text-emerald-700">{t.tierCouponsFree}</td>
                                            <td className="px-4 py-3 text-center font-medium">{t.tierCouponsPro}</td>
                                            <td className="px-4 py-3 text-center font-medium">{t.tierCouponsEnterprise}</td>
                                        </tr>
                                        <tr className="hover:bg-slate-50/50">
                                            <td className="px-4 py-3 font-semibold text-slate-800 dark:text-slate-250 text-right">{t.tierPoints}</td>
                                            <td className="px-4 py-3 text-center">{t.tierPointsFree}</td>
                                            <td className="px-4 py-3 text-center font-semibold text-emerald-700">{t.tierPointsPro}</td>
                                            <td className="px-4 py-3 text-center font-semibold text-indigo-600">{t.tierPointsEnterprise}</td>
                                        </tr>
                                        <tr className="hover:bg-slate-50/50">
                                            <td className="px-4 py-3 font-semibold text-slate-800 dark:text-slate-250 text-right">{t.tierMandatoryReward}</td>
                                            <td className="px-4 py-3 text-center text-slate-400"><XCircle className="w-4 h-4 mx-auto text-slate-300" /></td>
                                            <td className="px-4 py-3 text-center text-slate-400"><XCircle className="w-4 h-4 mx-auto text-slate-300" /></td>
                                            <td className="px-4 py-3 text-center text-indigo-600"><CheckCircle2 className="w-4 h-4 mx-auto text-indigo-500" /></td>
                                        </tr>
                                        <tr className="hover:bg-slate-50/50">
                                            <td className="px-4 py-3 font-semibold text-slate-800 dark:text-slate-250 text-right">{t.tierShield}</td>
                                            <td className="px-4 py-3 text-center text-emerald-700 font-semibold">
                                                <span className="inline-flex items-center justify-center gap-1">
                                                    <CheckCircle2 className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                                                    <span>{t.tierShieldFree}</span>
                                                </span>
                                            </td>
                                            <td className="px-4 py-3 text-center text-emerald-700 font-semibold">
                                                <span className="inline-flex items-center justify-center gap-1">
                                                    <CheckCircle2 className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                                                    <span>{t.tierShieldPro}</span>
                                                </span>
                                            </td>
                                            <td className="px-4 py-3 text-center text-emerald-700 font-semibold">
                                                <span className="inline-flex items-center justify-center gap-1">
                                                    <CheckCircle2 className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                                                    <span>{t.tierShieldEnterprise}</span>
                                                </span>
                                            </td>
                                        </tr>
                                    </tbody>
                                </table>
                            </div>
                        </div>

                        {/* Receipt checks highlight (free for all, D-24) */}
                        <div className="bg-indigo-50/50 dark:bg-indigo-950/10 border border-indigo-200/70 dark:border-indigo-900/40 p-5 rounded-2xl space-y-2.5">
                            <div className="flex items-center gap-2 text-indigo-700 dark:text-indigo-400">
                                <Shield className="w-4.5 h-4.5" />
                                <h4 className="font-bold text-sm">{t.merchantShieldTitle}</h4>
                            </div>
                            <p className="text-slate-600 dark:text-slate-400 text-xs leading-relaxed">{t.merchantShieldDesc}</p>
                        </div>
                    </div>
                )}
            </CardContent>
        </Card>
    );
}
