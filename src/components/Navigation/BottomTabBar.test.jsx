import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { BottomTabBar, activeTabFor, isTabBarHidden } from './BottomTabBar';

let mockPathname = '/';
vi.mock('next/navigation', () => ({
    usePathname: () => mockPathname,
}));

const setShowLoginModal = vi.fn();
let mockContext = { user: null, lang: 'ar', setShowLoginModal };
vi.mock('../../context/TagdeerContext', () => ({
    useTagdeer: () => mockContext,
}));

describe('BottomTabBar (U1)', () => {
    beforeEach(() => {
        mockPathname = '/';
        setShowLoginModal.mockClear();
        mockContext = { user: null, lang: 'ar', setShowLoginModal };
    });

    it('maps paths to tabs and hides on storefront and QR pages', () => {
        expect(activeTabFor('/')).toBe('home');
        expect(activeTabFor('/discover/tripoli')).toBe('discover');
        expect(activeTabFor('/wallet')).toBe('wallet');
        expect(activeTabFor('/profile')).toBe('account');
        expect(activeTabFor('/blog')).toBeNull();
        expect(isTabBarHidden('/b/pizza-fakhry-tripoli')).toBe(true);
        expect(isTabBarHidden('/redeem/ABC123')).toBe(true);
        expect(isTabBarHidden('/discover')).toBe(false);
    });

    it('renders the Arabic tabs with the current page marked, and the centre action opens Discover in rate mode', () => {
        mockPathname = '/discover';
        render(<BottomTabBar />);

        const nav = screen.getByRole('navigation', { name: 'التنقل السفلي' });
        expect(nav).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'الرئيسية' })).toHaveAttribute('href', '/');
        expect(screen.getByRole('link', { name: 'اكتشف' })).toHaveAttribute('aria-current', 'page');
        expect(screen.getByRole('link', { name: 'الرئيسية' })).not.toHaveAttribute('aria-current');
        expect(screen.getByRole('link', { name: 'أعطِ تقديرك' })).toHaveAttribute('href', '/discover?rate=1');
    });

    it('offers sign-in instead of the account tab when signed out', () => {
        render(<BottomTabBar />);
        fireEvent.click(screen.getByRole('button', { name: 'دخول' }));
        expect(setShowLoginModal).toHaveBeenCalledWith(true);
        expect(screen.queryByRole('link', { name: 'حسابي' })).not.toBeInTheDocument();
    });

    it('shows the clean wallet and account tabs without a floating Gader badge when signed in', () => {
        mockContext = { user: { id: 'u1', gader: 120 }, lang: 'en', setShowLoginModal };
        render(<BottomTabBar />);
        expect(screen.getByRole('link', { name: 'My coupons' })).toHaveAttribute('href', '/wallet');
        expect(screen.getByRole('link', { name: 'Account' })).toHaveAttribute('href', '/profile');
        expect(screen.queryByText('120')).not.toBeInTheDocument();
    });

    it('renders nothing on a storefront page', () => {
        mockPathname = '/b/pizza-fakhry-tripoli';
        const { container } = render(<BottomTabBar />);
        expect(container).toBeEmptyDOMElement();
    });
});
