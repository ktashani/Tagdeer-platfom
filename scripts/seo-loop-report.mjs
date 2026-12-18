#!/usr/bin/env node
/**
 * Headless Google Search Console + GA4 weekly SEO loop script (zero npm deps).
 *
 * Uses a Google Cloud Service Account JSON key (never committed to git) via
 * native Node crypto (RS256 JWT) + fetch against official Google REST APIs.
 *
 * Usage:
 *   node scripts/seo-loop-report.mjs [--days 28] [--sync-key-events] [--out report.md]
 *
 * Environment:
 *   GOOGLE_APPLICATION_CREDENTIALS  Path to service account JSON (default: ~/.config/tagdeer/gsc-ga4-sa.json)
 *   GSC_SITE_URL                    Search Console property (default: sc-domain:tagdeer.app)
 *   GA4_PROPERTY_ID                 Numeric GA4 property ID (default: 569752115)
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
    TARGET_KEY_EVENTS,
    classifyKeyEvents,
    formatSeoLoopMarkdown,
} from '../src/lib/seoLoop.js';

const DEFAULT_SA_PATH = path.join(os.homedir(), '.config', 'tagdeer', 'gsc-ga4-sa.json');
const SITE_URL = process.env.GSC_SITE_URL || 'sc-domain:tagdeer.app';
const GA4_PROPERTY_ID = process.env.GA4_PROPERTY_ID || '569752115';

function parseArgs(argv) {
    const opts = { days: 28, syncKeyEvents: false, out: null };
    for (let i = 0; i < argv.length; i++) {
        const a = argv[i];
        if (a === '--days' && argv[i + 1]) {
            opts.days = Math.max(1, Math.min(90, Number(argv[++i]) || 28));
        } else if (a === '--sync-key-events') {
            opts.syncKeyEvents = true;
        } else if (a === '--out' && argv[i + 1]) {
            opts.out = argv[++i];
        }
    }
    return opts;
}

function base64url(input) {
    return Buffer.from(input)
        .toString('base64')
        .replace(/=/g, '')
        .replace(/\+/g, '-')
        .replace(/\//g, '_');
}

async function getAccessToken(sa, scopes) {
    const now = Math.floor(Date.now() / 1000);
    const header = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
    const payload = base64url(
        JSON.stringify({
            iss: sa.client_email,
            scope: scopes.join(' '),
            aud: sa.token_uri || 'https://oauth2.googleapis.com/token',
            exp: now + 3600,
            iat: now,
        })
    );
    const unsigned = `${header}.${payload}`;
    const signer = crypto.createSign('RSA-SHA256');
    signer.update(unsigned);
    const signature = base64url(signer.sign(sa.private_key));

    const res = await fetch(sa.token_uri || 'https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
            grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
            assertion: `${unsigned}.${signature}`,
        }),
    });
    const data = await res.json();
    if (!res.ok || !data.access_token) {
        throw new Error(`Google OAuth token exchange failed (${res.status}): ${data.error_description || data.error || 'unknown'}`);
    }
    return data.access_token;
}

function isoDate(daysAgo) {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() - daysAgo);
    return d.toISOString().slice(0, 10);
}

async function fetchSearchConsole(token, siteUrl, days) {
    const encoded = encodeURIComponent(siteUrl);
    const base = `https://searchconsole.googleapis.com/webmasters/v3/sites/${encoded}`;
    const startDate = isoDate(days + 2);
    const endDate = isoDate(2);

    const [qRes, smRes] = await Promise.all([
        fetch(`${base}/searchAnalytics/query`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({
                startDate,
                endDate,
                dimensions: ['query'],
                rowLimit: 100,
            }),
        }),
        fetch(`${base}/sitemaps`, {
            headers: { Authorization: `Bearer ${token}` },
        }),
    ]);

    if (!qRes.ok) {
        const err = await qRes.text();
        throw new Error(`Search Console query failed (${qRes.status}): ${err.slice(0, 300)}`);
    }
    const qJson = await qRes.json();
    const smJson = smRes.ok ? await smRes.json() : { sitemap: [] };

    const queries = (qJson.rows || []).map((r) => ({
        key: r.keys?.[0] || '',
        clicks: r.clicks || 0,
        impressions: r.impressions || 0,
        ctr: r.ctr || 0,
        position: r.position || 0,
    }));

    const totalClicks = queries.reduce((s, r) => s + r.clicks, 0);
    const totalImpressions = queries.reduce((s, r) => s + r.impressions, 0);
    const weightedPos =
        totalImpressions > 0
            ? queries.reduce((s, r) => s + r.position * r.impressions, 0) / totalImpressions
            : 0;

    return {
        totals: {
            clicks: totalClicks,
            impressions: totalImpressions,
            ctr: totalImpressions > 0 ? totalClicks / totalImpressions : 0,
            position: weightedPos,
        },
        queries,
        sitemaps: smJson.sitemap || [],
    };
}

async function fetchGa4(token, propertyId, days, syncKeyEvents) {
    const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
    const dataUrl = `https://analyticsdata.googleapis.com/v1beta/properties/${propertyId}:runReport`;

    const [pagesRes, eventsRes, keyEventsRes] = await Promise.all([
        fetch(dataUrl, {
            method: 'POST',
            headers,
            body: JSON.stringify({
                dateRanges: [{ startDate: `${days}daysAgo`, endDate: 'today' }],
                dimensions: [{ name: 'pagePath' }],
                metrics: [{ name: 'screenPageViews' }, { name: 'activeUsers' }],
                orderBys: [{ metric: { metricName: 'screenPageViews' }, desc: true }],
                limit: 15,
            }),
        }),
        fetch(dataUrl, {
            method: 'POST',
            headers,
            body: JSON.stringify({
                dateRanges: [{ startDate: `${days}daysAgo`, endDate: 'today' }],
                dimensions: [{ name: 'eventName' }],
                metrics: [{ name: 'eventCount' }],
                limit: 100,
            }),
        }),
        fetch(`https://analyticsadmin.googleapis.com/v1beta/properties/${propertyId}/keyEvents`, {
            headers: { Authorization: `Bearer ${token}` },
        }),
    ]);

    if (!pagesRes.ok) {
        const err = await pagesRes.text();
        throw new Error(`GA4 runReport failed (${pagesRes.status}): ${err.slice(0, 300)}`);
    }

    const pagesJson = await pagesRes.json();
    const eventsJson = eventsRes.ok ? await eventsRes.json() : { rows: [] };
    const keyEventsJson = keyEventsRes.ok ? await keyEventsRes.json() : { keyEvents: [] };

    const topPages = (pagesJson.rows || []).map((r) => ({
        path: r.dimensionValues?.[0]?.value || '/',
        views: Number(r.metricValues?.[0]?.value || 0),
        activeUsers: Number(r.metricValues?.[1]?.value || 0),
    }));

    const observedEvents = (eventsJson.rows || []).map((r) => r.dimensionValues?.[0]?.value).filter(Boolean);
    const existingKeyEvents = (keyEventsJson.keyEvents || []).map((k) => k.eventName).filter(Boolean);
    const classified = classifyKeyEvents(observedEvents, existingKeyEvents, TARGET_KEY_EVENTS);
    const newlyMarked = [];

    if (syncKeyEvents && classified.readyToMark.length > 0) {
        for (const eventName of classified.readyToMark) {
            const createRes = await fetch(
                `https://analyticsadmin.googleapis.com/v1beta/properties/${propertyId}/keyEvents`,
                {
                    method: 'POST',
                    headers,
                    body: JSON.stringify({ eventName, countingMethod: 'ONCE_PER_EVENT' }),
                }
            );
            if (createRes.ok) {
                newlyMarked.push(eventName);
            }
        }
    }

    return {
        topPages,
        keyEvents: { ...classified, newlyMarked },
    };
}

async function main() {
    const opts = parseArgs(process.argv.slice(2));
    const saPath = process.env.GOOGLE_APPLICATION_CREDENTIALS || DEFAULT_SA_PATH;

    if (!fs.existsSync(saPath)) {
        console.error(
            `Service account key not found at: ${saPath}\n` +
                `Follow docs/handoff/seo-api-loop.md to create a Google Cloud Service Account JSON key ` +
                `and place it there (or set GOOGLE_APPLICATION_CREDENTIALS).`
        );
        process.exit(1);
    }

    const sa = JSON.parse(fs.readFileSync(saPath, 'utf8'));
    const scopes = [
        'https://www.googleapis.com/auth/webmasters.readonly',
        'https://www.googleapis.com/auth/analytics.readonly',
    ];
    if (opts.syncKeyEvents) {
        scopes.push('https://www.googleapis.com/auth/analytics.edit');
    }

    const token = await getAccessToken(sa, scopes);

    const [gsc, ga4] = await Promise.all([
        fetchSearchConsole(token, SITE_URL, opts.days).catch((e) => ({ error: e.message })),
        fetchGa4(token, GA4_PROPERTY_ID, opts.days, opts.syncKeyEvents).catch((e) => ({ error: e.message })),
    ]);

    const markdown = formatSeoLoopMarkdown({
        generatedAt: new Date().toISOString(),
        days: opts.days,
        siteUrl: SITE_URL,
        propertyId: GA4_PROPERTY_ID,
        gsc,
        ga4,
    });

    if (opts.out) {
        fs.writeFileSync(opts.out, markdown, 'utf8');
        console.log(`Wrote SEO report to ${opts.out}`);
    } else {
        console.log(markdown);
    }
}

main().catch((err) => {
    console.error(err.message);
    process.exit(1);
});
