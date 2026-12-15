'use client';

import { useEffect, useState } from 'react';
import { DEFAULT_COMMENT_BONUS, parseCommentBonus } from '@/lib/commentBonus';

// platform_config keys read by the G3 tier rules (migration 20261220000100).
export const TIER_KEYS = {
    thresholds: 'vip_thresholds',
    gates: 'tier_gates',
    voteGader: 'vote_gader_by_tier',
    repeatVote: 'repeat_vote_gader',
    caps: 'gader_earn_caps_by_tier',
    poolPerWeek: 'pool_coupons_per_week_by_tier',
    earlyAccess: 'pool_early_access',
    minRewardGader: 'min_gader_for_rewards',
    commentBonus: 'comment_bonus',
};

export const TIER_ROWS = ['Bronze', 'Silver', 'Gold', 'VIP'];
const GATED = ['Silver', 'Gold', 'VIP'];

export const DEFAULT_TIER_RULES = {
    thresholds: { guest: 0, bronze: 20, silver: 1000, gold: 5000, vip: 30000 },
    gates: {
        silver: { phone_verified: true, account_days: 14, businesses: 5 },
        gold: { phone_verified: true, account_days: 60, businesses: 25 },
        vip: { phone_verified: true, account_days: 180, businesses: 75 },
    },
    voteGader: { Guest: 10, Bronze: 10, Silver: 7, Gold: 5, VIP: 3 },
    repeatVote: { second: 3, later: 0 },
    caps: { Silver: { daily: 100, weekly: 400 }, Gold: { daily: 120, weekly: 500 }, VIP: { daily: 150, weekly: 600 } },
    poolPerWeek: { Guest: 1, Bronze: 1, Silver: 2, Gold: 3, VIP: 4 },
    earlyAccess: { hours: 24, min_tier: 'Gold' },
    minRewardGader: 500,
    commentBonus: DEFAULT_COMMENT_BONUS,
};

function asObject(value, fallback) {
    let v = value;
    if (typeof v === 'string') {
        try { v = JSON.parse(v); } catch { v = null; }
    }
    return v && typeof v === 'object' && !Array.isArray(v) ? v : fallback;
}

function num(value, fallback) {
    const n = Number(value);
    return value === null || value === undefined || value === '' || Number.isNaN(n) ? fallback : n;
}

/** Turns stored platform_config values into flat form fields (strings). */
export function toForm(stored = {}) {
    const d = DEFAULT_TIER_RULES;
    const th = asObject(stored.thresholds, d.thresholds);
    const gates = asObject(stored.gates, d.gates);
    const vote = asObject(stored.voteGader, d.voteGader);
    const rep = asObject(stored.repeatVote, d.repeatVote);
    const caps = asObject(stored.caps, d.caps);
    const pool = asObject(stored.poolPerWeek, d.poolPerWeek);
    const early = asObject(stored.earlyAccess, d.earlyAccess);
    const form = {
        repeatSecond: String(num(rep.second, d.repeatVote.second)),
        repeatLater: String(num(rep.later, d.repeatVote.later)),
        earlyHours: String(num(early.hours, d.earlyAccess.hours)),
        earlyMinTier: ['Silver', 'Gold', 'VIP'].includes(early.min_tier) ? early.min_tier : d.earlyAccess.min_tier,
        minRewardGader: String(num(typeof stored.minRewardGader === 'string'
            ? stored.minRewardGader.replace(/"/g, '') : stored.minRewardGader, d.minRewardGader)),
    };
    const cb = stored.commentBonus === undefined ? d.commentBonus : parseCommentBonus(stored.commentBonus);
    form.commentGader = String(cb.gader);
    form.commentWeight = String(cb.weight);
    form.commentMinChars = String(cb.min_chars);
    for (const tier of TIER_ROWS) {
        const k = tier.toLowerCase();
        form[`${tier}.gader`] = String(num(th[k], d.thresholds[k]));
        form[`${tier}.vote`] = String(num(vote[tier], d.voteGader[tier]));
        form[`${tier}.pool`] = String(num(pool[tier], d.poolPerWeek[tier]));
        if (GATED.includes(tier)) {
            const g = asObject(gates[k], d.gates[k]);
            const c = asObject(caps[tier], d.caps[tier]);
            form[`${tier}.businesses`] = String(num(g.businesses, d.gates[k].businesses));
            form[`${tier}.days`] = String(num(g.account_days, d.gates[k].account_days));
            form[`${tier}.daily`] = String(num(c.daily, d.caps[tier].daily));
            form[`${tier}.weekly`] = String(num(c.weekly, d.caps[tier].weekly));
        }
    }
    return form;
}

/**
 * Checks the form and builds the platform_config rows to save.
 * Returns { error } or { rows }. Keys it does not edit (guest threshold,
 * phone gate, Guest rates) are kept from what is stored.
 */
export function buildRows(form, stored = {}) {
    const d = DEFAULT_TIER_RULES;
    const read = (field) => Number(form[field]);
    for (const [field, value] of Object.entries(form)) {
        if (field === 'earlyMinTier') continue;
        if (form[field] === '' || !Number.isFinite(Number(value)) || Number(value) < 0) {
            return { error: 'Every value must be a number, zero or more' };
        }
    }
    if (read('commentWeight') < 1 || read('commentWeight') > 3) {
        return { error: 'Comment weight must be between 1 and 3' };
    }
    if (read('commentGader') > 100) {
        return { error: 'Comment Gader can be 100 at most' };
    }
    if (read('commentMinChars') < 1 || read('commentMinChars') > 1000) {
        return { error: 'Shortest comment must be between 1 and 1000 characters' };
    }
    const order = TIER_ROWS.map((t) => read(`${t}.gader`));
    if (!order.every((v, i) => i === 0 || v > order[i - 1])) {
        return { error: 'Each tier must need more Gader than the one below it' };
    }

    const th = { ...asObject(stored.thresholds, d.thresholds) };
    const gates = { ...asObject(stored.gates, d.gates) };
    const vote = { ...asObject(stored.voteGader, d.voteGader) };
    const caps = { ...asObject(stored.caps, d.caps) };
    const pool = { ...asObject(stored.poolPerWeek, d.poolPerWeek) };
    for (const tier of TIER_ROWS) {
        const k = tier.toLowerCase();
        th[k] = read(`${tier}.gader`);
        vote[tier] = read(`${tier}.vote`);
        pool[tier] = Math.floor(read(`${tier}.pool`));
        if (GATED.includes(tier)) {
            const g = asObject(gates[k], d.gates[k]);
            gates[k] = {
                ...g,
                phone_verified: g.phone_verified !== false,
                businesses: Math.floor(read(`${tier}.businesses`)),
                account_days: Math.floor(read(`${tier}.days`)),
            };
            caps[tier] = { daily: read(`${tier}.daily`), weekly: read(`${tier}.weekly`) };
        }
    }
    return {
        rows: [
            { key: TIER_KEYS.thresholds, value: th },
            { key: TIER_KEYS.gates, value: gates },
            { key: TIER_KEYS.voteGader, value: vote },
            { key: TIER_KEYS.repeatVote, value: { second: read('repeatSecond'), later: read('repeatLater') } },
            { key: TIER_KEYS.caps, value: caps },
            { key: TIER_KEYS.poolPerWeek, value: pool },
            { key: TIER_KEYS.earlyAccess, value: { hours: read('earlyHours'), min_tier: form.earlyMinTier } },
            { key: TIER_KEYS.minRewardGader, value: Math.floor(read('minRewardGader')) },
            {
                key: TIER_KEYS.commentBonus,
                value: {
                    gader: Math.floor(read('commentGader')),
                    weight: read('commentWeight'),
                    min_chars: Math.floor(read('commentMinChars')),
                },
            },
        ],
    };
}

const COLUMNS = [
    { field: 'gader', label: 'Gader needed' },
    { field: 'businesses', label: 'Places rated', gatedOnly: true },
    { field: 'days', label: 'Account days', gatedOnly: true },
    { field: 'vote', label: 'Gader per vote' },
    { field: 'daily', label: 'Max per 24h', gatedOnly: true },
    { field: 'weekly', label: 'Max per 7 days', gatedOnly: true },
    { field: 'pool', label: 'Pool coupons a week' },
];

/**
 * Tier rules (G3): what each tier needs, what a vote earns, and the
 * advantages of higher tiers. Members are re-checked every night and
 * whenever their Gader or phone changes.
 */
export default function TierRulesControls({ supabase, canEdit, toast }) {
    const [stored, setStored] = useState({});
    const [form, setForm] = useState(() => toForm({}));
    const [isSaving, setIsSaving] = useState(false);

    useEffect(() => {
        if (!supabase) return;
        let cancelled = false;
        (async () => {
            const entries = Object.entries(TIER_KEYS);
            const results = await Promise.all(
                entries.map(([, key]) => supabase.from('platform_config').select('value').eq('key', key).maybeSingle())
            );
            if (cancelled) return;
            const next = {};
            entries.forEach(([name], i) => {
                const v = results[i]?.data?.value;
                if (v !== undefined && v !== null) next[name] = v;
            });
            setStored(next);
            setForm(toForm(next));
        })();
        return () => { cancelled = true; };
    }, [supabase]);

    const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));

    const save = async () => {
        if (!supabase || !canEdit) return;
        const { error, rows } = buildRows(form, stored);
        if (error) {
            toast?.(error, 'error');
            return;
        }
        setIsSaving(true);
        try {
            const { error: saveError } = await supabase.from('platform_config').upsert(rows, { onConflict: 'key' });
            if (saveError) throw saveError;
            const next = {};
            for (const [name, key] of Object.entries(TIER_KEYS)) next[name] = rows.find((r) => r.key === key).value;
            setStored(next);
            toast?.('Tier rules saved', 'success');
        } catch (err) {
            toast?.(err.message || 'Could not save tier rules', 'error');
        } finally {
            setIsSaving(false);
        }
    };

    const input = (field, label, step) => (
        <input
            type="number"
            min="0"
            step={step}
            aria-label={label}
            value={form[field] ?? ''}
            onChange={set(field)}
            disabled={!canEdit}
            className="w-20 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-slate-200"
        />
    );

    return (
        <section aria-label="Tier rules" className="mb-4 rounded-xl border border-slate-800 bg-slate-900/40 p-4 text-sm">
            <h2 className="font-semibold text-slate-200">Tier rules</h2>
            <div className="mt-3 overflow-x-auto">
                <table className="text-xs text-slate-400">
                    <thead>
                        <tr>
                            <th className="pr-3 text-left font-normal">Tier</th>
                            {COLUMNS.map((c) => (
                                <th key={c.field} className="pr-3 text-left font-normal">{c.label}</th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {TIER_ROWS.map((tier) => (
                            <tr key={tier}>
                                <td className="py-1 pr-3 text-slate-200">{tier}</td>
                                {COLUMNS.map((c) => (
                                    <td key={c.field} className="py-1 pr-3">
                                        {c.gatedOnly && !GATED.includes(tier)
                                            ? <span className="text-slate-600">{c.field === 'daily' || c.field === 'weekly' ? 'base cap' : '-'}</span>
                                            : input(`${tier}.${c.field}`, `${tier} ${c.label}`)}
                                    </td>
                                ))}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            <div className="mt-3 flex flex-wrap items-end gap-3 text-xs text-slate-400">
                <label className="flex flex-col gap-1">
                    Gader needed for pool coupons (with a verified phone)
                    {input('minRewardGader', 'Gader needed for pool coupons')}
                </label>
                <label className="flex flex-col gap-1">
                    Gader for a 2nd vote at the same place (30 days)
                    {input('repeatSecond', 'Gader for a second vote at the same place')}
                </label>
                <label className="flex flex-col gap-1">
                    Gader for later votes there
                    {input('repeatLater', 'Gader for later votes at the same place')}
                </label>
                <label className="flex flex-col gap-1">
                    Extra Gader for a real comment (first vote at a place)
                    {input('commentGader', 'Extra Gader for a real comment')}
                </label>
                <label className="flex flex-col gap-1">
                    Score weight for a real comment (1 to 3)
                    {input('commentWeight', 'Score weight for a real comment', '0.05')}
                </label>
                <label className="flex flex-col gap-1">
                    Shortest real comment (characters)
                    {input('commentMinChars', 'Shortest real comment')}
                </label>
                <label className="flex flex-col gap-1">
                    First look at new pool coupons (hours)
                    {input('earlyHours', 'First look hours')}
                </label>
                <label className="flex flex-col gap-1">
                    First look from tier
                    <select
                        aria-label="First look from tier"
                        value={form.earlyMinTier}
                        onChange={set('earlyMinTier')}
                        disabled={!canEdit}
                        className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-slate-200"
                    >
                        {['Silver', 'Gold', 'VIP'].map((t) => <option key={t} value={t}>{t}</option>)}
                    </select>
                </label>
                {canEdit && (
                    <button
                        type="button"
                        onClick={save}
                        disabled={isSaving}
                        className="px-3 py-1 rounded-lg border border-slate-700 hover:bg-slate-800 disabled:opacity-50"
                    >
                        Save tier rules
                    </button>
                )}
            </div>
            <p className="mt-2 text-xs text-slate-500">
                Silver, Gold and VIP also need a verified phone. Bronze uses the base caps above. Members are re-checked
                every night and whenever their Gader or phone changes, so a change here can move people between tiers.
                A real comment needs a verified phone, at least 3 different words, no filtered words, and must not copy the
                member&apos;s earlier comments or other comments at that place.
            </p>
        </section>
    );
}
