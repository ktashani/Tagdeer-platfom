import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { translations } from '@/i18n/translations';

const mockIsStandaloneMode = vi.fn(() => false);
const mockIsIosBrowserNeedsInstall = vi.fn(() => false);

vi.mock('@/lib/pushClient', () => ({
    isStandaloneMode: () => mockIsStandaloneMode(),
    isIosBrowserNeedsInstall: () => mockIsIosBrowserNeedsInstall(),
}));

vi.mock('@/context/TagdeerContext', () => ({
    useTagdeer: () => ({
        t: (key) => translations.en[key] || key,
        isRTL: false,
    }),
}));

import InstallPrompt from './InstallPrompt';
import { __resetInstallStoreForTests } from '@/lib/installPrompt';

describe('InstallPrompt', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        window.localStorage.clear();
        __resetInstallStoreForTests();
        mockIsStandaloneMode.mockReturnValue(false);
        mockIsIosBrowserNeedsInstall.mockReturnValue(false);
    });

    it('stays hidden when already running in standalone mode', () => {
        mockIsStandaloneMode.mockReturnValue(true);
        mockIsIosBrowserNeedsInstall.mockReturnValue(true);
        window.localStorage.setItem('tagdeer_pwa_visits_public', '5');

        const { container } = render(<InstallPrompt app="public" forceEligible={true} />);
        expect(container.firstChild).toBeNull();
    });

    it('shows the Install button on the 2nd visit when beforeinstallprompt fires and dismisses for 30 days', async () => {
        window.localStorage.setItem('tagdeer_pwa_visits_merchant', '1');

        render(<InstallPrompt app="merchant" />);

        const promptFn = vi.fn().mockResolvedValue(undefined);
        const event = new Event('beforeinstallprompt');
        event.prompt = promptFn;
        event.userChoice = Promise.resolve({ outcome: 'dismissed' });

        act(() => {
            window.dispatchEvent(event);
        });

        expect(await screen.findByText(translations.en.pwa_install_title_merchant)).toBeInTheDocument();
        // Marked so the stylesheet can lift it above the mobile tab bar (U1)
        expect(screen.getByRole('region', { name: translations.en.pwa_install_title_merchant })).toHaveAttribute('data-install-prompt');

        const dismissBtn = screen.getByRole('button', { name: translations.en.pwa_install_dismiss });
        fireEvent.click(dismissBtn);

        await waitFor(() => {
            expect(screen.queryByText(translations.en.pwa_install_title_merchant)).toBeNull();
        });
        expect(window.localStorage.getItem('tagdeer_pwa_install_dismissed_merchant')).toBeTruthy();
    });

    it('shows the iOS Add to Home Screen guide on iPhone Safari on 2nd visit', async () => {
        window.localStorage.setItem('tagdeer_pwa_visits_public', '2');
        mockIsIosBrowserNeedsInstall.mockReturnValue(true);

        render(<InstallPrompt app="public" />);

        expect(await screen.findByText(translations.en.pwa_ios_guide_title)).toBeInTheDocument();
        expect(screen.getByText(translations.en.pwa_ios_guide_steps)).toBeInTheDocument();

        // "Show me how" opens the step-by-step sheet
        fireEvent.click(screen.getByRole('button', { name: translations.en.pwa_ios_guide_how }));
        expect(screen.getByRole('dialog', { name: translations.en.pwa_ios_guide_title })).toBeInTheDocument();
        expect(screen.getByText(translations.en.pwa_ios_step_add)).toBeInTheDocument();
    });
});
