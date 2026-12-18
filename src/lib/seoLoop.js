/**
 * Pure analysis & formatting helpers for the headless Search Console + GA4
 * SEO enhancement loop (scripts/seo-loop-report.mjs).
 */

export const TARGET_KEY_EVENTS = ['tagdeer_given', 'coupon_received', 'login', 'share'];

/**
 * Find queries or pages already ranking on page 1 (<= maxPosition) with enough
 * impressions but low CTR — the highest-leverage title/description rewrite targets.
 */
export function findCtrLeaks(
    rows = [],
    { minImpressions = 25, maxPosition = 10, maxCtr = 0.02, limit = 15 } = {}
) {
    return rows
        .filter(
            (r) =>
                Number(r.impressions || 0) >= minImpressions &&
                Number(r.position || 999) <= maxPosition &&
                Number(r.ctr || 0) < maxCtr
        )
        .sort((a, b) => (b.impressions || 0) - (a.impressions || 0))
        .slice(0, limit);
}

/**
 * Find "striking distance" queries sitting near the bottom of page 1 or on page 2
 * (positions 8–20) where adding a heading, FAQ, or internal link gives fast gains.
 */
export function findStrikingDistance(
    rows = [],
    { minImpressions = 10, minPosition = 8, maxPosition = 20, limit = 15 } = {}
) {
    return rows
        .filter(
            (r) =>
                Number(r.impressions || 0) >= minImpressions &&
                Number(r.position || 999) >= minPosition &&
                Number(r.position || 999) <= maxPosition
        )
        .sort((a, b) => (b.impressions || 0) - (a.impressions || 0))
        .slice(0, limit);
}

/**
 * Classify target GA4 key events into already marked, ready to mark now, or not yet seen.
 */
export function classifyKeyEvents(
    observedEvents = [],
    existingKeyEvents = [],
    targets = TARGET_KEY_EVENTS
) {
    const observed = new Set(observedEvents);
    const marked = new Set(existingKeyEvents);
    const alreadyMarked = [];
    const readyToMark = [];
    const notYetSeen = [];

    for (const name of targets) {
        if (marked.has(name)) {
            alreadyMarked.push(name);
        } else if (observed.has(name)) {
            readyToMark.push(name);
        } else {
            notYetSeen.push(name);
        }
    }

    return { alreadyMarked, readyToMark, notYetSeen };
}

function pct(v) {
    return `${(Number(v || 0) * 100).toFixed(1)}%`;
}

function pos(v) {
    return Number(v || 0).toFixed(1);
}

/**
 * Render a concise Markdown report from Search Console + GA4 API data.
 */
export function formatSeoLoopMarkdown({
    generatedAt,
    days,
    siteUrl,
    propertyId,
    gsc = {},
    ga4 = {},
}) {
    const lines = [];
    lines.push(`# Tagdeer Weekly SEO & Analytics Report`);
    lines.push('');
    lines.push(`- **Generated:** ${generatedAt}`);
    lines.push(`- **Window:** Last ${days} days`);
    lines.push(`- **Search Console:** \`${siteUrl}\` | **GA4 Property:** \`${propertyId}\``);
    lines.push('');

    if (gsc.error) {
        lines.push(`## Search Console`);
        lines.push(`> Error: ${gsc.error}`);
        lines.push('');
    } else {
        const totals = gsc.totals || { clicks: 0, impressions: 0, ctr: 0, position: 0 };
        lines.push(`## 1. Search Console Overview`);
        lines.push(
            `- **Clicks:** ${totals.clicks} | **Impressions:** ${totals.impressions} | **Avg CTR:** ${pct(totals.ctr)} | **Avg Position:** ${pos(totals.position)}`
        );
        if (Array.isArray(gsc.sitemaps) && gsc.sitemaps.length > 0) {
            const sm = gsc.sitemaps
                .map((s) => `\`${s.path}\` (${s.errors || 0} errors, ${s.warnings || 0} warnings)`)
                .join(', ');
            lines.push(`- **Sitemaps:** ${sm}`);
        }
        lines.push('');

        const leaks = findCtrLeaks(gsc.queries || []);
        lines.push(`### High-Impression / Low-CTR Leaks (Rewrite Title & Meta)`);
        if (leaks.length === 0) {
            lines.push('_None above threshold in this window._');
        } else {
            lines.push('| Query | Impressions | Clicks | CTR | Avg Pos |');
            lines.push('| --- | ---: | ---: | ---: | ---: |');
            for (const r of leaks) {
                lines.push(`| ${r.key} | ${r.impressions} | ${r.clicks} | ${pct(r.ctr)} | ${pos(r.position)} |`);
            }
        }
        lines.push('');

        const striking = findStrikingDistance(gsc.queries || []);
        lines.push(`### Page-2 Striking Distance (Positions 8–20 — Add Headings / FAQs)`);
        if (striking.length === 0) {
            lines.push('_None above threshold in this window._');
        } else {
            lines.push('| Query | Impressions | Clicks | CTR | Avg Pos |');
            lines.push('| --- | ---: | ---: | ---: | ---: |');
            for (const r of striking) {
                lines.push(`| ${r.key} | ${r.impressions} | ${r.clicks} | ${pct(r.ctr)} | ${pos(r.position)} |`);
            }
        }
        lines.push('');
    }

    if (ga4.error) {
        lines.push(`## 2. Google Analytics 4`);
        lines.push(`> Error: ${ga4.error}`);
        lines.push('');
    } else {
        lines.push(`## 2. Google Analytics 4`);
        if (ga4.keyEvents) {
            const { alreadyMarked = [], readyToMark = [], notYetSeen = [], newlyMarked = [] } = ga4.keyEvents;
            lines.push(`- **Key events already ON:** ${alreadyMarked.length ? alreadyMarked.join(', ') : 'none'}`);
            if (newlyMarked.length) {
                lines.push(`- **Newly marked ON this run:** ${newlyMarked.join(', ')}`);
            } else if (readyToMark.length) {
                lines.push(`- **Ready to mark (run with \`--sync-key-events\`):** ${readyToMark.join(', ')}`);
            }
            lines.push(`- **Not yet seen in window:** ${notYetSeen.length ? notYetSeen.join(', ') : 'none'}`);
        }
        lines.push('');

        const pages = ga4.topPages || [];
        lines.push(`### Top Pages (by Views)`);
        if (pages.length === 0) {
            lines.push('_No pageview data in this window._');
        } else {
            lines.push('| Path | Views | Active Users |');
            lines.push('| --- | ---: | ---: |');
            for (const p of pages.slice(0, 10)) {
                lines.push(`| \`${p.path}\` | ${p.views} | ${p.activeUsers} |`);
            }
        }
        lines.push('');
    }

    return lines.join('\n');
}
