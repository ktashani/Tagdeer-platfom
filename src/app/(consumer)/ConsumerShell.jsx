'use client';

import React, { useState, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { useTagdeer } from '@/context/TagdeerContext';
import { useVoteSubmission } from '@/hooks/useVoteSubmission';
import { receiptCheckLevel } from '@/lib/receiptChecks';
import { Navigation } from '@/components/Navigation/Navigation';
import { Toast } from '@/components/Toast';
import { useRouter, usePathname } from 'next/navigation';
import { Footer } from '@/components/Footer';
import ServiceWorkerRegister from '@/components/pwa/ServiceWorkerRegister';
import InstallPrompt from '@/components/pwa/InstallPrompt';

// Lazy-load interactive modals only when opened so initial consumer bundle stays lean
const VoteModal = dynamic(() => import('@/components/Modals/VoteModal').then((m) => m.VoteModal), { ssr: false });
const PreRegModal = dynamic(() => import('@/components/Modals/PreRegModal').then((m) => m.PreRegModal), { ssr: false });
const LimitModal = dynamic(() => import('@/components/Modals/LimitModal').then((m) => m.LimitModal), { ssr: false });
const VerifySoonModal = dynamic(() => import('@/components/Modals/VerifySoonModal').then((m) => m.VerifySoonModal), { ssr: false });
const LoginModal = dynamic(() => import('@/components/Auth/LoginModal').then((m) => m.LoginModal), { ssr: false });
const CouponAwardModal = dynamic(() => import('@/components/consumer/CouponAwardModal').then((m) => m.CouponAwardModal), { ssr: false });
const PhoneVerifyPrompt = dynamic(() => import('@/components/Auth/PhoneVerifyPrompt').then((m) => m.PhoneVerifyPrompt), { ssr: false });

export default function ConsumerShell({ children }) {
    const {
        lang, setLang, t, isRTL,
        businesses, setBusinesses, supabase,
        anonInteractions, setAnonInteractions,
        showLimitModal, setShowLimitModal,
        toastMessage, setToastMessage, showToast,
        voteModal, setVoteModal,
        voteReason, setVoteReason,
        showVerifySoonModal, setShowVerifySoonModal,
        showPreRegModal, setShowPreRegModal,
        showLoginModal,
        user, setUser
    } = useTagdeer();

    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
    const [globalImpactBubble, setGlobalImpactBubble] = useState(null);
    const [awardModalData, setAwardModalData] = useState(null);
    const [showPhoneVerify, setShowPhoneVerify] = useState(false);
    const [voteReceiptKey, setVoteReceiptKey] = useState(null);

    useEffect(() => {
        const handleVoteEvent = (e) => {
            setGlobalImpactBubble(e.detail);
            setTimeout(() => setGlobalImpactBubble(null), 2000);
        };
        const handleCouponEvent = (e) => {
            setAwardModalData(e.detail);
        };

        window.addEventListener('trust-ledger-vote', handleVoteEvent);
        window.addEventListener('trust-ledger-coupon', handleCouponEvent);
        return () => {
            window.removeEventListener('trust-ledger-vote', handleVoteEvent);
            window.removeEventListener('trust-ledger-coupon', handleCouponEvent);
        };
    }, []);

    const { submitVote } = useVoteSubmission({
        user, supabase, lang,
        anonInteractions, setAnonInteractions,
        setUser, showToast, setShowLimitModal, setBusinesses
    });
    const router = useRouter();
    const pathname = usePathname();

    // Sync client context language when landing directly on an explicit ?lang=en SSR guide/blog/storefront URL
    useEffect(() => {
        if (typeof window === 'undefined') return;
        const urlLang = new URLSearchParams(window.location.search).get('lang');
        if (urlLang === 'en' && lang !== 'en') {
            setLang('en');
        }
    }, [pathname]);

    const currentPage = pathname === '/' ? 'home' : pathname.substring(1);

    const navigateTo = (page) => {
        setIsMobileMenuOpen(false);
        if (page === 'home') router.push('/');
        else router.push(`/${page}`);
    };

    return (
        <div className={`min-h-screen flex flex-col font-sans bg-slate-50 text-slate-800 ${isRTL ? 'text-right' : 'text-left'}`} dir={isRTL ? 'rtl' : 'ltr'}>
            <ServiceWorkerRegister app="public" />
            <Navigation
                lang={lang}
                setLang={setLang}
                t={t}
                isRTL={isRTL}
                currentPage={currentPage}
                navigateTo={navigateTo}
                isMobileMenuOpen={isMobileMenuOpen}
                setIsMobileMenuOpen={setIsMobileMenuOpen}
                setShowVerifySoonModal={setShowVerifySoonModal}
            />

            <main className="flex-grow">
                {children}
            </main>

            <Footer t={t} />
            <InstallPrompt app="public" />

            {voteModal.isOpen && (
                <VoteModal
                    isOpen={voteModal.isOpen}
                    onClose={() => { setVoteModal({ isOpen: false, businessId: null, type: null }); setVoteReceiptKey(null); }}
                    voteReason={voteReason}
                    setVoteReason={setVoteReason}
                    onSubmit={async () => {
                        const { businessId, type } = voteModal;
                        const targetBusiness = businesses.find(b => b.id === businessId);
                        const result = await submitVote(businessId, type, voteReason, targetBusiness?.isClaimed, voteReceiptKey);
                        setVoteModal({ isOpen: false, businessId: null, type: null });
                        setVoteReceiptKey(null);
                        if (result && result.error === 'phone_verification_required') {
                            setShowPhoneVerify(true);
                        }
                    }}
                    t={t}
                    type={voteModal.type}
                    checkLevel={receiptCheckLevel(businesses.find(b => b.id === voteModal.businessId))}
                    receiptKey={voteReceiptKey}
                    setReceiptKey={setVoteReceiptKey}
                    isAnonymous={!user || !user?.tos_accepted_at}
                    lang={lang}
                    user={user}
                />
            )}

            {showPreRegModal && (
                <WrappedPreRegModal
                    isOpen={showPreRegModal}
                    onClose={() => setShowPreRegModal(false)}
                    t={t}
                    showToast={showToast}
                    supabase={supabase}
                />
            )}

            {showLimitModal && (
                <LimitModal
                    isOpen={showLimitModal}
                    onClose={() => setShowLimitModal(false)}
                    t={t}
                />
            )}

            {showVerifySoonModal && (
                <VerifySoonModal
                    isOpen={showVerifySoonModal}
                    onClose={() => setShowVerifySoonModal(false)}
                    t={t}
                />
            )}

            {showLoginModal && <LoginModal />}

            {showPhoneVerify && (
                <PhoneVerifyPrompt
                    isOpen={showPhoneVerify}
                    onClose={() => setShowPhoneVerify(false)}
                    onVerified={(verifiedPhone) => {
                        if (user) {
                            setUser(prev => prev ? { ...prev, phone: verifiedPhone, phone_verified: true } : prev);
                        }
                        setShowPhoneVerify(false);
                        showToast(lang === 'ar' ? 'تم التحقق من رقم هاتفك بنجاح! 🎉' : 'Phone verified successfully! 🎉');
                    }}
                />
            )}

            <Toast message={toastMessage} onClose={() => setToastMessage('')} />

            {/* Impact Bubble Animation */}
            {globalImpactBubble && (
                <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-[200] animate-impact-bubble">
                    <div className={`px-5 py-3 rounded-2xl shadow-lg font-bold text-lg flex items-center gap-2 backdrop-blur-sm ${globalImpactBubble.type === 'recommend'
                        ? 'bg-emerald-500/90 text-white'
                        : 'bg-rose-500/90 text-white'
                        }`}>
                        <span className="text-2xl">{globalImpactBubble.type === 'recommend' ? '👍' : '👎'}</span>
                        <span>+{globalImpactBubble.weight}x Impact</span>
                    </div>
                </div>
            )}

            {/* Coupon Award Modal */}
            {!!awardModalData && (
                <CouponAwardModal
                    isOpen={!!awardModalData}
                    onClose={() => setAwardModalData(null)}
                    data={awardModalData}
                    t={t}
                    isRTL={isRTL}
                    showToast={showToast}
                />
            )}
        </div>
    );
}

function WrappedPreRegModal({ isOpen, onClose, t, showToast, supabase }) {
    const [preRegData, setPreRegData] = useState({ name: '', phone: '', bizName: '' });

    const handleSubmit = async () => {
        if (!preRegData.name || !preRegData.phone || !preRegData.bizName) {
            showToast(t('prereg_fill_all'));
            return;
        }

        if (supabase) {
            try {
                const { error } = await supabase.from('pre_registrations').insert([
                    {
                        owner_name: preRegData.name,
                        phone_number: preRegData.phone,
                        business_name: preRegData.bizName
                    }
                ]);

                if (error) {
                    console.error("Pre-registration error:", error);
                    showToast(t('prereg_error') + ": " + error.message);
                    return;
                }

                showToast(t('prereg_success'));
                onClose();
                setPreRegData({ name: '', phone: '', bizName: '' });
            } catch (err) {
                console.error(err);
                showToast(t('prereg_error'));
            }
        }
    };

    return (
        <PreRegModal
            isOpen={isOpen}
            onClose={onClose}
            preRegData={preRegData}
            setPreRegData={setPreRegData}
            onSubmit={handleSubmit}
            t={t}
        />
    );
}
