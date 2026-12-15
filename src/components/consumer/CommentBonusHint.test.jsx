import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';

vi.mock('@/hooks/usePlatformConfig', () => ({
    usePlatformConfig: () => ({ commentBonus: { gader: 5, weight: 1.25, min_chars: 30 } }),
}));

import { CommentBonusHint } from './CommentBonusHint';

const verified = { id: 'u1', phone_verified: true };

describe('CommentBonusHint', () => {
    it('shows nothing to visitors who are not signed in', () => {
        render(<CommentBonusHint text="hello" user={null} lang="en" />);
        expect(screen.queryByTestId('comment-bonus-hint')).toBeNull();
    });

    it('counts toward 30 characters', () => {
        render(<CommentBonusHint text="good tea" user={verified} lang="en" />);
        expect(screen.getByTestId('comment-bonus-hint').textContent).toContain('(8/30)');
    });

    it('says the bonus applies once the comment is long enough', () => {
        render(<CommentBonusHint text="the staff were quick and kind and the tea was hot" user={verified} lang="en" />);
        expect(screen.getByTestId('comment-bonus-hint').textContent).toContain('+5 extra Gader on your first rating');
    });

    it('asks members without a verified phone to verify it', () => {
        render(<CommentBonusHint text="" user={{ id: 'u2', phone_verified: false }} lang="ar" />);
        expect(screen.getByTestId('comment-bonus-hint').textContent).toContain('وثّق رقم هاتفك');
    });
});
