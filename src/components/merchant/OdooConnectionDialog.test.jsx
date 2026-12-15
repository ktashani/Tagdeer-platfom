import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import OdooConnectionDialog from './OdooConnectionDialog';
import { callOdooSync, lastRunLine, isEnterprise } from '@/lib/odooConnection';

function fakeSupabase({ status, rpcs = {}, invoke }) {
    const rpc = vi.fn((name, args) => {
        if (name === 'odoo_connection_status') return Promise.resolve({ data: typeof status === 'function' ? status() : status });
        if (rpcs[name]) return Promise.resolve({ data: rpcs[name](args) });
        return Promise.resolve({ data: { success: true } });
    });
    return { rpc, functions: { invoke: invoke || vi.fn(() => Promise.resolve({ data: { success: true } })) } };
}

const CONNECTED = {
    success: true, connected: true, plan_ok: true, integration_id: 'i-1',
    base_url: 'https://shop.odoo.com', db_name: 'shop', login: 'api@shop.ly', has_key: true,
    program_id: null, status: 'not_tested', runs: [],
};

describe('OdooConnectionDialog', () => {
    it('tells a merchant without Enterprise that it needs the plan', async () => {
        const supabase = fakeSupabase({ status: { success: true, connected: false, plan_ok: false } });
        render(<OdooConnectionDialog businessId="b-1" supabase={supabase} />);
        fireEvent.click(screen.getByRole('button', { name: /Odoo/ }));
        expect(await screen.findByTestId('odoo-needs-enterprise')).toHaveTextContent('Enterprise plan');
    });

    it('saves the connection, tests it and lists the coupon programs', async () => {
        let current = { success: true, connected: false, plan_ok: true };
        const invoke = vi.fn(() => Promise.resolve({ data: { success: true, version: 17, programs: [{ id: 3, name: 'Tagdeer coupons' }] } }));
        const supabase = fakeSupabase({
            status: () => current,
            rpcs: { save_odoo_connection: () => { current = CONNECTED; return { success: true }; } },
            invoke,
        });
        render(<OdooConnectionDialog businessId="b-1" supabase={supabase} />);
        fireEvent.click(screen.getByRole('button', { name: /Odoo/ }));
        fireEvent.change(await screen.findByLabelText('Odoo address'), { target: { value: 'https://shop.odoo.com' } });
        fireEvent.change(screen.getByLabelText('Database'), { target: { value: 'shop' } });
        fireEvent.change(screen.getByLabelText('Login'), { target: { value: 'api@shop.ly' } });
        fireEvent.change(screen.getByLabelText('API key'), { target: { value: 'k-123' } });
        fireEvent.click(screen.getByRole('button', { name: 'Save and test' }));
        await waitFor(() => expect(supabase.rpc).toHaveBeenCalledWith('save_odoo_connection', {
            p_business_id: 'b-1', p_base_url: 'https://shop.odoo.com', p_db_name: 'shop', p_login: 'api@shop.ly', p_api_key: 'k-123',
        }));
        await waitFor(() => expect(invoke).toHaveBeenCalledWith('odoo-sync', { body: { business_id: 'b-1', action: 'test' } }));
        expect(await screen.findByRole('option', { name: 'Tagdeer coupons' })).toBeInTheDocument();
        expect(screen.getByLabelText('API key')).toHaveValue('');
    });

    it('never fills the API key back in', async () => {
        const supabase = fakeSupabase({ status: CONNECTED });
        render(<OdooConnectionDialog businessId="b-1" supabase={supabase} />);
        fireEvent.click(screen.getByRole('button', { name: /Odoo/ }));
        await waitFor(() => expect(screen.getByLabelText('Odoo address')).toHaveValue('https://shop.odoo.com'));
        expect(screen.getByLabelText('API key')).toHaveValue('');
        expect(screen.getByLabelText('API key')).toHaveAttribute('placeholder', 'Saved. Leave empty to keep it.');
    });

    it('shows the last sync and syncs on request', async () => {
        const status = {
            ...CONNECTED, program_id: 3, program_name: 'Tagdeer coupons', status: 'ok',
            campaign: { id: 'mc-1', title: 'Odoo codes', status: 'active' },
            runs: [{ ok: true, stocked: 4, used_in_odoo: 1, sent_to_odoo: 2, removed: 0 }],
        };
        const invoke = vi.fn(() => Promise.resolve({ data: { success: true, ok: true, stocked: 1, used_in_odoo: 0, sent_to_odoo: 0, removed: 0 } }));
        const showToast = vi.fn();
        render(<OdooConnectionDialog businessId="b-1" supabase={fakeSupabase({ status, invoke })} showToast={showToast} />);
        fireEvent.click(screen.getByRole('button', { name: /Odoo/ }));
        expect(await screen.findByTestId('odoo-status')).toHaveTextContent('4 added · 1 used in Odoo · 2 sent to Odoo · 0 removed');
        fireEvent.click(screen.getByRole('button', { name: /Sync now/ }));
        await waitFor(() => expect(invoke).toHaveBeenCalledWith('odoo-sync', { body: { business_id: 'b-1', action: 'sync' } }));
        await waitFor(() => expect(showToast).toHaveBeenCalledWith('Synced with Odoo'));
    });
});

describe('odooConnection helpers', () => {
    it('reads the error from a refused function call', async () => {
        const supabase = { functions: { invoke: vi.fn(() => Promise.resolve({ data: null, error: { message: 'non-2xx', context: { json: () => Promise.resolve({ error: 'Synced less than a minute ago. Try again in a minute.' }) } } })) } };
        expect(await callOdooSync(supabase, 'b-1', 'sync')).toEqual({ success: false, error: 'Synced less than a minute ago. Try again in a minute.' });
    });

    it('describes a failed run and spots the Enterprise plan', () => {
        expect(lastRunLine({ ok: false, error: 'Odoo took too long to answer.' })).toBe('Last sync failed: Odoo took too long to answer.');
        expect(isEnterprise('Enterprise')).toBe(true);
        expect(isEnterprise('Pro')).toBe(false);
    });
});
