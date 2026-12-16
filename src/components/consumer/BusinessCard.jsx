'use client';

import React, { useState, memo } from 'react';
import Link from 'next/link';
import { useTagdeer } from '@/context/TagdeerContext';
import { calculateBusinessScore } from '@/lib/mathEngine';
import { Phone, Globe, Instagram, Facebook, MessageCircle, Navigation, Share2, BadgeCheck, Megaphone, MessageSquare, ChevronUp, ChevronDown, ThumbsUp, ThumbsDown, Zap, Store, MapPin } from 'lucide-react';
import LogItem from './LogItem';
import { useVoteSubmission } from '@/hooks/useVoteSubmission';
import { formatGaderPercent } from '@/lib/gaderScore';
import { CommentBonusHint } from './CommentBonusHint';
import { ReceiptField } from '@/components/consumer/ReceiptField';
import { receiptCheckLevel, receiptCheckCopy } from '@/lib/receiptChecks';
import { formatBusinessLocation } from '@/lib/locationDisplay';
import { ux } from '@/i18n/uxStrings';
import { claimHref } from '@/lib/businessClaims';

function BusinessCard({
    business,
    t,
    lang,
    isRTL,
    shareToFacebook,
    expandedLogs,
    toggleLogs,
    inlineVoteType,
    toggleInlineVote,
    activeRegionFilter = 'All',
    onSelectNeighborhood = null,
}) {
    const { voteReason, setVoteReason, user, supabase, anonInteractions, setAnonInteractions, setUser, showToast, setShowLimitModal, setShowLoginModal, setBusinesses } = useTagdeer();
    const { submitVote } = useVoteSubmission({ user, supabase, lang, anonInteractions, setAnonInteractions, setUser, showToast, setShowLimitModal, setBusinesses });
    const { rawRecommends, rawComplains } = calculateBusinessScore(business.logs || []);
    const totalVotes = rawRecommends + rawComplains;
    const safeIndex = business.display_score ?? (totalVotes === 0 ? 50 : 50);
    const scoreLabel = formatGaderPercent(safeIndex, business.isClaimed);
    const avatarLetter = business.name ? business.name.charAt(0).toUpperCase() : '?';
    const [inlineSubmitting, setInlineSubmitting] = useState(false);
    const [inlineReason, setInlineReason] = useState('');
    const [inlineConsent, setInlineConsent] = useState(false);
    const [inlineReceiptKey, setInlineReceiptKey] = useState(null);
    // Receipt checks (D-24): the same rule for praise and complaints.
    const checkLevel = receiptCheckLevel(business);
    const missingReceipt = checkLevel === 2 && !inlineReceiptKey;
    const openInlineVote = (type) => {
        if (inlineVoteType !== type && checkLevel >= 1 && !user) {
            showToast?.(lang === 'ar'
                ? 'هذا المحل يطلب من كل مقيّم تسجيل الدخول برقم هاتف موثّق.'
                : 'This shop asks every reviewer to sign in with a verified phone.');
            setShowLoginModal?.(true);
            return;
        }
        toggleInlineVote(business.id, type);
    };

    // Contact icons data
    const contactLinks = [
        business.phone && { icon: Phone, href: `tel:${business.phone}`, label: 'Phone', color: 'text-emerald-700' },
        business.whatsapp && { icon: MessageCircle, href: `https://wa.me/${business.whatsapp}`, label: 'WhatsApp', color: 'text-green-600' },
        business.instagram && { icon: Instagram, href: business.instagram.startsWith('http') ? business.instagram : `https://instagram.com/${business.instagram}`, label: 'Instagram', color: 'text-pink-600' },
        business.facebook && { icon: Facebook, href: business.facebook.startsWith('http') ? business.facebook : `https://facebook.com/${business.facebook}`, label: 'Facebook', color: 'text-blue-700' },
        business.website && { icon: Globe, href: business.website.startsWith('http') ? business.website : `https://${business.website}`, label: 'Website', color: 'text-indigo-600' },
        business.google_maps_url && { icon: Navigation, href: business.google_maps_url, label: 'Maps', color: 'text-emerald-600' },
    ].filter(Boolean);

    const getGradient = (category) => {
        const gradients = {
            'Electronics': 'linear-gradient(135deg, #3b82f6, #1d4ed8)',
            'Tech & Telecommunication': 'linear-gradient(135deg, #3b82f6, #1d4ed8)',
            'Healthcare': 'linear-gradient(135deg, #10b981, #047857)',
            'Pharmacy': 'linear-gradient(135deg, #10b981, #047857)',
            'Café & Restaurants': 'linear-gradient(135deg, #f59e0b, #b45309)',
            'Bakery': 'linear-gradient(135deg, #f59e0b, #b45309)',
            'Beauty & Salon': 'linear-gradient(135deg, #ec4899, #be185d)',
            'Gold & Jewelry': 'linear-gradient(135deg, #f59e0b, #92400e)',
            'Gyms & Fitness': 'linear-gradient(135deg, #0ea5e9, #0369a1)',
            'Car Rental': 'linear-gradient(135deg, #f97316, #c2410c)',
        };
        return gradients[category] || 'linear-gradient(135deg, #64748b, #334155)';
    };

    const hasStorefront = business.storefront && business.storefront.status === 'published';
    const location = formatBusinessLocation({
        region: business.region,
        neighborhood: business.neighborhood,
        neighborhoodAr: business.neighborhoodAr,
        neighborhoodEn: business.neighborhoodEn,
        seoMetadata: business.storefront?.seo_metadata,
        contextRegion: activeRegionFilter,
        lang,
        t,
    });

    return (
        <div className="bg-white rounded-3xl p-4 sm:p-6 shadow-sm border border-slate-200 hover:shadow-md transition-shadow flex flex-col relative overflow-hidden">

            {/* Dynamic Ribbon for Active Business Ribbons */}
            {business.activeRibbon && (
                <div className={`absolute top-4 -right-8 text-white text-xs font-bold py-1 px-10 transform rotate-45 shadow-md z-10 ${{
                    red: 'bg-gradient-to-r from-red-500 to-rose-600',
                    green: 'bg-gradient-to-r from-emerald-500 to-green-600',
                    blue: 'bg-gradient-to-r from-blue-500 to-indigo-600',
                    amber: 'bg-gradient-to-r from-amber-500 to-orange-600',
                    purple: 'bg-gradient-to-r from-purple-500 to-violet-600',
                    pink: 'bg-gradient-to-r from-pink-500 to-rose-600',
                    orange: 'bg-gradient-to-r from-orange-500 to-red-600'
                }[business.activeRibbon.color] || 'bg-gradient-to-r from-red-500 to-rose-600'}`}>
                    {business.activeRibbon.label}
                </div>
            )}

            {/* Structured Data JSON-LD is rendered server-side on /b/[slug] */}


            <div className="flex items-start gap-3 sm:gap-4 mb-4 relative z-0">
                {business.storefront?.logo_url ? (
                    <div className="w-12 h-12 sm:w-16 sm:h-16 rounded-2xl shrink-0 overflow-hidden shadow-sm border border-slate-100 bg-white">
                        <img src={business.storefront.logo_url} alt={`${business.name} logo`} className="w-full h-full object-cover" loading="lazy" />
                    </div>
                ) : (
                    <div
                        className="w-12 h-12 sm:w-16 sm:h-16 rounded-2xl shrink-0 flex items-center justify-center text-xl sm:text-2xl font-bold text-white shadow-inner"
                        style={{ background: getGradient(business.category) }}
                    >
                        {avatarLetter}
                    </div>
                )}

                <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 sm:gap-3 mb-1">
                        <h3 className="text-lg sm:text-xl font-bold text-slate-800 break-words line-clamp-2 leading-tight">
                            {hasStorefront && business.storefront?.slug ? (
                                <Link href={`/b/${business.storefront.slug}`} className="hover:text-emerald-700 transition-colors">
                                    {business.name}
                                </Link>
                            ) : (
                                business.name
                            )}
                        </h3>
                        {business.external_url && (
                            <a href={business.external_url} target="_blank" rel="noopener noreferrer" aria-label={`Facebook: ${business.name}`} className="inline-flex items-center justify-center min-h-[40px] min-w-[40px] text-blue-600 hover:text-blue-800 bg-blue-50 rounded-full shrink-0">
                                <Facebook className="h-5 w-5" aria-hidden="true" />
                            </a>
                        )}
                    </div>
                    <div className="flex flex-wrap items-center text-sm text-slate-500 gap-2 mt-2">
                        {location.primary && (
                            location.neighborhood ? (
                                onSelectNeighborhood ? (
                                    <button
                                        type="button"
                                        onClick={() => onSelectNeighborhood(location.neighborhood, business.region)}
                                        className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200/70 px-2.5 py-0.5 rounded-lg transition-colors max-w-full"
                                        title={location.fullLabel}
                                    >
                                        <MapPin className="h-3.5 w-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
                                        <span className="truncate">{location.primary}</span>
                                        {location.secondary && (
                                            <span className="text-emerald-700/70 font-medium shrink-0">
                                                {lang === 'en' ? `, ${location.secondary}` : `، ${location.secondary}`}
                                            </span>
                                        )}
                                    </button>
                                ) : (
                                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200/70 px-2.5 py-0.5 rounded-lg max-w-full">
                                        <MapPin className="h-3.5 w-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
                                        <span className="truncate">{location.primary}</span>
                                        {location.secondary && (
                                            <span className="text-emerald-700/70 font-medium shrink-0">
                                                {lang === 'en' ? `, ${location.secondary}` : `، ${location.secondary}`}
                                            </span>
                                        )}
                                    </span>
                                )
                            ) : (
                                <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500">
                                    <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                                    <span>{location.primary}</span>
                                </span>
                            )
                        )}
                        <span className="bg-slate-100 text-slate-600 text-xs font-medium px-2.5 py-0.5 rounded-lg truncate">{t(business.category)}</span>

                        {/* Tagdeer Verified Badge logic */}
                        {business.isClaimed && (
                            <span className="flex items-center gap-1 text-emerald-700 text-xs font-semibold bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-100">
                                <BadgeCheck className="w-3.5 h-3.5" aria-hidden="true" />
                                {lang === 'ar' ? 'موثّق' : 'Verified'}
                            </span>
                        )}

                        {/* F2: a public promotion is running here */}
                        {business.hasPromotion && (
                            <span className="flex items-center gap-1 text-amber-800 text-xs font-semibold bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200" data-testid="promotion-badge">
                                <Megaphone className="w-3.5 h-3.5" aria-hidden="true" />
                                {lang === 'ar' ? 'عرض جارٍ' : 'Promotion running'}
                            </span>
                        )}
                    </div>

                    {/* A3: Claimed business description */}
                    {business.isClaimed && business.description && (
                        <p className="text-sm text-slate-500 mt-1.5 line-clamp-2 leading-relaxed">{business.description}</p>
                    )}

                    {/* A3: Contact icons row */}
                    {contactLinks.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1 mt-2">
                            {contactLinks.map(({ icon: Icon, href, label, color }) => (
                                <a key={label} href={href} target="_blank" rel="noopener noreferrer"
                                    className={`inline-flex items-center justify-center min-h-[40px] min-w-[40px] rounded-full bg-slate-50 hover:bg-slate-100 ${color} transition-colors`}
                                    title={label}
                                    aria-label={`${label}: ${business.name}`}
                                >
                                    <Icon className="w-4 h-4" aria-hidden="true" />
                                </a>
                            ))}
                        </div>
                    )}
                </div>

                <div className="flex gap-1.5 sm:gap-2 shrink-0">
                    <button
                        type="button"
                        aria-label={lang === 'ar' ? `مشاركة ${business.name}` : `Share ${business.name}`}
                        onClick={() => shareToFacebook(business.name, `Tagdeer Gader Index: ${scoreLabel}`)}
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center bg-slate-50 rounded-full hover:bg-slate-100 text-slate-500 transition-colors"
                    >
                        <Share2 className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden="true" />
                    </button>
                    {/* The Shield rendering logic: Level 1 (Trust) and Level 2 (Fatora) */}
                    {business.shield_level > 0 && (
                        <div className={`p-2 rounded-full border ${business.shield_level === 2 ? 'bg-amber-50 border-amber-200' : 'bg-slate-50 border-slate-200'}`} title={business.shield_level === 2 ? "Receipt checks: receipt photo needed" : "Receipt checks: verified phone needed"}>
                            <BadgeCheck className={`h-5 w-5 ${business.shield_level === 2 ? 'text-amber-500' : 'text-slate-500'}`} />
                        </div>
                    )}
                </div>
            </div>

            {totalVotes === 0 ? (
            <div className="mb-4 mt-2 flex items-start gap-3 rounded-xl border border-dashed border-emerald-300 bg-emerald-50/60 p-4">
                <div className="p-1.5 rounded-md bg-emerald-100 text-emerald-700 shrink-0">
                    <ThumbsUp className="w-4 h-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 font-bold text-slate-800">
                        <span>{ux(lang, 'first_rating_title')}</span>
                        <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-xs font-bold text-white">{ux(lang, 'new_badge')}</span>
                    </p>
                    <p className="mt-1 text-sm text-slate-600">{ux(lang, 'first_rating_body')}</p>
                </div>
            </div>
            ) : (
            <div className="mb-6 bg-slate-50 p-4 rounded-xl border border-slate-100 mt-2">
                <div className="flex justify-between items-end mb-3">
                    <div className="flex items-center gap-2">
                        <div className={`p-1.5 rounded-md ${safeIndex >= 50 ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-600'}`}>
                            <Zap className="w-4 h-4" aria-hidden="true" />
                        </div>
                        <div className="flex flex-col">
                            <span className="text-slate-700 font-bold text-lg leading-tight">{t('gader_index')}</span>
                            <span className="text-xs text-slate-500 font-medium uppercase tracking-wider">{t('migdar')}</span>
                        </div>
                    </div>
                    <div className="flex items-center gap-1.5 text-sm font-bold">
                        <span className={safeIndex >= 50 ? 'text-green-700' : 'text-red-600'} dir="ltr">{scoreLabel}</span>
                    </div>
                </div>

                {/* Tug-of-War Progress Bar */}
                    <div className="w-full rounded-full h-4 overflow-hidden flex shadow-inner border border-slate-200 mb-3" aria-hidden="true">
                        <div
                            className="bg-gradient-to-r from-green-400 to-green-500 h-4 transition-all duration-1000 ease-out flex items-center justify-end"
                            style={{ width: `${Math.max(safeIndex, 8)}%` }}
                        >
                            {safeIndex >= 20 && <span className="text-xs leading-none text-white/90 pe-1.5">👍</span>}
                        </div>
                        <div
                            className="bg-gradient-to-r from-red-400 to-red-500 h-4 transition-all duration-1000 ease-out flex items-center justify-start"
                            style={{ width: `${Math.max(100 - safeIndex, 8)}%` }}
                        >
                            {(100 - safeIndex) >= 20 && <span className="text-xs leading-none text-white/90 ps-1.5">👎</span>}
                        </div>
                    </div>

                <div className="flex flex-wrap justify-between gap-2 text-xs font-bold px-1">
                    <div className="flex items-center gap-1.5 text-green-700 bg-green-50 px-2 py-0.5 rounded">
                        <ThumbsUp className="w-3 h-3 shrink-0" aria-hidden="true" />
                        {rawRecommends} {t('recommend')}
                    </div>
                    <div className="flex items-center gap-1.5 text-red-700 bg-red-50 px-2 py-0.5 rounded">
                        {rawComplains} {t('complain')}
                        <ThumbsDown className="w-3 h-3 shrink-0" aria-hidden="true" />
                    </div>
                </div>
            </div>
            )}

            {hasStorefront && (
                <a href={`/b/${business.storefront.slug}`} className="mb-4 w-full min-h-[44px] bg-slate-50 hover:bg-emerald-50 text-emerald-700 border border-slate-200 hover:border-emerald-200 py-2.5 rounded-xl font-bold flex justify-center items-center gap-2 transition-colors text-sm">
                    <Store className="w-4 h-4 shrink-0" aria-hidden="true" />
                    {lang === 'ar' ? 'زيارة صفحة النشاط' : 'Visit Storefront'}
                </a>
            )}

            {/* A2: Inline vote buttons — expand section below instead of modal */}
            <div className="flex gap-2.5 sm:gap-3 mb-3">
                <button
                    type="button"
                    onClick={() => openInlineVote('recommend')}
                    disabled={inlineSubmitting}
                    className={`flex-1 min-h-[46px] py-3 px-2 rounded-xl font-semibold text-sm sm:text-base flex justify-center items-center gap-1.5 sm:gap-2 transition-all border ${inlineSubmitting ? 'opacity-50 cursor-not-allowed' : ''} ${inlineVoteType === 'recommend'
                        ? 'bg-green-100 text-green-800 border-green-300 shadow-inner'
                        : 'bg-green-50 hover:bg-green-100 text-green-700 border-green-200'
                        }`}
                >
                    <ThumbsUp className="h-4 w-4 sm:h-5 sm:w-5 shrink-0" aria-hidden="true" /> <span>{t('recommend')}</span>
                </button>
                <button
                    type="button"
                    onClick={() => openInlineVote('complain')}
                    disabled={inlineSubmitting}
                    className={`flex-1 min-h-[46px] py-3 px-2 rounded-xl font-semibold text-sm sm:text-base flex justify-center items-center gap-1.5 sm:gap-2 transition-all border ${inlineSubmitting ? 'opacity-50 cursor-not-allowed' : ''} ${inlineVoteType === 'complain'
                        ? 'bg-red-100 text-red-800 border-red-300 shadow-inner'
                        : 'bg-red-50 hover:bg-red-100 text-red-700 border-red-200'
                        }`}
                >
                    <ThumbsDown className="h-4 w-4 sm:h-5 sm:w-5 shrink-0" aria-hidden="true" /> <span>{t('complain')}</span>
                </button>
            </div>

            {/* A2: Inline voting expansion panel */}
            {inlineVoteType && (
                <div className={`mb-4 p-4 rounded-xl border transition-all animate-in slide-in-from-top-2 ${inlineVoteType === 'recommend' ? 'bg-green-50/50 border-green-200' : 'bg-red-50/50 border-red-200'
                    }`}>
                    <p className="text-sm font-semibold mb-2 text-slate-700">
                        {inlineVoteType === 'recommend'
                            ? (lang === 'ar' ? 'لماذا تنصح بهذا النشاط؟' : 'Why do you recommend this business?')
                            : (lang === 'ar' ? 'ما سبب شكواك؟' : 'What is your complaint about?')}
                    </p>
                    <textarea
                        value={inlineReason}
                        onChange={(e) => setInlineReason(e.target.value)}
                        placeholder={lang === 'ar' ? 'اكتب ملاحظتك هنا... (اختياري)' : 'Write your note here... (optional)'}
                        className="w-full p-3 rounded-lg border border-slate-200 text-sm resize-none focus:ring-2 focus:ring-emerald-500 outline-none bg-white"
                        rows={2}
                        dir={isRTL ? 'rtl' : 'ltr'}
                    />
                    <CommentBonusHint text={inlineReason} user={user} lang={lang} />
                    {checkLevel > 0 && (
                        <p className="text-xs text-slate-500 mt-2">{receiptCheckCopy(checkLevel, lang)}</p>
                    )}
                    {checkLevel === 2 && (
                        <div className="mt-2">
                            <ReceiptField value={inlineReceiptKey} onChange={setInlineReceiptKey} lang={lang} />
                        </div>
                    )}

                    {/* Anti-Defamation & Legal Consent */}
                    {(!user?.id || !user?.tos_accepted_at) ? (
                        /* Anonymous OR logged-in user missing DB consent: mandatory anti-defamation checkbox */
                        <label className="flex items-start gap-2 mt-3 cursor-pointer select-none group">
                            <input
                                type="checkbox"
                                checked={inlineConsent}
                                onChange={(e) => setInlineConsent(e.target.checked)}
                                className="mt-0.5 w-4 h-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-500 shrink-0"
                            />
                            <span className="text-xs text-slate-600 leading-relaxed group-hover:text-slate-800">
                                {lang === 'ar' ? (
                                    <>أقرّ بأن تقديري يعبّر عن تجربتي الشخصية الفعلية بحسن نية، ويخلو تماماً من التشهير أو السب أو القذف، وأتحمل وحدي كامل المسؤولية القانونية عنه. أوافق على <Link href="/terms" target="_blank" className="text-emerald-700 underline hover:text-emerald-800">شروط الاستخدام وسياسة منع التشهير</Link>.</>
                                ) : (
                                    <>I confirm this Tagdeer reflects my genuine personal experience in good faith without defamation or insults, and I bear sole legal liability. I agree to the <Link href="/terms" target="_blank" className="text-emerald-700 underline hover:text-emerald-800">Terms of Service &amp; Anti-Defamation Policy</Link>.</>
                                )}
                            </span>
                        </label>
                    ) : (
                        /* Logged-in & consented: explicit anti-defamation reminder */
                        <p className="text-xs text-slate-500 mt-3 leading-relaxed">
                            {lang === 'ar' ? (
                                <>بالإرسال، أقرّ بأن تقديري يعبّر عن تجربتي الشخصية بحسن نية ويخلو من التشهير أو القذف أو الادعاءات الكاذبة، وأتحمل وحدي كامل المسؤولية القانونية عنه وفقاً <Link href="/terms" target="_blank" className="text-emerald-700 underline hover:text-emerald-800">لشروط الاستخدام</Link>.</>
                            ) : (
                                <>By submitting, I warrant this Tagdeer reflects my genuine personal experience in good faith without defamation or false accusations, and accept sole legal liability per the <Link href="/terms" target="_blank" className="text-emerald-700 underline hover:text-emerald-800">Terms of Service</Link>.</>
                            )}
                        </p>
                    )}

                    <div className="flex gap-2 mt-3">
                        <button
                            type="button"
                            onClick={async () => {
                                setInlineSubmitting(true);
                                setVoteReason(inlineReason);
                                await submitVote(business.id, inlineVoteType, inlineReason, business.isClaimed, checkLevel === 2 ? inlineReceiptKey : null);
                                setInlineReason('');
                                setInlineReceiptKey(null);
                                setInlineConsent(false);
                                toggleInlineVote(business.id, inlineVoteType);
                                setInlineSubmitting(false);
                            }}
                            disabled={inlineSubmitting || missingReceipt || ((!user?.id || !user?.tos_accepted_at) && !inlineConsent)}
                            className={`flex-1 min-h-[44px] py-2.5 rounded-lg font-bold text-sm text-white transition-colors ${inlineVoteType === 'recommend' ? 'bg-green-600 hover:bg-green-700' : 'bg-red-600 hover:bg-red-700'
                                } ${(inlineSubmitting || missingReceipt || ((!user?.id || !user?.tos_accepted_at) && !inlineConsent)) ? 'opacity-50 cursor-not-allowed' : ''}`}
                        >
                            {inlineSubmitting
                                ? (lang === 'ar' ? 'جارٍ الإرسال...' : 'Submitting...')
                                : (lang === 'ar' ? 'إرسال' : 'Submit')}
                        </button>
                        <button
                            type="button"
                            onClick={() => { setInlineReason(''); setInlineConsent(false); setInlineReceiptKey(null); toggleInlineVote(business.id, inlineVoteType); }}
                            className="min-h-[44px] px-4 py-2.5 rounded-lg font-bold text-sm text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 transition-colors"
                        >
                            {lang === 'ar' ? 'إلغاء' : 'Cancel'}
                        </button>
                    </div>
                </div>
            )}

            {(business.logs?.length ?? 0) > 0 && (
            <div className="mt-auto border-t border-slate-100 pt-4">
                <button
                    type="button"
                    onClick={() => toggleLogs(business.id)}
                    aria-expanded={Boolean(expandedLogs[business.id])}
                    className="w-full min-h-[44px] flex justify-between items-center font-semibold text-slate-700 mb-3 hover:text-emerald-700"
                >
                    <div className="flex items-center gap-2">
                        <MessageSquare className="h-4 w-4" aria-hidden="true" />
                        {t('logs')}
                        <span className="bg-slate-100 text-slate-500 text-xs px-2 py-0.5 rounded-full">{business.logs.length}</span>
                    </div>
                    {expandedLogs[business.id] ? <ChevronUp className="h-5 w-5" aria-hidden="true" /> : <ChevronDown className="h-5 w-5" aria-hidden="true" />}
                </button>

                {expandedLogs[business.id] && (
                    <div className="space-y-3 max-h-60 overflow-y-auto pe-2">
                        {[...business.logs].sort((a, b) => {
                            const aScore = (a.helpful_votes || 0) - (a.unhelpful_votes || 0);
                            const bScore = (b.helpful_votes || 0) - (b.unhelpful_votes || 0);
                            return bScore - aScore;
                        }).map(log => (
                            <LogItem key={log.id} log={log} />
                        ))}
                    </div>
                )}
            </div>
            )}

            {/* Phase 5: The Veiled Gader FOMO Trigger. The real score is private (20261227000100), so no number here. */}
            {!business.isClaimed && totalVotes > 0 && Number(business.display_score) >= 70 && (
                <div className="mt-4 mt-auto p-4 bg-gradient-to-r from-slate-900 to-emerald-950 rounded-xl border border-emerald-900 shadow-inner relative overflow-hidden group">
                    <div className="relative z-10 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                        <div className="min-w-0">
                            <h4 className="font-bold text-white flex items-center gap-2 text-sm sm:text-base">
                                <Zap className="w-4 h-4 text-yellow-400 shrink-0" aria-hidden="true" />
                                {lang === 'ar' ? 'اكشف مؤشر القَدْر الحقيقي' : 'Unveil Your Gader'}
                            </h4>
                            <p className="text-xs text-emerald-200 mt-1">
                                {lang === 'ar' ? (
                                    <>قد يكون مؤشر هذا النشاط أعلى من 70%. وثّق نشاطك مجاناً لكشفه وإطلاق 25 كوبون ولاء.</>
                                ) : (
                                    <>This business may score higher than 70%. Claim this profile free to unlock it.</>
                                )}
                            </p>
                        </div>
                        <a href={claimHref(business)} rel="nofollow" className="w-full sm:w-auto text-center px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-lg whitespace-nowrap transition-colors">
                            {lang === 'ar' ? 'وثّق نشاطك الآن' : 'Claim Now'}
                        </a>
                    </div>
                </div>
            )}
        </div >
    );
}

export default memo(BusinessCard);
