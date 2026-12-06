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
});
