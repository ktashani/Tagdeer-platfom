import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import HomeDirectoryLinks from './HomeDirectoryLinks';

const LISTINGS = [
    { slug: 'cafe-a', name: 'Cafe A', region: 'Tripoli', category: 'Café & Restaurants', recommends: 5, complains: 1 },
    { slug: 'clinic-b', name: 'Clinic B', region: 'Benghazi', category: 'Healthcare', recommends: 2, complains: 0 },
];

describe('HomeDirectoryLinks', () => {
    it('renders crawlable links to non-empty hubs and to top businesses', () => {
        render(<HomeDirectoryLinks listings={LISTINGS} />);

        expect(screen.getByRole('heading', { name: 'دليل تقدير حسب المدينة والقسم' })).toBeInTheDocument();
        const hrefs = screen.getAllByRole('link').map((a) => a.getAttribute('href'));
        expect(hrefs).toContain('/discover/tripoli');
        expect(hrefs).toContain('/discover/tripoli/restaurants');
        expect(hrefs).toContain('/discover/benghazi/healthcare');
        expect(hrefs).toContain('/discover/libya/restaurants');
        expect(hrefs).toContain('/b/cafe-a');
        expect(hrefs).toContain('/b/clinic-b');
        expect(hrefs).not.toContain('/discover/tripoli/healthcare');
        expect(hrefs).not.toContain('/discover/misrata');
    });

    it('renders nothing without listings', () => {
        const { container } = render(<HomeDirectoryLinks listings={null} />);
        expect(container).toBeEmptyDOMElement();
    });
});
