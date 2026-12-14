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

    it('stays off in a browser that signed in to the admin portal', async () => {
        const location = window.location;
        delete window.location;
        window.location = { ...location, hostname: 'tagdeer.app', pathname: '/' };
        document.cookie = 'tagdeer_no_analytics=1; path=/';
        try {
            const { container } = render(<GoogleAnalytics measurementId="G-TEST1234" />);
            await new Promise((r) => setTimeout(r, 0));
            expect(container.innerHTML).toBe('');
        } finally {
            document.cookie = 'tagdeer_no_analytics=0; path=/; max-age=0';
            window.location = location;
        }
    });
});
