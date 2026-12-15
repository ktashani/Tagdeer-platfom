'use client';

import { usePlatformConfig } from '@/hooks/usePlatformConfig';
import { commentLength } from '@/lib/commentBonus';

/**
 * One line under a vote's comment box about the comment bonus. Signed-in
 * members only; the database still checks the comment (not copied, no
 * filtered words, a verified phone) before it gives anything.
 */
export function CommentBonusHint({ text, user, lang }) {
    const { commentBonus } = usePlatformConfig();
    if (!user?.id || !commentBonus || commentBonus.gader <= 0) return null;

    const isAr = lang === 'ar';
    const g = commentBonus.gader;
    const min = commentBonus.min_chars;
    const n = commentLength(text);

    let message;
    let met = false;
    if (!user.phone_verified) {
        message = isAr
            ? `وثّق رقم هاتفك ليحصل تعليقك المفصّل على +${g} قَدْر إضافية`
            : `Verify your phone to earn +${g} extra Gader for a detailed comment`;
    } else if (n >= min) {
        met = true;
        message = isAr
            ? `تعليق مفصّل: +${g} قَدْر إضافية في أول تقييم لهذا المكان`
            : `Detailed comment: +${g} extra Gader on your first rating of this place`;
    } else {
        message = isAr
            ? `اكتب ${min} حرفًا أو أكثر بكلماتك لتحصل على +${g} قَدْر إضافية (${n}/${min})`
            : `Write ${min}+ characters in your own words for +${g} extra Gader (${n}/${min})`;
    }

    return (
        <p
            data-testid="comment-bonus-hint"
            className={`mt-1 text-xs ${met ? 'text-emerald-700' : 'text-slate-500'}`}
            dir={isAr ? 'rtl' : 'ltr'}
        >
            {message}
        </p>
    );
}

export default CommentBonusHint;
