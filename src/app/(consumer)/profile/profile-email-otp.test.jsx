import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import ProfilePage from './page';

const mockUpdateUser = vi.fn();
const mockVerifyOtp = vi.fn();
const mockProfilesUpdate = vi.fn();
const mockSetUser = vi.fn();
const mockPush = vi.fn();

vi.mock('next/navigation', () => ({
    useRouter: () => ({ push: mockPush }),
}));

vi.mock('@/hooks/usePlatformConfig', () => ({
    usePlatformConfig: () => ({
        minGaderForRewards: 200,
        vipThresholds: { guest: 0, bronze: 20, silver: 1000, gold: 5000, vip: 20000 },
    }),
}));

vi.mock('@/components/profile/ProfileHeader', () => ({
    ProfileHeader: () => <div data-testid="profile-header" />,
}));
vi.mock('@/components/profile/LogHistory', () => ({
    LogHistory: () => <div data-testid="log-history" />,
}));
vi.mock('@/components/profile/GaderPassModal', () => ({
    GaderPassModal: () => null,
}));
vi.mock('@/components/profile/MilestoneChecklist', () => ({
    MilestoneChecklist: () => null,
}));

const mockLogsChain = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    ilike: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(),
    range: vi.fn().mockResolvedValue({ data: [], count: 0, error: null }),
};

vi.mock('@/context/TagdeerContext', () => ({
    useTagdeer: () => ({
        user: {
            id: 'usr-wa-1',
            phone: '+218928585021',
            full_name: 'Safwan',
            gader: 20,
            status: 'Active',
            profile_email: null,
            email: null,
        },
        setUser: mockSetUser,
        logout: vi.fn(),
        t: (k) => k,
        isRTL: false,
        setShowLoginModal: vi.fn(),
        lang: 'en',
        supabase: {
            auth: {
                updateUser: mockUpdateUser,
                verifyOtp: mockVerifyOtp,
            },
            from: vi.fn((table) => {
                if (table === 'profiles') {
                    return {
                        update: mockProfilesUpdate,
                    };
                }
                return mockLogsChain;
            }),
        },
    }),
}));

describe('ProfilePage — email validation OTP flow', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockUpdateUser.mockResolvedValue({ data: { user: { id: 'usr-wa-1' } }, error: null });
        mockVerifyOtp.mockResolvedValue({ data: { user: { id: 'usr-wa-1' } }, error: null });
        mockProfilesUpdate.mockReturnValue({
            eq: vi.fn().mockResolvedValue({ error: null }),
        });
    });

    it('sends real email_change OTP on Confirm and verifies code before saving to profiles', async () => {
        render(<ProfilePage />);

        const emailInput = screen.getByPlaceholderText('name@example.com');
        fireEvent.change(emailInput, { target: { value: 'Safwan@Example.com ' } });

        fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));

        await waitFor(() => {
            expect(mockUpdateUser).toHaveBeenCalledWith(
                { email: 'safwan@example.com' },
                expect.objectContaining({ emailRedirectTo: expect.stringContaining('/auth/callback') })
            );
            expect(screen.getByPlaceholderText('123456')).toBeInTheDocument();
        });

        fireEvent.change(screen.getByPlaceholderText('123456'), { target: { value: '654321' } });
        fireEvent.click(screen.getByRole('button', { name: 'Verify' }));

        await waitFor(() => {
            expect(mockVerifyOtp).toHaveBeenCalledWith({
                email: 'safwan@example.com',
                token: '654321',
                type: 'email_change',
            });
            expect(mockProfilesUpdate).toHaveBeenCalledWith({ email: 'safwan@example.com' });
        });
    });

    it('does not update profiles.email when verifyOtp rejects an invalid OTP code', async () => {
        mockVerifyOtp.mockResolvedValueOnce({
            data: null,
            error: { message: 'Token has expired or is invalid' },
        });

        render(<ProfilePage />);

        fireEvent.change(screen.getByPlaceholderText('name@example.com'), { target: { value: 'user@tagdeer.app' } });
        fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));

        await waitFor(() => {
            expect(screen.getByPlaceholderText('123456')).toBeInTheDocument();
        });

        fireEvent.change(screen.getByPlaceholderText('123456'), { target: { value: '000000' } });
        fireEvent.click(screen.getByRole('button', { name: 'Verify' }));

        await waitFor(() => {
            expect(mockVerifyOtp).toHaveBeenCalled();
            expect(screen.getByText(/Invalid or expired verification code/i)).toBeInTheDocument();
        });
        expect(mockProfilesUpdate).not.toHaveBeenCalled();
    });
});
