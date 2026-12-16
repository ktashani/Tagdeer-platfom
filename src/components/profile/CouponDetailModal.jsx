"use client";

import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { ScanLine } from 'lucide-react';
import { GaderPassModal } from './GaderPassModal';
import { isGiftVoucher, giftVoucherLabel, giftVoucherTerms } from '@/lib/giftVouchers';

/** Does this wallet coupon hide its code? Imported codes are the shop's own and always show. */
export function isScanOnlyCoupon(coupon, scanOnlyOn = true) {
    if (!coupon) return false;
    if (coupon.code_inventory_id) return false;
    return scanOnlyOn !== false;
}

function offerTitle(c, lang) {
    const mc = c?.merchant_coupons;
    if (isGiftVoucher(mc)) return giftVoucherLabel(mc.discount_value, lang === 'ar' ? 'ar' : 'en');
    if (mc?.offer_type === 'free_item') return mc.item_name || mc.title || (lang === 'ar' ? 'هدية مجانية' : 'Free Item');
    return `${mc?.discount_value}${mc?.offer_type === 'percentage' ? '%' : ' LYD'} Off`;
}

/**
 * One coupon from My coupons, opened. A Tagdeer coupon (C) shows no code:
 * the member shows their Gader Pass and the cashier picks the coupon from the
 * scanner list, so a copied code is worth nothing. An imported code still
 * shows, because the shop's own till takes it.
 */
export default function CouponDetailModal({ coupon, user, lang = 'ar', scanOnlyOn = true, onClose }) {
    const isAr = lang === 'ar';
    const [showPass, setShowPass] = useState(false);
    if (!coupon) return null;
    const scanOnly = isScanOnlyCoupon(coupon, scanOnlyOn);

    if (showPass) {
        return <GaderPassModal user={user} lang={lang} onClose={() => setShowPass(false)} />;
    }

    return (
        <div
            className="fixed inset-0 z-[100] bg-slate-900/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in"
            onClick={onClose}
            data-testid="coupon-detail"
        >
            <div
                className="bg-white dark:bg-slate-900 w-full max-w-sm rounded-[2rem] overflow-hidden shadow-2xl relative"
                onClick={e => e.stopPropagation()}
            >
                <div className="bg-gradient-to-br from-indigo-500 to-purple-600 p-8 text-center relative">
                    <button
                        onClick={onClose}
                        aria-label={isAr ? 'إغلاق' : 'Close'}
                        className="absolute top-4 right-4 w-8 h-8 bg-white/20 hover:bg-white/30 rounded-full flex items-center justify-center text-white transition-colors"
                    >
                        ✕
                    </button>
                    <h3 className="text-2xl font-black text-white mb-2">{offerTitle(coupon, lang)}</h3>
                    {isGiftVoucher(coupon?.merchant_coupons) && (
                        <p className="text-emerald-100 text-sm mb-2" data-testid="gift-voucher-terms">{giftVoucherTerms(isAr ? 'ar' : 'en')}</p>
                    )}
                    <p className="text-indigo-100 font-medium bg-black/20 inline-block px-3 py-1 rounded-full text-sm">
                        {coupon.merchant_coupons?.businesses?.name}
                    </p>
                </div>

                {scanOnly ? (
                    <div className="p-8 flex flex-col items-center bg-white dark:bg-slate-900 text-center" data-testid="coupon-scan-only">
                        <div className="w-16 h-16 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center mb-4">
                            <ScanLine className="w-8 h-8" aria-hidden="true" />
                        </div>
                        <p className="font-bold text-slate-900 dark:text-white mb-1">
                            {isAr ? 'أظهر بطاقة القَدْر عند الكاشير' : 'Show your Gader Pass at the till'}
                        </p>
                        <p className="text-sm text-slate-500 mb-6">
                            {isAr
                                ? 'يمسح الكاشير بطاقتك، فيظهر له هذا الكوبون ويستخدمه لك. لا يوجد رمز لنسخه، فلا يستطيع أحد غيرك استخدامه.'
                                : 'The cashier scans your pass, sees this coupon and uses it for you. There is no code to copy, so nobody else can use it.'}
                        </p>
                        <button
                            type="button"
                            onClick={() => setShowPass(true)}
                            className="w-full h-12 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                            data-testid="open-gader-pass"
                        >
                            {isAr ? 'افتح بطاقة القَدْر' : 'Open my Gader Pass'}
                        </button>
                    </div>
                ) : (
                    <div className="p-8 flex flex-col items-center bg-white relative">
                        <p className="text-slate-500 text-sm mb-6 text-center">
                            {isAr ? 'أظهر هذا الرمز للتاجر عند الدفع' : 'Show this QR code to the merchant at checkout'}
                        </p>
                        <div className="p-4 rounded-3xl bg-white shadow-[0_0_40px_-10px_rgba(0,0,0,0.1)] border border-slate-100 mb-6">
                            <QRCodeSVG
                                value={`https://tagdeer.app/redeem/${coupon.serial_code}`}
                                size={200}
                                fgColor="#0f172a"
                                level="H"
                            />
                        </div>
                        <div className="text-center w-full bg-slate-50 p-3 rounded-xl border border-dashed border-slate-300">
                            <p className="text-xs text-slate-500 font-bold uppercase tracking-wider mb-1">
                                {isAr ? 'رمز القسيمة' : 'Coupon Code'}
                            </p>
                            <p className="text-xl font-mono font-black tracking-widest text-slate-800">
                                {coupon.serial_code}
                            </p>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
