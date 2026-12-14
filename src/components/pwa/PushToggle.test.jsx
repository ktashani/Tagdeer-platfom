import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { translations } from '@/i18n/translations';

const mockDetectPushState = vi.fn();
const mockSubscribeCurrentDevice = vi.fn();
const mockUnsubscribeCurrentDevice = vi.fn();
const mockIsIosDevice = vi.fn(() => false);

vi.mock('@/lib/pushClient', () => ({
    detectPushState: (...args) => mockDetectPushState(...args),
    subscribeCurrentDevice: (...args) => mockSubscribeCurrentDevice(...args),
    unsubscribeCurrentDevice: (...args) => mockUnsubscribeCurrentDevice(...args),
    isIosDevice: (...args) => mockIsIosDevice(...args),
}));

const mockUpsert = vi.fn().mockResolvedValue({ error: null });
const mockMaybeSingle = vi.fn().mockResolvedValue({ data: { muted_types: [] }, error: null });
const mockShowToast = vi.fn();

const mockSupabase = {
    from: vi.fn(() => ({
        select: () => ({
            eq: () => ({
                maybeSingle: mockMaybeSingle,
            }),
        }),
        upsert: mockUpsert,
    })),
};

vi.mock('@/context/TagdeerContext', () => ({
    useTagdeer: () => ({
        user: { id: 'profile-1' },
        supabase: mockSupabase,
        t: (key) => translations.en[key] || key,
        isRTL: false,
        showToast: mockShowToast,
    }),
}));

import PushToggle from './PushToggle';

describe('PushToggle states and interactions', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockIsIosDevice.mockReturnValue(false);
        mockMaybeSingle.mockResolvedValue({ data: { muted_types: [] }, error: null });
        mockUpsert.mockResolvedValue({ error: null });
    });

    it('renders the off state and subscribes on tap', async () => {
        mockDetectPushState.mockResolvedValue({ state: 'off', subscription: null });
        mockSubscribeCurrentDevice.mockResolvedValue({ ok: true });

        render(<PushToggle app="public" />);

        const container = await screen.findByTestId('push-state-off');
        expect(container).toBeInTheDocument();

        const switchBtn = screen.getByRole('switch', { name: translations.en.push_toggle_label });
        expect(switchBtn).toHaveAttribute('data-state', 'unchecked');

        fireEvent.click(switchBtn);

        await waitFor(() => {
            expect(mockSubscribeCurrentDevice).toHaveBeenCalledWith(
                expect.objectContaining({ app: 'public', profileId: 'profile-1' })
            );
            expect(screen.getByTestId('push-state-on')).toBeInTheDocument();
        });
        expect(mockShowToast).toHaveBeenCalledWith(translations.en.push_enabled_toast);
    });

    it('renders the on state with category mute toggles and unsubscribes on toggle off', async () => {
        mockDetectPushState.mockResolvedValue({ state: 'on', subscription: { endpoint: 'https://push.example/1' } });
        mockUnsubscribeCurrentDevice.mockResolvedValue({ ok: true });

        render(<PushToggle app="merchant" />);

        await screen.findByTestId('push-state-on');
        const muteSwitch = screen.getByRole('switch', { name: translations.en.push_type_coupon_redeemed });
        fireEvent.click(muteSwitch);

        await waitFor(() => {
            expect(mockUpsert).toHaveBeenCalledWith(
                expect.objectContaining({
                    profile_id: 'profile-1',
                    enabled: true,
                    muted_types: ['coupon_redeemed'],
                }),
                { onConflict: 'profile_id' }
            );
        });

        const masterSwitch = screen.getByRole('switch', { name: translations.en.push_toggle_label });
        fireEvent.click(masterSwitch);

        await waitFor(() => {
            expect(mockUnsubscribeCurrentDevice).toHaveBeenCalled();
            expect(screen.getByTestId('push-state-off')).toBeInTheDocument();
        });
    });

    it('shows blocked-in-browser-settings guidance when permission is denied', async () => {
        mockDetectPushState.mockResolvedValue({ state: 'blocked', subscription: null });

        render(<PushToggle app="public" />);

        const blocked = await screen.findByTestId('push-state-blocked');
        expect(blocked).toHaveTextContent(translations.en.push_status_blocked_title);
        expect(blocked).toHaveTextContent(translations.en.push_status_blocked_steps);
        expect(screen.queryByRole('switch')).toBeNull();
    });

    it('shows iOS Add to Home Screen guide instead of a switch on iPhone Safari', async () => {
        mockDetectPushState.mockResolvedValue({ state: 'needs_install', subscription: null });

        render(<PushToggle app="public" />);

        const iosBox = await screen.findByTestId('push-state-needs-install');
        expect(iosBox).toHaveTextContent(translations.en.push_status_ios_install_title);
        expect(screen.queryByRole('switch')).toBeNull();
    });

    it('shows unsupported state when browser lacks push support or VAPID key', async () => {
        mockDetectPushState.mockResolvedValue({ state: 'unsupported', subscription: null });

        render(<PushToggle app="public" />);

        const unsupported = await screen.findByTestId('push-state-unsupported');
        expect(unsupported).toHaveTextContent(translations.en.push_status_unsupported);
    });
});
