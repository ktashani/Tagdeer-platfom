// P7a: turns the rows of admin_loyalty_health() into what the admin
// "Loyalty health" page shows. Rows look like { day, metric, dim, value }.

export const CHANNELS = [
    { id: 'pool', label: 'Pool (Grow)' },
    { id: 'walk_in', label: 'Walk-in' },
    { id: 'apology', label: 'Apology' },
    { id: 'counter', label: 'Counter' },
    { id: 'direct', label: 'Direct' },
];

export const CODE_SOURCES = [
    { id: 'imported', label: 'Imported codes' },
    { id: 'odoo', label: 'Odoo codes' },
];

export const TIERS = ['Guest', 'Bronze', 'Silver', 'Gold', 'VIP'];

const num = (v) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
};

// Sum of one metric over the range, optionally for one dim.
export function sumMetric(rows, metric, dim) {
    return (rows || []).reduce(
        (acc, r) => (r.metric === metric && (dim === undefined || r.dim === dim) ? acc + num(r.value) : acc),
        0,
    );
}

// Sum of one metric per dim over the range: { dim: total }.
export function sumByDim(rows, metric) {
    const out = {};
    for (const r of rows || []) {
        if (r.metric !== metric) continue;
        out[r.dim] = (out[r.dim] || 0) + num(r.value);
    }
    return out;
}

// Snapshot metrics describe "now": take the latest day that has the metric.
export function latestSnapshot(rows, metric) {
    let latestDay = null;
    for (const r of rows || []) {
        if (r.metric === metric && (latestDay === null || r.day > latestDay)) latestDay = r.day;
    }
    if (latestDay === null) return { day: null, values: {} };
    const values = {};
    for (const r of rows) {
        if (r.metric === metric && r.day === latestDay) values[r.dim] = num(r.value);
    }
    return { day: latestDay, values };
}

export function rate(part, whole) {
    if (!whole) return null;
    return part / whole;
}

export function formatPercent(value) {
    if (value === null || value === undefined) return '–';
    return `${Math.round(value * 100)}%`;
}

export function formatNumber(value) {
    return new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(num(value));
}

// One line per channel: issued, redeemed, expired, open now, redemption rate.
export function buildChannelFunnel(rows) {
    const issued = sumByDim(rows, 'coupons_issued');
    const redeemed = sumByDim(rows, 'coupons_redeemed');
    const expired = sumByDim(rows, 'coupons_expired');
    const open = latestSnapshot(rows, 'open_coupons').values;
    const known = new Set(CHANNELS.map((c) => c.id));
    const lines = CHANNELS.map((c) => ({
        id: c.id,
        label: c.label,
        issued: issued[c.id] || 0,
        redeemed: redeemed[c.id] || 0,
        expired: expired[c.id] || 0,
        open: open[c.id] || 0,
    }));
    const otherIds = new Set(
        [...Object.keys(issued), ...Object.keys(redeemed), ...Object.keys(expired), ...Object.keys(open)].filter(
            (id) => !known.has(id),
        ),
    );
    if (otherIds.size > 0) {
        const pick = (map) => [...otherIds].reduce((acc, id) => acc + (map[id] || 0), 0);
        lines.push({
            id: 'other',
            label: 'Other',
            issued: pick(issued),
            redeemed: pick(redeemed),
            expired: pick(expired),
            open: pick(open),
        });
    }
    return lines.map((l) => ({ ...l, redemptionRate: rate(l.redeemed, l.issued) }));
}

// Imported and Odoo codes, as a second view across channels.
export function buildCodeSourceFunnel(rows) {
    const issued = sumByDim(rows, 'coupons_issued_from_codes');
    const redeemed = sumByDim(rows, 'coupons_redeemed_from_codes');
    return CODE_SOURCES.map((s) => ({
        id: s.id,
        label: s.label,
        issued: issued[s.id] || 0,
        redeemed: redeemed[s.id] || 0,
        redemptionRate: rate(redeemed[s.id] || 0, issued[s.id] || 0),
    }));
}

// Every day in [from, today], oldest first, as YYYY-MM-DD strings.
export function daysBetween(from, to) {
    if (!from || !to) return [];
    const out = [];
    const d = new Date(`${from}T00:00:00Z`);
    const end = new Date(`${to}T00:00:00Z`);
    while (d <= end && out.length < 500) {
        out.push(d.toISOString().slice(0, 10));
        d.setUTCDate(d.getUTCDate() + 1);
    }
    return out;
}

// Per day: Gader earned, Gader held back by caps, members who hit a cap,
// coupons issued and redeemed.
export function buildDailySeries(rows, from, to) {
    const byDay = {};
    for (const r of rows || []) {
        const d = (byDay[r.day] ||= { gaderEarned: 0, gaderCappedAway: 0, membersHitCap: 0, couponsIssued: 0, couponsRedeemed: 0, activeEarners: 0 });
        const v = num(r.value);
        if (r.metric === 'gader_earned') d.gaderEarned += v;
        else if (r.metric === 'gader_capped_away') d.gaderCappedAway += v;
        else if (r.metric === 'members_hit_cap') d.membersHitCap = Math.max(d.membersHitCap, v);
        else if (r.metric === 'coupons_issued') d.couponsIssued += v;
        else if (r.metric === 'coupons_redeemed') d.couponsRedeemed += v;
        else if (r.metric === 'active_earners') d.activeEarners += v;
    }
    return daysBetween(from, to).map((day) => ({
        day,
        label: day.slice(5),
        gaderEarned: 0,
        gaderCappedAway: 0,
        membersHitCap: 0,
        couponsIssued: 0,
        couponsRedeemed: 0,
        activeEarners: 0,
        ...(byDay[day] || {}),
    }));
}

// Code stock per imported/Odoo program, with days left at last week's pace.
export function buildCodeStock(rows, programs) {
    const available = latestSnapshot(rows, 'codes_available').values;
    const issued7d = latestSnapshot(rows, 'codes_issued_7d').values;
    const info = Object.fromEntries((programs || []).map((p) => [String(p.id), p]));
    return Object.keys(available)
        .map((id) => {
            const perDay = (issued7d[id] || 0) / 7;
            const left = available[id];
            return {
                id,
                title: info[id]?.title || 'Campaign',
                business: info[id]?.business || '',
                available: left,
                issuedLast7Days: issued7d[id] || 0,
                daysLeft: perDay > 0 ? Math.floor(left / perDay) : null,
            };
        })
        .sort((a, b) => (a.daysLeft ?? Infinity) - (b.daysLeft ?? Infinity));
}

// platform_config values may arrive as numbers, strings or JSON strings.
export function configNumber(value) {
    if (value === null || value === undefined) return null;
    const n = Number(typeof value === 'string' ? value.replace(/"/g, '') : value);
    return Number.isFinite(n) ? n : null;
}

export function configObject(value) {
    if (!value) return {};
    if (typeof value === 'object') return value;
    try {
        const parsed = JSON.parse(value);
        return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
        return {};
    }
}

// Everything the page needs, from one RPC answer.
export function summarize(health) {
    const rows = health?.rows || [];
    const from = health?.from || null;
    const today = health?.today || null;
    const settings = health?.settings || {};
    const perTierCaps = configObject(settings.gader_earn_caps_by_tier);
    const poolPerWeek = configObject(settings.pool_coupons_per_week_by_tier);
    const odooRuns = sumByDim(rows, 'odoo_sync_runs');
    const push = latestSnapshot(rows, 'push_subscriptions').values.all || 0;
    const pushFailing = latestSnapshot(rows, 'push_subscriptions_failing').values.all || 0;
    return {
        hasData: rows.length > 0,
        top: {
            ratings: sumMetric(rows, 'ratings_given'),
            walkInScans: sumMetric(rows, 'walk_in_scans'),
            newMembers: sumMetric(rows, 'new_members'),
            gaderEarned: sumMetric(rows, 'gader_earned'),
            couponsIssued: sumMetric(rows, 'coupons_issued'),
            couponsRedeemed: sumMetric(rows, 'coupons_redeemed'),
        },
        funnel: buildChannelFunnel(rows),
        codeSources: buildCodeSourceFunnel(rows),
        series: buildDailySeries(rows, from, today),
        pacing: {
            dailyCap: configNumber(settings.gader_daily_earn_cap),
            weeklyCap: configNumber(settings.gader_weekly_earn_cap),
            perTierCaps,
            paused: String(settings.gader_earning_paused ?? '').replace(/"/g, '') === 'true',
            gaderCappedAway: sumMetric(rows, 'gader_capped_away'),
            capDays: buildDailySeries(rows, from, today).filter((d) => d.membersHitCap > 0).length,
            gaderOutstanding: latestSnapshot(rows, 'gader_outstanding').values.all || 0,
            openCoupons: Object.values(latestSnapshot(rows, 'open_coupons').values).reduce((a, b) => a + b, 0),
            membersByTier: latestSnapshot(rows, 'members_by_tier').values,
            poolByTier: sumByDim(rows, 'pool_coupons_by_tier'),
            poolPerWeek,
        },
        codeStock: buildCodeStock(rows, health?.programs),
        health: {
            openAuditCases: latestSnapshot(rows, 'open_vote_audit_cases').values.all || 0,
            odooRunsOk: odooRuns.ok || 0,
            odooRunsFailed: odooRuns.failed || 0,
            pushSubscriptions: push,
            pushFailing,
            gaderRemoved: sumByDim(rows, 'gader_removed'),
        },
        lastComputedAt: health?.last_computed_at || null,
    };
}
