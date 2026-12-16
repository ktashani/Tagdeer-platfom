import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

let mockPathname = '/admin';
vi.mock('next/navigation', () => ({
    usePathname: () => mockPathname,
}));

vi.mock('@/actions/adminAuth', () => ({
    logoutAdmin: vi.fn().mockResolvedValue(undefined),
}));

let mockRole = 'super_admin';
vi.mock('@/components/admin/AdminGuard', async () => {
    const actual = await vi.importActual('@/components/admin/AdminGuard');
    return {
        ...actual,
        useAdminRole: () => ({ role: mockRole }),
    };
});

vi.mock('@/context/TagdeerContext', () => ({
    useTagdeer: () => ({ supabase: null }),
}));

import AdminBottomNav from './AdminBottomNav';

describe('AdminBottomNav (W2)', () => {
    beforeEach(() => {
        mockPathname = '/admin';
        mockRole = 'super_admin';
    });

    it('renders the 4 primary tabs + More with data-bottom-tabbar and opens the categorized All Admin Views sheet', () => {
        render(<AdminBottomNav />);

        const nav = screen.getByRole('navigation', { name: 'Admin mobile navigation' });
        expect(nav).toHaveAttribute('data-bottom-tabbar', '');
        expect(screen.getByRole('link', { name: 'Pulse' })).toHaveAttribute('aria-current', 'page');
        expect(screen.getByRole('link', { name: 'Claims' })).toHaveAttribute('href', '/admin/requests');
        expect(screen.getByRole('link', { name: 'Disputes' })).toHaveAttribute('href', '/admin/disputes');
        expect(screen.getByRole('link', { name: 'Push' })).toHaveAttribute('href', '/admin/notifications');

        fireEvent.click(screen.getByRole('button', { name: 'More' }));

        const dialog = screen.getByRole('dialog', { name: 'All Admin Views' });
        expect(dialog).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Settings' })).toHaveAttribute('href', '/admin/settings');
        expect(screen.getByRole('link', { name: 'Financials' })).toHaveAttribute('href', '/admin/financials');
        expect(screen.getByRole('link', { name: 'Free-plan offers' })).toHaveAttribute('href', '/admin/plan-offers');
        expect(screen.getByRole('link', { name: 'Vote audit' })).toHaveAttribute('href', '/admin/vote-audit');

        fireEvent.click(screen.getByRole('button', { name: 'Close views sheet' }));
        expect(screen.queryByRole('dialog', { name: 'All Admin Views' })).not.toBeInTheDocument();
    });

    it('hides restricted admin routes for support_agent and swaps Push tab to Users', () => {
        mockRole = 'support_agent';
        render(<AdminBottomNav />);

        expect(screen.queryByRole('link', { name: 'Push' })).not.toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Users' })).toHaveAttribute('href', '/admin/users');

        fireEvent.click(screen.getByRole('button', { name: 'More' }));
        expect(screen.queryByRole('link', { name: 'Settings' })).not.toBeInTheDocument();
        expect(screen.queryByRole('link', { name: 'Financials' })).not.toBeInTheDocument();
        expect(screen.queryByRole('link', { name: 'Free-plan offers' })).not.toBeInTheDocument();
        expect(screen.queryByRole('link', { name: 'Broadcasts' })).not.toBeInTheDocument();
    });

    it('renders nothing on the admin login route', () => {
        mockPathname = '/admin/login';
        const { container } = render(<AdminBottomNav />);
        expect(container).toBeEmptyDOMElement();
    });
});
