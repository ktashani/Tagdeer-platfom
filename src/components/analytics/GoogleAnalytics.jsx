'use client';

import { useEffect, useState } from 'react';
import Script from 'next/script';
import {
    getMeasurementId,
    isExcludedBrowser,
    isTrackedLocation,
    readOptOutParam,
    setAnalyticsOptOut,
} from '@/lib/analytics';
import { getCookieDomain } from '@/lib/cookieDomain';

/**
 * Loads GA4 once for the public site. Page views (including client-side navigation)
 * come from GA4's enhanced measurement ("page changes based on browser history events").
 * Team and automated browsers are left out (see isExcludedBrowser).
 */
export default function GoogleAnalytics({ measurementId = getMeasurementId() }) {
    const [enabled, setEnabled] = useState(false);

    useEffect(() => {
        if (!measurementId || typeof window === 'undefined') return;
        const optOut = readOptOutParam(window.location.search);
        if (optOut !== null) setAnalyticsOptOut(optOut, { domain: getCookieDomain() });
        const excluded = isExcludedBrowser({
            cookie: document.cookie,
            webdriver: typeof navigator !== 'undefined' && navigator.webdriver === true,
        });
        setEnabled(!excluded && isTrackedLocation({ hostname: window.location.hostname, pathname: window.location.pathname }));
    }, [measurementId]);

    if (!measurementId || !enabled) return null;

    return (
        <>
            <Script
                id="tagdeer-ga4-src"
                src={`https://www.googletagmanager.com/gtag/js?id=${measurementId}`}
                strategy="afterInteractive"
            />
            <Script id="tagdeer-ga4" strategy="afterInteractive">{`
                window.dataLayer = window.dataLayer || [];
                function gtag(){dataLayer.push(arguments);}
                window.gtag = window.gtag || gtag;
                gtag('js', new Date());
                gtag('config', '${measurementId}', { allow_google_signals: false, allow_ad_personalization_signals: false });
            `}</Script>
        </>
    );
}
