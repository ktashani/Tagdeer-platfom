// Comment bonus (migration 20261226000100): a signed-in member with a verified
// phone who writes a real comment gets extra Gader on their first vote at a
// place, and the vote weighs more. The database decides; this file only
// helps the vote forms show the hint.

export const DEFAULT_COMMENT_BONUS = { gader: 5, weight: 1.25, min_chars: 30 };

function num(value, fallback, min, max) {
    const n = Number(typeof value === 'string' ? value.replace(/"/g, '') : value);
    if (value === null || value === undefined || value === '' || !Number.isFinite(n)) return fallback;
    return Math.min(Math.max(n, min), max);
}

/** platform_config.comment_bonus as { gader, weight, min_chars }, held to the database's limits. */
export function parseCommentBonus(value) {
    let v = value;
    if (typeof v === 'string') {
        try { v = JSON.parse(v); } catch { v = null; }
    }
    if (!v || typeof v !== 'object' || Array.isArray(v)) return { ...DEFAULT_COMMENT_BONUS };
    return {
        gader: num(v.gader, DEFAULT_COMMENT_BONUS.gader, 0, 100),
        weight: num(v.weight, DEFAULT_COMMENT_BONUS.weight, 1, 3),
        min_chars: Math.floor(num(v.min_chars, DEFAULT_COMMENT_BONUS.min_chars, 1, 1000)),
    };
}

/** Same idea as public._normalize_comment: no Arabic marks, punctuation to single spaces. */
export function normalizeComment(text) {
    return String(text || '')
        .toLowerCase()
        .replace(/[ً-ْٰـ]/g, '')
        .replace(/[أإآٱ]/g, 'ا')
        .replace(/ى/g, 'ي')
        .replace(/ة/g, 'ه')
        .replace(/[^\p{L}\p{N}]+/gu, ' ')
        .trim();
}

/** Length the database counts for the 30-character rule. */
export function commentLength(text) {
    return normalizeComment(text).length;
}
