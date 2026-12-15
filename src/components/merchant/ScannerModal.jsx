"use client";

import React, { useEffect, useState, useRef } from 'react';
import { Html5QrcodeScanner, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { CheckCircle2, Gift, XCircle, Scan, Keyboard } from 'lucide-react';
import { supabase } from '@/lib/supabaseClient';
import { parseScanInput, describeSkippedGader, campaignLabel, LEGACY_PASS_MESSAGE } from '@/lib/gaderPass';
import { useTagdeer } from '@/context/TagdeerContext';
import { isCounterMechanic, mechanicLabel, describeRules, stampProgress, offerOpenNow, offerHoursLabel } from '@/lib/loyaltyMechanics';
import { toast } from 'sonner';

export default function ScannerModal({ isOpen, onClose, businessId }) {
    const { user } = useTagdeer();
    const scannerRef = useRef(null);

    const [scanMode, setScanMode] = useState('qr'); // 'qr' or 'manual'
    const [otpCode, setOtpCode] = useState('');
    const [scanStatus, setScanStatus] = useState('scanning'); // scanning, processing, success, error
    const [scannedUserId, setScannedUserId] = useState(null);
    const [errorMessage, setErrorMessage] = useState('');
    const [showCoupons, setShowCoupons] = useState(false);
    const [scanResult, setScanResult] = useState(null);
    const [customer, setCustomer] = useState(null);
    // P4: a Buy X get Y redemption or counter offer waiting for the cashier to confirm the basket.
    const [basketCheck, setBasketCheck] = useState(null);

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
        if (data.points_awarded > 0) {
            toast.success(`Gader awarded! (+${data.points_awarded})`);
        } else if (!data.replay) {
            toast.message(describeSkippedGader(data.points_skipped_reason));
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
        setShowCoupons(false);
        setBasketCheck(null);
    };

    const handleAllocateCoupon = async (coupon) => {
        const couponName = campaignLabel(coupon);

        try {
            // Walk-in coupon: VIP_SCAN campaigns only, within 10 minutes of this scan, verified customers only.
            const { data, error } = await supabase.rpc('grant_direct_coupon', {
                p_campaign_id: coupon.id,
                p_target_user_id: scannedUserId,
                p_merchant_id: user?.id
            });

            if (error) throw error;
            if (!data.success) throw new Error(data.error);

            toast.success(`🎟️ Coupon "${couponName}" sent to ${data.user_name}'s coupons!`);
            onClose();
        } catch (err) {
            toast.error(err.message || "Failed to allocate coupon");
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
            onClose();
        } catch (err) {
            toast.error(err.message || 'Could not apply the offer');
        }
    };

    const confirmBasket = async () => {
        const pending = basketCheck;
        if (!pending) return;
        if (pending.kind === 'offer') return handleApplyCounterOffer(pending.program, true);
        setBasketCheck(null);
        setScanStatus('processing');
        try {
            await redeemSerial(pending.serial, true);
        } catch (err) {
            setErrorMessage(err.message || 'Failed to redeem the coupon.');
            setScanStatus('error');
        }
    };

    const [realCoupons, setRealCoupons] = useState([]);
    const [isLoadingCoupons, setIsLoadingCoupons] = useState(false);

    useEffect(() => {
        if (showCoupons && businessId) {
            const fetchCoupons = async () => {
                setIsLoadingCoupons(true);
                const { data, error } = await supabase
                    .from('merchant_coupons')
                    .select('*')
                    .eq('business_id', businessId)
                    .eq('status', 'active')
                    .eq('distribution_rule', 'VIP_SCAN')
                    .gt('remaining_quantity', 0);

                if (!error && data) {
                    // Stamp cards fill up by themselves on each scan, so they are not offered here.
                    setRealCoupons(data.filter(c => (c.mechanic || 'coupon') !== 'stamp_card'));
                }
                setIsLoadingCoupons(false);
            };
            fetchCoupons();
        }
    }, [showCoupons, businessId]);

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
                            </div>

                            {scanMode === 'qr' ? (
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

                            <div className="w-full space-y-3">
                                {!showCoupons ? (
                                    <>
                                        {scannedUserId && (
                                        <Button
                                            onClick={() => setShowCoupons(true)}
                                            disabled={customer && !customer.phone_verified}
                                            className="w-full bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white h-11"
                                        >
                                            <Gift className="w-4 h-4 mr-2" />
                                            Give walk-in offer
                                        </Button>
                                        )}

                                        <Button variant="outline" onClick={handleReset} className="w-full h-11">
                                            Scan Next Customer
                                        </Button>
                                    </>
                                ) : (
                                    <div className="w-full border rounded-xl overflow-hidden animate-in slide-in-from-bottom-2 duration-300 bg-slate-50/50">
                                        <div className="p-3 bg-slate-100 border-b text-sm font-semibold text-slate-700">
                                            Select walk-in campaign
                                        </div>
                                        {basketCheck?.kind === 'offer' && (
                                            <div className="p-3 border-b bg-amber-50 text-sm space-y-2" data-testid="basket-check">
                                                <p className="text-amber-800">{basketCheck.message}</p>
                                                <div className="flex gap-2">
                                                    <Button size="sm" onClick={confirmBasket}>Basket confirmed, apply</Button>
                                                    <Button size="sm" variant="outline" onClick={() => setBasketCheck(null)}>Cancel</Button>
                                                </div>
                                            </div>
                                        )}
                                        {isLoadingCoupons ? (
                                            <div className="p-6 text-center text-slate-500">Loading active coupons...</div>
                                        ) : realCoupons.length === 0 ? (
                                            <div className="p-6 text-center text-slate-500 italic">No active walk-in (Gader Card) campaigns. Create one in Coupons.</div>
                                        ) : (
                                            realCoupons.map(coupon => {
                                                const couponName = campaignLabel(coupon);
                                                // L1b: outside its hours the offer is shown but can't be applied (the server checks too).
                                                const closedNow = isCounterMechanic(coupon.mechanic) && !offerOpenNow(coupon.rules || {});
                                                return (
                                                    <button
                                                        key={coupon.id}
                                                        data-testid={`walk-in-${coupon.id}`}
                                                        disabled={closedNow}
                                                        onClick={() => (isCounterMechanic(coupon.mechanic) ? handleApplyCounterOffer(coupon) : handleAllocateCoupon(coupon))}
                                                        className="w-full flex items-center justify-between p-4 border-b last:border-0 hover:bg-indigo-50 transition-colors group disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-transparent"
                                                    >
                                                        <div className="flex items-center gap-3">
                                                            <div className="w-8 h-8 rounded-full bg-indigo-100 text-indigo-600 flex items-center justify-center group-hover:scale-110 transition-transform">
                                                                <Gift className="w-4 h-4" />
                                                            </div>
                                                            <span className="text-left">
                                                                <span className="block font-semibold text-slate-800">{couponName}</span>
                                                                {isCounterMechanic(coupon.mechanic) && (
                                                                    <span className="block text-xs text-slate-500">
                                                                        {mechanicLabel(coupon.mechanic)} · {describeRules(coupon.mechanic, coupon.rules || {}, coupon.target_tier)}
                                                                    </span>
                                                                )}
                                                                {closedNow && (
                                                                    <span className="block text-xs text-amber-700" data-testid={`walk-in-closed-${coupon.id}`}>
                                                                        Not now: runs {offerHoursLabel(coupon.rules || {})} Libya time
                                                                    </span>
                                                                )}
                                                            </span>
                                                        </div>
                                                        <Badge variant="secondary" className="bg-indigo-50 text-indigo-700 pointer-events-none">
                                                            {coupon.remaining_quantity} left
                                                        </Badge>
                                                    </button>
                                                );
                                            })
                                        )}
                                    </div>
                                )}
                            </div>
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
