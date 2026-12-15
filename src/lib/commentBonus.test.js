import { describe, it, expect } from 'vitest';
import { parseCommentBonus, normalizeComment, commentLength, DEFAULT_COMMENT_BONUS } from './commentBonus';

describe('commentBonus', () => {
    it('reads the stored setting and falls back to the defaults', () => {
        expect(parseCommentBonus({ gader: 8, weight: 1.5, min_chars: 20 })).toEqual({ gader: 8, weight: 1.5, min_chars: 20 });
        expect(parseCommentBonus(null)).toEqual(DEFAULT_COMMENT_BONUS);
        expect(parseCommentBonus('not json')).toEqual(DEFAULT_COMMENT_BONUS);
        expect(parseCommentBonus({ gader: 'x', weight: 99, min_chars: 0 })).toEqual({ gader: 5, weight: 3, min_chars: 1 });
    });

    it('normalizes like the database does', () => {
        expect(normalizeComment('  تعامل  مُمتاز، جــدًا!!  Good ')).toBe('تعامل ممتاز جدا good');
        expect(normalizeComment('الخدمة سريعة')).toBe('الخدمه سريعه');
        expect(commentLength('a,  b!!')).toBe(3);
        expect(commentLength(null)).toBe(0);
    });
});
