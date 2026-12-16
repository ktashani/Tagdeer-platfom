'use client';

import { useState, useRef } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { X, Printer, Download, Copy, Check, QrCode, ShieldCheck, Image as ImageIcon, MessageCircle, Share2 } from 'lucide-react';
import { getSiteUrl } from '@/lib/seo';
import { trackEvent, ANALYTICS_EVENTS } from '@/lib/analytics';

const KIT_CAMPAIGN = 'merchant_kit';

// Where each link from the kit is used. Google Analytics reads these tags, so
// visits from a printed QR, a WhatsApp share or a copied link show apart.
const CHANNEL_TAGS = {
    qr: { utm_source: 'qr', utm_medium: 'print' },
    whatsapp: { utm_source: 'whatsapp', utm_medium: 'social' },
    facebook: { utm_source: 'facebook', utm_medium: 'social' },
    link: { utm_source: 'merchant', utm_medium: 'link' },
};

function storefrontPath(business) {
    const slug = business?.storefront?.slug || business?.slug;
    if (slug) return { path: `/b/${slug}`, params: [] };
    const name = business?.name || '';
    return name
        ? { path: '/discover', params: [['q', name]] }
        : { path: '/discover', params: [] };
}

function withParams(base, params) {
    if (!params.length) return base;
    const qs = params.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
    return `${base}?${qs}`;
}

/**
 * The short public address of a merchant's page, printed under the QR so a
 * customer can type it (no tracking tags).
 */
export function buildMerchantDisplayUrl(business) {
    const { path, params } = storefrontPath(business);
    return withParams(`${getSiteUrl()}${path}`, params);
}

/**
 * The link a merchant shares from the kit. `channel` is one of qr, whatsapp,
 * facebook or link. The QR adds vote=true so a customer standing in the shop
 * lands on the rating box. Every link carries tags for Google Analytics; the
 * page's canonical tag still points to the plain address.
 */
export function buildMerchantShareUrl(business, channel = 'link') {
    const { path, params } = storefrontPath(business);
    const tags = CHANNEL_TAGS[channel] || CHANNEL_TAGS.link;
    const all = [...params];
    if (channel === 'qr' && path.startsWith('/b/')) all.push(['vote', 'true']);
    all.push(['utm_source', tags.utm_source], ['utm_medium', tags.utm_medium], ['utm_campaign', KIT_CAMPAIGN]);
    return withParams(`${getSiteUrl()}${path}`, all);
}

/**
 * Builds the public consumer URL encoded inside a merchant's in-store QR standee.
 */
export function buildMerchantQrUrl(business) {
    return buildMerchantShareUrl(business, 'qr');
}

/** A message a merchant sends to customers, asking them to rate the place. */
export function buildMerchantShareMessage(business, lang = 'ar', url = '') {
    const name = business?.name || '';
    const text =
        lang === 'ar'
            ? `قيّمونا على تقدير: شاركونا تقديركم لـ ${name}، واكسبوا قَدْر وكوبونات مكافأة.`
            : `Rate us on Tagdeer: share your Tagdeer for ${name} and earn Gader and reward coupons.`;
    return url ? `${text}\n${url}` : text;
}

export function buildMerchantWhatsAppUrl(business, lang = 'ar') {
    const message = buildMerchantShareMessage(business, lang, buildMerchantShareUrl(business, 'whatsapp'));
    return `https://wa.me/?text=${encodeURIComponent(message)}`;
}

export function buildMerchantFacebookUrl(business) {
    return `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(buildMerchantShareUrl(business, 'facebook'))}`;
}

const POSTER_TEXT = {
    ar: {
        title: 'أعطيهم تقديرك، واكسب قَدْرك',
        subtitle: 'امسح الكود وشاركنا تقديرك لتكسب قَدْرك وكوبونات مكافأة',
        printSubtitle: 'امسح الكود وشاركنا تقديرك لتجربتك معنا وتكسب قَدْرك وكوبونات مكافأة',
        comment: 'اكتب تعليقاً مفصّلاً عن تجربتك واكسب قَدْراً إضافياً',
        footer: 'مدعوم بواسطة منصة تقدير • tagdeer.app',
    },
    en: {
        title: 'Give Your Tagdeer, Earn Your Gader',
        subtitle: 'Scan to leave your verified Tagdeer and earn Gader rewards',
        printSubtitle: 'Scan the QR code to share your verified Tagdeer and unlock Gader rewards',
        comment: 'Write a detailed comment about your visit for extra Gader',
        footer: 'Powered by Tagdeer Libya • tagdeer.app',
    },
};

const UI_TEXT = {
    ar: {
        dialog: 'مجموعة كود QR للمتجر',
        heading: 'مجموعة كود QR للمتجر',
        subheading: 'اطبعه للطاولات والكاشير والتغليف، أو شارك الرابط مع زبائنك',
        close: 'إغلاق مجموعة QR',
        posterLang: 'لغة الملصق',
        print: 'اطبع الملصق',
        png: 'تنزيل صورة PNG',
        svg: 'تنزيل SVG',
        copy: 'نسخ الرابط',
        copied: 'تم النسخ',
        shareHeading: 'شارك مع زبائنك',
        whatsapp: 'واتساب',
        facebook: 'فيسبوك',
        more: 'مشاركة',
    },
    en: {
        dialog: 'Printable Merchant QR Kit',
        heading: 'In-Store QR Standee Kit',
        subheading: 'Print for tables, cashiers, or packaging, or share the link with your customers',
        close: 'Close QR Kit',
        posterLang: 'Poster Language',
        print: 'Print Standee',
        png: 'Download PNG',
        svg: 'Download SVG',
        copy: 'Copy Link',
        copied: 'Copied',
        shareHeading: 'Share with your customers',
        whatsapp: 'WhatsApp',
        facebook: 'Facebook',
        more: 'Share',
    },
};

function fileSafeName(business) {
    return (business?.storefront?.slug || business?.slug || business?.name || 'tagdeer-qr')
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'tagdeer-qr';
}

export default function PrintableQrKitModal({ isOpen, onClose, business, lang = 'en' }) {
    const [posterLang, setPosterLang] = useState('ar');
    const [copied, setCopied] = useState(false);
    const qrContainerRef = useRef(null);

    if (!isOpen || !business) return null;

    const ui = UI_TEXT[lang === 'ar' ? 'ar' : 'en'];
    const uiDir = lang === 'ar' ? 'rtl' : 'ltr';
    const isAr = posterLang === 'ar';
    const poster = POSTER_TEXT[isAr ? 'ar' : 'en'];
    const targetUrl = buildMerchantQrUrl(business);
    const displayUrl = buildMerchantDisplayUrl(business);
    const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

    const track = (method) => {
        trackEvent(ANALYTICS_EVENTS.SHARE, { method, content_type: 'merchant_kit' });
    };

    const handleCopy = async () => {
        try {
            await navigator.clipboard?.writeText(buildMerchantShareUrl(business, 'link'));
            setCopied(true);
            track('copy_link');
            setTimeout(() => setCopied(false), 2000);
        } catch {
            // Clipboard unavailable
        }
    };

    const handleNativeShare = async () => {
        try {
            await navigator.share({
                title: business.name,
                text: buildMerchantShareMessage(business, lang),
                url: buildMerchantShareUrl(business, 'link'),
            });
            track('native');
        } catch {
            // Share sheet closed
        }
    };

    const qrSvgString = () => {
        const svgEl = qrContainerRef.current?.querySelector('svg');
        return svgEl ? new XMLSerializer().serializeToString(svgEl) : '';
    };

    const triggerDownload = (href, filename) => {
        const a = document.createElement('a');
        a.href = href;
        a.download = filename;
        a.click();
    };

    const handleDownloadSvg = () => {
        const svgString = qrSvgString();
        if (!svgString) return;
        const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        triggerDownload(url, `${fileSafeName(business)}-tagdeer-qr.svg`);
        URL.revokeObjectURL(url);
        track('download_svg');
    };

    // A large PNG with a white border, which print shops and WhatsApp accept.
    const handleDownloadPng = () => {
        const svgString = qrSvgString();
        if (!svgString) return;
        const size = 1200;
        const margin = 80;
        const img = new window.Image();
        const svgUrl = URL.createObjectURL(new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' }));
        img.onload = () => {
            const canvas = document.createElement('canvas');
            canvas.width = size;
            canvas.height = size;
            const ctx = canvas.getContext('2d');
            if (!ctx) {
                URL.revokeObjectURL(svgUrl);
                return;
            }
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, size, size);
            ctx.drawImage(img, margin, margin, size - margin * 2, size - margin * 2);
            URL.revokeObjectURL(svgUrl);
            triggerDownload(canvas.toDataURL('image/png'), `${fileSafeName(business)}-tagdeer-qr.png`);
            track('download_png');
        };
        img.onerror = () => URL.revokeObjectURL(svgUrl);
        img.src = svgUrl;
    };

    const handlePrint = () => {
        const svgMarkup = qrSvgString();
        const win = window.open('', '_blank', 'width=680,height=900');
        if (!win) {
            window.print?.();
            return;
        }
        const escapeHtml = (value) =>
            String(value || '')
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;');
        const safeBusinessName = escapeHtml(business.name);
        const dir = isAr ? 'rtl' : 'ltr';
        track('print');

        win.document.write(`<!doctype html>
<html dir="${dir}">
<head>
<meta charset="utf-8" />
<title>Tagdeer QR Kit — ${safeBusinessName}</title>
<style>
  body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; background: #ffffff; display: flex; align-items: center; justify-content: center; min-height: 100vh; }
  .card { width: 480px; border: 3px solid #0f172a; border-radius: 28px; padding: 40px 32px; text-align: center; }
  .badge { display: inline-block; background: #059669; color: #ffffff; font-weight: 800; padding: 6px 18px; border-radius: 999px; font-size: 14px; margin-bottom: 18px; }
  h1 { margin: 0 0 8px; font-size: 28px; color: #0f172a; }
  h2 { margin: 0 0 12px; font-size: 20px; color: #059669; }
  p { margin: 0 0 16px; font-size: 14px; color: #475569; line-height: 1.6; }
  .comment { margin: 0 0 24px; font-size: 13px; font-weight: 700; color: #047857; }
  .qr { display: inline-flex; padding: 20px; border: 2px dashed #cbd5e1; border-radius: 20px; background: #ffffff; }
  .url { margin-top: 18px; font-family: monospace; font-size: 13px; color: #475569; word-break: break-all; }
  .footer { margin-top: 24px; padding-top: 16px; border-top: 1px solid #e2e8f0; font-size: 12px; font-weight: 700; color: #0f172a; }
</style>
</head>
<body>
  <div class="card">
    <div class="badge">Tagdeer • تقدير</div>
    <h1>${safeBusinessName}</h1>
    <h2>${poster.title}</h2>
    <p>${poster.printSubtitle}</p>
    <p class="comment">${poster.comment}</p>
    <div class="qr">${svgMarkup}</div>
    <div class="url" dir="ltr">${escapeHtml(displayUrl.replace(/^https?:\/\//, ''))}</div>
    <div class="footer">${poster.footer}</div>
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
            aria-label={ui.dialog}
        >
            <div
                dir={uiDir}
                className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-lg w-full max-h-[92vh] overflow-y-auto animate-in zoom-in-95 duration-200"
            >
                {/* Modal Header */}
                <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                        <QrCode className="w-5 h-5 text-emerald-400" />
                        <div>
                            <h2 className="font-bold text-base">{ui.heading}</h2>
                            <p className="text-[11px] text-slate-400">{ui.subheading}</p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label={ui.close}
                        className="p-1.5 rounded-full hover:bg-slate-800 text-slate-400 hover:text-white transition-colors"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Language Toggle */}
                <div className="px-6 pt-4 flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-500">{ui.posterLang}</span>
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
                            <p className="text-sm font-bold text-emerald-700 mt-1">{poster.title}</p>
                            <p className="text-xs text-slate-500 mt-1 max-w-xs mx-auto">{poster.subtitle}</p>
                            <p className="text-xs font-bold text-emerald-800 mt-2 max-w-xs mx-auto">{poster.comment}</p>
                        </div>

                        <div
                            ref={qrContainerRef}
                            className="inline-flex p-4 bg-white rounded-2xl border-2 border-dashed border-slate-300 shadow-sm"
                        >
                            <QRCodeSVG value={targetUrl} size={184} level="H" includeMargin={false} />
                        </div>

                        <p dir="ltr" className="text-xs font-mono text-slate-500 break-all">
                            {displayUrl.replace(/^https?:\/\//, '')}
                        </p>
                    </div>
                </div>

                {/* Print and download */}
                <div className="px-6 flex flex-wrap gap-2.5">
                    <button
                        type="button"
                        onClick={handlePrint}
                        className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm transition-colors"
                    >
                        <Printer className="w-4 h-4" />
                        {ui.print}
                    </button>
                    <button
                        type="button"
                        onClick={handleDownloadPng}
                        className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm transition-colors"
                    >
                        <ImageIcon className="w-4 h-4" />
                        {ui.png}
                    </button>
                    <button
                        type="button"
                        onClick={handleDownloadSvg}
                        className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold text-sm transition-colors"
                    >
                        <Download className="w-4 h-4" />
                        {ui.svg}
                    </button>
                </div>

                {/* Share with customers */}
                <div className="px-6 pt-5 pb-6">
                    <p className="text-xs font-semibold text-slate-500 mb-2">{ui.shareHeading}</p>
                    <div className="flex flex-wrap gap-2.5">
                        <a
                            href={buildMerchantWhatsAppUrl(business, lang === 'ar' ? 'ar' : 'en')}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => track('whatsapp')}
                            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#25D366] hover:bg-[#1ebe5b] text-white font-bold text-sm transition-colors"
                        >
                            <MessageCircle className="w-4 h-4" />
                            {ui.whatsapp}
                        </a>
                        <a
                            href={buildMerchantFacebookUrl(business)}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => track('facebook')}
                            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#1877F2] hover:bg-[#1468d8] text-white font-bold text-sm transition-colors"
                        >
                            <Share2 className="w-4 h-4" />
                            {ui.facebook}
                        </a>
                        {canNativeShare && (
                            <button
                                type="button"
                                onClick={handleNativeShare}
                                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold text-sm transition-colors"
                            >
                                <Share2 className="w-4 h-4" />
                                {ui.more}
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={handleCopy}
                            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold text-sm transition-colors"
                        >
                            {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                            {copied ? ui.copied : ui.copy}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
