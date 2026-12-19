import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PlatformHelp } from './PlatformHelp';

// Closed-over mock language state
let mockLang = 'en';

vi.mock('@/context/TagdeerContext', () => ({
    useTagdeer: () => ({
        lang: mockLang
    })
}));

vi.mock('@/hooks/usePlatformConfig', () => ({
    usePlatformConfig: () => ({ minGaderForRewards: 500 }),
}));

// Mock ResizeObserver for jsdom
global.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
};

describe('PlatformHelp Component', () => {
    beforeEach(() => {
        mockLang = 'en';
        vi.clearAllMocks();
    });

    it('mounts successfully and displays the default tab (Consumer Guide) in English', () => {
        render(<PlatformHelp defaultTab="consumer" />);

        // Header Title
        expect(screen.getByText('Tagdeer Guide | Platform Rules & Equity')).toBeDefined();
        
        // Tab buttons should exist
        expect(screen.getByText('Consumer Guide')).toBeDefined();
        expect(screen.getByText('Merchant Guide')).toBeDefined();

        // Consumer specific cards should be visible
        expect(screen.getByText('Your Gader and coupons')).toBeDefined();
        expect(screen.getByText('QR Code Scanning')).toBeDefined();
        expect(screen.getByText(/you need at least 500 Gader/)).toBeDefined();
        expect(screen.getByText('Fair Use & Platform Integrity')).toBeDefined();
        expect(screen.getByText('Evaluation (Tagdeer) Rules')).toBeDefined();

        // Merchant specific elements should NOT be visible initially
        expect(screen.queryByText('Subscription Tiers & Capabilities')).toBeNull();
        expect(screen.queryByText('Receipt checks & talking to customers')).toBeNull();
    });

    it('mounts successfully and displays the default tab (Merchant Guide) in English', () => {
        render(<PlatformHelp defaultTab="merchant" />);

        // Header Title
        expect(screen.getByText('Tagdeer Guide | Platform Rules & Equity')).toBeDefined();

        // Merchant specific elements should be visible
        expect(screen.getByText('Gader Index')).toBeDefined();
        expect(screen.getByText('Subscription Tiers & Capabilities')).toBeDefined();
        expect(screen.getByText('Receipt checks & talking to customers')).toBeDefined();

        // Consumer specific elements should NOT be visible
        expect(screen.queryByText('Your Gader and coupons')).toBeNull();
        expect(screen.queryByText('Fair Use & Platform Integrity')).toBeNull();
    });

    it('switches tabs correctly when buttons are clicked', () => {
        render(<PlatformHelp defaultTab="consumer" />);

        // Verify we are on consumer tab
        expect(screen.getByText('Your Gader and coupons')).toBeDefined();
        expect(screen.queryByText('Gader Index')).toBeNull();

        // Click Merchant Guide tab
        const merchantTabButton = screen.getByText('Merchant Guide').closest('button');
        expect(merchantTabButton).not.toBeNull();
        fireEvent.click(merchantTabButton);

        // Verify we switched to merchant tab
        expect(screen.queryByText('Your Gader and coupons')).toBeNull();
        expect(screen.getByText('Gader Index')).toBeDefined();

        // Click Consumer Guide tab back
        const consumerTabButton = screen.getByText('Consumer Guide').closest('button');
        expect(consumerTabButton).not.toBeNull();
        fireEvent.click(consumerTabButton);

        // Verify we switched back to consumer tab
        expect(screen.getByText('Your Gader and coupons')).toBeDefined();
        expect(screen.queryByText('Gader Index')).toBeNull();
    });

    it('properly localizes and formats the layout for Arabic (RTL) mode', () => {
        mockLang = 'ar';
        render(<PlatformHelp defaultTab="consumer" />);

        // Header Title in Arabic
        expect(screen.getByText('دليل منصة تقدير | قواعد وجدارة المنصة')).toBeDefined();
        expect(screen.getByText('أعطهم تقديرك، واكسب قدرك • اكتشف القوانين، الحدود، وحوافز الجدارة')).toBeDefined();

        // Tab buttons in Arabic
        expect(screen.getByText('دليل الزبون')).toBeDefined();
        expect(screen.getByText('دليل التاجر')).toBeDefined();

        // Consumer details in Arabic
        expect(screen.getByText('قَدْرك وكوبوناتك')).toBeDefined();
        expect(screen.getByText('مسح الكود (QR Scanning)')).toBeDefined();
        expect(screen.getByText('إرشادات الاستخدام العادل وأمان المنصة')).toBeDefined();
        
        // Assert fair use rules mentions
        expect(screen.getByText(/فترة انتظار المتجر الواحد/)).toBeDefined();
        expect(screen.getByText(/حماية التجوال/)).toBeDefined();
        expect(screen.getByText(/الحد اليومي العام/)).toBeDefined();
        expect(screen.getByText(/منع المسح الذاتي/)).toBeDefined();
    });

    it('renders the merchant subscription comparison table correctly in Arabic', () => {
        mockLang = 'ar';
        render(<PlatformHelp defaultTab="merchant" />);

        // Arabic headers & text
        expect(screen.getByText('مؤشر القدر (Gader Index)')).toBeDefined();
        expect(screen.getByText('مقارنة الباقات والاشتراكات')).toBeDefined();
        expect(screen.getByText('الميزة / القدرة')).toBeDefined();
        expect(screen.getByText('الباقة المجانية')).toBeDefined();
        expect(screen.getByText('باقة برو')).toBeDefined();
        expect(screen.getByText('باقة أعمال')).toBeDefined();

        // Receipt checks info (free for all 3 tiers per D-24)
        expect(screen.getByText('فحص الفواتير والرد على الزبائن')).toBeDefined();
        expect(screen.getByText(/القاعدة نفسها تنطبق على المدح والشكوى/)).toBeDefined();
        expect(screen.getAllByText('مجاناً')).toHaveLength(3);
    });

    it('hides the tab switcher and shows only the Consumer Guide when role="consumer"', () => {
        render(<PlatformHelp role="consumer" />);

        // Header Title
        expect(screen.getByText('Tagdeer Guide | Platform Rules & Equity')).toBeDefined();

        // Tab switcher buttons should NOT be visible
        expect(screen.queryByText('Consumer Guide')).toBeNull();
        expect(screen.queryByText('Merchant Guide')).toBeNull();

        // Consumer specific cards should be visible
        expect(screen.getByText('Your Gader and coupons')).toBeDefined();
        expect(screen.getByText('Fair Use & Platform Integrity')).toBeDefined();

        // Merchant specific elements should NOT be visible
        expect(screen.queryByText('Subscription Tiers & Capabilities')).toBeNull();
        expect(screen.queryByText('Receipt checks & talking to customers')).toBeNull();
    });

    it('hides the tab switcher and shows only the Merchant Guide when role="merchant"', () => {
        render(<PlatformHelp role="merchant" />);

        // Header Title
        expect(screen.getByText('Tagdeer Guide | Platform Rules & Equity')).toBeDefined();

        // Tab switcher buttons should NOT be visible
        expect(screen.queryByText('Consumer Guide')).toBeNull();
        expect(screen.queryByText('Merchant Guide')).toBeNull();

        // Merchant specific elements should be visible
        expect(screen.getByText('Gader Index')).toBeDefined();
        expect(screen.getByText('Subscription Tiers & Capabilities')).toBeDefined();
        expect(screen.getByText('Receipt checks & talking to customers')).toBeDefined();

        // Consumer specific elements should NOT be visible
        expect(screen.queryByText('Your Gader and coupons')).toBeNull();
        expect(screen.queryByText('Fair Use & Platform Integrity')).toBeNull();
    });
});
