'use client';

import { useState, useRef } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { X, Printer, Download, Copy, Check, QrCode, ShieldCheck } from 'lucide-react';
import { getSiteUrl } from '@/lib/seo';

/**
 * Builds the public consumer URL encoded inside a merchant's in-store QR standee.
 */
export function buildMerchantQrUrl(business) {
    const siteUrl = getSiteUrl();
    const slug = business?.storefront?.slug || business?.slug;
    if (slug) {
        return `${siteUrl}/b/${slug}?vote=true`;
    }
    const name = business?.name || '';
    return name
        ? `${siteUrl}/discover?q=${encodeURIComponent(name)}`
        : `${siteUrl}/discover`;
}

export default function PrintableQrKitModal({ isOpen, onClose, business }) {
    const [posterLang, setPosterLang] = useState('ar');
    const [copied, setCopied] = useState(false);
    const qrContainerRef = useRef(null);

    if (!isOpen || !business) return null;

    const isAr = posterLang === 'ar';
    const targetUrl = buildMerchantQrUrl(business);

    const handleCopy = async () => {
        try {
            await navigator.clipboard?.writeText(targetUrl);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        } catch {
            // Clipboard unavailable
        }
    };

    const handleDownloadSvg = () => {
        const svgEl = qrContainerRef.current?.querySelector('svg');
        if (!svgEl) return;
        const serializer = new XMLSerializer();
        const svgString = serializer.serializeToString(svgEl);
        const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        const safeName = (business.storefront?.slug || business.name || 'tagdeer-qr')
            .toLowerCase()
            .replace(/[^a-z0-9-]+/g, '-');
        a.download = `${safeName}-tagdeer-qr.svg`;
        a.click();
        URL.revokeObjectURL(url);
    };

    const handlePrint = () => {
        const svgEl = qrContainerRef.current?.querySelector('svg');
        const svgMarkup = svgEl ? new XMLSerializer().serializeToString(svgEl) : '';
        const win = window.open('', '_blank', 'width=680,height=900');
        if (!win) {
            window.print?.();
            return;
        }
        const safeBusinessName = String(business.name || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
        const dir = isAr ? 'rtl' : 'ltr';
        const title = isAr ? 'أعطيهم تقديرك، واكسب قَدْرك' : 'Give Your Tagdeer, Earn Your Gader';
        const subtitle = isAr
            ? 'امسح الكود لتقييم تجربتك معنا والحصول على نقاط قَدْر وكوبونات مكافأة'
            : 'Scan the QR code to share your verified Tagdeer and unlock Gader rewards';
        const footer = isAr ? 'مدعوم بواسطة منصة تقدير • tagdeer.app' : 'Powered by Tagdeer Libya • tagdeer.app';

        win.document.write(`<!doctype html>
<html dir="${dir}">
<head>
<meta charset="utf-8" />
<title>Tagdeer QR Kit — ${safeBusinessName}</title>
<style>
  body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; background: #ffffff; display: flex; align-items: center; justify-content: center; min-height: 100vh; }
  .card { width: 480px; border: 3px solid #0f172a; border-radius: 28px; padding: 40px 32px; text-align: center; }
  .badge { display: inline-block; background: #10b981; color: #ffffff; font-weight: 800; padding: 6px 18px; border-radius: 999px; font-size: 14px; margin-bottom: 18px; }
  h1 { margin: 0 0 8px; font-size: 28px; color: #0f172a; }
  h2 { margin: 0 0 12px; font-size: 20px; color: #059669; }
  p { margin: 0 0 24px; font-size: 14px; color: #475569; line-height: 1.6; }
  .qr { display: inline-flex; padding: 20px; border: 2px dashed #cbd5e1; border-radius: 20px; background: #ffffff; }
  .url { margin-top: 18px; font-family: monospace; font-size: 12px; color: #64748b; word-break: break-all; }
  .footer { margin-top: 24px; padding-top: 16px; border-top: 1px solid #e2e8f0; font-size: 12px; font-weight: 700; color: #0f172a; }
</style>
</head>
<body>
  <div class="card">
    <div class="badge">Tagdeer • تقدير</div>
    <h1>${safeBusinessName}</h1>
    <h2>${title}</h2>
    <p>${subtitle}</p>
    <div class="qr">${svgMarkup}</div>
    <div class="url">${targetUrl}</div>
    <div class="footer">${footer}</div>
  </div>
  <script>window.onload = function(){ window.print(); };</script>
</body>
</html>`);
        win.document.close();
    };

    return (
        <div
            className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Printable Merchant QR Kit"
        >
            <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-lg w-full overflow-hidden animate-in zoom-in-95 duration-200">
                {/* Modal Header */}
                <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                        <QrCode className="w-5 h-5 text-emerald-400" />
                        <div>
                            <h2 className="font-bold text-base">In-Store QR Standee Kit</h2>
                            <p className="text-[11px] text-slate-400">Print for tables, cashiers, or packaging</p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close QR Kit"
                        className="p-1.5 rounded-full hover:bg-slate-800 text-slate-400 hover:text-white transition-colors"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Language Toggle */}
                <div className="px-6 pt-4 flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-500">Poster Language</span>
                    <div className="inline-flex bg-slate-100 rounded-lg p-1 text-xs font-bold">
                        <button
                            type="button"
                            onClick={() => setPosterLang('ar')}
                            className={`px-3 py-1 rounded-md transition-colors ${
                                isAr ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
                            }`}
                        >
                            العربية
                        </button>
                        <button
                            type="button"
                            onClick={() => setPosterLang('en')}
                            className={`px-3 py-1 rounded-md transition-colors ${
                                !isAr ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
                            }`}
                        >
                            English
                        </button>
                    </div>
                </div>

                {/* Standee Preview */}
                <div className="p-6">
                    <div
                        dir={isAr ? 'rtl' : 'ltr'}
                        className="border-2 border-slate-900 rounded-2xl p-6 text-center bg-gradient-to-b from-emerald-50/60 to-white space-y-4"
                    >
                        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-600 text-white text-xs font-bold">
                            <ShieldCheck className="w-3.5 h-3.5" />
                            <span>Tagdeer • تقدير</span>
                        </div>

                        <div>
                            <h3 className="text-xl font-black text-slate-900">{business.name}</h3>
                            <p className="text-sm font-bold text-emerald-700 mt-1">
                                {isAr ? 'أعطيهم تقديرك، واكسب قَدْرك' : 'Give Your Tagdeer, Earn Your Gader'}
                            </p>
                            <p className="text-xs text-slate-500 mt-1 max-w-xs mx-auto">
                                {isAr
                                    ? 'امسح الكود وشاركنا تقديرك لتكسب نقاط قَدْر وكوبونات مكافأة'
                                    : 'Scan to leave your verified Tagdeer and earn Gader rewards'}
                            </p>
                        </div>

                        <div
                            ref={qrContainerRef}
                            className="inline-flex p-4 bg-white rounded-2xl border-2 border-dashed border-slate-300 shadow-sm"
                        >
                            <QRCodeSVG value={targetUrl} size={184} level="H" includeMargin={false} />
                        </div>

                        <p dir="ltr" className="text-[11px] font-mono text-slate-400 break-all">
                            {targetUrl}
                        </p>
                    </div>
                </div>

                {/* Action Buttons */}
                <div className="px-6 pb-6 flex flex-wrap gap-2.5">
                    <button
                        type="button"
                        onClick={handlePrint}
                        className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm transition-colors"
                    >
                        <Printer className="w-4 h-4" />
                        Print Standee
                    </button>
                    <button
                        type="button"
                        onClick={handleDownloadSvg}
                        className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm transition-colors"
                    >
                        <Download className="w-4 h-4" />
                        Download SVG
                    </button>
                    <button
                        type="button"
                        onClick={handleCopy}
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold text-sm transition-colors"
                    >
                        {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                        {copied ? 'Copied' : 'Copy Link'}
                    </button>
                </div>
            </div>
        </div>
    );
}
