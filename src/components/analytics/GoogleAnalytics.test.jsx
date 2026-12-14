import React from 'react';
import { render, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';

vi.mock('next/script', () => ({
    default: ({ id, src, children }) => <script data-testid={id} data-src={src}>{children}</script>,
}));

import GoogleAnalytics from './GoogleAnalytics';

describe('GoogleAnalytics', () => {
    it('renders nothing without a measurement id', () => {
        const { container } = render(<GoogleAnalytics measurementId={null} />);
        expect(container.innerHTML).toBe('');
    });

    it('stays off on localhost (tests run there)', async () => {
        const { container } = render(<GoogleAnalytics measurementId="G-TEST1234" />);
        await new Promise((r) => setTimeout(r, 0));
        expect(container.innerHTML).toBe('');
    });

    it('loads gtag with the id on the public site', async () => {
        const location = window.location;
        delete window.location;
        window.location = { ...location, hostname: 'tagdeer.app', pathname: '/' };
        try {
            const { getByTestId } = render(<GoogleAnalytics measurementId="G-TEST1234" />);
            await waitFor(() => expect(getByTestId('tagdeer-ga4-src')).toBeInTheDocument());
            expect(getByTestId('tagdeer-ga4-src').dataset.src).toBe('https://www.googletagmanager.com/gtag/js?id=G-TEST1234');
            expect(getByTestId('tagdeer-ga4').textContent).toContain("gtag('config', 'G-TEST1234'");
            expect(getByTestId('tagdeer-ga4').textContent).toContain('allow_google_signals: false');
        } finally {
            window.location = location;
        }
    });

    it('stays off in an automated browser', async () => {
        const location = window.location;
        delete window.location;
        window.location = { ...location, hostname: 'tagdeer.app', pathname: '/', search: '' };
        Object.defineProperty(navigator, 'webdriver', { value: true, configurable: true });
        try {
            const { container } = render(<GoogleAnalytics measurementId="G-TEST1234" />);
            await new Promise((r) => setTimeout(r, 0));
            expect(container.innerHTML).toBe('');
        } finally {
            Object.defineProperty(navigator, 'webdriver', { value: false, configurable: true });
            window.location = location;
        }
    });

    it('stays off after ?no_analytics=1 and comes back with ?no_analytics=0', async () => {
        const location = window.location;
        delete window.location;
        window.location = { ...location, hostname: 'tagdeer.app', pathname: '/', search: '?no_analytics=1' };
        try {
            const first = render(<GoogleAnalytics measurementId="G-TEST1234" />);
            await new Promise((r) => setTimeout(r, 0));
            expect(first.container.innerHTML).toBe('');
            first.unmount();

            window.location = { ...window.location, search: '' };
            const second = render(<GoogleAnalytics measurementId="G-TEST1234" />);
            await new Promise((r) => setTimeout(r, 0));
            expect(second.container.innerHTML).toBe('');
            second.unmount();

            window.location = { ...window.location, search: '?no_analytics=0' };
            const third = render(<GoogleAnalytics measurementId="G-TEST1234" />);
            await waitFor(() => expect(third.getByTestId('tagdeer-ga4-src')).toBeInTheDocument());
        } finally {
            document.cookie = 'tagdeer_no_analytics=0; path=/; max-age=0';
            window.location = location;
        }
    });
});
