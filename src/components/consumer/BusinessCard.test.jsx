import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import BusinessCard from './BusinessCard';

vi.mock('@/context/TagdeerContext', () => ({
    useTagdeer: () => ({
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
    }),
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
});
