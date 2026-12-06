'use client';

import React, { useState } from 'react';
import { MessageCircle, Link2, Check } from 'lucide-react';

/**
 * Viral share bar for Libya Guides — designed for Facebook & WhatsApp groups
 * so visitors share a guide and challenge friends to rank their favorite places.
 */
export default function GuideShareButton({ title, shareUrl, isRTL = true }) {
    const [copied, setCopied] = useState(false);

    const whatsappMessage = isRTL
        ? `📍 ${title}\nشارك تقديرك ورتّب أفضل الأماكن في ليبيا عبر مؤشر القَدْر:\n${shareUrl}`
        : `📍 ${title}\nShare your Tagdeer and help rank Libya's top spots via the Gader Index:\n${shareUrl}`;

    const whatsappHref = `https://wa.me/?text=${encodeURIComponent(whatsappMessage)}`;

    const handleCopy = async () => {
        try {
            await navigator.clipboard.writeText(shareUrl);
            setCopied(true);
            setTimeout(() => setCopied(false), 2500);
        } catch {
            // Clipboard fallback ignored safely
        }
    };

    return (
        <div className="flex flex-wrap items-center gap-2.5">
            <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-sm shadow-sm transition-colors"
            >
                <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{isRTL ? 'شارك الدليل على واتساب' : 'Share on WhatsApp'}</span>
            </a>
            <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white border border-white/25 font-bold text-sm backdrop-blur-sm transition-colors"
            >
                {copied ? (
                    <>
                        <Check className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
                        <span>{isRTL ? 'تم نسخ الرابط!' : 'Link Copied!'}</span>
                    </>
                ) : (
                    <>
                        <Link2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>{isRTL ? 'نسخ رابط الدليل' : 'Copy Guide Link'}</span>
                    </>
                )}
            </button>
        </div>
    );
}
