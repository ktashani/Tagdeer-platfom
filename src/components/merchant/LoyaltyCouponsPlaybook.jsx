'use client';

import React, { useState } from 'react';
import {
    Gift,
    Users,
    QrCode,
    TrendingUp,
    ShieldCheck,
    Sparkles,
    ChevronDown,
    ChevronUp,
    CheckCircle2,
    Crown,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DEFAULT_MIN_GADER_FOR_REWARDS } from '@/lib/couponEngine';

/**
 * Bilingual Merchant Loyalty Coupons Playbook ("كيف تجذب كوبونات الولاء زواراً جدداً ومبيعات؟")
 *
 * Clearly educates newly claimed and active Libyan business owners on:
 *  1. How the Neutral Community Discovery Pool brings brand-new foot traffic & sales
 *  2. The Fair Judge Anti-Bias Rule (zero review-buying; protects Gader Index integrity)
 *  3. Exact tier allowances (Free Starter: 1 campaign / 25 coupons / ALL tier; Pro: 3 campaigns; Enterprise: Unlimited)
 */
export default function LoyaltyCouponsPlaybook({
    lang = 'ar',
    tier = 'Free',
    activeCampaignCount = 0,
    poolCount = null,
    walkInCount = null,
    onCreateClick = null,
    defaultExpanded = true,
    // Gader a member needs before pool coupons reach them (Tier rules setting).
    minGader = DEFAULT_MIN_GADER_FOR_REWARDS,
}) {
    const isRTL = lang === 'ar';
    const [expanded, setExpanded] = useState(defaultExpanded);
    const normalizedTier = String(tier || 'Free').toLowerCase();
    const isFree = normalizedTier === 'free';
    const isPro = normalizedTier === 'pro';

    const steps = isRTL
        ? [
              {
                  icon: Gift,
                  title: '1. أضف عرض ولاء جذاباً',
                  desc: 'أنشئ خصماً واضحاً (مثلاً 15% أو 10 د.ل أو قهوة/تحلية مجانية) — باقتك المجانية تشمل حملة بداية حتى 25 كوبوناً.',
              },
              {
                  icon: Sparkles,
                  title: '2. توزيع محايد عبر صندوق المجتمع',
                  desc: `يُرسل تقدير كوبونك تلقائياً للأعضاء الموثّقين (${minGader}+ قَدْر وهاتف موثّق) مع أولوية لمن لم يزوروا نشاطك من قبل.`,
              },
              {
                  icon: Users,
                  title: '3. زوار جدد ومبيعات حقيقية',
                  desc: 'يتعرف العميل على نشاطك ويحضر إلى فرعك حاملاً كوبونه الرقمي — بدون إنفاق إعلاني مسبق ومع فرصة لتحويله لعميل دائم.',
              },
              {
                  icon: QrCode,
                  title: '4. امسح الكوبون في الفرع بثوانٍ',
                  desc: 'استخدم الماسح في لوحة التاجر للتحقق من الكود وتفعيله فوراً، أو امنح كوبوناً مباشراً عبر مسح بطاقة القَدْر الرقمية للزبون.',
              },
          ]
        : [
              {
                  icon: Gift,
                  title: '1. Create an Inviting Offer',
                  desc: 'Set a clear welcome perk (e.g. 15% OFF, 10 LYD OFF, or Free Coffee/Dessert) — claimed Free accounts include 1 Starter Campaign up to 25 coupons.',
              },
              {
                  icon: Sparkles,
                  title: '2. Neutral Community Discovery Drop',
                  desc: `Tagdeer automatically drops your coupon into unlocked members’ wallets (${minGader}+ Gader & verified phone), prioritizing people who have never visited you before.`,
              },
              {
                  icon: Users,
                  title: '3. Fresh Foot Traffic & Sales',
                  desc: 'New local customers discover your brand and walk through your door ready to spend — zero upfront ad budget, real measurable visits.',
              },
              {
                  icon: QrCode,
                  title: '4. Scan & Redeem In-Store',
                  desc: 'Scan the customer’s coupon QR or Digital Gader Card at checkout to verify redemption in seconds and track campaign ROI.',
              },
          ];

    // Plan limits are per channel: pool and walk-in counted separately, apology never counted.
    const hasChannelCounts = poolCount !== null && walkInCount !== null;
    const channelLimit = isFree ? 1 : 3;
    const channelText = hasChannelCounts
        ? isRTL
            ? `صندوق المجتمع ${poolCount}/${channelLimit} • كوبونات الزيارة ${walkInCount}/${channelLimit} • كوبونات الاعتذار غير محسوبة`
            : `Pool ${poolCount}/${channelLimit} • Walk-in ${walkInCount}/${channelLimit} • Apology offers not counted`
        : null;

    const tierBadgeText = isFree
        ? isRTL
            ? (channelText ? `باقة البداية المجانية: ${channelText} • حتى 25 كوبوناً` : `باقة البداية المجانية: ${activeCampaignCount}/1 حملة نشطة • حتى 25 كوبوناً • جميع الأعضاء الموثّقين (ALL)`)
            : (channelText ? `Free Starter Plan: ${channelText} • Up to 25 Coupons` : `Free Starter Plan: ${activeCampaignCount}/1 Active Campaign • Up to 25 Coupons • All Unlocked Members (ALL)`)
        : isPro
          ? isRTL
              ? (channelText ? `باقة برو: ${channelText}` : `باقة برو: ${activeCampaignCount}/3 حملات نشطة • استهداف فئات VIP متاح`)
              : (channelText ? `Pro Plan: ${channelText}` : `Pro Plan: ${activeCampaignCount}/3 Active Campaigns • VIP Tier Targeting Unlocked`)
          : isRTL
            ? `باقة المؤسسة: حملات غير محدودة • استهداف VIP ومكافآت المسح الفوري`
            : `Enterprise Plan: Unlimited Campaigns • VIP Targeting & Instant Scan Drops`;

    return (
        <section
            dir={isRTL ? 'rtl' : 'ltr'}
            aria-labelledby="loyalty-playbook-heading"
            className="rounded-3xl bg-gradient-to-br from-emerald-50 via-white to-emerald-50 dark:from-slate-900 dark:via-slate-900 dark:to-emerald-950/30 border border-emerald-200/80 dark:border-emerald-900/50 shadow-sm overflow-hidden"
        >
            {/* Header Bar */}
            <div className="p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-emerald-100 dark:border-slate-800">
                <div className="space-y-1.5">
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-300 text-xs font-extrabold">
                        <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                            {isRTL
                                ? 'دليل نمو المبيعات وجذب الزوار عبر كوبونات الولاء'
                                : 'How Tagdeer Loyalty Coupons Bring You New Visitors & Sales'}
                        </span>
                    </div>
                    <h2 id="loyalty-playbook-heading" className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
                        {isRTL
                            ? 'حوّل مجتمع تقدير إلى زوار ومبيعات فعلية لفرعك'
                            : 'Turn Verified Community Members Into Real In-Store Visitors'}
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 flex items-center gap-1.5 font-semibold">
                        <Crown className="w-4 h-4 text-amber-500 shrink-0" aria-hidden="true" />
                        <span>{tierBadgeText}</span>
                    </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                    {typeof onCreateClick === 'function' && activeCampaignCount === 0 && (
                        <Button
                            type="button"
                            onClick={onCreateClick}
                            className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-sm"
                        >
                            <Gift className="w-4 h-4 me-1.5" aria-hidden="true" />
                            <span>{isRTL ? 'أطلق حملتك المجانية (25 كوبوناً)' : 'Launch Free 25-Coupon Starter'}</span>
                        </Button>
                    )}
                    <button
                        type="button"
                        onClick={() => setExpanded((prev) => !prev)}
                        aria-expanded={expanded}
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 text-xs font-bold transition-colors"
                    >
                        <span>{expanded ? (isRTL ? 'إخفاء الشرح' : 'Hide Guide') : (isRTL ? 'كيف يعمل؟' : 'How It Works')}</span>
                        {expanded ? <ChevronUp className="w-4 h-4" aria-hidden="true" /> : <ChevronDown className="w-4 h-4" aria-hidden="true" />}
                    </button>
                </div>
            </div>

            {expanded && (
                <div className="p-5 sm:p-6 space-y-5">
                    {/* 4-Step Flow */}
                    <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 list-none p-0 m-0">
                        {steps.map((step, idx) => {
                            const Icon = step.icon;
                            return (
                                <li
                                    key={idx}
                                    className="bg-white dark:bg-slate-950/70 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 space-y-2 shadow-2xs"
                                >
                                    <div className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 flex items-center justify-center">
                                        <Icon className="w-5 h-5" aria-hidden="true" />
                                    </div>
                                    <h3 className="font-extrabold text-sm text-slate-900 dark:text-white leading-snug">
                                        {step.title}
                                    </h3>
                                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                                        {step.desc}
                                    </p>
                                </li>
                            );
                        })}
                    </ol>

                    {/* Fair Judge Anti-Bribery Integrity Rule */}
                    <div className="rounded-2xl bg-slate-900 text-white p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="flex items-start gap-3">
                            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 flex items-center justify-center shrink-0">
                                <ShieldCheck className="w-5 h-5" aria-hidden="true" />
                            </div>
                            <div className="space-y-1">
                                <p className="font-black text-sm text-emerald-300">
                                    {isRTL
                                        ? 'قاعدة «القاضي العادل» — كوبونات لاكتشاف زبائن جدد وليست لشراء التقييمات'
                                        : 'The Fair Judge Rule — Brand Discovery Without Review Bias'}
                                </p>
                                <p className="text-xs text-slate-300 leading-relaxed">
                                    {isRTL
                                        ? 'لا يُمنح كوبونك أبداً كمكافأة على تقييم نشاطك نفسه (محظور برمجياً لحماية مصداقية مؤشر القَدْر). بدلاً من ذلك، يوزّعه صندوق المجتمع على أعضاء موثّقين نشطين لم يجرّبوا نشاطك بعد — فتكسب عملاء جدداً وتبقى سمعتك نظيفة وموثوقة 100%.'
                                        : 'Your coupon is never awarded in exchange for reviewing your own business (strictly blocked at the database level to protect your Gader Index). Instead, the neutral Community Discovery Pool awards it to active verified members who have not visited you yet — winning genuine new customers while keeping your reputation 100% credible.'}
                                </p>
                            </div>
                        </div>
                        <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 border border-white/15 text-xs font-bold text-emerald-200 shrink-0">
                            <CheckCircle2 className="w-4 h-4 text-emerald-400" aria-hidden="true" />
                            <span>{isRTL ? 'مؤشر قَدْر محايد 100%' : '100% Unbiased Gader Index'}</span>
                        </div>
                    </div>
                </div>
            )}
        </section>
    );
}
