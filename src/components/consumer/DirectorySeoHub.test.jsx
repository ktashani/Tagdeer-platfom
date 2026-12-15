import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import DirectorySeoHub from './DirectorySeoHub';
import { resolveCategoryBySlug, resolveRegionBySlug } from '@/lib/seoTaxonomy';

describe('DirectorySeoHub SSR SEO Component', () => {
    it('renders Arabic City × Category heading, crawlable business links, Gader Index, and JSON-LD', () => {
        const region = resolveRegionBySlug('tripoli');
        const category = resolveCategoryBySlug('healthcare');

        const { container } = render(
            <DirectorySeoHub
                region={region}
                category={category}
                lang="ar"
                storefronts={[
                    {
                        slug: 'al-masarra-clinic-tripoli',
                        description: 'مصحة المسرة الطبية في بن عاشور بطرابلس.',
                        seo_metadata: { english_name: 'Al-Masarra Medical Clinic' },
                        businesses: {
                            id: 'biz-1',
                            name: 'مصحة المسرة الطبية',
                            region: 'Tripoli',
                            category: 'Healthcare',
                            display_score: 91,
                            recommends: 10,
                            complains: 1,
                            is_shielded: true,
                            claimed_by: 'owner-1',
                        },
                    },
                ]}
            />
        );

        expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('أفضل المصحات والعيادات في طرابلس');
        expect(screen.getByText('مصحة المسرة الطبية')).toBeInTheDocument();
        expect(screen.getByText('91%')).toBeInTheDocument();
        expect(screen.getByRole('link', { name: /مصحة المسرة الطبية/i })).toHaveAttribute(
            'href',
            '/b/al-masarra-clinic-tripoli'
        );

        const ldScripts = container.querySelectorAll('script[type="application/ld+json"]');
        expect(ldScripts.length).toBe(2);
        expect(ldScripts[0].textContent).toContain('BreadcrumbList');
        expect(ldScripts[1].textContent).toContain('ItemList');
    });

    it('shows an unclaimed business held at 70 as 70%+', () => {
        const region = resolveRegionBySlug('tripoli');
        render(
            <DirectorySeoHub
                region={region}
                lang="en"
                storefronts={[
                    {
                        slug: 'unclaimed-cafe-tripoli',
                        description: 'A cafe.',
                        seo_metadata: {},
                        businesses: {
                            id: 'biz-unclaimed',
                            name: 'Unclaimed Cafe',
                            region: 'Tripoli',
                            category: 'Café & Restaurants',
                            display_score: 70,
                            recommends: 20,
                            complains: 0,
                            is_shielded: false,
                            claimed_by: null,
                        },
                    },
                ]}
            />
        );
        expect(screen.getByText('70%+')).toBeInTheDocument();
    });

    it('renders only neighborhood (no redundant city) on city hubs, and neighborhood + city on nationwide hub', () => {
        const sampleStorefronts = [
            {
                slug: 'pizza-fakhry-tripoli',
                description: 'بيتزا فخري في شارع الزاوية.',
                seo_metadata: {
                    english_name: 'Pizza Fakhry',
                    neighborhood_ar: 'شارع الزاوية',
                    neighborhood_en: 'Zawiya Street',
                },
                businesses: {
                    id: 'biz-pizza',
                    name: 'بيتزا فخري',
                    region: 'Tripoli',
                    neighborhood: 'شارع الزاوية',
                    category: 'Café & Restaurants',
                    display_score: 50,
                    recommends: 0,
                    complains: 0,
                    is_shielded: false,
                },
            },
        ];

        const { container: cityContainer, unmount } = render(
            <DirectorySeoHub
                region={resolveRegionBySlug('tripoli')}
                category={resolveCategoryBySlug('restaurants')}
                lang="ar"
                storefronts={sampleStorefronts}
            />
        );
        const cityCard = cityContainer.querySelector('article');
        expect(cityCard.textContent).toContain('شارع الزاوية');
        expect(cityCard.textContent).not.toContain('شارع الزاوية، طرابلس');
        unmount();

        const { container: libyaContainer } = render(
            <DirectorySeoHub
                region={resolveRegionBySlug('libya')}
                category={resolveCategoryBySlug('restaurants')}
                lang="ar"
                storefronts={sampleStorefronts}
            />
        );
        const libyaCard = libyaContainer.querySelector('article');
        expect(libyaCard.textContent).toContain('شارع الزاوية');
        expect(libyaCard.textContent).toContain('، طرابلس');
    });
});
