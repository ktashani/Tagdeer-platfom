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

import InstallAppButton from './InstallAppButton';
import InstallPrompt from './InstallPrompt';
import { __resetInstallStoreForTests } from '@/lib/installPrompt';

function fireInstallPrompt(outcome = 'accepted') {
    const event = new Event('beforeinstallprompt', { cancelable: true });
    event.prompt = vi.fn().mockResolvedValue(undefined);
    event.userChoice = Promise.resolve({ outcome });
    act(() => {
        window.dispatchEvent(event);
    });
    return event;
}

describe('InstallAppButton', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        window.localStorage.clear();
        __resetInstallStoreForTests();
        mockIsStandaloneMode.mockReturnValue(false);
        mockIsIosBrowserNeedsInstall.mockReturnValue(false);
    });

    it('renders nothing when the browser offers no way to install', () => {
        const { container } = render(<InstallAppButton />);
        expect(container.firstChild).toBeNull();
    });

    it('opens the browser install dialog on Chrome/Edge and hides once installed', async () => {
        render(<InstallAppButton app="public" />);
        const event = fireInstallPrompt('accepted');

        const button = await screen.findByRole('button', { name: translations.en.pwa_install_cta });
        expect(event.defaultPrevented).toBe(true);

        fireEvent.click(button);

        await waitFor(() => expect(event.prompt).toHaveBeenCalledTimes(1));
        await waitFor(() => {
            expect(screen.queryByRole('button', { name: translations.en.pwa_install_cta })).toBeNull();
        });
    });

    it('shows the Add to Home Screen guide on iPhone and closes it with Escape', async () => {
        mockIsIosBrowserNeedsInstall.mockReturnValue(true);
        render(<InstallAppButton app="public" size="compact" />);

        fireEvent.click(await screen.findByRole('button', { name: translations.en.pwa_install_short }));

        const dialog = screen.getByRole('dialog', { name: translations.en.pwa_ios_guide_title });
        expect(dialog).toBeInTheDocument();
        expect(screen.getByText(translations.en.pwa_ios_step_share)).toBeInTheDocument();
        expect(screen.getByText(translations.en.pwa_ios_step_add)).toBeInTheDocument();
        expect(screen.getByText(translations.en.pwa_ios_step_confirm)).toBeInTheDocument();

        fireEvent.keyDown(window, { key: 'Escape' });
        expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('stays hidden when already running as the installed app', () => {
        mockIsStandaloneMode.mockReturnValue(true);
        mockIsIosBrowserNeedsInstall.mockReturnValue(false);
        const { container } = render(<InstallAppButton />);
        fireInstallPrompt();
        expect(container.firstChild).toBeNull();
    });

    it('shares one browser prompt with the install banner', async () => {
        window.localStorage.setItem('tagdeer_pwa_visits_public', '3');
        render(
            <>
                <InstallAppButton app="public" />
                <InstallPrompt app="public" />
            </>
        );
        const event = fireInstallPrompt('dismissed');

        // Both the header button and the banner offer the install
        const buttons = await screen.findAllByRole('button', { name: translations.en.pwa_install_cta });
        expect(buttons).toHaveLength(2);

        fireEvent.click(buttons[0]);
        await waitFor(() => expect(event.prompt).toHaveBeenCalledTimes(1));

        // The saved prompt can be used once, so neither offers it again on this page
        await waitFor(() => {
            expect(screen.queryAllByRole('button', { name: translations.en.pwa_install_cta })).toHaveLength(0);
        });
    });
});
