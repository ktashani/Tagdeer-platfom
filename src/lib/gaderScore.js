/**
 * Public Gader Index label.
 *
 * Unclaimed businesses are held at 70 by the database (the "veil"), so a 70
 * on an unclaimed business means "70 or more": it shows as "70%+".
 * Claimed businesses show their own score.
 */
export const UNCLAIMED_SCORE_CAP = 70;

export function formatGaderPercent(score, isClaimed) {
    if (score === null || score === undefined || score === '') return null;
    const n = Math.round(Number(score));
    if (!Number.isFinite(n)) return null;
    if (!isClaimed && n >= UNCLAIMED_SCORE_CAP) return `${UNCLAIMED_SCORE_CAP}%+`;
    return `${n}%`;
}
