'use client';

import React, { useState, useCallback, useEffect } from 'react';
import { useTagdeer } from '@/context/TagdeerContext';
import { Globe, Search, AlertTriangle, CheckCircle2, Loader2, Info, Store, ShieldAlert, MapPin } from 'lucide-react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { validateBusinessListingName } from '@/lib/businessValidation';

export default function AddBusinessRoute() {
    const {
        t, lang, supabase, businesses, setBusinesses,
        showToast, categories = [], regions = [], user, isRTL, setShowLoginModal
    } = useTagdeer();

    const isAr = lang === 'ar';
    const router = useRouter();

    const [newBizInput, setNewBizInput] = useState('');
    const [newBizRegion, setNewBizRegion] = useState('');
    const [newBizNeighborhood, setNewBizNeighborhood] = useState('');
    const [newBizCategory, setNewBizCategory] = useState('');
    const [agreedToTerms, setAgreedToTerms] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);

    // Duplicate check state
    const [duplicates, setDuplicates] = useState([]);
    const [isSearching, setIsSearching] = useState(false);
    const [hasCheckedDuplicates, setHasCheckedDuplicates] = useState(false);

    useEffect(() => {
        const regionNames = regions.map((r) => (typeof r === 'string' ? r : r.name));
        const categoryNames = categories.map((c) => (typeof c === 'string' ? c : c.name));

        if (regionNames.length > 0 && !newBizRegion) setNewBizRegion(regionNames[0]);
        if (categoryNames.length > 0 && !newBizCategory) setNewBizCategory(categoryNames[0]);
    }, [regions, categories, newBizRegion, newBizCategory]);

    // Debounced duplicate check (includes published storefront slug)
    const checkDuplicates = useCallback(async (query) => {
        if (!supabase || !query || query.length < 2) {
            setDuplicates([]);
            setHasCheckedDuplicates(false);
            return;
        }
        setIsSearching(true);
        try {
            const { data, error } = await supabase
                .from('businesses')
                .select('id, name, region, category, claimed_by, storefronts ( slug, status )')
                .ilike('name', `%${query}%`)
                .limit(5);

            if (!error && data) {
                setDuplicates(data);
            }
            setHasCheckedDuplicates(true);
        } catch (err) {
            console.error('Duplicate check error:', err);
        } finally {
            setIsSearching(false);
        }
    }, [supabase]);

    useEffect(() => {
        const timer = setTimeout(() => {
            checkDuplicates(newBizInput);
        }, 400);
        return () => clearTimeout(timer);
    }, [newBizInput, checkDuplicates]);

    const liveValidation = newBizInput.trim()
        ? validateBusinessListingName(newBizInput, isAr)
        : { valid: true, code: null, message: null };

    const handleSubmit = async () => {
        if (!user?.id) {
            showToast(
                isAr
                    ? 'يرجى تسجيل الدخول أولاً لإضافة نشاط تجاري إلى الدليل المجتمعي.'
                    : 'Please sign in first to add a business listing to the community directory.'
            );
            if (setShowLoginModal) setShowLoginModal(true);
            return;
        }
        const check = validateBusinessListingName(newBizInput, isAr);
        if (!check.valid) {
            return showToast(check.message);
        }
        if (!agreedToTerms) {
            return showToast(
                isAr
                    ? 'يرجى تأكيد أن النشاط تجاري (وليس شخصاً طبيعياً) والموافقة على شروط الاستخدام'
                    : 'Please confirm this is a business (not a real person) and agree to the Terms of Use'
            );
        }

        setIsSubmitting(true);
        try {
            if (supabase) {
                const insertData = {
                    name: newBizInput.trim(),
                    region: newBizRegion,
                    neighborhood: newBizNeighborhood.trim() || null,
                    category: newBizCategory,
                    source: 'Community Directory',
                    created_by: user?.id || null,
                };

                const { data, error } = await supabase
                    .from('businesses')
                    .insert([insertData])
                    .select();

                if (error) {
                    showToast(isAr ? 'فشل في إنشاء النشاط. حاول مرة أخرى.' : 'Failed to create business. Please try again.');
                    console.error('Business creation error:', error);
                    return;
                }

                if (data) {
                    setBusinesses([...businesses, { ...data[0], neighborhoodAr: data[0].neighborhood || null, recommends: 0, complains: 0, logs: [] }]);
                    showToast(isAr ? 'تم إضافة النشاط بنجاح! 🎉' : 'Business added successfully! 🎉');
                    router.push('/discover');
                }
            }
        } catch (err) {
            console.error(err);
            showToast(isAr ? 'حدث خطأ غير متوقع' : 'An unexpected error occurred');
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <main className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12" dir={isRTL ? 'rtl' : 'ltr'}>
            {/* Strict Businesses-Only Policy Banner (No Real Persons) */}
            <div className="bg-rose-50 border border-rose-200 rounded-2xl p-5 mb-4" role="alert">
                <div className="flex items-start gap-3">
                    <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                        <p className="font-extrabold text-rose-900 mb-1">
                            {isAr
                                ? 'للأنشطة التجارية فقط — يُمنع إدراج الأشخاص الطبيعيين'
                                : 'Businesses Only — No Real Persons Allowed'}
                        </p>
                        <p className="text-rose-800 text-sm leading-relaxed">
                            {isAr
                                ? 'منصة تقدير مخصّصة حصرياً لتقييم الأنشطة التجارية، الشركات، المصحات، والمؤسسات، وليست لتقييم الأفراد أو الأشخاص الطبيعيين. تحتفظ منصة تقدير بالحق الكامل في إزالة أي سجل يخص شخصاً طبيعياً فوراً عند الإبلاغ عنه أو مراجعته.'
                                : 'Tagdeer is strictly a platform to evaluate commercial businesses, companies, clinics, and institutions — never private individuals or real persons. Tagdeer reserves the full right to immediately remove any person-based record upon reporting or review.'}
                        </p>
                    </div>
                </div>
            </div>

            {/* Community Directory Disclaimer */}
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 mb-6">
                <div className="flex items-start gap-3">
                    <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                        <p className="font-bold text-amber-800 mb-1">
                            {isAr ? 'إشعار مهم — الدليل المجتمعي' : 'Important Notice — Community Directory'}
                        </p>
                        <p className="text-amber-700 text-sm leading-relaxed">
                            {isAr
                                ? 'أنت تضيف نشاطًا تجاريًا إلى دليل تقدير المجتمعي. هذا لا يمثل ملكية أو انتساب. يمكن لصاحب النشاط المطالبة بهذا الملف في أي وقت عبر بوابة التاجر.'
                                : 'You are adding a business to the Tagdeer community directory. This does NOT represent ownership or affiliation. The business owner may claim this listing at any time through the Merchant Portal.'}
                        </p>
                    </div>
                </div>
            </div>

            <div className="bg-white rounded-3xl p-8 border border-slate-200 shadow-sm">
                <div className="text-center mb-8">
                    <div className="w-16 h-16 bg-emerald-100 rounded-2xl flex items-center justify-center mx-auto mb-5">
                        <Globe className="h-8 w-8 text-emerald-700" aria-hidden="true" />
                    </div>
                    <h1 className="text-3xl font-bold text-emerald-900 mb-2">{t('add_page_title')}</h1>
                    <p className="text-slate-500 text-sm max-w-md mx-auto">
                        {isAr
                            ? 'أضف نشاطًا تجاريًا أو مؤسسة للدليل المجتمعي ليتمكن الآخرون من مشاركة تقديرهم'
                            : 'Add a commercial business or institution to the community directory so others can share their Tagdeer'}
                    </p>
                </div>

                <div className="space-y-5 max-w-lg mx-auto">
                    {/* Duplicate Check Reminder */}
                    <div className="bg-emerald-50 border border-emerald-100 rounded-xl p-3 flex items-start gap-2.5">
                        <Search className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
                        <p className="text-xs text-emerald-700 leading-relaxed">
                            {isAr
                                ? 'يرجى التأكد من عدم وجود النشاط مسبقًا قبل الإضافة (بالعربية أو الإنجليزية). اكتب الاسم أدناه وسنبحث لك تلقائيًا.'
                                : "Please check if the business already exists before adding it (in Arabic or English). Type the name below and we'll search automatically."}
                        </p>
                    </div>

                    {/* Business Name */}
                    <div className="space-y-2">
                        <label htmlFor="business-name-input" className="text-sm font-semibold text-slate-700 block">
                            {isAr ? 'اسم النشاط التجاري أو المؤسسة' : 'Business or Institution Name'}
                        </label>
                        <div className="relative">
                            <Store className={`absolute top-4 ${isRTL ? 'right-4' : 'left-4'} w-5 h-5 text-slate-400`} aria-hidden="true" />
                            <input
                                id="business-name-input"
                                type="text"
                                value={newBizInput}
                                onChange={(e) => setNewBizInput(e.target.value)}
                                placeholder={isAr ? 'مثال: مصحة المسرة، مطعم السراج، شركة الشحن...' : 'e.g., Al-Masarra Clinic, Al-Siraj Restaurant'}
                                className={`w-full px-12 py-4 rounded-xl border outline-none bg-slate-50 focus:ring-2 transition-all text-base ${
                                    !liveValidation.valid
                                        ? 'border-rose-400 focus:ring-rose-400 focus:border-rose-500'
                                        : 'border-slate-300 focus:ring-emerald-500 focus:border-emerald-500'
                                }`}
                            />
                            {isSearching && (
                                <Loader2 className={`absolute top-4 ${isRTL ? 'left-4' : 'right-4'} w-5 h-5 text-emerald-600 animate-spin`} aria-hidden="true" />
                            )}
                        </div>
                        {!liveValidation.valid ? (
                            <p className="text-xs font-semibold text-rose-600 flex items-start gap-1.5" role="alert">
                                <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                                <span>{liveValidation.message}</span>
                            </p>
                        ) : (
                            <p className="text-xs text-slate-500">
                                {isAr
                                    ? 'أدخل الاسم التجاري للنشاط فقط بدون اسم المدينة أو الشارع — اختر المدينة والحي أدناه. يُمنع إدراج أسماء أشخاص طبيعيين أو روابط.'
                                    : 'Enter the pure business name only without city or street suffixes — select the city and area below. Private individuals and URLs are prohibited.'}
                            </p>
                        )}
                    </div>

                    {/* Duplicate Results */}
                    {hasCheckedDuplicates && newBizInput.length >= 2 && (
                        <div className={`rounded-xl border ${duplicates.length > 0 ? 'border-amber-200 bg-amber-50' : 'border-emerald-200 bg-emerald-50'} p-4`}>
                            {duplicates.length > 0 ? (
                                <div>
                                    <p className="text-sm font-bold text-amber-800 mb-2 flex items-center gap-2">
                                        <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                                        {isAr ? `وجدنا ${duplicates.length} نتيجة مشابهة — هل تقصد واحداً من هؤلاء؟` : `Found ${duplicates.length} similar listing(s) — did you mean one of these?`}
                                    </p>
                                    <div className="space-y-2">
                                        {duplicates.map((d) => {
                                            const sf = Array.isArray(d.storefronts) ? d.storefronts[0] : d.storefronts;
                                            const targetHref = sf?.slug && sf?.status === 'published'
                                                ? `/b/${sf.slug}`
                                                : `/discover?q=${encodeURIComponent(d.name)}`;
                                            return (
                                                <div key={d.id} className="flex items-center justify-between bg-white rounded-lg p-3 border border-amber-100">
                                                    <div>
                                                        <span className="font-semibold text-sm text-slate-800">{d.name}</span>
                                                        <span className="text-xs text-slate-500 mx-2">•</span>
                                                        <span className="text-xs text-slate-500">{t(d.region) || d.region}</span>
                                                    </div>
                                                    <Link
                                                        href={targetHref}
                                                        className="text-xs text-emerald-700 hover:underline font-semibold px-3 py-1.5 bg-emerald-50 rounded-lg hover:bg-emerald-100 transition-colors"
                                                    >
                                                        {isAr ? 'عرض' : 'View'}
                                                    </Link>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            ) : (
                                <p className="text-sm text-emerald-700 flex items-center gap-2">
                                    <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                                    {isAr ? 'لا توجد أنشطة مشابهة — يمكنك الإضافة' : 'No similar listings found — you can add it'}
                                </p>
                            )}
                        </div>
                    )}

                    {/* Region & Category */}
                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <label htmlFor="business-region-select" className="text-sm font-semibold text-slate-700 block">
                                {isAr ? 'المنطقة' : 'Region'}
                            </label>
                            <select
                                id="business-region-select"
                                value={newBizRegion}
                                onChange={(e) => setNewBizRegion(e.target.value)}
                                className="w-full px-4 py-4 rounded-xl border border-slate-300 bg-white appearance-none focus:ring-2 focus:ring-emerald-500 outline-none text-sm"
                            >
                                {regions.map((r) => {
                                    const val = typeof r === 'string' ? r : r.name;
                                    return <option key={val} value={val}>{t(val)}</option>;
                                })}
                            </select>
                        </div>
                        <div className="space-y-2">
                            <label htmlFor="business-category-select" className="text-sm font-semibold text-slate-700 block">
                                {isAr ? 'التصنيف' : 'Category'}
                            </label>
                            <select
                                id="business-category-select"
                                value={newBizCategory}
                                onChange={(e) => setNewBizCategory(e.target.value)}
                                className="w-full px-4 py-4 rounded-xl border border-slate-300 bg-white appearance-none focus:ring-2 focus:ring-emerald-500 outline-none text-sm"
                            >
                                {categories.map((c) => {
                                    const val = typeof c === 'string' ? c : c.name;
                                    return <option key={val} value={val}>{t(val)}</option>;
                                })}
                            </select>
                        </div>
                    </div>

                    {/* Optional Neighborhood / Street */}
                    <div className="space-y-2">
                        <label htmlFor="business-neighborhood-input" className="text-sm font-semibold text-slate-700 flex items-center gap-1.5">
                            <MapPin className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                            <span>{isAr ? 'الحي أو الشارع (اختياري)' : 'Neighborhood or Street (optional)'}</span>
                        </label>
                        <input
                            id="business-neighborhood-input"
                            type="text"
                            maxLength={60}
                            value={newBizNeighborhood}
                            onChange={(e) => setNewBizNeighborhood(e.target.value)}
                            placeholder={isAr ? 'مثال: حي الأندلس، بن عاشور، شارع الزاوية، فينيسيا...' : 'e.g., Hay Al-Andalus, Ben Ashour, Venezia Street...'}
                            className="w-full px-4 py-3.5 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:ring-2 focus:ring-emerald-500 outline-none text-sm transition-colors"
                        />
                    </div>

                    {/* Mandatory Businesses-Only + Community Attestation Checkbox */}
                    <label className="flex items-start gap-2.5 text-xs text-slate-600 cursor-pointer select-none bg-slate-50 border border-slate-200 rounded-xl p-3.5 hover:bg-slate-100 transition-colors">
                        <input
                            type="checkbox"
                            checked={agreedToTerms}
                            onChange={(e) => setAgreedToTerms(e.target.checked)}
                            className="mt-0.5 rounded border-slate-300 text-emerald-700 focus:ring-emerald-500 shrink-0"
                        />
                        <span className="leading-relaxed">
                            {isAr ? (
                                <>
                                    أقرّ بأنني أضيف <strong className="text-slate-800">نشاطاً تجارياً أو مؤسسة (وليس شخصاً طبيعياً)</strong>، وأتفهم أنني أنشئ قائمة مجتمعية لا تمنحني ملكية، وأن <strong className="text-rose-700">لمنصة تقدير الحق الكامل في إزالة أي سجل يخص أشخاصاً طبيعيين فور الإبلاغ عنه</strong>. أوافق على{' '}
                                    <Link href="/terms" className="text-emerald-700 hover:underline font-semibold" target="_blank">شروط الاستخدام</Link>.
                                </>
                            ) : (
                                <>
                                    I confirm that I am listing a <strong className="text-slate-800">commercial business or institution (not a real person)</strong>, understand this is a community listing without ownership rights, and acknowledge that <strong className="text-rose-700">Tagdeer reserves the full right to remove any person-based record upon reporting</strong>. I agree to the{' '}
                                    <Link href="/terms" className="text-emerald-700 hover:underline font-semibold" target="_blank">Terms of Use</Link>.
                                </>
                            )}
                        </span>
                    </label>

                    {/* Reward hint for verified users */}
                    {user?.phone_verified && (
                        <div className="bg-emerald-50 border border-emerald-100 rounded-xl p-3 flex items-center gap-2.5">
                            <Info className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                            <span className="text-xs text-emerald-700 font-medium">
                                {isAr ? 'بصفتك مستخدمًا موثقًا، ستحصل على +5 قَدْر كمكافأة لإضافة هذا النشاط!' : "As a verified user, you'll earn +5 Gader for adding this business!"}
                            </span>
                        </div>
                    )}

                    {/* Submit */}
                    <button
                        type="button"
                        onClick={handleSubmit}
                        disabled={isSubmitting || !agreedToTerms || !newBizInput.trim() || !liveValidation.valid}
                        className={`w-full py-4 rounded-xl font-bold text-base transition-all flex items-center justify-center gap-2 ${
                            agreedToTerms && newBizInput.trim() && liveValidation.valid
                                ? 'bg-emerald-700 hover:bg-emerald-800 text-white shadow-lg shadow-emerald-500/20 active:scale-[0.98]'
                                : 'bg-slate-300 text-slate-500 cursor-not-allowed'
                        }`}
                    >
                        {isSubmitting ? (
                            <><Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" /> {isAr ? 'جاري الإضافة...' : 'Adding...'}</>
                        ) : (
                            <>{t('generate_profile')}</>
                        )}
                    </button>
                </div>
            </div>
        </main>
    );
}
