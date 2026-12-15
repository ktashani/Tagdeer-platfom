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

describe('TermsPage section 12 (Gader and coupons, G2)', () => {
    it('states in English that Gader is non-cash, non-transferable and never spent, and that coupons are merchant offers', () => {
        mockUseTagdeer.mockReturnValue({ lang: 'en', isRTL: false });
        render(<TermsPage />);

        expect(screen.getByRole('heading', { name: '12. Gader and Coupons' })).toBeInTheDocument();
        expect(screen.getByText(/It is not money, electronic money, a deposit, a payment instrument or property/)).toBeInTheDocument();
        expect(screen.getByText(/transferred to another person or inherited/)).toBeInTheDocument();
        expect(screen.getByText(/Gader is not spent and is never deducted to obtain an offer/)).toBeInTheDocument();
        expect(screen.getByText(/paid for by the business named on it/)).toBeInTheDocument();
        expect(screen.getAllByRole('listitem')).toHaveLength(7);
        expect(screen.getByText(/Version 1\.3/)).toBeInTheDocument();
    });

    it('shows the Arabic clauses and says the Arabic text prevails', () => {
        mockUseTagdeer.mockReturnValue({ lang: 'ar', isRTL: true });
        render(<TermsPage />);

        expect(screen.getByRole('heading', { name: '12. القَدْر والكوبونات' })).toBeInTheDocument();
        expect(screen.getByText(/يُعتمد النص العربي/)).toBeInTheDocument();
        expect(screen.getByText(/وهو ليس نقودًا ولا نقودًا إلكترونية/)).toBeInTheDocument();
        expect(screen.getByText(/ولا يُنفق القَدْر ولا يُخصم منه شيء/)).toBeInTheDocument();
        expect(screen.getAllByRole('listitem')).toHaveLength(7);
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
