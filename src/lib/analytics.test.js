import { describe, it, expect, vi, afterEach } from 'vitest';
import {
    getMeasurementId,
    isExcludedBrowser,
    isTrackedLocation,
    readOptOutParam,
    sanitizeParams,
    setAnalyticsOptOut,
    trackEvent,
} from './analytics';

describe('analytics helpers', () => {
    afterEach(() => {
        vi.unstubAllEnvs();
        delete window.gtag;
    });

    it('accepts only GA4 measurement ids', () => {
        expect(getMeasurementId('G-ABC123XYZ')).toBe('G-ABC123XYZ');
        expect(getMeasurementId(' g-abc123 ')).toBe('G-ABC123');
        expect(getMeasurementId('UA-12345-1')).toBeNull();
        expect(getMeasurementId("G-1');alert(1)//")).toBeNull();
        expect(getMeasurementId('')).toBeNull();
        expect(getMeasurementId(undefined)).toBeNull();
    });

    it('tracks the public site only', () => {
        expect(isTrackedLocation({ hostname: 'tagdeer.app', pathname: '/' })).toBe(true);
        expect(isTrackedLocation({ hostname: 'www.tagdeer.app', pathname: '/b/some-cafe' })).toBe(true);
        expect(isTrackedLocation({ hostname: 'staging.tagdeer.app', pathname: '/' })).toBe(false);
        expect(isTrackedLocation({ hostname: 'tagdeer-git-x.vercel.app', pathname: '/' })).toBe(false);
        expect(isTrackedLocation({ hostname: 'localhost', pathname: '/' })).toBe(false);
        expect(isTrackedLocation({ hostname: 'admin.tagdeer.app', pathname: '/' })).toBe(false);
        expect(isTrackedLocation({ hostname: 'merchant.tagdeer.app', pathname: '/' })).toBe(false);
        expect(isTrackedLocation({ hostname: 'tagdeer.app', pathname: '/admin/vote-audit' })).toBe(false);
        expect(isTrackedLocation({ hostname: 'tagdeer.app', pathname: '/merchant' })).toBe(false);
        expect(isTrackedLocation({ hostname: 'tagdeer.app', pathname: '/merchants-guide' })).toBe(true);
    });

    it('drops personal or oversized parameters', () => {
        expect(sanitizeParams({
            tagdeer_type: 'recommend',
            signed_in: true,
            count: 3,
            email: 'a@b.c',
            user_id: 'x',
            reason_text: 'hello',
            full_name: 'x',
            long_value: 'x'.repeat(200),
            'Bad-Key': 1,
            obj: { a: 1 },
        })).toEqual({ tagdeer_type: 'recommend', signed_in: true, count: 3 });
    });

    it('sends events to Tagdeer\'s property only, and is a no-op without gtag', () => {
        vi.stubEnv('NEXT_PUBLIC_GA_MEASUREMENT_ID', 'G-TEST1234');
        expect(trackEvent('tagdeer_given', { tagdeer_type: 'recommend' })).toBe(false);

        window.gtag = vi.fn();
        expect(trackEvent('tagdeer_given', { tagdeer_type: 'recommend', email: 'a@b.c' })).toBe(true);
        expect(window.gtag).toHaveBeenCalledWith('event', 'tagdeer_given', { tagdeer_type: 'recommend', send_to: 'G-TEST1234' });

        expect(trackEvent('Bad Name')).toBe(false);
    });

    it('does nothing without a measurement id', () => {
        vi.stubEnv('NEXT_PUBLIC_GA_MEASUREMENT_ID', '');
        window.gtag = vi.fn();
        expect(trackEvent('login', { method: 'email' })).toBe(false);
        expect(window.gtag).not.toHaveBeenCalled();
    });

    it('leaves out team and automated browsers', () => {
        expect(isExcludedBrowser({ cookie: '', webdriver: false })).toBe(false);
        expect(isExcludedBrowser({ cookie: '', webdriver: true })).toBe(true);
        expect(isExcludedBrowser({ cookie: 'a=b; tagdeer_no_analytics=1' })).toBe(true);
        expect(isExcludedBrowser({ cookie: 'tagdeer_no_analytics=0' })).toBe(false);
        expect(isExcludedBrowser({ cookie: 'xtagdeer_no_analytics=1' })).toBe(false);
    });

    it('reads the no_analytics switch from the URL', () => {
        expect(readOptOutParam('?no_analytics=1')).toBe(true);
        expect(readOptOutParam('?a=b&no_analytics=0')).toBe(false);
        expect(readOptOutParam('?no_analytics=yes')).toBeNull();
        expect(readOptOutParam('')).toBeNull();
    });

    it('sets and clears the opt-out cookie', () => {
        setAnalyticsOptOut(true);
        expect(isExcludedBrowser({ cookie: document.cookie })).toBe(true);
        setAnalyticsOptOut(false);
        expect(isExcludedBrowser({ cookie: document.cookie })).toBe(false);
    });
});
