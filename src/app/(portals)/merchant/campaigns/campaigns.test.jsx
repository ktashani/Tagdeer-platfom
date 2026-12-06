import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const replaceMock = vi.fn();
let mockPathname = '/campaigns';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: replaceMock }),
  usePathname: () => mockPathname,
}));

import CampaignsRedirectPage from './page';

describe('Merchant CampaignsRedirectPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('redirects to /coupons on merchant subdomain', () => {
    mockPathname = '/campaigns';
    render(<CampaignsRedirectPage />);

    expect(replaceMock).toHaveBeenCalledWith('/coupons');
    expect(screen.getByRole('link', { name: /الانتقال إلى الكوبونات/i })).toHaveAttribute('href', '/coupons');
  });

  it('redirects to /merchant/coupons on path-prefixed route', () => {
    mockPathname = '/merchant/campaigns';
    render(<CampaignsRedirectPage />);

    expect(replaceMock).toHaveBeenCalledWith('/merchant/coupons');
    expect(screen.getByRole('link', { name: /الانتقال إلى الكوبونات/i })).toHaveAttribute('href', '/merchant/coupons');
  });
});
