'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import QRCode from 'react-qr-code';
import { X, RefreshCw } from 'lucide-react';
import { supabase } from '@/lib/supabaseClient';
import { getSignalFingerprint } from '@/lib/fingerprint';

// Passes live 5 minutes on the server; refresh a minute early.
export const GADER_PASS_REFRESH_MS = 4 * 60 * 1000;

export const GADER_PASS_BASE_URL = 'https://tagdeer.app/verify-user/p-';

/** Tier names follow the Gader thresholds used by the Gader Index engine. */
export function getGaderTierName(userGader = 0) {
    if (userGader >= 20000) return { name: 'VIP', icon: '💎', style: 'bg-purple-50 text-purple-700 border border-purple-200' };
    if (userGader >= 5000) return { name: 'Gold', icon: '🥇', style: 'bg-yellow-50 text-yellow-700 border border-yellow-200' };
    if (userGader >= 1000) return { name: 'Silver', icon: '🥈', style: 'bg-slate-50 text-slate-600 border border-slate-300' };
    return { name: 'Bronze', icon: '🥉', style: 'bg-amber-50 text-amber-700 border border-amber-200' };
}

/**
 * GaderPassModal — the user's Digital Gader Pass.
 *
 * The QR holds a random, single-use, 5-minute token issued by the server
 * (issue_gader_pass_token). Only staff of a business can scan it, and each
 * scan is recorded as a visit. The short code lets a cashier type it in.
 */
export function GaderPassModal({ user, lang, onClose }) {
    const isAr = lang === 'ar';
    const [pass, setPass] = useState(null); // { token, short_code, expires_at }
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const mounted = useRef(true);

    const issuePass = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const { data, error: rpcError } = await supabase.rpc('issue_gader_pass_token', {
                p_device_fingerprint: getSignalFingerprint(),
            });
            if (!mounted.current) return;
            if (rpcError || !data?.success) {
                setPass(null);
                setError(data?.error || rpcError?.message || (isAr ? 'تعذر إنشاء البطاقة' : 'Could not create your pass'));
                return;
            }
            setPass({ token: data.token, short_code: data.short_code, expires_at: data.expires_at });
        } catch (err) {
            if (mounted.current) {
                setPass(null);
                setError(err?.message || (isAr ? 'تعذر إنشاء البطاقة' : 'Could not create your pass'));
            }
        } finally {
            if (mounted.current) setLoading(false);
        }
    }, [isAr]);

    useEffect(() => {
        mounted.current = true;
        issuePass();
        const interval = setInterval(issuePass, GADER_PASS_REFRESH_MS);
        return () => {
            mounted.current = false;
            clearInterval(interval);
        };
    }, [issuePass, user?.id]);

    const tier = getGaderTierName(user?.gader || 0);
    const qrValue = pass ? `${GADER_PASS_BASE_URL}${pass.token}` : '';

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={onClose}>
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden relative border border-gray-100" onClick={e => e.stopPropagation()}>
                {/* Top Bar */}
                <div className="bg-gray-50 border-b border-gray-100 px-5 py-3 flex items-center justify-between">
                    <span className="text-sm font-semibold text-gray-600">{isAr ? 'بطاقة قَدِّر الرقمية' : 'Digital Gader Pass'}</span>
                    <button onClick={onClose} aria-label={isAr ? 'إغلاق' : 'Close'} className="text-gray-500 hover:text-gray-800 transition-colors">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Content */}
                <div className="flex flex-col items-center p-8">
                    {/* Tier Badge */}
                    <div className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-sm font-bold mb-6 ${tier.style}`}>
                        <span className="text-lg">{tier.icon}</span>
                        {tier.name}
                    </div>

                    {/* QR Code */}
                    <div className="p-4 bg-white border-2 border-dashed border-gray-200 rounded-xl min-h-[212px] min-w-[212px] flex items-center justify-center">
                        {qrValue ? (
                            <QRCode
                                value={qrValue}
                                size={180}
                                bgColor="#ffffff"
                                fgColor="#0f172a"
                                level="H"
                                data-testid="gader-pass-qr"
                            />
                        ) : error ? (
                            <div className="text-center">
                                <p className="text-sm text-red-600 mb-3" role="alert">{error}</p>
                                <button
                                    onClick={issuePass}
                                    disabled={loading}
                                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 px-3 py-1.5 rounded-lg"
                                >
                                    <RefreshCw className="w-4 h-4" />
                                    {isAr ? 'أعد المحاولة' : 'Try again'}
                                </button>
                            </div>
                        ) : (
                            <span className="text-sm text-gray-400">{isAr ? 'جارٍ التحميل…' : 'Loading…'}</span>
                        )}
                    </div>

                    {/* Short code for manual entry */}
                    {pass?.short_code && (
                        <div className="mt-4 text-center">
                            <div className="text-[11px] text-gray-400 mb-1">{isAr ? 'رمز الإدخال اليدوي' : 'Manual entry code'}</div>
                            <div className="font-mono text-2xl font-bold tracking-[0.35em] text-slate-800 bg-gray-50 px-4 py-1.5 rounded-md" data-testid="gader-pass-code">
                                {pass.short_code}
                            </div>
                        </div>
                    )}

                    {/* Footer Text */}
                    <p className="text-xs text-gray-400 mt-6 text-center">
                        {isAr
                            ? 'اعرض هذا الرمز للتاجر. صالح لمسحة واحدة ويتجدد تلقائياً كل بضع دقائق.'
                            : 'Show this to the business. It works for one scan and refreshes automatically every few minutes.'}
                    </p>
                </div>
            </div>
        </div>
    );
}
