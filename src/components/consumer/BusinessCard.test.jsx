import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import BusinessCard from './BusinessCard';

const mockUseTagdeer = vi.fn(() => ({
    voteReason: '',
    setVoteReason: vi.fn(),
    user: null,
    supabase: null,
    anonInteractions: 0,
    setAnonInteractions: vi.fn(),
    setUser: vi.fn(),
    showToast: vi.fn(),
    setShowLimitModal: vi.fn(),
    setBusinesses: vi.fn(),
}));

vi.mock('@/context/TagdeerContext', () => ({
    useTagdeer: () => mockUseTagdeer(),
}));

vi.mock('@/hooks/usePlatformConfig', () => ({
    usePlatformConfig: () => ({ commentBonus: { gader: 5, weight: 1.25, min_chars: 30 } }),
}));

vi.mock('@/app/actions/storage', () => ({
    getPresignedUploadUrl: vi.fn(),
}));

vi.mock('@/hooks/useVoteSubmission', () => ({
    useVoteSubmission: () => ({
        submitVote: vi.fn(),
    }),
}));

const mockT = (key) => ({
    Tripoli: 'طرابلس',
    'Café & Restaurants': 'مقاهي ومطاعم',
    gader_index: 'مؤشر القَدْر',
    migdar: 'مقدار',
    recommend: 'أنصح به',
    complain: 'لا أنصح به',
    logs: 'تجارب المجتمع',
}[key] || key);

const sampleBusiness = {
    id: 'biz-1',
    name: 'بيتزا فخري',
    region: 'Tripoli',
    neighborhood: 'شارع الزاوية',
    neighborhoodAr: 'شارع الزاوية',
    neighborhoodEn: 'Zawiya Street',
    category: 'Café & Restaurants',
    recommends: 0,
    complains: 0,
    display_score: 50,
    isClaimed: false,
    shield_level: 0,
    storefront: {
        slug: 'pizza-fakhry-tripoli',
        status: 'published',
        seo_metadata: {
            neighborhood_ar: 'شارع الزاوية',
            neighborhood_en: 'Zawiya Street',
        },
    },
    logs: [],
};

describe('BusinessCard — context-aware location UX', () => {
    it('shows hierarchical neighborhood + city when browsing nationwide (All) and invokes neighborhood filter on click', () => {
        const onSelectNeighborhood = vi.fn();
        render(
            <BusinessCard
                business={sampleBusiness}
                t={mockT}
                lang="ar"
                isRTL={true}
                shareToFacebook={vi.fn()}
                expandedLogs={{}}
                toggleLogs={vi.fn()}
                inlineVoteType={null}
                toggleInlineVote={vi.fn()}
                activeRegionFilter="All"
                onSelectNeighborhood={onSelectNeighborhood}
            />
        );

        expect(screen.getByText('بيتزا فخري')).toBeInTheDocument();
        const neighborhoodBtn = screen.getByRole('button', { name: /شارع الزاوية/ });
        expect(neighborhoodBtn).toBeInTheDocument();
        expect(neighborhoodBtn.textContent).toContain('طرابلس');

        fireEvent.click(neighborhoodBtn);
        expect(onSelectNeighborhood).toHaveBeenCalledWith('شارع الزاوية', 'Tripoli');
    });

    it('hides redundant city name when already filtered to the same city (Tripoli)', () => {
        render(
            <BusinessCard
                business={sampleBusiness}
                t={mockT}
                lang="ar"
                isRTL={true}
                shareToFacebook={vi.fn()}
                expandedLogs={{}}
                toggleLogs={vi.fn()}
                inlineVoteType={null}
                toggleInlineVote={vi.fn()}
                activeRegionFilter="Tripoli"
                onSelectNeighborhood={vi.fn()}
            />
        );

        const neighborhoodBtn = screen.getByRole('button', { name: /شارع الزاوية/ });
        expect(neighborhoodBtn.textContent).toContain('شارع الزاوية');
        expect(neighborhoodBtn.textContent).not.toContain('طرابلس');
    });

    it('omits redundant city pill when filtered to Tripoli and business has no specific neighborhood', () => {
        const cityWideBiz = {
            ...sampleBusiness,
            id: 'biz-2',
            name: 'مطعم الروبيان للمأكولات البحرية',
            neighborhood: null,
            neighborhoodAr: null,
            neighborhoodEn: null,
            storefront: { slug: 'al-roubian-seafood-tripoli', status: 'published', seo_metadata: {} },
        };

        render(
            <BusinessCard
                business={cityWideBiz}
                t={mockT}
                lang="ar"
                isRTL={true}
                shareToFacebook={vi.fn()}
                expandedLogs={{}}
                toggleLogs={vi.fn()}
                inlineVoteType={null}
                toggleInlineVote={vi.fn()}
                activeRegionFilter="Tripoli"
            />
        );

        expect(screen.getByText('مطعم الروبيان للمأكولات البحرية')).toBeInTheDocument();
        expect(screen.queryByText('طرابلس')).not.toBeInTheDocument();
        expect(screen.getByText('مقاهي ومطاعم')).toBeInTheDocument();
    });

    it('lets logged-in users with tos_accepted_at submit immediately, while showing consent checkbox if tos_accepted_at is missing', () => {
        mockUseTagdeer.mockReturnValue({
            voteReason: '',
            setVoteReason: vi.fn(),
            user: { id: 'u-consented', tos_accepted_at: '2026-12-10T07:00:00Z' },
            supabase: null,
            anonInteractions: 0,
            setAnonInteractions: vi.fn(),
            setUser: vi.fn(),
            showToast: vi.fn(),
            setShowLimitModal: vi.fn(),
            setBusinesses: vi.fn(),
        });

        const { unmount } = render(
            <BusinessCard
                business={sampleBusiness}
                t={mockT}
                lang="en"
                isRTL={false}
                shareToFacebook={vi.fn()}
                expandedLogs={{}}
                toggleLogs={vi.fn()}
                inlineVoteType="recommend"
                toggleInlineVote={vi.fn()}
                activeRegionFilter="All"
            />
        );

        expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Submit' })).not.toBeDisabled();
        unmount();

        mockUseTagdeer.mockReturnValue({
            voteReason: '',
            setVoteReason: vi.fn(),
            user: { id: 'u-legacy', tos_accepted_at: null },
            supabase: null,
            anonInteractions: 0,
            setAnonInteractions: vi.fn(),
            setUser: vi.fn(),
            showToast: vi.fn(),
            setShowLimitModal: vi.fn(),
            setBusinesses: vi.fn(),
        });

        render(
            <BusinessCard
                business={sampleBusiness}
                t={mockT}
                lang="en"
                isRTL={false}
                shareToFacebook={vi.fn()}
                expandedLogs={{}}
                toggleLogs={vi.fn()}
                inlineVoteType="recommend"
                toggleInlineVote={vi.fn()}
                activeRegionFilter="All"
            />
        );

        const consentBox = screen.getByRole('checkbox');
        const submitBtn = screen.getByRole('button', { name: 'Submit' });
        expect(submitBtn).toBeDisabled();
        fireEvent.click(consentBox);
        expect(submitBtn).not.toBeDisabled();
    });

    it('shows a first-Tagdeer prompt instead of empty score bars when a business has no Tagdeer yet (U1)', () => {
        mockUseTagdeer.mockReturnValue({
            voteReason: '', setVoteReason: vi.fn(), user: null, supabase: null, anonInteractions: 0,
            setAnonInteractions: vi.fn(), setUser: vi.fn(), showToast: vi.fn(), setShowLimitModal: vi.fn(), setBusinesses: vi.fn(),
        });
        const toggleInlineVote = vi.fn();
        render(
            <BusinessCard
                business={sampleBusiness}
                t={mockT}
                lang="ar"
                isRTL={true}
                shareToFacebook={vi.fn()}
                expandedLogs={{}}
                toggleLogs={vi.fn()}
                inlineVoteType={null}
                toggleInlineVote={toggleInlineVote}
                activeRegionFilter="All"
            />
        );

        expect(screen.getByText('كن أول من يقدّر هذا النشاط')).toBeInTheDocument();
        expect(screen.getByText('جديد')).toBeInTheDocument();
        expect(screen.queryByText('مؤشر القَدْر')).not.toBeInTheDocument();
        // No empty "community experiences (0)" toggle either
        expect(screen.queryByText('تجارب المجتمع')).not.toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'أنصح به' }));
        expect(toggleInlineVote).toHaveBeenCalledWith('biz-1', 'recommend');
    });
});

describe('BusinessCard — claim banner without the private score', () => {
    const renderCard = (business) =>
        render(
            <BusinessCard
                business={business}
                t={mockT}
                lang="en"
                isRTL={false}
                shareToFacebook={vi.fn()}
                expandedLogs={{}}
                toggleLogs={vi.fn()}
                inlineVoteType={null}
                toggleInlineVote={vi.fn()}
                filterRegion="All"
            />
        );
    const votedLogs = [{ id: 'l1', type: 'recommend', reason_text: null, created_at: '2026-12-01T00:00:00Z' }];

    it('shows the claim banner at the 70 cap without printing any other score', () => {
        renderCard({ ...sampleBusiness, display_score: 70, shadow_score: 96, recommends: 1, logs: votedLogs });
        expect(screen.getByText(/may score higher than 70%/)).toBeTruthy();
        expect(screen.queryByText(/96%/)).toBeNull();
    });

    it('marks a business with a public promotion running', () => {
        const { unmount } = renderCard({ ...sampleBusiness, hasPromotion: true });
        expect(screen.getByTestId('promotion-badge').textContent).toContain('Promotion running');
        unmount();
        renderCard({ ...sampleBusiness, hasPromotion: false });
        expect(screen.queryByTestId('promotion-badge')).toBeNull();
    });

    it('hides the claim banner below the cap and for claimed businesses', () => {
        const { unmount } = renderCard({ ...sampleBusiness, display_score: 58, recommends: 1, logs: votedLogs });
        expect(screen.queryByText(/may score higher than 70%/)).toBeNull();
        unmount();
        renderCard({ ...sampleBusiness, display_score: 90, isClaimed: true, recommends: 1, logs: votedLogs });
        expect(screen.queryByText(/may score higher than 70%/)).toBeNull();
    });
});

describe('BusinessCard — receipt checks apply to praise and complaints alike (PL-2)', () => {
    const base = {
        voteReason: '', setVoteReason: vi.fn(), user: null, supabase: null, anonInteractions: 0,
        setAnonInteractions: vi.fn(), setUser: vi.fn(), showToast: vi.fn(), setShowLimitModal: vi.fn(), setBusinesses: vi.fn(),
    };
    const renderCard = (business, toggleInlineVote, inlineVoteType = null) =>
        render(
            <BusinessCard
                business={business}
                t={mockT}
                lang="en"
                isRTL={false}
                shareToFacebook={vi.fn()}
                expandedLogs={{}}
                toggleLogs={vi.fn()}
                inlineVoteType={inlineVoteType}
                toggleInlineVote={toggleInlineVote}
                activeRegionFilter="All"
            />
        );

    it('asks a signed-out visitor to sign in before praising a shop with checks on', () => {
        const setShowLoginModal = vi.fn();
        mockUseTagdeer.mockReturnValue({ ...base, setShowLoginModal });
        const toggleInlineVote = vi.fn();
        renderCard({ ...sampleBusiness, shield_level: 1 }, toggleInlineVote);
        fireEvent.click(screen.getByRole('button', { name: 'أنصح به' }));
        expect(setShowLoginModal).toHaveBeenCalledWith(true);
        expect(toggleInlineVote).not.toHaveBeenCalled();
    });

    it('keeps Submit off until a receipt photo is attached at level 2', () => {
        mockUseTagdeer.mockReturnValue({ ...base, user: { id: 'u1', tos_accepted_at: '2026-01-01' }, setShowLoginModal: vi.fn() });
        renderCard({ ...sampleBusiness, shield_level: 2 }, vi.fn(), 'recommend');
        expect(screen.getByText(/receipt photo/)).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Submit' })).toBeDisabled();
    });
});
