/**
 * Campaign channel families for the merchant portal (decision D-01).
 *
 *  grow     – the community pool: Tagdeer chooses the recipients to bring in
 *             new customers. Only these redemptions pay Gader (D-06).
 *  counter  – merchant-direct: walk-in grants after a live Gader Pass scan,
 *             and apology offers from the resolution inbox.
 *
 * `distribution_rule` values are the database's; the families only group them.
 */
export const CHANNEL_FAMILIES = {
    grow: { rules: ['PUBLIC_POOL'], defaultRule: 'PUBLIC_POOL' },
    counter: { rules: ['VIP_SCAN', 'RESOLUTION_ONLY'], defaultRule: 'VIP_SCAN' },
};

export const FAMILY_KEYS = Object.keys(CHANNEL_FAMILIES);

export function rulesForFamily(family) {
    return (CHANNEL_FAMILIES[family] || CHANNEL_FAMILIES.grow).rules;
}

export function defaultRuleForFamily(family) {
    return (CHANNEL_FAMILIES[family] || CHANNEL_FAMILIES.grow).defaultRule;
}

export function familyOfRule(rule) {
    return FAMILY_KEYS.find((key) => CHANNEL_FAMILIES[key].rules.includes(rule)) || 'grow';
}

/** Keeps a rule inside its family; anything else falls back to the family default. */
export function ruleWithinFamily(rule, family) {
    return rulesForFamily(family).includes(rule) ? rule : defaultRuleForFamily(family);
}

/**
 * Folds redemption_events rows into per-program totals:
 *   { [programId]: { redeemed, gader } }
 */
export function summarizeRedemptions(events) {
    const totals = {};
    for (const event of events || []) {
        if (!event?.program_id) continue;
        const entry = totals[event.program_id] || (totals[event.program_id] = { redeemed: 0, gader: 0 });
        entry.redeemed += 1;
        entry.gader += Number(event.gader_awarded) || 0;
    }
    return totals;
}

/** Adds up a summary over every program: { redeemed, gader }. */
export function totalRedemptions(summary) {
    return Object.values(summary || {}).reduce(
        (acc, entry) => ({ redeemed: acc.redeemed + entry.redeemed, gader: acc.gader + entry.gader }),
        { redeemed: 0, gader: 0 },
    );
}
