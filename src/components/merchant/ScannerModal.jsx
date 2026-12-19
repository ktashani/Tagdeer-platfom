"use client";

import React, { useEffect, useState, useRef } from 'react';
import { Html5QrcodeScanner, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { CheckCircle2, Gift, XCircle, Scan, Keyboard, Megaphone, Trophy } from 'lucide-react';
import { supabase } from '@/lib/supabaseClient';
import { parseScanInput, describeSkippedGader, campaignLabel, LEGACY_PASS_MESSAGE } from '@/lib/gaderPass';
import { useTagdeer } from '@/context/TagdeerContext';
import { isCounterMechanic, mechanicLabel, describeRules, stampProgress } from '@/lib/loyaltyMechanics';
import { toast } from 'sonner';
import { normalizePromotionCode } from '@/lib/promotionCodes';
import { isGiftVoucher, parseBillAmount, splitVoucher, giftVoucherTerms } from '@/lib/giftVouchers';

export default function ScannerModal({ isOpen, onClose, businessId }) {
    const { user } = useTagdeer();
    const scannerRef = useRef(null);

    const [scanMode, setScanMode] = useState('qr'); // 'qr', 'manual' or 'promo' (F2: a public promotion code)
    const [otpCode, setOtpCode] = useState('');
    const [scanStatus, setScanStatus] = useState('scanning'); // scanning, processing, success, error
    const [scannedUserId, setScannedUserId] = useState(null);
    const [errorMessage, setErrorMessage] = useState('');
    // L1g: one scan, one list of everything this customer can get on this visit.
    const [counterList, setCounterList] = useState({ loading: false, error: '', offers: [] });
    const [busyId, setBusyId] = useState(null);
    const [scanResult, setScanResult] = useState(null);
    const [customer, setCustomer] = useState(null);
    // P4: a Buy X get Y redemption or counter offer waiting for the cashier to confirm the basket.
    const [basketCheck, setBasketCheck] = useState(null);
    // F2: the promotion a public code was just used on.
    const [promoCode, setPromoCode] = useState('');
    const [promoResult, setPromoResult] = useState(null);
    // C: the customer's own coupons for this business, used from the list (no code needed).
    const [walletList, setWalletList] = useState({ loading: false, error: '', coupons: [] });
    // D1+D2: active walk-in verified draws eligible for a daily counter ticket on this scan.
    const [drawList, setDrawList] = useState({ loading: false, draws: [] });
    // V1 gift vouchers: staff enter the bill before the voucher is used.
    const [billCheck, setBillCheck] = useState(null);

    useEffect(() => {
        let scanner = null;

        if (isOpen && scanStatus === 'scanning' && scanMode === 'qr') {
            // Small delay to ensure DOM element is ready for the scanner
            const timer = setTimeout(() => {
                scanner = new Html5QrcodeScanner(
                    "reader",
                    {
                        fps: 10,
                        qrbox: { width: 250, height: 250 },
                        formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
                        aspectRatio: 1.0
                    },
          /* verbose= */ false
                );

                scanner.render(onScanSuccess, onScanFailure);
                scannerRef.current = scanner;
            }, 100);

            return () => {
                clearTimeout(timer);
                if (scannerRef.current) {
                    scannerRef.current.clear().catch(console.error);
                }
            };
        }
    }, [isOpen, scanStatus, scanMode]);

    const redeemSerial = async (serial, basketConfirmed = false) => {
        const { data, error } = await supabase.rpc('redeem_coupon', {
            p_serial_code: serial,
            p_merchant_id: businessId,
            ...(basketConfirmed ? { p_basket_confirmed: true } : {}),
        });
        if (error) throw error;
        if (data?.error_code === 'basket_confirmation_required') {
            setBasketCheck({ kind: 'redeem', serial, message: data.error || data.message });
            setScanStatus('basket');
            return;
        }
        if (data?.error_code === 'bill_amount_required') {
            throw new Error('This is a gift voucher. Scan the customer\'s Gader Pass and use it from their coupon list, where you enter the bill.');
        }
        if (!data?.success) throw new Error(data?.error || data?.message || 'Redemption failed');

        const offerLabel = data.coupon_details?.item_name || data.coupon_details?.title || 'Discount Applied';
        toast.success(`🎉 Coupon Redeemed! ${offerLabel}`);
        setScanResult(null);
        setCustomer(null);
        setScanStatus('success');
    };

    const scanPass = async (pass) => {
        const { data, error } = await supabase.rpc('scan_gader_pass', {
            p_pass: pass,
            p_business_id: businessId
        });
        if (error) throw error;
        if (!data?.success) throw new Error(data?.error || 'Scan failed');

        setScanResult(data);
        setCustomer(data.customer || null);
        setScannedUserId(data.customer?.id || null);
        setScanStatus('success');
        if (data.customer?.id) {
            loadCounterList(data.customer.id);
            loadWalletCoupons(data.customer.id);
            loadCounterDraws(data.customer.id);
        }
        if (data.points_awarded > 0) {
            toast.success(`Gader awarded! (+${data.points_awarded})`);
        } else if (!data.replay) {
            toast.message(describeSkippedGader(data.points_skipped_reason));
        }
    };

    const loadCounterList = async (customerId) => {
        setCounterList((prev) => ({ ...prev, loading: true, error: '' }));
        try {
            const { data, error } = await supabase.rpc('counter_offers_for_visit', {
                p_business_id: businessId,
                p_customer_id: customerId,
            });
            if (error) throw error;
            if (!data?.success) {
                setCounterList({ loading: false, error: data?.error || 'Could not load the offers for this visit.', offers: [] });
                return;
            }
            setCounterList({ loading: false, error: '', offers: Array.isArray(data.offers) ? data.offers : [] });
        } catch (err) {
            setCounterList({ loading: false, error: err.message || 'Could not load the offers for this visit.', offers: [] });
        }
    };

    // The list stays hidden when it can't load: the counter list above still works,
    // and an older database without this function just shows no wallet coupons.
    const loadWalletCoupons = async (customerId) => {
        setWalletList((prev) => ({ ...prev, loading: true, error: '' }));
        try {
            const { data, error } = await supabase.rpc('wallet_coupons_for_visit', {
                p_business_id: businessId,
                p_customer_id: customerId,
            });
            if (error || !data?.success) {
                setWalletList({ loading: false, error: '', coupons: [] });
                return;
            }
            setWalletList({ loading: false, error: '', coupons: Array.isArray(data.coupons) ? data.coupons : [] });
        } catch {
            setWalletList({ loading: false, error: '', coupons: [] });
        }
    };

    // D1+D2: walk-in draws stay hidden when none exist or on older databases.
    const loadCounterDraws = async (customerId) => {
        setDrawList((prev) => ({ ...prev, loading: true }));
        try {
            const { data, error } = await supabase.rpc('counter_draws_for_visit', {
                p_business_id: businessId,
                p_customer_id: customerId,
            });
            if (error || !data?.success) {
                setDrawList({ loading: false, draws: [] });
                return;
            }
            setDrawList({ loading: false, draws: Array.isArray(data.draws) ? data.draws : [] });
        } catch {
            setDrawList({ loading: false, draws: [] });
        }
    };

    const handleAwardDrawEntry = async (draw) => {
        setBusyId(`draw-${draw.id}`);
        try {
            const { data, error } = await supabase.rpc('award_walk_in_draw_entry', {
                p_draw_id: draw.id,
                p_customer_id: scannedUserId,
            });
            if (error) throw error;
            if (!data?.success) {
                const errMap = {
                    already_entered_today: 'Customer already received today\'s ticket for this draw.',
                    max_entries_reached: 'Customer reached the maximum tickets for this draw.',
                    phone_not_verified: 'Customer must verify their phone via WhatsApp first.',
                    tier_required: 'Customer does not meet the minimum Gader tier for this draw.',
                    scan_required: 'Please re-scan the customer\'s Gader Pass.',
                };
                throw new Error(errMap[data?.error] || data?.error || 'Could not grant draw ticket');
            }
            toast.success(`Draw ticket granted! (${data.ticket_code}${data.weight > 1 ? ` · ${data.weight}×` : ''})`);
            await loadCounterDraws(scannedUserId);
        } catch (err) {
            toast.error(err.message || 'Could not grant draw ticket');
        } finally {
            setBusyId(null);
        }
    };

    // C: use one of the customer's coupons. The server checks the fresh scan,
    // the coupon's owner, its status and the basket.
    const handleUseWalletCoupon = async (coupon, basketConfirmed = false, billAmount = null) => {
        // A gift voucher needs the bill first.
        if (isGiftVoucher(coupon) && billAmount === null) {
            setBillCheck({ coupon, amount: '' });
            return;
        }
        setBusyId(coupon.id);
        try {
            const { data, error } = await supabase.rpc('redeem_wallet_coupon', {
                p_business_id: businessId,
                p_customer_id: scannedUserId,
                p_coupon_id: coupon.id,
                ...(basketConfirmed ? { p_basket_confirmed: true } : {}),
                ...(billAmount !== null ? { p_bill_amount: billAmount } : {}),
            });
            if (error) throw error;
            if (data?.error_code === 'basket_confirmation_required') {
                setBasketCheck({ kind: 'wallet', coupon, message: data.error || data.message });
                return;
            }
            if (data?.error_code === 'bill_amount_required') {
                setBillCheck({ coupon, amount: '' });
                return;
            }
            if (!data?.success) throw new Error(data?.error || data?.message || 'Could not use the coupon');
            setBasketCheck(null);
            setBillCheck(null);
            if (data.gift_voucher) {
                const lost = Number(data.value_unused) > 0 ? ` ${data.value_unused} LYD of it is not used and is lost.` : '';
                toast.success(`Gift voucher used: ${data.value_used} LYD off the bill.${lost}`);
            } else {
                toast.success(`Coupon used: ${campaignLabel(coupon)}`);
            }
            await loadWalletCoupons(scannedUserId);
        } catch (err) {
            toast.error(err.message || 'Could not use the coupon');
        } finally {
            setBusyId(null);
        }
    };

    const processInput = async (raw) => {
        setScanStatus('processing');
        try {
            const parsed = parseScanInput(raw);
            if (parsed.kind === 'coupon') return await redeemSerial(parsed.serial);
            if (parsed.kind === 'pass') return await scanPass(parsed.pass);
            if (parsed.kind === 'legacy') throw new Error(LEGACY_PASS_MESSAGE.en);
            throw new Error('Invalid code. Scan the customer\'s Gader Pass, or enter its 6-character code or a TAG- coupon serial.');
        } catch (err) {
            console.error('Scan error:', err);
            setErrorMessage(err.message || 'Failed to process scan.');
            setScanStatus('error');
        }
    };

    const onScanSuccess = async (decodedText) => {
        if (scannerRef.current) {
            scannerRef.current.clear().catch(() => {});
        }
        await processInput(decodedText);
    };

    const handleManualSubmit = async (e) => {
        e.preventDefault();
        if (!otpCode || otpCode.trim().length < 6) {
            toast.error("Please enter a valid code.");
            return;
        }
        await processInput(otpCode);
    };

    // F2: a public promotion code the customer says at the till. Anyone can
    // use it, so no customer is recorded and no Gader is given.
    const handlePromoSubmit = async (e) => {
        e.preventDefault();
        const code = normalizePromotionCode(promoCode);
        if (code.length < 4) {
            toast.error('Please enter the promotion code.');
            return;
        }
        setScanStatus('processing');
        try {
            const { data, error } = await supabase.rpc('use_promotion_code', { p_business_id: businessId, p_code: code });
            if (error) throw error;
            if (!data?.success) throw new Error(data?.error || 'This code could not be used.');
            setPromoResult(data);
            setScanStatus('promo_done');
            toast.success(`Promotion applied: ${campaignLabel(data)}`);
        } catch (err) {
            setErrorMessage(err.message || 'This code could not be used.');
            setScanStatus('error');
        }
    };

    const onScanFailure = () => {
        // html5-qrcode triggers this constantly while seeking a QR code. Ignore it to prevent console spam.
    };

    const handleReset = () => {
        setScanStatus('scanning');
        setScannedUserId(null);
        setScanResult(null);
        setCustomer(null);
        setErrorMessage('');
        setOtpCode('');
        setCounterList({ loading: false, error: '', offers: [] });
        setBusyId(null);
        setBasketCheck(null);
        setBillCheck(null);
        setPromoCode('');
        setPromoResult(null);
        setWalletList({ loading: false, error: '', coupons: [] });
        setDrawList({ loading: false, draws: [] });
    };

    const handleAllocateCoupon = async (coupon) => {
        const couponName = campaignLabel(coupon);

        setBusyId(coupon.id);
        try {
            // Walk-in coupon: VIP_SCAN campaigns only, within 10 minutes of this scan, verified customers only.
            const { data, error } = await supabase.rpc('grant_direct_coupon', {
                p_campaign_id: coupon.id,
                p_target_user_id: scannedUserId,
                p_merchant_id: user?.id
            });

            if (error) throw error;
            if (!data.success) throw new Error(data.error);

            toast.success(`Coupon "${couponName}" sent to ${data.user_name}'s coupons`);
            await loadCounterList(scannedUserId);
        } catch (err) {
            toast.error(err.message || "Failed to allocate coupon");
        } finally {
            setBusyId(null);
        }
    };

    // P4: promotions, Buy X get Y and tier perks are applied at the counter for this visit.
    const handleApplyCounterOffer = async (program, basketConfirmed = false) => {
        if (program.mechanic === 'buy_x_get_y' && !basketConfirmed) {
            setBasketCheck({
                kind: 'offer',
                program,
                message: `Confirm the basket first: the customer buys ${program.rules?.buy_quantity} × ${program.rules?.buy_item}.`,
            });
            return;
        }
        setBusyId(program.id);
        try {
            const { data, error } = await supabase.rpc('apply_walk_in_offer', {
                p_program_id: program.id,
                p_customer_id: scannedUserId,
                ...(basketConfirmed ? { p_basket_confirmed: true } : {}),
            });
            if (error) throw error;
            if (!data?.success) throw new Error(data?.error || 'Could not apply the offer');
            setBasketCheck(null);
            toast.success(`Applied: ${campaignLabel(program)}`);
            await loadCounterList(scannedUserId);
        } catch (err) {
            toast.error(err.message || 'Could not apply the offer');
        } finally {
            setBusyId(null);
        }
    };

    const confirmBasket = async () => {
        const pending = basketCheck;
        if (!pending) return;
        if (pending.kind === 'offer') return handleApplyCounterOffer(pending.program, true);
        if (pending.kind === 'wallet') return handleUseWalletCoupon(pending.coupon, true);
        setBasketCheck(null);
        setScanStatus('processing');
        try {
            await redeemSerial(pending.serial, true);
        } catch (err) {
            setErrorMessage(err.message || 'Failed to redeem the coupon.');
            setScanStatus('error');
        }
    };

    const readyCount = counterList.offers.filter(o => o.state === 'ready').length;

    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogContent className="sm:max-w-md bg-white dark:bg-slate-950">
                <DialogHeader>
                    <DialogTitle>Scan Gader Pass</DialogTitle>
                    <DialogDescription>
                        Scan the customer's live Gader Pass, or a TAG- coupon to redeem it.
                    </DialogDescription>
                </DialogHeader>

                <div className="flex flex-col items-center justify-center min-h-[350px] w-full py-4">

                    {scanStatus === 'scanning' && (
                        <div className="w-full h-full flex flex-col">
                            {/* Mode Toggle */}
                            <div className="flex w-full items-center p-1 bg-slate-100 dark:bg-slate-900 rounded-lg mb-6">
                                <button
                                    onClick={() => setScanMode('qr')}
                                    className={`flex-1 flex items-center justify-center gap-2 py-2 text-sm font-medium rounded-md transition-all ${scanMode === 'qr' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-500 hover:text-slate-700'}`}
                                >
                                    <Scan className="w-4 h-4" /> QR Scan
                                </button>
                                <button
                                    onClick={() => setScanMode('manual')}
                                    className={`flex-1 flex items-center justify-center gap-2 py-2 text-sm font-medium rounded-md transition-all ${scanMode === 'manual' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-500 hover:text-slate-700'}`}
                                >
                                    <Keyboard className="w-4 h-4" /> Enter Code
                                </button>
                                <button
                                    onClick={() => setScanMode('promo')}
                                    className={`flex-1 flex items-center justify-center gap-2 py-2 text-sm font-medium rounded-md transition-all ${scanMode === 'promo' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-500 hover:text-slate-700'}`}
                                >
                                    <Megaphone className="w-4 h-4" /> Promotion
                                </button>
                            </div>

                            {scanMode === 'promo' ? (
                                <form onSubmit={handlePromoSubmit} className="w-full flex flex-col items-center pt-8 animate-in fade-in duration-300" data-testid="promo-form">
                                    <p className="text-sm text-slate-500 mb-4 text-center">Type the promotion code the customer gives you. Members can also show their Gader Pass instead.</p>
                                    <div className="flex gap-2 w-full max-w-[250px] mb-6">
                                        <Input
                                            value={promoCode}
                                            onChange={(e) => setPromoCode(normalizePromotionCode(e.target.value))}
                                            placeholder="e.g. SUMMER20"
                                            className="text-center text-lg tracking-widest uppercase py-6 font-bold"
                                            maxLength={20}
                                            dir="ltr"
                                            aria-label="Promotion code"
                                        />
                                    </div>
                                    <Button type="submit" className="w-full max-w-[250px]" disabled={!promoCode}>
                                        Use code
                                    </Button>
                                </form>
                            ) : scanMode === 'qr' ? (
                                <div className="w-full flex justify-center overflow-hidden rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-800">
                                    <div id="reader" className="w-full max-w-[300px]" />
                                </div>
                            ) : (
                                <form onSubmit={handleManualSubmit} className="w-full flex flex-col items-center pt-8 animate-in fade-in duration-300">
                                    <p className="text-sm text-slate-500 mb-4 text-center">Enter the 6-character code under the customer's Gader Pass, or a TAG- coupon serial.</p>
                                    <div className="flex gap-2 w-full max-w-[250px] mb-6">
                                        <Input
                                            value={otpCode}
                                            onChange={(e) => setOtpCode(e.target.value.toUpperCase())}
                                            placeholder="e.g. K7M2QX"
                                            className="text-center text-lg tracking-widest uppercase py-6 font-bold"
                                            maxLength={32}
                                            aria-label="Pass or coupon code"
                                        />
                                    </div>
                                    <Button type="submit" className="w-full max-w-[250px]" disabled={!otpCode}>
                                        Verify Code
                                    </Button>
                                </form>
                            )}
                        </div>
                    )}

                    {scanStatus === 'processing' && (
                        <div className="flex flex-col items-center animate-pulse">
                            <div className="w-16 h-16 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin mb-4" />
                            <p className="text-slate-500 font-medium">Verifying...</p>
                        </div>
                    )}

                    {scanStatus === 'success' && (
                        <div className="flex flex-col items-center text-center animate-in zoom-in duration-300">
                            <div className="w-20 h-20 bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 rounded-full flex items-center justify-center mb-4">
                                <CheckCircle2 className="w-10 h-10" />
                            </div>
                            <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-2">Verification Successful!</h3>
                            {customer && (
                                <div className="flex items-center gap-3 mb-3 p-3 rounded-xl bg-slate-50 border w-full text-left" data-testid="scanned-customer">
                                    {customer.avatar_url ? (
                                        <img src={customer.avatar_url} alt="" className="w-12 h-12 rounded-full object-cover" />
                                    ) : (
                                        <div className="w-12 h-12 rounded-full bg-slate-200 flex items-center justify-center font-bold text-slate-600">
                                            {(customer.full_name || '?').charAt(0)}
                                        </div>
                                    )}
                                    <div className="min-w-0">
                                        <p className="font-semibold text-slate-900 truncate">{customer.full_name}</p>
                                        <p className="text-xs text-slate-500">
                                            {Number(customer.gader_points || 0).toLocaleString()} Gader • {customer.vip_tier || 'Bronze'}
                                            {!customer.phone_verified && ' • not verified'}
                                        </p>
                                    </div>
                                </div>
                            )}
                            {scanResult ? (
                                <div className="text-sm text-slate-600 mb-4 space-y-1">
                                    {scanResult.points_awarded > 0 ? (
                                        <p className="font-semibold text-emerald-600">+{scanResult.points_awarded} Gader awarded</p>
                                    ) : scanResult.replay ? (
                                        <p className="text-slate-500">Visit already recorded.</p>
                                    ) : (
                                        <p className="text-amber-600">{describeSkippedGader(scanResult.points_skipped_reason)}</p>
                                    )}
                                    {scanResult.must_receive_coupon && (
                                        <p className="text-indigo-600 text-xs">Your plan expects a walk-in coupon for this visit.</p>
                                    )}
                                    {Array.isArray(scanResult.stamps) && scanResult.stamps.length > 0 && (
                                        <div className="mt-3 space-y-2 text-left" data-testid="scan-stamps">
                                            {scanResult.stamps.map(card => {
                                                const progress = stampProgress(card);
                                                return (
                                                    <div key={card.card_id} className="rounded-lg border p-2">
                                                        <div className="flex justify-between text-xs font-medium text-slate-700">
                                                            <span>{card.title || 'Stamp card'}</span>
                                                            <span>{progress.count} / {progress.required}</span>
                                                        </div>
                                                        <div className="mt-1 h-2 w-full rounded-full bg-slate-200 overflow-hidden" role="progressbar" aria-valuenow={progress.count} aria-valuemin={0} aria-valuemax={progress.required} aria-label={`${card.title || 'Stamp card'} Migdar`}>
                                                            <div className="h-full rounded-full bg-amber-500" style={{ width: `${progress.percent}%` }} />
                                                        </div>
                                                        <p className="mt-1 text-[11px] text-slate-500">
                                                            {card.status === 'completed'
                                                                ? 'Card full: the reward is in their coupons.'
                                                                : card.stamped_this_visit ? '+1 stamp for this visit.' : 'Already stamped today.'}
                                                        </p>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>
                            ) : (
                                <p className="text-slate-500 mb-6 font-medium">Coupon redeemed.</p>
                            )}

                            {scannedUserId && walletList.coupons.length > 0 && (
                                <div className="w-full border rounded-xl overflow-hidden mb-4 text-left bg-emerald-50/40" data-testid="wallet-list">
                                    <div className="p-3 bg-emerald-100/60 border-b text-sm font-semibold text-emerald-900 flex justify-between">
                                        <span>Their coupons here</span>
                                        {walletList.coupons.length > 0 && <span className="text-xs font-medium">{walletList.coupons.length}</span>}
                                    </div>
                                    {billCheck && (() => {
                                        const bill = parseBillAmount(billCheck.amount);
                                        const split = bill ? splitVoucher(billCheck.coupon.discount_value, bill) : null;
                                        return (
                                            <div className="p-3 border-b bg-amber-50 text-sm space-y-2" data-testid="bill-check">
                                                <p className="font-semibold text-amber-900">{campaignLabel(billCheck.coupon)}</p>
                                                <p className="text-amber-800">Enter the bill for this visit. {giftVoucherTerms()}</p>
                                                <Input
                                                    inputMode="decimal"
                                                    placeholder="Bill in LYD"
                                                    aria-label="Bill in LYD"
                                                    data-testid="bill-amount"
                                                    value={billCheck.amount}
                                                    onChange={(e) => setBillCheck({ ...billCheck, amount: e.target.value })}
                                                />
                                                {split && (
                                                    <p className="text-amber-900" data-testid="bill-split">
                                                        {split.used} LYD off. Customer pays {split.toPay} LYD.
                                                        {split.unused > 0 ? ` ${split.unused} LYD of the voucher is lost.` : ''}
                                                    </p>
                                                )}
                                                <div className="flex gap-2">
                                                    <Button
                                                        size="sm"
                                                        data-testid="bill-confirm"
                                                        disabled={!bill || busyId !== null}
                                                        onClick={() => handleUseWalletCoupon(billCheck.coupon, false, bill)}
                                                    >
                                                        Use voucher
                                                    </Button>
                                                    <Button size="sm" variant="outline" onClick={() => setBillCheck(null)}>Cancel</Button>
                                                </div>
                                            </div>
                                        );
                                    })()}
                                    {(
                                        walletList.coupons.map(coupon => (
                                            <div key={coupon.id} data-testid={`wallet-coupon-${coupon.id}`} className="flex items-center justify-between gap-3 p-3 border-b last:border-0">
                                                <span className="min-w-0">
                                                    <span className="block font-semibold text-slate-800 truncate">{campaignLabel(coupon)}</span>
                                                    <span className="block text-xs text-slate-500">
                                                        {coupon.title || mechanicLabel(coupon.mechanic || 'coupon')}
                                                        {coupon.valid_until ? ` · until ${new Date(coupon.valid_until).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'Africa/Tripoli' })}` : ''}
                                                    </span>
                                                </span>
                                                <Button
                                                    size="sm"
                                                    data-testid={`wallet-use-${coupon.id}`}
                                                    disabled={busyId !== null}
                                                    onClick={() => handleUseWalletCoupon(coupon)}
                                                >
                                                    Use
                                                </Button>
                                            </div>
                                        ))
                                    )}
                                </div>
                            )}

                            {scannedUserId && drawList.draws.length > 0 && (
                                <div className="w-full border rounded-xl overflow-hidden mb-4 text-left bg-amber-50/50" data-testid="counter-draws-list">
                                    <div className="p-3 bg-amber-100/70 border-b text-sm font-semibold text-amber-950 flex justify-between items-center">
                                        <span className="flex items-center gap-1.5">
                                            <Trophy className="w-4 h-4 text-amber-700" />
                                            Walk-in Verified Draws
                                        </span>
                                        <span className="text-xs font-medium">{drawList.draws.length}</span>
                                    </div>
                                    {drawList.draws.map((draw) => {
                                        const maxed = Number(draw.entries_used || 0) >= Number(draw.max_entries_per_person || 1);
                                        return (
                                            <div key={draw.id} data-testid={`counter-draw-${draw.id}`} className="flex items-center justify-between gap-3 p-3 border-b last:border-0">
                                                <span className="min-w-0">
                                                    <span className="block font-semibold text-slate-900 truncate" dir="rtl">{draw.title_ar}</span>
                                                    <span className="block text-xs text-slate-600 truncate" dir="rtl">
                                                        {draw.prize_title_ar} · {draw.entries_used || 0}/{draw.max_entries_per_person}
                                                    </span>
                                                </span>
                                                {draw.entered_today ? (
                                                    <span className="flex items-center gap-1 text-xs font-medium text-emerald-700 shrink-0" data-testid={`counter-draw-done-${draw.id}`}>
                                                        <CheckCircle2 className="w-4 h-4" /> Entered today
                                                    </span>
                                                ) : maxed ? (
                                                    <Badge variant="secondary" className="shrink-0 pointer-events-none">Max reached</Badge>
                                                ) : (
                                                    <Button
                                                        size="sm"
                                                        data-testid={`counter-draw-act-${draw.id}`}
                                                        disabled={busyId !== null}
                                                        onClick={() => handleAwardDrawEntry(draw)}
                                                    >
                                                        Give ticket
                                                    </Button>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            )}

                            {scannedUserId && (
                                <div className="w-full border rounded-xl overflow-hidden mb-4 text-left bg-slate-50/50" data-testid="counter-list">
                                    <div className="p-3 bg-slate-100 border-b text-sm font-semibold text-slate-700 flex justify-between">
                                        <span>For this visit</span>
                                        {!counterList.loading && !counterList.error && counterList.offers.length > 0 && (
                                            <span className="text-xs font-medium text-slate-500" data-testid="counter-ready-count">{readyCount} ready</span>
                                        )}
                                    </div>
                                    {basketCheck && (basketCheck.kind === 'offer' || basketCheck.kind === 'wallet') && (
                                        <div className="p-3 border-b bg-amber-50 text-sm space-y-2" data-testid="basket-check">
                                            <p className="text-amber-800">{basketCheck.message}</p>
                                            <div className="flex gap-2">
                                                <Button size="sm" onClick={confirmBasket}>Basket confirmed, apply</Button>
                                                <Button size="sm" variant="outline" onClick={() => setBasketCheck(null)}>Cancel</Button>
                                            </div>
                                        </div>
                                    )}
                                    {counterList.loading && counterList.offers.length === 0 ? (
                                        <div className="p-4 text-center text-sm text-slate-500">Checking offers for this customer...</div>
                                    ) : counterList.error ? (
                                        <div className="p-4 text-center text-sm text-amber-700" data-testid="counter-error">{counterList.error}</div>
                                    ) : counterList.offers.length === 0 ? (
                                        <div className="p-4 text-center text-sm text-slate-500 italic">No walk-in offers right now. Create one in Coupons.</div>
                                    ) : (
                                        counterList.offers.map(offer => {
                                            const name = campaignLabel(offer);
                                            const isApply = offer.action === 'apply' && isCounterMechanic(offer.mechanic);
                                            return (
                                                <div
                                                    key={offer.id}
                                                    data-testid={`counter-offer-${offer.id}`}
                                                    className={`flex items-center justify-between gap-3 p-3 border-b last:border-0 ${offer.state === 'blocked' ? 'opacity-60' : ''}`}
                                                >
                                                    <div className="flex items-center gap-3 min-w-0">
                                                        <div className="w-8 h-8 shrink-0 rounded-full bg-indigo-100 text-indigo-600 flex items-center justify-center">
                                                            <Gift className="w-4 h-4" />
                                                        </div>
                                                        <span className="min-w-0">
                                                            <span className="block font-semibold text-slate-800 truncate">{name}</span>
                                                            {isApply && (
                                                                <span className="block text-xs text-slate-500">
                                                                    {mechanicLabel(offer.mechanic)} · {describeRules(offer.mechanic, offer.rules || {}, offer.target_tier)}
                                                                </span>
                                                            )}
                                                            {offer.state === 'blocked' && offer.reason && (
                                                                <span className="block text-xs text-amber-700" data-testid={`counter-reason-${offer.id}`}>{offer.reason}</span>
                                                            )}
                                                        </span>
                                                    </div>
                                                    {offer.state === 'ready' ? (
                                                        <Button
                                                            size="sm"
                                                            data-testid={`counter-act-${offer.id}`}
                                                            disabled={busyId !== null}
                                                            onClick={() => (isApply ? handleApplyCounterOffer(offer) : handleAllocateCoupon(offer))}
                                                        >
                                                            {isApply ? 'Apply' : 'Give coupon'}
                                                        </Button>
                                                    ) : offer.state === 'done' ? (
                                                        <span className="flex items-center gap-1 text-xs font-medium text-emerald-700 shrink-0" data-testid={`counter-done-${offer.id}`}>
                                                            <CheckCircle2 className="w-4 h-4" /> Done
                                                        </span>
                                                    ) : (
                                                        <Badge variant="secondary" className="shrink-0 pointer-events-none">Not now</Badge>
                                                    )}
                                                </div>
                                            );
                                        })
                                    )}
                                </div>
                            )}

                            <div className="w-full space-y-3">
                                {scannedUserId && (
                                    <Button onClick={onClose} className="w-full h-11" data-testid="counter-finish">
                                        Done
                                    </Button>
                                )}
                                <Button variant="outline" onClick={handleReset} className="w-full h-11">
                                    Scan Next Customer
                                </Button>
                            </div>
                        </div>
                    )}

                    {scanStatus === 'promo_done' && promoResult && (
                        <div className="flex flex-col items-center text-center animate-in zoom-in duration-300" data-testid="promo-done">
                            <div className="w-20 h-20 bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 rounded-full flex items-center justify-center mb-4">
                                <CheckCircle2 className="w-10 h-10" />
                            </div>
                            <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-1">Give the customer:</h3>
                            <p className="text-2xl font-bold text-emerald-700 mb-2">{campaignLabel(promoResult)}</p>
                            <p className="text-sm text-slate-500 mb-6">
                                {Number(promoResult.uses_left) > 0
                                    ? `${promoResult.uses_left} uses left on this promotion.`
                                    : 'That was the last use. The promotion has ended.'}
                            </p>
                            <Button variant="outline" onClick={handleReset} className="w-full h-11">
                                Next customer
                            </Button>
                        </div>
                    )}

                    {scanStatus === 'basket' && basketCheck?.kind === 'redeem' && (
                        <div className="flex flex-col items-center text-center" data-testid="basket-check">
                            <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-2">Check the basket</h3>
                            <p className="text-slate-600 mb-6 max-w-[280px]">{basketCheck.message}</p>
                            <div className="w-full space-y-2">
                                <Button className="w-full" onClick={confirmBasket}>Basket confirmed, redeem</Button>
                                <Button variant="outline" className="w-full" onClick={handleReset}>Cancel</Button>
                            </div>
                        </div>
                    )}

                    {scanStatus === 'error' && (
                        <div className="flex flex-col items-center text-center animate-in zoom-in duration-300">
                            <div className="w-20 h-20 bg-red-100 dark:bg-red-900/30 text-red-600 rounded-full flex items-center justify-center mb-4">
                                <XCircle className="w-10 h-10" />
                            </div>
                            <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-2">Scan Failed</h3>
                            <p className="text-slate-500 mb-6 max-w-[250px]">
                                {errorMessage}
                            </p>

                            <Button variant="outline" onClick={handleReset} className="w-full">
                                Try Again
                            </Button>
                        </div>
                    )}

                </div>
            </DialogContent>
        </Dialog>
    );
}
