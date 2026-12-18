#!/usr/bin/env node
/**
 * Headless Google Search Console + GA4 weekly SEO loop script (zero npm deps).
 *
 * Supports two official Google auth modes (stored outside git with chmod 600):
 *   1. OAuth2 Desktop Client + Refresh Token (recommended — works immediately
 *      with your own Search Console + GA4 owner account, zero Chrome after --auth):
 *        ~/.config/tagdeer/gsc-ga4-client.json   (downloaded from GCP Desktop Client)
 *        ~/.config/tagdeer/gsc-ga4-oauth.json    (created by --auth)
 *   2. Service Account JSON fallback:
 *        ~/.config/tagdeer/gsc-ga4-sa.json       (or GOOGLE_APPLICATION_CREDENTIALS)
 *
 * Usage:
 *   node scripts/seo-loop-report.mjs --auth
 *   node scripts/seo-loop-report.mjs [--days 28] [--sync-key-events] [--out report.md]
 *
 * Environment:
 *   GSC_SITE_URL      Search Console property (default: sc-domain:tagdeer.app)
 *   GA4_PROPERTY_ID   Numeric GA4 property ID (default: 569752115)
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import {
    TARGET_KEY_EVENTS,
    classifyKeyEvents,
    formatSeoLoopMarkdown,
} from '../src/lib/seoLoop.js';

const CONFIG_DIR = path.join(os.homedir(), '.config', 'tagdeer');
const DEFAULT_OAUTH_CLIENT_PATH = path.join(CONFIG_DIR, 'gsc-ga4-client.json');
const DEFAULT_OAUTH_TOKEN_PATH = path.join(CONFIG_DIR, 'gsc-ga4-oauth.json');
const DEFAULT_SA_PATH = path.join(CONFIG_DIR, 'gsc-ga4-sa.json');

const SITE_URL = process.env.GSC_SITE_URL || 'sc-domain:tagdeer.app';
const GA4_PROPERTY_ID = process.env.GA4_PROPERTY_ID || '569752115';
const CALLBACK_PORT = 48123;
const REDIRECT_URI = `http://127.0.0.1:${CALLBACK_PORT}/callback`;

const OAUTH_SCOPES = [
    'https://www.googleapis.com/auth/webmasters.readonly',
    'https://www.googleapis.com/auth/analytics.readonly',
    'https://www.googleapis.com/auth/analytics.edit',
];

function parseArgs(argv) {
    const opts = { auth: false, days: 28, syncKeyEvents: false, out: null };
    for (let i = 0; i < argv.length; i++) {
        const a = argv[i];
        if (a === '--auth') {
            opts.auth = true;
        } else if (a === '--days' && argv[i + 1]) {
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

function loadOAuthClient() {
    const clientPath = process.env.GOOGLE_OAUTH_CLIENT || DEFAULT_OAUTH_CLIENT_PATH;
    if (!fs.existsSync(clientPath)) {
        throw new Error(
            `OAuth Desktop Client JSON not found at: ${clientPath}\n` +
                `Download it from Google Cloud Console (tagdeer-analytics -> Clients -> tagdeer-seo-cli) ` +
                `and save it to ${DEFAULT_OAUTH_CLIENT_PATH}.`
        );
    }
    const raw = JSON.parse(fs.readFileSync(clientPath, 'utf8'));
    const cfg = raw.installed || raw.web || raw;
    if (!cfg.client_id || !cfg.client_secret) {
        throw new Error(`Invalid OAuth client JSON at ${clientPath} (missing client_id or client_secret).`);
    }
    return cfg;
}

async function runOneTimeAuth() {
    const cfg = loadOAuthClient();
    const state = crypto.randomBytes(16).toString('hex');
    const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    authUrl.searchParams.set('client_id', cfg.client_id);
    authUrl.searchParams.set('redirect_uri', REDIRECT_URI);
    authUrl.searchParams.set('response_type', 'code');
    authUrl.searchParams.set('scope', OAUTH_SCOPES.join(' '));
    authUrl.searchParams.set('access_type', 'offline');
    authUrl.searchParams.set('prompt', 'consent');
    authUrl.searchParams.set('state', state);

    const code = await new Promise((resolve, reject) => {
        const server = http.createServer((req, res) => {
            try {
                const u = new URL(req.url, REDIRECT_URI);
                if (u.pathname !== '/callback') {
                    res.writeHead(404);
                    res.end('Not found');
                    return;
                }
                const err = u.searchParams.get('error');
                const gotState = u.searchParams.get('state');
                const gotCode = u.searchParams.get('code');
                if (err) {
                    res.writeHead(400, { 'Content-Type': 'text/html' });
                    res.end(`<h3>Authorization failed: ${err}</h3>`);
                    server.close();
                    reject(new Error(`Google OAuth error: ${err}`));
                    return;
                }
                if (gotState !== state || !gotCode) {
                    res.writeHead(400, { 'Content-Type': 'text/html' });
                    res.end('<h3>Invalid OAuth state or missing code.</h3>');
                    server.close();
                    reject(new Error('Invalid OAuth state or missing code.'));
                    return;
                }
                res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
                res.end('<h2>Tagdeer SEO Loop authorized! You can close this tab.</h2>');
                server.close();
                resolve(gotCode);
            } catch (e) {
                server.close();
                reject(e);
            }
        });

        server.listen(CALLBACK_PORT, '127.0.0.1', () => {
            console.log(`OAUTH_AUTH_URL=${authUrl.toString()}`);
            console.log(`Waiting for Google OAuth callback on ${REDIRECT_URI} ...`);
        });
        server.on('error', reject);
    });

    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
            code,
            client_id: cfg.client_id,
            client_secret: cfg.client_secret,
            redirect_uri: REDIRECT_URI,
            grant_type: 'authorization_code',
        }),
    });
    const tokenData = await tokenRes.json();
    if (!tokenRes.ok || !tokenData.refresh_token) {
        throw new Error(
            `Token exchange failed (${tokenRes.status}): ${tokenData.error_description || tokenData.error || 'missing refresh_token'}`
        );
    }

    fs.mkdirSync(CONFIG_DIR, { recursive: true, mode: 0o700 });
    fs.writeFileSync(
        DEFAULT_OAUTH_TOKEN_PATH,
        JSON.stringify(
            {
                client_id: cfg.client_id,
                client_secret: cfg.client_secret,
                refresh_token: tokenData.refresh_token,
                scopes: OAUTH_SCOPES,
                created_at: new Date().toISOString(),
            },
            null,
            2
        ) + '\n',
        { mode: 0o600 }
    );
    fs.chmodSync(DEFAULT_OAUTH_TOKEN_PATH, 0o600);
    console.log(`Saved OAuth refresh token securely to ${DEFAULT_OAUTH_TOKEN_PATH} (chmod 600).`);
}

async function getAccessTokenFromOAuth(tokenPath) {
    const saved = JSON.parse(fs.readFileSync(tokenPath, 'utf8'));
    const res = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
            client_id: saved.client_id,
            client_secret: saved.client_secret,
            refresh_token: saved.refresh_token,
            grant_type: 'refresh_token',
        }),
    });
    const data = await res.json();
    if (!res.ok || !data.access_token) {
        throw new Error(`OAuth refresh failed (${res.status}): ${data.error_description || data.error || 'unknown'}`);
    }
    return data.access_token;
}

async function getAccessTokenFromServiceAccount(saPath, scopes) {
    const sa = JSON.parse(fs.readFileSync(saPath, 'utf8'));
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

async function resolveAccessToken(syncKeyEvents) {
    const oauthPath = process.env.GOOGLE_OAUTH_TOKEN || DEFAULT_OAUTH_TOKEN_PATH;
    if (fs.existsSync(oauthPath)) {
        return getAccessTokenFromOAuth(oauthPath);
    }

    const saPath = process.env.GOOGLE_APPLICATION_CREDENTIALS || DEFAULT_SA_PATH;
    if (fs.existsSync(saPath)) {
        const scopes = [
            'https://www.googleapis.com/auth/webmasters.readonly',
            'https://www.googleapis.com/auth/analytics.readonly',
        ];
        if (syncKeyEvents) {
            scopes.push('https://www.googleapis.com/auth/analytics.edit');
        }
        return getAccessTokenFromServiceAccount(saPath, scopes);
    }

    throw new Error(
        `No Google credentials found.\n` +
            `Run \`node scripts/seo-loop-report.mjs --auth\` (recommended) or place a Service Account key at ${DEFAULT_SA_PATH}.\n` +
            `See docs/handoff/seo-api-loop.md for details.`
    );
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
    if (opts.auth) {
        await runOneTimeAuth();
        return;
    }

    const token = await resolveAccessToken(opts.syncKeyEvents);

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
