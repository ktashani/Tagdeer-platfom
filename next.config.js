import { withSentryConfig } from "@sentry/nextjs";

const CONTENT_SECURITY_POLICY = [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' https://connect.facebook.net https://www.googletagmanager.com https://www.google-analytics.com https://va.vercel-scripts.com",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "img-src 'self' data: blob: https://*.supabase.co https://*.r2.dev https://*.r2.cloudflarestorage.com https://www.facebook.com https://www.google-analytics.com https://*.google-analytics.com https://www.googletagmanager.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://*.r2.cloudflarestorage.com https://*.ingest.sentry.io https://*.ingest.us.sentry.io https://*.ingest.de.sentry.io https://www.google-analytics.com https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com https://connect.facebook.net https://va.vercel-scripts.com",
    "frame-src 'self' https://www.instagram.com https://www.facebook.com",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "upgrade-insecure-requests",
].join('; ');

/** @type {import('next').NextConfig} */
const nextConfig = {
    reactStrictMode: true,
    images: {
        remotePatterns: [
            { protocol: 'https', hostname: '**.r2.dev' },
            { protocol: 'https', hostname: '**.supabase.co' },
        ],
    },
    async headers() {
        return [
            {
                source: '/(.*)',
                headers: [
                    { key: 'Content-Security-Policy', value: CONTENT_SECURITY_POLICY },
                    { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
                    { key: 'X-Frame-Options', value: 'DENY' },
                    { key: 'X-Content-Type-Options', value: 'nosniff' },
                    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
                    { key: 'Permissions-Policy', value: 'camera=(self), microphone=(), geolocation=(self)' },
                ],
            },
            {
                source: '/site.webmanifest',
                headers: [
                    { key: 'Content-Type', value: 'application/manifest+json; charset=utf-8' },
                    { key: 'Cache-Control', value: 'public, max-age=3600' },
                ],
            },
            {
                source: '/merchant.webmanifest',
                headers: [
                    { key: 'Content-Type', value: 'application/manifest+json; charset=utf-8' },
                    { key: 'Cache-Control', value: 'public, max-age=3600' },
                ],
            },
            {
                source: '/admin.webmanifest',
                headers: [
                    { key: 'Content-Type', value: 'application/manifest+json; charset=utf-8' },
                    { key: 'Cache-Control', value: 'public, max-age=3600' },
                ],
            },
            {
                source: '/sw.js',
                headers: [
                    { key: 'Content-Type', value: 'application/javascript; charset=utf-8' },
                    { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
                    { key: 'Content-Security-Policy', value: "default-src 'self'; script-src 'self'" },
                ],
            },
        ];
    },
};

export default withSentryConfig(nextConfig, {
    // Suppresses all Sentry build-time logs
    silent: true,

    // Upload source maps to Sentry for debugging
    // Requires SENTRY_AUTH_TOKEN, SENTRY_ORG, SENTRY_PROJECT env vars
    // These are only needed during the build step on CI/CD
    org: process.env.SENTRY_ORG || "tagdeer",
    project: process.env.SENTRY_PROJECT || "tagdeer-platform",

    // Hides source maps from clients in production
    hideSourceMaps: true,
});
