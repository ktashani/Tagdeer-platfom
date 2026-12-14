'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useTagdeer } from '@/context/TagdeerContext';
import { usePlatformConfig } from '@/hooks/usePlatformConfig';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Mail, User, ShieldCheck, Phone, AlertTriangle, Target, Lock, Bell } from 'lucide-react';
import PushToggle from '@/components/pwa/PushToggle';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Toast } from '@/components/Toast';
import { AccountStatusBanner } from '@/components/profile/AccountStatusBanner';
import { getBarrierProgress } from '@/lib/couponEngine';

// Extracted components
import { ProfileHeader } from '@/components/profile/ProfileHeader';
import { LogHistory } from '@/components/profile/LogHistory';
import { GaderPassModal } from '@/components/profile/GaderPassModal';
import { MilestoneChecklist } from '@/components/profile/MilestoneChecklist';

export default function ProfilePage() {
    const { user, setUser, logout, t, isRTL, setShowLoginModal, lang, supabase } = useTagdeer();
    const platformConfig = usePlatformConfig();

    // Check if we are in a dev/localhost environment for safe bypasses
    const isDevEnv = process.env.NODE_ENV === 'development' ||
        (typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'));
    const router = useRouter();
    const [activeTab, setActiveTab] = useState('history');
    const [toastMessage, setToastMessage] = useState('');
    const [isQrModalOpen, setIsQrModalOpen] = useState(false);

    // Personal Details State
    const [name, setName] = useState(user?.full_name || '');
    const [dob, setDob] = useState(user?.birth_date || '');
    const [city, setCity] = useState(user?.city || '');
    const [gender, setGender] = useState(user?.gender || '');
    const [isSaving, setIsSaving] = useState(false);

    // Email state — read from DB profile_email first, then auth session fallback
    const savedEmail = user?.profile_email || null;
    const [email, setEmail] = useState(savedEmail || user?.email || '');
    const [emailStep, setEmailStep] = useState(savedEmail ? 'verified' : 'idle'); // idle, otp, saving, verified
    const [emailOtp, setEmailOtp] = useState('');
    const [emailError, setEmailError] = useState('');
    const [isSendingEmailOtp, setIsSendingEmailOtp] = useState(false);

    // Real Log History State
    const [historyLogs, setHistoryLogs] = useState([]);
    const [isLoadingLogs, setIsLoadingLogs] = useState(true);
    const [currentPage, setCurrentPage] = useState(1);
    const [totalLogsCount, setTotalLogsCount] = useState(0);
    const PAGE_SIZE = 5;
    const [searchQuery, setSearchQuery] = useState('');
    const [debouncedSearchQuery, setDebouncedSearchQuery] = useState('');
    const [filterType, setFilterType] = useState('all'); // 'all', 'recommend', 'complain'

    // Reset page when filterType changes
    useEffect(() => {
        setCurrentPage(1);
    }, [filterType]);

    // Debounce search query
    useEffect(() => {
        const handler = setTimeout(() => {
            setDebouncedSearchQuery(searchQuery);
            setCurrentPage(1);
        }, 250);
        return () => clearTimeout(handler);
    }, [searchQuery]);

    // Sync state if user loads later
    useEffect(() => {
        if (user) {
            if (user.full_name) setName(user.full_name);
            if (user.birth_date) setDob(user.birth_date);
            if (user.city) setCity(user.city);
            if (user.gender) setGender(user.gender);
            if (user.profile_email) {
                setEmail(user.profile_email);
                setEmailStep('verified');
            }
        }
    }, [user]);

    // Fetch real log history from Supabase
    useEffect(() => {
        const fetchLogs = async () => {
            if (!supabase || !user?.id) {
                setIsLoadingLogs(false);
                return;
            }

            // Skip Supabase queries for dev bypass users (no native auth session)
            if (isDevEnv && (user.id === 'mock-uuid' || user.isDevBypass)) {
                setIsLoadingLogs(false);
                return;
            }
            try {
                let query;
                if (debouncedSearchQuery) {
                    query = supabase
                        .from('logs')
                        .select('*, businesses!inner(name)', { count: 'exact' });
                } else {
                    query = supabase
                        .from('logs')
                        .select('*, businesses(name)', { count: 'exact' });
                }

                query = query.eq('profile_id', user.id);

                if (filterType !== 'all') {
                    query = query.eq('interaction_type', filterType);
                }

                if (debouncedSearchQuery) {
                    const term = `%${debouncedSearchQuery}%`;
                    query = query.ilike('businesses.name', term);
                }

                const from = (currentPage - 1) * PAGE_SIZE;
                const to = from + PAGE_SIZE - 1;

                const { data, count, error } = await query
                    .order('created_at', { ascending: false })
                    .range(from, to);

                if (!error && data) {
                    setHistoryLogs(data.map(log => ({
                        id: log.id,
                        business: log.businesses?.name || 'Unknown Business',
                        date: log.created_at,
                        type: log.interaction_type,
                        text: log.reason_text || (log.interaction_type === 'recommend' ? 'Recommended' : 'Complained'),
                        weight: log.weight || 1.0,
                    })));
                    setTotalLogsCount(count || 0);
                } else if (error) {
                    throw error;
                }
            } catch (err) {
                console.error('Error fetching log history:', err);
            } finally {
                setIsLoadingLogs(false);
            }
        };
        fetchLogs();
    }, [user, currentPage, debouncedSearchQuery, filterType, supabase]);

    const handleSaveProfile = async () => {
        if (!user || !user.id || (isDevEnv && (user.id === 'mock-uuid' || user.isDevBypass))) return;

        setIsSaving(true);
        try {
            const { error } = await supabase
                .from('profiles')
                .update({
                    full_name: name || null,
                    birth_date: dob ? dob : null,
                    city: city || null,
                    gender: gender || null,
                    email: email || null
                })
                .eq('id', user.id);

            if (error) {
                console.error("Error updating profile:");
                console.error("Message:", error.message);
                console.error("Details:", error.details);
                console.error("Hint:", error.hint);
                setToastMessage(t('prereg_error') || 'Failed to save profile. Please try again.');
            } else {
                setToastMessage(lang === 'ar' ? 'تم حفظ التغييرات' : 'Profile Updated');
            }
        } catch (err) {
            console.error("Exception saving profile:", err);
            setToastMessage('Connection Error.');
        } finally {
            setIsSaving(false);
            setTimeout(() => setToastMessage(''), 3000);
        }
    };

    // Derive a clean phone number (exclude emails, string "NULL", and too-short values)
    const safePhone = (() => {
        const p = user?.phone;
        if (!p || p === 'NULL' || p === 'null' || p === 'undefined' || p.trim() === '' || p.includes('@') || p.trim().length < 8) return null;
        return p;
    })();

    // Protect route
    useEffect(() => {
        if (user === undefined) return; // Still loading context
        if (user === null) {
            router.push('/');
            setTimeout(() => setShowLoginModal(true), 500); // Prompt them to login
        }
    }, [user, router, setShowLoginModal]);

    if (!user) {
        return (
            <div className="flex justify-center items-center h-[70vh]">
                <div className="animate-pulse flex flex-col items-center">
                    <div className="h-12 w-12 bg-slate-200 rounded-full mb-4"></div>
                    <div className="h-4 w-32 bg-slate-200 rounded"></div>
                </div>
            </div>
        );
    }

    // Use real logs, or an empty array to trigger the ghosted UI state
    const displayLogs = historyLogs || [];

    // Helper: Calculate Age from DOB
    const calculateAge = (dobString) => {
        if (!dobString) return '-';
        const birthday = new Date(dobString);
        const ageDifMs = Date.now() - birthday.getTime();
        const ageDate = new Date(ageDifMs);
        return Math.abs(ageDate.getUTCFullYear() - 1970);
    };

    // Helper: Gamification Progress matching dynamic thresholds
    const getProgressInfo = (points) => {
        const th = platformConfig?.vipThresholds || { guest: 0, bronze: 20, silver: 1000, gold: 5000, vip: 20000 };
        let currentTier = "Guest";
        let nextTier = "Bronze";
        let maxPoints = th.bronze;
        let p = points || 0;

        if (p < th.bronze) {
            currentTier = "Guest";
            nextTier = "Bronze";
            maxPoints = th.bronze;
        } else if (p >= th.bronze && p < th.silver) {
            currentTier = "Bronze";
            nextTier = "Silver";
            maxPoints = th.silver;
        } else if (p >= th.silver && p < th.gold) {
            currentTier = "Silver";
            nextTier = "Gold";
            maxPoints = th.gold;
        } else if (p >= th.gold && p < th.vip) {
            currentTier = "Gold";
            nextTier = "VIP";
            maxPoints = th.vip;
        } else if (p >= th.vip) {
            currentTier = "VIP";
            nextTier = "Max";
            maxPoints = p; // already at max
        }

        const percentage = currentTier === "VIP" ? 100 : Math.min(((p) / maxPoints) * 100, 100);
        const pointsNeeded = maxPoints - p;

        return { percentage, pointsNeeded: pointsNeeded > 0 ? pointsNeeded : 0, nextTier, thresholds: th };
    };

    const progressInfo = getProgressInfo(user.gader);

    // Barrier progress for reward eligibility
    const minGaderForRewards = platformConfig?.minGaderForRewards || 200;
    const barrierProgress = getBarrierProgress(user, minGaderForRewards);

    // Step 1: Send verification OTP to new email via Supabase Auth
    const handleConfirmEmail = async () => {
        const cleanEmail = email.trim().toLowerCase();
        if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
            setEmailError(lang === 'ar' ? 'يرجى إدخال بريد إلكتروني صحيح' : 'Invalid email format');
            return;
        }
        if (!user || !user.id) return;

        setEmailError('');
        setIsSendingEmailOtp(true);

        const skipAuthVault = isDevEnv && user.isDevBypass;
        try {
            if (!skipAuthVault && supabase) {
                const origin = typeof window !== 'undefined' ? window.location.origin : 'https://tagdeer.app';
                const { error: authError } = await supabase.auth.updateUser(
                    { email: cleanEmail },
                    { emailRedirectTo: `${origin}/auth/callback` }
                );

                if (authError) {
                    console.error('Auth Email Send Error:', authError);
                    const msg = String(authError.message || '').toLowerCase();
                    const isUnique = msg.includes('already') || msg.includes('unique') || msg.includes('duplicate') || msg.includes('registered');
                    const isRateLimit = msg.includes('rate') || msg.includes('seconds') || authError.status === 429;
                    setEmailError(
                        isUnique
                            ? (lang === 'ar' ? 'هذا البريد الإلكتروني مستخدم بالفعل' : 'This email is already in use')
                            : isRateLimit
                                ? (lang === 'ar' ? 'تم إرسال عدة طلبات مؤخراً. يرجى الانتظار دقيقة ثم المحاولة.' : 'Please wait a minute before requesting another code.')
                                : (lang === 'ar' ? 'تعذر إرسال رمز التحقق حالياً. يرجى المحاولة لاحقاً.' : 'Failed to send verification code. Please try again.')
                    );
                    return;
                }
            }

            setEmail(cleanEmail);
            setEmailOtp('');
            setEmailStep('otp');
            setToastMessage(lang === 'ar' ? 'تم إرسال رمز التحقق إلى بريدك الإلكتروني' : 'Verification code sent to your email');
            setTimeout(() => setToastMessage(''), 3000);
        } catch (err) {
            console.error('Exception sending email verification OTP:', err);
            setEmailError(lang === 'ar' ? 'حدث خطأ أثناء إرسال الرمز' : 'Connection error while sending code');
        } finally {
            setIsSendingEmailOtp(false);
        }
    };

    // Step 2: Verify 6-digit email_change OTP → then save to profiles DB
    const handleVerifyEmailOtp = async () => {
        const cleanEmail = email.trim().toLowerCase();
        if (emailOtp.length < 6) {
            setEmailError(lang === 'ar' ? 'يرجى إدخال الرمز المكون من 6 أرقام' : 'Please enter the full 6-digit code');
            return;
        }
        if (!user || !user.id || (isDevEnv && user.id === 'mock-uuid')) return;

        // Dev bypass: skip supabase.auth.verifyOtp (no native session)
        const skipAuthVault = isDevEnv && user.isDevBypass;

        setEmailError('');
        setEmailStep('saving');
        try {
            if (!skipAuthVault) {
                const { error: verifyError } = await supabase.auth.verifyOtp({
                    email: cleanEmail,
                    token: emailOtp,
                    type: 'email_change',
                });

                if (verifyError) {
                    console.error('Email OTP Verify Error:', verifyError);
                    setEmailError(lang === 'ar' ? 'الرمز غير صحيح أو منتهي الصلاحية' : 'Invalid or expired verification code');
                    setEmailStep('otp');
                    return;
                }
            }

            // ── Update profiles table after OTP verified ──
            const { error: profileError } = await supabase
                .from('profiles')
                .update({ email: cleanEmail })
                .eq('id', user.id);

            if (profileError) {
                console.error('DB Update Error:', profileError);
                setEmailError(lang === 'ar' ? 'فشل حفظ البريد الإلكتروني' : 'Failed to save email');
                setEmailStep('otp');
                return;
            }

            if (setUser) {
                setUser(prev => prev ? { ...prev, email: cleanEmail, profile_email: cleanEmail } : prev);
            }

            // ── Both succeeded → show verified state ──
            setEmailStep('verified');
            setToastMessage(lang === 'ar' ? 'تم توثيق البريد الإلكتروني بنجاح' : 'Email verified successfully');
            setTimeout(() => setToastMessage(''), 3000);

        } catch (err) {
            console.error('Exception during email verification:', err);
            setEmailError(lang === 'ar' ? 'خطأ في الاتصال' : 'Connection error');
            setEmailStep('otp');
        }
    };

    return (
        <div className="max-w-4xl mx-auto px-4 py-10" dir={isRTL ? 'rtl' : 'ltr'}>

            {/* Account Status Banner (Banned/Restricted) */}
            <AccountStatusBanner status={user?.status} lang={lang} />

            {/* Account Status Banner (if phone is missing) */}
            {!safePhone && (
                <div className="bg-amber-50 border border-amber-200 text-amber-800 p-4 rounded-xl mb-4 flex justify-between items-center">
                    <div className="flex items-center gap-3">
                        <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0" />
                        <p className="text-sm font-medium leading-relaxed">
                            {lang === 'ar'
                                ? '⚠️ حسابك غير مكتمل. للحصول على الصلاحيات الكاملة وكسب قَدْرك، يرجى ربط وتوثيق رقم هاتفك.'
                                : '⚠️ Your account is incomplete. To get full access and earn Gader, please link and verify your phone number.'}
                        </p>
                    </div>
                </div>
            )}

            {/* ═══ Profile Header Card ═══ */}
            <ProfileHeader
                user={user}
                displayLogs={displayLogs}
                progressInfo={progressInfo}
                isRTL={isRTL}
                t={t}
                lang={lang}
                logout={logout}
                router={router}
            />

            {/* 🛡️ Action Buttons (Gader Pass & Wallet) */}
            <div className="flex justify-center gap-4 mt-4 mb-8">
                {safePhone ? (
                    <button
                        onClick={() => setIsQrModalOpen(true)}
                        className="w-full max-w-xs py-3 bg-gradient-to-r from-blue-600 to-blue-700 text-white rounded-xl font-bold shadow-md hover:shadow-lg hover:from-blue-700 hover:to-blue-800 transition-all flex justify-center items-center gap-2"
                    >
                        🛡️ {lang === 'ar' ? 'عرض بطاقة قَدِّر' : 'Show Gader Pass'}
                    </button>
                ) : (
                    <button
                        disabled
                        className="w-full max-w-xs py-3 bg-gray-300 text-gray-500 rounded-xl font-bold shadow-sm flex justify-center items-center gap-2 cursor-not-allowed"
                    >
                        🔒 {lang === 'ar' ? 'بطاقة قَدِّر مقفلة' : 'Pass Locked'}
                    </button>
                )}

                {barrierProgress.isFullyEligible ? (
                    <button
                        onClick={() => {
                            setActiveTab('coupons');
                            window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
                        }}
                        className="w-full max-w-xs py-3 bg-gradient-to-r from-amber-400 to-orange-500 text-white rounded-xl font-bold shadow-md hover:shadow-lg hover:from-amber-500 hover:to-orange-600 transition-all flex justify-center items-center gap-2"
                    >
                        🎟️ {lang === 'ar' ? 'كوبوناتي' : 'My coupons'}
                    </button>
                ) : (
                    <button
                        disabled
                        className="w-full max-w-xs py-3 bg-gray-200 text-gray-400 rounded-xl font-bold shadow-sm flex justify-center items-center gap-2 cursor-not-allowed relative"
                    >
                        <Lock className="w-4 h-4" />
                        {lang === 'ar'
                            ? `الكوبونات مقفلة (${barrierProgress.remaining} قَدْر متبقٍ)`
                            : `Coupons locked (${barrierProgress.remaining} Gader left)`}
                    </button>
                )}
            </div>

            {/* 📱 Onboarding Guidance — shown when user hasn't verified phone */}
            {!user?.phone_verified && (
                <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 rounded-2xl p-6 mb-8">
                    <div className="flex items-start gap-3">
                        <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center shrink-0">
                            <Phone className="w-5 h-5 text-blue-600" />
                        </div>
                        <div className="flex-grow">
                            <h3 className="font-bold text-blue-900 text-lg mb-2">
                                {lang === 'ar' ? 'وثّق حسابك واكسب أكثر!' : 'Verify Your Account to Earn More!'}
                            </h3>
                            <p className="text-blue-700 text-sm mb-3">
                                {lang === 'ar'
                                    ? 'حسابك غير موثق. المستخدمون الموثقون يكسبون 4 أضعاف القَدْر ويفتحون المكافآت والكوبونات.'
                                    : 'Your account is unverified. Verified users earn 4× more Gader and unlock rewards & coupons.'}
                            </p>
                            <div className="space-y-2 mb-4">
                                <div className="flex items-center gap-2 text-sm text-blue-800">
                                    <span className="w-5 h-5 rounded-full bg-blue-200 flex items-center justify-center text-xs font-bold">1</span>
                                    {lang === 'ar' ? 'وثّق رقم هاتفك عبر واتساب' : 'Verify your phone via WhatsApp'}
                                </div>
                                <div className="flex items-center gap-2 text-sm text-blue-800">
                                    <span className="w-5 h-5 rounded-full bg-blue-200 flex items-center justify-center text-xs font-bold">2</span>
                                    {lang === 'ar' ? 'اجمع 200 قدر من خلال التقييمات' : 'Collect 200 Gader by giving evaluations'}
                                </div>
                                <div className="flex items-center gap-2 text-sm text-blue-800">
                                    <span className="w-5 h-5 rounded-full bg-blue-200 flex items-center justify-center text-xs font-bold">3</span>
                                    {lang === 'ar' ? 'افتح كوبوناتك واحصل على كوبونات مجانية!' : 'Unlock your coupons and get free coupons!'}
                                </div>
                            </div>
                            <div className="flex items-center gap-2 text-xs text-blue-600 bg-blue-100 rounded-lg px-3 py-2">
                                <AlertTriangle className="w-3.5 h-3.5" />
                                {lang === 'ar'
                                    ? `أنت تكسب حالياً 0.25× فقط من القَدْر. وثّق لتحصل على 1× (كامل).`
                                    : `You're currently earning only 0.25× Gader. Verify to earn the full 1× rate.`}
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* 🎯 Weekly Log Meter — Only visible when user is fully eligible for rewards */}
            {barrierProgress.isFullyEligible ? (() => {
                const threshold = 3 + (user?.coupon_difficulty_level || 1);
                const weeklyLogs = user?.weekly_log_count || 0;
                const remaining = Math.max(0, threshold - weeklyLogs);
                const pct = Math.min(100, (weeklyLogs / threshold) * 100);

                return (
                    <div className="bg-white rounded-2xl shadow-sm border border-indigo-100 overflow-hidden mb-8 p-6 sm:p-8">
                        <div className="flex justify-between items-end mb-3">
                            <div className="flex items-center gap-2">
                                <div className="w-10 h-10 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-600">
                                    <Target className="w-6 h-6" />
                                </div>
                                <div className="flex flex-col">
                                    <h3 className="text-lg font-bold text-slate-800">
                                        {lang === 'ar' ? 'مؤشر المكافآت الأسبوعي' : 'Weekly Rewards Meter'}
                                    </h3>
                                    <p className="text-sm text-slate-500 font-medium">
                                        {lang === 'ar'
                                            ? 'سجل تجاربك لتفتح تصاريح الخصم الحصرية.'
                                            : 'Log experiences to unlock exclusive discount coupons.'}
                                    </p>
                                </div>
                            </div>
                            <div className="text-right">
                                <span className="text-2xl font-black text-indigo-600">{weeklyLogs}</span>
                                <span className="text-slate-400 font-medium"> / {threshold}</span>
                            </div>
                        </div>

                        <div className="relative h-4 bg-slate-100 rounded-full overflow-hidden mb-3">
                            <div
                                className="absolute top-0 left-0 h-full bg-gradient-to-r from-indigo-500 to-blue-500 transition-all duration-500 rounded-full"
                                style={{ width: `${pct}%` }}
                            ></div>
                        </div>

                        <div className="flex justify-between items-center">
                            <p className="text-xs text-slate-500 font-medium">
                                {remaining > 0
                                    ? (lang === 'ar'
                                        ? `تحتاج ${remaining} تقييم إضافي للكوبون التالي`
                                        : `${remaining} more logs for next coupon`)
                                    : (lang === 'ar'
                                        ? '🎉 كوبون جاهز للتسليم!'
                                        : '🎉 Coupon ready to award!')}
                            </p>
                            <span className="text-xs font-semibold bg-indigo-50 text-indigo-600 px-2 py-1 rounded-full">
                                {lang === 'ar' ? `المستوى ${user?.coupon_difficulty_level || 1}` : `Level ${user?.coupon_difficulty_level || 1}`}
                            </span>
                        </div>
                    </div>
                );
            })() : null}

            {/* 🏆 Milestone Checklist + Barrier Progress */}
            <MilestoneChecklist
                user={user}
                lang={lang}
                barrierProgress={barrierProgress}
            />

            {/* ═══ Personal Details & Email Section ═══ */}
            <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden mb-8 p-6 sm:p-10">
                <div className="flex items-center gap-2 mb-6 border-b border-slate-100 pb-4">
                    <User className="w-6 h-6 text-blue-800" />
                    <h2 className="text-2xl font-bold text-slate-800">{t('personal_details') || 'Personal Details'}</h2>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
                    <div className="space-y-2">
                        <Label htmlFor="name">{t('full_name') || 'Full Name'}</Label>
                        <Input id="name" value={name} onChange={e => setName(e.target.value)} onBlur={handleSaveProfile} placeholder="Omar Mukhtar" />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="city">{t('city') || 'City'}</Label>
                        <select
                            id="city"
                            value={city}
                            onChange={e => setCity(e.target.value)}
                            onBlur={handleSaveProfile}
                            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            <option value="">{t('select_city') || 'Select City'}</option>
                            <option value="Tripoli">{t('Tripoli') || 'Tripoli'}</option>
                            <option value="Benghazi">{t('Benghazi') || 'Benghazi'}</option>
                        </select>
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="dob">{t('date_of_birth') || 'Date of Birth'}</Label>
                        <div className="flex gap-4">
                            <Input id="dob" type="date" value={dob} onChange={e => setDob(e.target.value)} onBlur={handleSaveProfile} className="flex-grow" />
                            <div className="bg-slate-50 border border-slate-200 rounded-md px-4 flex items-center justify-center shrink-0 w-24">
                                <span className="font-semibold text-slate-600">{calculateAge(dob)} {t('age') || 'Age'}</span>
                            </div>
                        </div>
                    </div>

                    <div className="space-y-2">
                        <Label>{t('gender') || 'Gender'}</Label>
                        <div className="flex gap-4 h-10 items-center">
                            <label className="flex items-center gap-2">
                                <input type="radio" name="gender" value="male" checked={gender === 'male'} onChange={() => setGender('male')} onBlur={handleSaveProfile} className="w-4 h-4 text-blue-600" />
                                <span>{t('male') || 'Male'}</span>
                            </label>
                            <label className="flex items-center gap-2">
                                <input type="radio" name="gender" value="female" checked={gender === 'female'} onChange={() => setGender('female')} onBlur={handleSaveProfile} className="w-4 h-4 text-blue-600" />
                                <span>{t('female') || 'Female'}</span>
                            </label>
                        </div>
                    </div>
                </div>

                {/* Phone Verification Row */}
                <div className="bg-slate-50 rounded-xl p-6 border border-slate-100 mb-6">
                    <div className="flex items-center gap-2 mb-4">
                        <Phone className="w-5 h-5 text-slate-600" />
                        <h3 className="font-bold text-slate-800">{lang === 'ar' ? 'رقم الهاتف' : 'Phone Number'}</h3>
                        {safePhone && <ShieldCheck className="w-5 h-5 text-emerald-500 ml-auto" />}
                    </div>
                    <div className="flex flex-col sm:flex-row gap-4">
                        <div className="flex-grow space-y-2">
                            <Input
                                type="tel"
                                placeholder="+218..."
                                value={safePhone || ''}
                                readOnly={true}
                                disabled={!!safePhone}
                                className={safePhone ? 'border-emerald-200 bg-emerald-50' : ''}
                            />
                        </div>
                        {safePhone ? (
                            <span className="inline-flex items-center gap-1.5 text-emerald-600 font-semibold text-sm shrink-0 self-center">
                                <ShieldCheck className="w-4 h-4" /> {lang === 'ar' ? '✅ موثق' : '✅ Verified'}
                            </span>
                        ) : (
                            <button
                                onClick={() => setShowLoginModal(true)}
                                className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm hover:bg-blue-700 shrink-0 font-medium"
                            >
                                {lang === 'ar' ? 'توثيق الرقم' : 'Verify Number'}
                            </button>
                        )}
                    </div>
                </div>

                {/* Email Verification Flow */}
                <div className="bg-slate-50 rounded-xl p-6 border border-slate-100">
                    <div className="flex items-center gap-2 mb-4">
                        <Mail className="w-5 h-5 text-slate-600" />
                        <h3 className="font-bold text-slate-800">{t('email_address') || 'Email Address'}</h3>
                        {(emailStep === 'verified' || savedEmail) && <ShieldCheck className="w-5 h-5 text-emerald-500 ml-auto" />}
                    </div>

                    <div className="flex flex-col sm:flex-row gap-4">
                        <div className="flex-grow space-y-2">
                            <Input
                                type="email"
                                placeholder="name@example.com"
                                value={email}
                                onChange={e => {
                                    setEmail(e.target.value);
                                    if (emailStep !== 'idle') setEmailStep('idle');
                                    setEmailError('');
                                }}
                                readOnly={!!savedEmail || emailStep === 'otp' || emailStep === 'saving'}
                                disabled={emailStep === 'saving'}
                                className={emailStep === 'verified' || savedEmail ? 'border-emerald-200 bg-emerald-50' : ''}
                            />
                            {emailError && emailStep !== 'otp' && <p className="text-xs text-rose-500">{emailError}</p>}
                        </div>

                        {!savedEmail && emailStep === 'idle' && (
                            <Button onClick={handleConfirmEmail} disabled={!email || isSendingEmailOtp} className="bg-slate-800 hover:bg-slate-900 text-white shrink-0">
                                {isSendingEmailOtp
                                    ? (lang === 'ar' ? 'جارٍ الإرسال...' : 'Sending...')
                                    : (lang === 'ar' ? 'تأكيد' : 'Confirm')}
                            </Button>
                        )}

                        {!savedEmail && emailStep === 'saving' && (
                            <Button disabled className="bg-slate-400 shrink-0">
                                {lang === 'ar' ? 'جارٍ التحقق...' : 'Verifying...'}
                            </Button>
                        )}

                        {(emailStep === 'verified' || savedEmail) && (
                            <span className="inline-flex items-center gap-1.5 text-green-600 font-bold text-sm shrink-0 self-center">
                                ✅ {lang === 'ar' ? 'موثق' : 'Verified'}
                            </span>
                        )}
                    </div>

                    {/* OTP Verification Step */}
                    {emailStep === 'otp' && (
                        <div className="mt-4 p-4 bg-blue-50 border border-blue-100 rounded-lg animate-in fade-in slide-in-from-top-2">
                            <p className="text-sm text-blue-700 font-medium mb-3">
                                {lang === 'ar'
                                    ? `تم إرسال رمز التحقق إلى ${email}`
                                    : `A verification code has been sent to ${email}`}
                            </p>
                            <div className="flex gap-3">
                                <Input
                                    type="text"
                                    placeholder="123456"
                                    value={emailOtp}
                                    onChange={e => setEmailOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                                    maxLength={6}
                                    className="text-center tracking-widest font-mono flex-grow"
                                />
                                <Button onClick={handleVerifyEmailOtp} disabled={emailOtp.length < 6} className="bg-blue-600 hover:bg-blue-700 text-white shrink-0">
                                    {lang === 'ar' ? 'تحقق' : 'Verify'}
                                </Button>
                            </div>
                            {emailError && <p className="text-xs text-rose-500 mt-2">{emailError}</p>}
                            <div className="flex items-center justify-between mt-2">
                                <button
                                    type="button"
                                    onClick={() => { setEmailStep('idle'); setEmailOtp(''); setEmailError(''); }}
                                    className="text-xs text-blue-500 hover:text-blue-700 font-medium"
                                >
                                    {lang === 'ar' ? '← تغيير البريد' : '← Change email'}
                                </button>
                                <button
                                    type="button"
                                    disabled={isSendingEmailOtp}
                                    onClick={handleConfirmEmail}
                                    className="text-xs text-blue-600 hover:text-blue-800 font-semibold disabled:opacity-50"
                                >
                                    {isSendingEmailOtp
                                        ? (lang === 'ar' ? 'جارٍ الإرسال...' : 'Sending...')
                                        : (lang === 'ar' ? 'إعادة إرسال الرمز' : 'Resend code')}
                                </button>
                            </div>
                        </div>
                    )}

                </div>
            </div>

            {/* ═══ Device Notifications Section (W1) ═══ */}
            <div id="device-notifications" className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden mb-8 p-6 sm:p-10 scroll-mt-24">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
                    <div className="flex items-center gap-2">
                        <Bell className="w-6 h-6 text-emerald-600" />
                        <h2 className="text-2xl font-bold text-slate-800">{t('push_section_title')}</h2>
                    </div>
                    <Link
                        href="/notifications"
                        className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 hover:text-emerald-800 bg-emerald-50 hover:bg-emerald-100 px-3.5 py-2 rounded-xl transition-colors"
                    >
                        <Bell className="w-4 h-4" />
                        {t('push_view_inbox')}
                    </Link>
                </div>
                <p className="text-sm text-slate-500 mb-6">{t('push_section_desc_public')}</p>
                <PushToggle app="public" showTypeMutes={true} />
            </div>

            {/* ═══ Activity History & Coupons Tabs ═══ */}
            <LogHistory
                user={user}
                displayLogs={displayLogs}
                historyLogs={historyLogs}
                setHistoryLogs={setHistoryLogs}
                isLoadingLogs={isLoadingLogs}
                isRTL={isRTL}
                t={t}
                lang={lang}
                setActiveTab={setActiveTab}
                setToastMessage={setToastMessage}
                currentPage={currentPage}
                setCurrentPage={setCurrentPage}
                totalLogsCount={totalLogsCount}
                setTotalLogsCount={setTotalLogsCount}
                PAGE_SIZE={PAGE_SIZE}
                searchQuery={searchQuery}
                setSearchQuery={setSearchQuery}
                filterType={filterType}
                setFilterType={setFilterType}
            />

            {/* ═══ Gader Pass QR Modal ═══ */}
            {isQrModalOpen && (
                <GaderPassModal
                    user={user}
                    lang={lang}
                    onClose={() => setIsQrModalOpen(false)}
                />
            )}

            <Toast message={toastMessage} onClose={() => setToastMessage('')} />
        </div>
    );
}
