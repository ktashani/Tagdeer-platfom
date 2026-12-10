import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { LoginModal } from './LoginModal';

const mockLoginWithOtp = vi.fn();
const mockLogin = vi.fn();
const mockAcceptTos = vi.fn();
const mockSetShowLoginModal = vi.fn();
const mockShowToast = vi.fn();
const mockSignInWithOAuth = vi.fn();
const mockSignInWithOtp = vi.fn();
const mockVerifyOtp = vi.fn();
const mockInvoke = vi.fn();

vi.mock('@/context/TagdeerContext', () => ({
    useTagdeer: () => ({
        showLoginModal: true,
        setShowLoginModal: mockSetShowLoginModal,
        loginWithOtp: mockLoginWithOtp,
        login: mockLogin,
        acceptTos: mockAcceptTos,
        showToast: mockShowToast,
        t: (k) => k,
        lang: 'en',
        isRTL: false,
        supabase: {
            functions: { invoke: mockInvoke },
            auth: {
                signInWithOAuth: mockSignInWithOAuth,
                signInWithOtp: mockSignInWithOtp,
                verifyOtp: mockVerifyOtp,
            },
        },
    }),
}));

describe('LoginModal — required Terms & Privacy consent across all signup channels', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        sessionStorage.clear();
        mockInvoke.mockResolvedValue({ data: { phone: '+218911234567' }, error: null });
        mockSignInWithOtp.mockResolvedValue({ error: null });
        mockVerifyOtp.mockResolvedValue({ data: { user: { id: 'usr-1' } }, error: null });
        mockSignInWithOAuth.mockResolvedValue({ error: null });
        mockAcceptTos.mockResolvedValue({ success: true });
        mockLoginWithOtp.mockResolvedValue(undefined);
    });

    it('requires checking the Terms & Privacy consent box for WhatsApp OTP and Facebook OAuth', async () => {
        render(<LoginModal />);

        const phoneInput = screen.getByPlaceholderText('+218 9X XXXXXXX / +90 5XX XXXXXXX');
        fireEvent.change(phoneInput, { target: { value: '+218911234567' } });

        const sendBtn = screen.getByRole('button', { name: /Send OTP via WhatsApp/i });
        const fbBtn = screen.getByRole('button', { name: /Continue with Facebook/i });

        // Both channels must remain disabled until Terms & Privacy tick is checked
        expect(sendBtn).toBeDisabled();
        expect(fbBtn).toBeDisabled();

        const consentCheckbox = screen.getByRole('checkbox');
        fireEvent.click(consentCheckbox);

        expect(sendBtn).not.toBeDisabled();
        expect(fbBtn).not.toBeDisabled();

        // Trigger WhatsApp OTP step -> moves to OTP screen with consent still required
        fireEvent.click(sendBtn);
        await waitFor(() => {
            expect(mockInvoke).toHaveBeenCalledWith('whatsapp-otp-send', { body: { phone: '+218911234567' } });
            expect(screen.getByRole('button', { name: /Verify & Login/i })).toBeInTheDocument();
        });

        // Verify OTP step also enforces consent checkbox before finalizing signup
        const otpInputs = screen.getAllByRole('textbox');
        otpInputs.forEach((input, idx) => {
            fireEvent.change(input, { target: { value: String(idx + 1) } });
        });

        const verifyBtn = screen.getByRole('button', { name: /Verify & Login/i });
        expect(verifyBtn).not.toBeDisabled();

        // Unchecking consent on OTP screen blocks final verification
        fireEvent.click(screen.getByRole('checkbox'));
        expect(verifyBtn).toBeDisabled();

        // Re-ticking consent allows final verification and passes tosAccepted: true
        fireEvent.click(screen.getByRole('checkbox'));
        fireEvent.click(verifyBtn);

        await waitFor(() => {
            expect(mockLoginWithOtp).toHaveBeenCalledWith('+218911234567', '123456', { tosAccepted: true });
        });
    });

    it('requires consent on Email OTP signup and calls acceptTos on verification without calling phone login()', async () => {
        render(<LoginModal />);

        // Switch to Email step
        fireEvent.click(screen.getByRole('button', { name: /Or sign in with Email/i }));

        const emailInput = screen.getByPlaceholderText('name@example.com');
        fireEvent.change(emailInput, { target: { value: 'user@example.com' } });

        const sendEmailBtn = screen.getByRole('button', { name: /Send OTP via Email/i });
        expect(sendEmailBtn).toBeDisabled();

        fireEvent.click(screen.getByRole('checkbox'));
        expect(sendEmailBtn).not.toBeDisabled();

        fireEvent.click(sendEmailBtn);
        await waitFor(() => {
            expect(mockSignInWithOtp).toHaveBeenCalledWith({
                email: 'user@example.com',
                options: expect.objectContaining({
                    data: { tos_accepted: true },
                }),
            });
        });

        const otpInputs = screen.getAllByRole('textbox');
        otpInputs.forEach((input) => fireEvent.change(input, { target: { value: '5' } }));

        fireEvent.click(screen.getByRole('button', { name: /Verify & Login/i }));

        await waitFor(() => {
            expect(mockVerifyOtp).toHaveBeenCalled();
            expect(mockAcceptTos).toHaveBeenCalled();
            expect(mockLogin).not.toHaveBeenCalled();
        });
    });

    it('persists tagdeer_tos_pending flag when consenting and clicking Facebook OAuth', async () => {
        render(<LoginModal />);

        fireEvent.click(screen.getByRole('checkbox'));
        fireEvent.click(screen.getByRole('button', { name: /Continue with Facebook/i }));

        await waitFor(() => {
            expect(sessionStorage.getItem('tagdeer_tos_pending')).toBe('1');
            expect(mockSignInWithOAuth).toHaveBeenCalledWith(expect.objectContaining({
                provider: 'facebook',
            }));
        });
    });
});
