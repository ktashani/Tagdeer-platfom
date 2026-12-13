import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import CampaignChannelTabs from './CampaignChannelTabs';

describe('CampaignChannelTabs', () => {
    it('mounts with counts and reports tab changes', () => {
        const onChange = vi.fn();
        render(<CampaignChannelTabs activeTab="grow" onChange={onChange} counts={{ grow: 1, counter: 3 }} lang="en" />);

        expect(screen.getByRole('tab', { name: /Grow/ })).toHaveAttribute('aria-selected', 'true');
        expect(screen.getByTestId('tab-count-counter')).toHaveTextContent('3');
        fireEvent.click(screen.getByRole('tab', { name: /Counter & disputes/ }));
        expect(onChange).toHaveBeenCalledWith('counter');
    });

    it('shows Gader earned on Grow and scanner/inbox links on Counter', () => {
        const { rerender } = render(
            <CampaignChannelTabs activeTab="grow" redemptions={{ redeemed: 4, gader: 60 }} lang="en" />,
        );
        expect(screen.getByTestId('grow-summary')).toHaveTextContent('4 coupons');
        expect(screen.getByTestId('grow-summary')).toHaveTextContent('60 Gader');

        rerender(<CampaignChannelTabs activeTab="counter" lang="en" inboxHref="/merchant/inbox" dashboardHref="/merchant/dashboard" />);
        expect(screen.queryByTestId('grow-summary')).not.toBeInTheDocument();
        expect(screen.getByText(/Resolution inbox/).closest('a')).toHaveAttribute('href', '/merchant/inbox');
        expect(screen.getByText(/Scan a Gader Pass/).closest('a')).toHaveAttribute('href', '/merchant/dashboard');
    });

    it('renders Arabic labels', () => {
        render(<CampaignChannelTabs activeTab="counter" lang="ar" />);
        expect(screen.getByRole('tab', { name: /الكاونتر والاعتذارات/ })).toHaveAttribute('aria-selected', 'true');
    });
});
