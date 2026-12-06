import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock TagdeerContext
const rawUsersData = [
    { id: '1', full_name: 'John Consumer', email: 'john@test.com', phone: '+218111', gader_points: 100, role: 'user', status: 'Active', created_at: '2026-01-01T00:00:00Z' },
    { id: '2', full_name: 'Sarah Merchant', email: 'sarah@biz.com', phone: '+218222', gader_points: 5500, role: 'merchant', status: 'Active', created_at: '2026-01-02T00:00:00Z' },
    { id: '3', full_name: 'Bad Actor', email: 'bad@test.com', phone: '+218333', gader_points: 0, role: 'user', status: 'Banned', created_at: '2026-01-03T00:00:00Z' },
    { id: '4', full_name: 'Flagged Merchant', email: 'flag@biz.com', phone: '+218444', gader_points: 200, role: 'merchant', status: 'Restricted', created_at: '2026-01-04T00:00:00Z' },
];

class QueryBuilder {
    constructor(tableName, data) {
        this.tableName = tableName;
        this.data = data ? [...data] : [];
        this.filters = [];
        this.selectOptions = {};
        this.orderBy = null;
        this.rangeVal = null;
        this.limitVal = null;
    }

    select(columns, options = {}) {
        this.selectOptions = options;
        return this;
    }

    eq(column, value) {
        this.filters.push({ type: 'eq', column, value });
        return this;
    }

    or(expression) {
        this.filters.push({ type: 'or', expression });
        return this;
    }

    order(column, options = {}) {
        this.orderBy = { column, options };
        return this;
    }

    range(from, to) {
        this.rangeVal = { from, to };
        return this;
    }

    limit(value) {
        this.limitVal = value;
        return this;
    }

    then(onFulfilled) {
        let resultData = [...this.data];

        // Apply filters
        for (const filter of this.filters) {
            if (filter.type === 'eq') {
                resultData = resultData.filter(item => item[filter.column] === filter.value);
            } else if (filter.type === 'or') {
                const match = filter.expression.match(/ilike\.%([^%]+)%/);
                if (match) {
                    const searchVal = match[1].toLowerCase();
                    resultData = resultData.filter(item => 
                        (item.full_name && item.full_name.toLowerCase().includes(searchVal)) ||
                        (item.email && item.email.toLowerCase().includes(searchVal)) ||
                        (item.phone && item.phone.toLowerCase().includes(searchVal))
                    );
                }
            }
        }

        const count = resultData.length;

        // Apply ordering
        if (this.orderBy) {
            const { column, options } = this.orderBy;
            resultData.sort((a, b) => {
                const valA = a[column];
                const valB = b[column];
                if (valA < valB) return options.ascending ? -1 : 1;
                if (valA > valB) return options.ascending ? 1 : -1;
                return 0;
            });
        }

        // Apply pagination/limit
        if (this.rangeVal) {
            const { from, to } = this.rangeVal;
            resultData = resultData.slice(from, to + 1);
        } else if (this.limitVal !== null) {
            resultData = resultData.slice(0, this.limitVal);
        }

        const response = {
            data: this.selectOptions.head ? null : resultData,
            count: count,
            error: null
        };

        return Promise.resolve(response).then(onFulfilled);
    }
}

const mockShowToast = vi.fn();
const mockSupabase = {
    from: vi.fn((tableName) => {
        if (tableName === 'profiles') {
            return new QueryBuilder('profiles', rawUsersData);
        }
        return new QueryBuilder(tableName, []);
    }),
    rpc: vi.fn(() => Promise.resolve({ error: null }))
};

vi.mock('@/context/TagdeerContext', () => ({
    useTagdeer: () => ({
        supabase: mockSupabase,
        showToast: mockShowToast
    })
}));

vi.mock('@/hooks/usePlatformConfig', () => ({
    usePlatformConfig: () => ({
        categories: [],
        regions: [],
        shieldPricing: { trust: 20, fatora: 50 },
        tierPricing: [],
        vipThresholds: { guest: 0, bronze: 20, silver: 1000, gold: 5000, vip: 20000 },
        adminRoles: ['super_admin', 'admin', 'assistant_admin', 'support_agent'],
        loading: false,
        error: null,
        refreshConfig: vi.fn()
    })
}));

vi.mock('date-fns', () => ({
    formatDistanceToNow: () => '1 hour ago'
}));

// Import after mocks
import UsersPage from './page';

// Mock ResizeObserver for jsdom
global.ResizeObserver = class ResizeObserver {
    observe() { }
    unobserve() { }
    disconnect() { }
};

describe('Admin Users Page', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        global.fetch = vi.fn(() =>
            Promise.resolve({
                ok: true,
                json: () => Promise.resolve({ authenticated: true, role: 'super_admin', email: 'admin@tagdeer.app' }),
            })
        );
    });

    it('renders the page with header and tabs', async () => {
        await act(async () => {
            render(<UsersPage />);
        });

        expect(screen.getByText('User Management')).toBeDefined();
        // Tab text appears in both desktop buttons and mobile select options
        expect(screen.getAllByText(/All Users/).length).toBeGreaterThanOrEqual(1);
        expect(screen.getAllByText(/Consumers/).length).toBeGreaterThanOrEqual(1);
        expect(screen.getAllByText(/Merchants/).length).toBeGreaterThanOrEqual(1);
    });

    it('displays all users on the All tab', async () => {
        await act(async () => {
            render(<UsersPage />);
        });

        // Wait for the users to render
        expect(screen.getByText('John Consumer')).toBeDefined();
        expect(screen.getByText('Sarah Merchant')).toBeDefined();
        expect(screen.getByText('Bad Actor')).toBeDefined();
        expect(screen.getByText('Flagged Merchant')).toBeDefined();
    });

    it('renders correct status badges', async () => {
        await act(async () => {
            render(<UsersPage />);
        });

        const activeBadges = screen.getAllByText('Active');
        const bannedBadges = screen.getAllByText('Banned');
        const restrictedBadges = screen.getAllByText('Restricted');

        expect(activeBadges.length).toBeGreaterThanOrEqual(1);
        expect(bannedBadges.length).toBeGreaterThanOrEqual(1);
        expect(restrictedBadges.length).toBeGreaterThanOrEqual(1);
    });

    it('renders correct role badges', async () => {
        await act(async () => {
            render(<UsersPage />);
        });

        const consumerBadges = screen.getAllByText('Consumer');
        const merchantBadges = screen.getAllByText('Merchant');

        expect(consumerBadges.length).toBe(2); // John + Bad Actor
        expect(merchantBadges.length).toBe(2); // Sarah + Flagged Merchant
    });

    it('filters by Consumers tab', async () => {
        await act(async () => {
            render(<UsersPage />);
        });

        // Target the desktop button (not the mobile <option>) by finding the button element
        const consumersTab = screen.getAllByText(/Consumers/).find(el => el.closest('button'));
        await act(async () => {
            fireEvent.click(consumersTab);
        });

        expect(screen.getByText('John Consumer')).toBeDefined();
        expect(screen.getByText('Bad Actor')).toBeDefined();
        expect(screen.queryByText('Sarah Merchant')).toBeNull();
        expect(screen.queryByText('Flagged Merchant')).toBeNull();
    });

    it('filters by Merchants tab', async () => {
        await act(async () => {
            render(<UsersPage />);
        });

        // Target the desktop button (not the mobile <option>) by finding the button element
        const merchantsTab = screen.getAllByText(/Merchants/).find(el => el.closest('button'));
        await act(async () => {
            fireEvent.click(merchantsTab);
        });

        expect(screen.getByText('Sarah Merchant')).toBeDefined();
        expect(screen.getByText('Flagged Merchant')).toBeDefined();
        expect(screen.queryByText('John Consumer')).toBeNull();
        expect(screen.queryByText('Bad Actor')).toBeNull();
    });

    it('shows restricted and banned counts in summary badges', async () => {
        await act(async () => {
            render(<UsersPage />);
        });

        expect(screen.getByText('1 Restricted')).toBeDefined();
        expect(screen.getByText('1 Banned')).toBeDefined();
    });

    it('search filters by user name', async () => {
        vi.useFakeTimers();
        await act(async () => {
            render(<UsersPage />);
        });

        const searchInput = screen.getByPlaceholderText('Search by name, email, phone...');
        await act(async () => {
            fireEvent.change(searchInput, { target: { value: 'John' } });
        });

        await act(async () => {
            vi.advanceTimersByTime(250);
        });

        expect(screen.getByText('John Consumer')).toBeDefined();
        expect(screen.queryByText('Sarah Merchant')).toBeNull();
        vi.useRealTimers();
    });
});
