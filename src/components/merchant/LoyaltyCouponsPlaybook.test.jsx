import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import LoyaltyCouponsPlaybook from './LoyaltyCouponsPlaybook';

describe('LoyaltyCouponsPlaybook Component', () => {
    it('renders the Arabic 4-step growth guide, Fair Judge anti-bribery rule, and Free Starter allowance', () => {
        const onCreate = vi.fn();
        render(
            <LoyaltyCouponsPlaybook
                lang="ar"
                tier="Free"
                activeCampaignCount={0}
                onCreateClick={onCreate}
            />
        );

        expect(screen.getByText(/حوّل مجتمع تقدير إلى زوار ومبيعات فعلية لفرعك/)).toBeInTheDocument();
        expect(screen.getByText(/باقة البداية المجانية: 0\/1 حملة نشطة • حتى 25 كوبوناً/)).toBeInTheDocument();
        expect(screen.getByText(/قاعدة «القاضي العادل»/)).toBeInTheDocument();

        const ctaBtn = screen.getByRole('button', { name: /أطلق حملتك المجانية/ });
        fireEvent.click(ctaBtn);
        expect(onCreate).toHaveBeenCalledTimes(1);
    });

    it('renders English Pro tier allowance and toggles collapse cleanly', () => {
        render(
            <LoyaltyCouponsPlaybook
                lang="en"
                tier="Pro"
                activeCampaignCount={2}
            />
        );

        expect(screen.getByText(/Pro Plan: 2\/3 Active Campaigns/)).toBeInTheDocument();
        expect(screen.getByText(/The Fair Judge Rule/)).toBeInTheDocument();

        const toggleBtn = screen.getByRole('button', { name: /Hide Guide/ });
        fireEvent.click(toggleBtn);

        expect(screen.queryByText(/The Fair Judge Rule/)).not.toBeInTheDocument();
        expect(screen.getByRole('button', { name: /How It Works/ })).toBeInTheDocument();
    });

    it('shows per-channel plan usage when channel counts are given', () => {
        render(<LoyaltyCouponsPlaybook lang="en" tier="Free" poolCount={1} walkInCount={0} />);
        expect(screen.getByText(/Pool 1\/1 • Walk-in 0\/1 • Apology offers not counted/)).toBeInTheDocument();
    });

    it('shows the coupon level from the admin setting, not a fixed 200', () => {
        render(<LoyaltyCouponsPlaybook lang="en" tier="Pro" minGader={750} />);
        expect(screen.getByText(/750\+ Gader & verified phone/)).toBeInTheDocument();
        expect(screen.queryByText(/200\+ Gader/)).not.toBeInTheDocument();
    });

    it('falls back to 500 when no level is passed', () => {
        render(<LoyaltyCouponsPlaybook lang="ar" tier="Pro" />);
        expect(screen.getByText(/500\+ قَدْر وهاتف موثّق/)).toBeInTheDocument();
    });
});
