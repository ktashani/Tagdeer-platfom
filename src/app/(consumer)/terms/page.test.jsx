import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import TermsPage from './page';
import { BusinessCardSkeletonGrid } from '@/components/ui/SkeletonLoaders';

const mockUseTagdeer = vi.fn();
vi.mock('@/context/TagdeerContext', () => ({
    useTagdeer: () => mockUseTagdeer(),
}));

describe('TermsPage (Anti-Defamation & Abuse Legal Coverage)', () => {
    it('renders Arabic anti-defamation (تشهير), sole liability, and legal takedown contact', () => {
        mockUseTagdeer.mockReturnValue({ lang: 'ar', isRTL: true });
        render(<TermsPage />);

        expect(screen.getByText(/شروط الاستخدام وسياسة منع التشهير وإساءة الاستخدام/)).toBeInTheDocument();
        expect(screen.getByText(/الحظر القاطع للتشهير والسب والقذف وإساءة الاستخدام/)).toBeInTheDocument();
        expect(screen.getByText(/المسؤولية القانونية الحصرية للمستخدم والتعويض/)).toBeInTheDocument();
        expect(screen.getAllByText(/legal@tagdeer\.app/).length).toBeGreaterThan(0);
    });

    it('renders English anti-defamation, intermediary neutrality, and notice-and-takedown clauses', () => {
        mockUseTagdeer.mockReturnValue({ lang: 'en', isRTL: false });
        render(<TermsPage />);

        expect(screen.getByText(/Terms of Service & Anti-Defamation Policy/)).toBeInTheDocument();
        expect(screen.getByText(/Strict Prohibition of Defamation, Libel, Slander & Abuse/)).toBeInTheDocument();
        expect(screen.getByText(/Notice-and-Takedown Safe Harbor/)).toBeInTheDocument();
    });
});

describe('BusinessCardSkeletonGrid (Loading State)', () => {
    it('mounts cleanly with aria-busy loading status and requested card count', () => {
        const { container } = render(<BusinessCardSkeletonGrid count={4} />);
        const statusEl = screen.getByRole('status');
        expect(statusEl).toHaveAttribute('aria-busy', 'true');
        expect(container.querySelectorAll('[aria-hidden="true"]').length).toBe(4);
    });
});
