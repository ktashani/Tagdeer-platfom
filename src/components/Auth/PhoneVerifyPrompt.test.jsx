import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const mockInvoke = vi.fn();
const mockFrom = vi.fn();

const stableCtx = {
    supabase: { functions: { invoke: (...a) => mockInvoke(...a) }, from: (...a) => mockFrom(...a) },
    lang: 'en',
    isRTL: false,
    user: { id: 'user-1', phone_verified: false },
};

vi.mock('@/context/TagdeerContext', () => ({ useTagdeer: () => stableCtx }));

import { PhoneVerifyPrompt } from './PhoneVerifyPrompt';

async function goToOtpStep() {
    fireEvent.change(screen.getByPlaceholderText('+218 9X XXXXXXX'), { target: { value: '+218912345678' } });
    fireEvent.click(screen.getByText('Send Verification Code via WhatsApp'));
    await waitFor(() => screen.getByText('Verify & Activate Phone'));
    const boxes = screen.getAllByRole('textbox');
    '123456'.split('').forEach((d, i) => fireEvent.change(boxes[i], { target: { value: d } }));
}

describe('PhoneVerifyPrompt', () => {
    beforeEach(() => {
        mockInvoke.mockReset();
        mockFrom.mockReset();
    });

    it('mounts without crashing', () => {
        render(<PhoneVerifyPrompt isOpen onClose={() => {}} onVerified={() => {}} />);
        expect(screen.getByText('Send Verification Code via WhatsApp')).toBeInTheDocument();
    });

    it('verifies in link mode with `code` and never writes phone_verified from the client', async () => {
        mockInvoke.mockImplementation((fn) => fn === 'whatsapp-otp-send'
            ? Promise.resolve({ data: { success: true }, error: null })
            : Promise.resolve({ data: { success: true, linked: true }, error: null }));
        const onVerified = vi.fn();
        render(<PhoneVerifyPrompt isOpen onClose={() => {}} onVerified={onVerified} />);

        await goToOtpStep();
        fireEvent.click(screen.getByText('Verify & Activate Phone'));

        await waitFor(() => expect(onVerified).toHaveBeenCalledWith('+218912345678'));
        expect(mockInvoke).toHaveBeenCalledWith('whatsapp-otp-verify', {
            body: { phone: '+218912345678', code: '123456', mode: 'link' },
        });
        expect(mockFrom).not.toHaveBeenCalled();
    });

    it('shows the server reason when the phone belongs to another account', async () => {
        mockInvoke.mockImplementation((fn) => fn === 'whatsapp-otp-send'
            ? Promise.resolve({ data: { success: true }, error: null })
            : Promise.resolve({
                data: null,
                error: { context: { json: () => Promise.resolve({ error: 'This phone number is already linked to another Tagdeer account.' }) } },
            }));
        const onVerified = vi.fn();
        render(<PhoneVerifyPrompt isOpen onClose={() => {}} onVerified={onVerified} />);

        await goToOtpStep();
        fireEvent.click(screen.getByText('Verify & Activate Phone'));

        await waitFor(() => expect(screen.getByText(/already linked to another Tagdeer account/)).toBeInTheDocument());
        expect(onVerified).not.toHaveBeenCalled();
    });
});
