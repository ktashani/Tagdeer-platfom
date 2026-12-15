import { describe, expect, it, vi } from 'vitest';
import { OdooClient, OdooError, countAvailable, isExpired, normalizeOdooUrl, type FetchLike } from './odoo.ts';
import { looksLikeScheduleToken, syncIntegration, type SyncDb } from './sync.ts';

const CONN = { base_url: 'https://shop.odoo.com', db_name: 'shop', login: 'api@shop.ly', api_key: 'secret-key' };

type Handler = (service: string, method: string, args: unknown[]) => unknown;

function fakeOdoo(handler: Handler) {
    const calls: Array<{ url: string; service: string; method: string; args: unknown[]; init?: RequestInit }> = [];
    const fetchImpl = vi.fn(async (url: string, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body));
        const { service, method, args } = body.params;
        calls.push({ url, service, method, args, init });
        try {
            const result = handler(service, method, args);
            return new Response(JSON.stringify({ jsonrpc: '2.0', id: body.id, result }), { status: 200 });
        } catch (e) {
            return new Response(
                JSON.stringify({ jsonrpc: '2.0', id: body.id, error: { message: 'Odoo Server Error', data: { message: (e as Error).message } } }),
                { status: 200 },
            );
        }
    }) as unknown as FetchLike;
    return { fetchImpl, calls };
}

function standardOdoo(cards: Array<Record<string, unknown>>, freeIds: number[]) {
    return fakeOdoo((service, method, args) => {
        if (service === 'common' && method === 'version') return { server_version_info: [17, 0, 0, 'final', 0] };
        if (service === 'common' && method === 'authenticate') return args[2] === 'secret-key' ? 7 : false;
        if (service === 'object') {
            const [, , , model, m] = args as [string, number, string, string, string];
            if (model === 'loyalty.program' && m === 'search_read') return [{ id: 3, name: 'Tagdeer coupons' }];
            if (model === 'loyalty.card' && m === 'search_read') return cards;
            if (model === 'loyalty.card' && m === 'search') return freeIds;
            if (model === 'loyalty.card' && m === 'write') return true;
        }
        throw new Error(`unexpected ${service}.${method}`);
    });
}

describe('normalizeOdooUrl', () => {
    it('keeps public https addresses and drops paths and port 443', () => {
        expect(normalizeOdooUrl('https://Shop.Odoo.com/web#action=1')).toBe('https://shop.odoo.com');
        expect(normalizeOdooUrl('shop.odoo.com')).toBe('https://shop.odoo.com');
        expect(normalizeOdooUrl('https://erp.example.ly:443/')).toBe('https://erp.example.ly');
        expect(normalizeOdooUrl('https://erp.example.ly:8069')).toBe('https://erp.example.ly:8069');
    });

    it('refuses http, local names, IP addresses and user info', () => {
        for (const bad of ['http://shop.odoo.com', 'https://localhost', 'https://odoo', 'https://10.0.0.5',
            'https://user:pw@shop.odoo.com', 'https://odoo.internal', 'ftp://shop.odoo.com', '', 'https://a..b.com']) {
            expect(normalizeOdooUrl(bad)).toBeNull();
        }
    });
});

describe('isExpired', () => {
    const today = new Date('2026-12-15T10:00:00Z');
    it('treats only dates before today as expired', () => {
        expect(isExpired('2026-12-14', today)).toBe(true);
        expect(isExpired('2026-12-15', today)).toBe(false);
        expect(isExpired(false, today)).toBe(false);
    });
});

describe('OdooClient', () => {
    it('refuses an address that is not a public https address', () => {
        expect(() => new OdooClient({ ...CONN, base_url: 'http://shop.odoo.com' }, vi.fn() as unknown as FetchLike)).toThrow(OdooError);
    });

    it('lists coupon programs after logging in, without following redirects', async () => {
        const { fetchImpl, calls } = standardOdoo([], []);
        const client = new OdooClient(CONN, fetchImpl);
        const out = await client.listCouponPrograms();
        expect(out).toEqual({ version: 17, programs: [{ id: 3, name: 'Tagdeer coupons' }] });
        expect(calls.every((c) => c.url === 'https://shop.odoo.com/jsonrpc')).toBe(true);
        expect(calls.every((c) => c.init?.redirect === 'manual')).toBe(true);
        const search = calls.find((c) => c.method === 'execute_kw')!;
        expect(search.args.slice(3, 6)).toEqual(['loyalty.program', 'search_read', [[['program_type', '=', 'coupons']]]]);
    });

    it('refuses Odoo older than 17', async () => {
        const { fetchImpl } = fakeOdoo((s, m) => (m === 'version' ? { server_version_info: [16, 0] } : 7));
        await expect(new OdooClient(CONN, fetchImpl).listCouponPrograms()).rejects.toThrow(/Odoo 16/);
    });

    it('says plainly when the login is refused', async () => {
        const { fetchImpl } = standardOdoo([], []);
        const client = new OdooClient({ ...CONN, api_key: 'wrong' }, fetchImpl);
        await expect(client.listCouponPrograms()).rejects.toThrow('Odoo did not accept this database, login and API key.');
    });

    it('reads coupons without any customer field and marks which have no customer', async () => {
        const { fetchImpl, calls } = standardOdoo(
            [
                { id: 1, code: ' OD-1 ', points: 1, expiration_date: false },
                { id: 2, code: 'OD-2', points: 0, expiration_date: false },
                { id: 3, code: 'OD-3', points: 1, expiration_date: '2026-01-01' },
                { id: 4, code: 'OD-4', points: 1, expiration_date: false },
                { id: 5, code: '', points: 1, expiration_date: false },
            ],
            [1, 2, 3],
        );
        const cards = await new OdooClient(CONN, fetchImpl).fetchProgramCards(3, new Date('2026-12-15T00:00:00Z'));
        expect(cards).toEqual([
            { id: 1, code: 'OD-1', points: 1, expired: false, free: true },
            { id: 2, code: 'OD-2', points: 0, expired: false, free: true },
            { id: 3, code: 'OD-3', points: 1, expired: true, free: true },
            { id: 4, code: 'OD-4', points: 1, expired: false, free: false },
        ]);
        expect(countAvailable(cards)).toBe(1);
        const read = calls.find((c) => c.method === 'execute_kw' && (c.args as unknown[])[4] === 'search_read')!;
        const fields = ((read.args as unknown[])[6] as { fields: string[] }).fields;
        expect(fields).toEqual(['id', 'code', 'points', 'expiration_date']);
        expect(JSON.stringify(calls.map((c) => c.args))).not.toMatch(/partner_id['"],\s*['"]?(name|email|phone)/);
    });

    it('marks used coupons in batches of 200', async () => {
        const { fetchImpl, calls } = standardOdoo([], []);
        const ids = Array.from({ length: 450 }, (_, i) => i + 1);
        expect(await new OdooClient(CONN, fetchImpl).markCardsUsed([...ids, 1, -2])).toBe(450);
        const writes = calls.filter((c) => (c.args as unknown[])[4] === 'write');
        expect(writes.map((w) => ((w.args as unknown[])[5] as unknown[])[0] as number[]).map((b) => b.length)).toEqual([200, 200, 50]);
        expect(((writes[0].args as unknown[])[5] as unknown[])[1]).toEqual({ points: 0 });
    });

    it('refuses a redirect instead of following it', async () => {
        const fetchImpl = vi.fn(async () => new Response(null, { status: 302, headers: { location: 'https://elsewhere.example' } })) as unknown as FetchLike;
        await expect(new OdooClient(CONN, fetchImpl).login()).rejects.toThrow(/redirects elsewhere/);
    });

    it('turns a non-JSON page into a plain message', async () => {
        const fetchImpl = vi.fn(async () => new Response('<html>hello</html>', { status: 200 })) as unknown as FetchLike;
        await expect(new OdooClient(CONN, fetchImpl).login()).rejects.toThrow(/did not answer like Odoo/);
    });
});

describe('syncIntegration', () => {
    function fakeDb(overrides: Partial<SyncDb> = {}) {
        const db: SyncDb & { checks: unknown[]; finished: unknown[]; applied: unknown[] } = {
            checks: [],
            finished: [],
            applied: [],
            target: vi.fn(async () => ({ integration_id: 'i1', ...CONN, odoo_program_id: 3, campaign_id: 'c1' })),
            apply: vi.fn(async (_id, cards) => {
                db.applied.push(cards);
                return { run_id: 'r1', stocked: 2, used_in_odoo: 1, removed: 0, push_refs: [9] };
            }),
            finish: vi.fn(async (runId, sent, error) => { db.finished.push([runId, sent, error]); }),
            recordCheck: vi.fn(async (...args) => { db.checks.push(args); }),
            ...overrides,
        };
        return db;
    }

    it('reads, applies and tells Odoo about coupons used through Tagdeer', async () => {
        const { fetchImpl, calls } = standardOdoo([{ id: 9, code: 'OD-9', points: 1, expiration_date: false }], [9]);
        const db = fakeDb();
        const out = await syncIntegration(db, 'i1', 'manual', fetchImpl);
        expect(out).toEqual({ ok: true, stocked: 2, used_in_odoo: 1, sent_to_odoo: 1, removed: 0, error: null });
        expect(db.finished).toEqual([['r1', 1, null]]);
        expect(db.checks).toEqual([]);
        expect(calls.some((c) => (c.args as unknown[])[4] === 'write')).toBe(true);
    });

    it('records a plain error and touches nothing when Odoo refuses the login', async () => {
        const { fetchImpl } = standardOdoo([], []);
        const db = fakeDb({ target: vi.fn(async () => ({ integration_id: 'i1', ...CONN, api_key: 'wrong', odoo_program_id: 3, campaign_id: 'c1' })) });
        const out = await syncIntegration(db, 'i1', 'schedule', fetchImpl);
        expect(out.ok).toBe(false);
        expect(db.applied).toEqual([]);
        expect(db.checks).toEqual([['i1', false, 'Odoo did not accept this database, login and API key.', 'schedule']]);
    });

    it('keeps the database result when marking used coupons in Odoo fails', async () => {
        const { fetchImpl } = fakeOdoo((service, method, args) => {
            if (method === 'version') return { server_version_info: [17] };
            if (method === 'authenticate') return 7;
            const m = (args as unknown[])[4];
            if (m === 'search_read') return [];
            if (m === 'search') return [];
            throw new Error('Access denied on loyalty.card');
        });
        const db = fakeDb();
        const out = await syncIntegration(db, 'i1', 'schedule', fetchImpl);
        expect(out.ok).toBe(false);
        expect(out.stocked).toBe(2);
        expect(db.finished).toEqual([['r1', 0, expect.stringContaining('Access denied on loyalty.card')]]);
    });

    it('asks for a program when none is chosen', async () => {
        const db = fakeDb({ target: vi.fn(async () => ({ integration_id: 'i1', ...CONN, odoo_program_id: null, campaign_id: null })) });
        const out = await syncIntegration(db, 'i1', 'manual', vi.fn() as unknown as FetchLike);
        expect(out.error).toBe('Pick an Odoo coupon program first.');
    });
});

describe('looksLikeScheduleToken', () => {
    it('accepts a long random token and refuses sign-ins and short strings', () => {
        expect(looksLikeScheduleToken('a1'.repeat(32))).toBe(true);
        expect(looksLikeScheduleToken('eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.c2lnbmF0dXJlLXNpZ25hdHVyZQ')).toBe(false);
        expect(looksLikeScheduleToken('short')).toBe(false);
        expect(looksLikeScheduleToken('')).toBe(false);
        expect(looksLikeScheduleToken('x'.repeat(600))).toBe(false);
    });
});
