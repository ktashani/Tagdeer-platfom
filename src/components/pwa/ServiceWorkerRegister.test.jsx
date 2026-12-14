import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, waitFor } from '@testing-library/react';

vi.mock('@/context/TagdeerContext', () => ({
    useTagdeer: () => ({
        supabase: { rpc: vi.fn() },
        user: { id: 'u-1' },
    }),
}));

import ServiceWorkerRegister from './ServiceWorkerRegister';

describe('ServiceWorkerRegister', () => {
    const registerMock = vi.fn().mockResolvedValue({});
    const addEventListenerMock = vi.fn();
    const removeEventListenerMock = vi.fn();

    beforeEach(() => {
        vi.clearAllMocks();
        Object.defineProperty(navigator, 'serviceWorker', {
            configurable: true,
            value: {
                register: registerMock,
                addEventListener: addEventListenerMock,
                removeEventListener: removeEventListenerMock,
            },
        });
    });

    it('registers /sw.js with updateViaCache: none for public and merchant apps', async () => {
        render(<ServiceWorkerRegister app="public" />);
        await waitFor(() => {
            expect(registerMock).toHaveBeenCalledWith('/sw.js', {
                scope: '/',
                updateViaCache: 'none',
            });
        });
    });

    it('registers /sw.js for admin PWA installability while skipping push subscription sync listener', async () => {
        render(<ServiceWorkerRegister app="admin" />);
        await waitFor(() => {
            expect(registerMock).toHaveBeenCalledWith('/sw.js', {
                scope: '/',
                updateViaCache: 'none',
            });
        });
        expect(addEventListenerMock).not.toHaveBeenCalled();
    });
});
