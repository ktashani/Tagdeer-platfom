'use client';

import { useState } from 'react';
import { Share2, Check } from 'lucide-react';
import { trackEvent, ANALYTICS_EVENTS } from '@/lib/analytics';

/**
 * Builds a pre-filled WhatsApp share URL with authentic Tagdeer Protocol copy.
 */
export function buildWhatsAppShareUrl({ businessName, url, gaderScore = null, lang = 'ar' }) {
    const scorePartAr = gaderScore !== null && gaderScore !== undefined ? ` (مؤشر القَدْر: ${gaderScore}%)` : '';
    const scorePartEn = gaderScore !== null && gaderScore !== undefined ? ` (Gader Index: ${gaderScore}%)` : '';

    const message =
        lang === 'ar'
            ? `شوف تقييمات ${businessName}${scorePartAr} على منصة تقدير — أعطيهم تقديرك، واكسب قدرك:\n${url}`
            : `Check out ${businessName}${scorePartEn} on Tagdeer — Give your Tagdeer and earn Gader rewards:\n${url}`;

    return `https://wa.me/?text=${encodeURIComponent(message)}`;
}

export default function WhatsAppShareButton({
    businessName,
    shareUrl,
    gaderScore = null,
    lang = 'ar',
    compact = false,
}) {
    const [copied, setCopied] = useState(false);
    const isAr = lang === 'ar';

    const resolvedUrl =
        shareUrl ||
        (typeof window !== 'undefined' ? window.location.href : 'https://tagdeer.app');

    const waHref = buildWhatsAppShareUrl({
        businessName,
        url: resolvedUrl,
        gaderScore,
        lang,
    });

    const handleCopy = async () => {
        try {
            await navigator.clipboard?.writeText(resolvedUrl);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        } catch {
            // Clipboard unavailable
        }
    };

    return (
        <div className="inline-flex items-center gap-2">
            <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => trackEvent(ANALYTICS_EVENTS.SHARE, { method: 'whatsapp', content_type: 'business' })}
                className={`inline-flex items-center gap-2 rounded-full bg-[#25D366] hover:bg-[#1ebe5d] text-white font-bold shadow-sm transition-all ${
                    compact ? 'px-3 py-1.5 text-xs' : 'px-4 py-2 text-sm'
                }`}
            >
                <Share2 className={compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
                <span>{isAr ? 'شارك عبر واتساب' : 'Share on WhatsApp'}</span>
            </a>

            <button
                type="button"
                onClick={handleCopy}
                aria-label={isAr ? 'نسخ الرابط' : 'Copy link'}
                className={`inline-flex items-center gap-1.5 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-emerald-400 hover:text-emerald-600 font-semibold transition-all ${
                    compact ? 'px-2.5 py-1.5 text-xs' : 'px-3 py-2 text-xs'
                }`}
            >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : null}
                <span>
                    {copied
                        ? isAr ? 'تم النسخ' : 'Copied'
                        : isAr ? 'نسخ الرابط' : 'Copy Link'}
                </span>
            </button>
        </div>
    );
}
