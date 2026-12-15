// Talking to a merchant's Odoo (17 or later) over its external JSON-RPC API.
// Pure code with no Deno or network imports, so it can be tested with Vitest.
//
// Tagdeer only reads loyalty.program (id, name) and loyalty.card (id, code,
// points, expiration_date), asks which cards have no customer set, and writes
// points = 0 on cards used through Tagdeer. It never reads or sends a customer.

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface OdooConnection {
    base_url: string;
    db_name: string;
    login: string;
    api_key: string;
}

export interface OdooProgram {
    id: number;
    name: string;
}

export interface SyncCard {
    id: number;
    code: string;
    points: number;
    expired: boolean;
    free: boolean;
}

export const MAX_CARDS = 20000;
const REQUEST_TIMEOUT_MS = 20000;
const MAX_RESPONSE_BYTES = 8 * 1024 * 1024;
const WRITE_BATCH = 200;

export class OdooError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'OdooError';
    }
}

const LOCAL_SUFFIX = /(^|\.)(localhost|local|internal|localdomain|lan|home|corp)$/;

/** Same rule as public._normalize_odoo_url: https://host[:port] or null. */
export function normalizeOdooUrl(raw: unknown): string | null {
    let v = String(raw ?? '').trim().toLowerCase();
    if (!v) return null;
    if (!/^[a-z][a-z0-9+.-]*:\/\//.test(v)) v = `https://${v}`;
    if (!v.startsWith('https://')) return null;
    v = v.slice(8).split('/')[0].split('?')[0].split('#')[0];
    if (!v || v.includes('@')) return null;
    const [host, port, extra] = v.split(':');
    if (extra !== undefined) return null;
    if (port !== undefined && port !== '') {
        if (!/^[0-9]{1,5}$/.test(port) || Number(port) < 1 || Number(port) > 65535) return null;
    }
    if (!/^[a-z0-9]([a-z0-9.-]{0,251}[a-z0-9])?$/.test(host)) return null;
    if (!host.includes('.') || /^[0-9.]+$/.test(host) || LOCAL_SUFFIX.test(host) || host.includes('..')) return null;
    return `https://${host}${port && port !== '443' ? `:${port}` : ''}`;
}

/** An Odoo date (YYYY-MM-DD, or false) is expired when it is before today (UTC). */
export function isExpired(expiration: unknown, today: Date = new Date()): boolean {
    if (typeof expiration !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(expiration)) return false;
    return expiration.slice(0, 10) < today.toISOString().slice(0, 10);
}

function shortOdooMessage(err: unknown): string {
    const e = (err ?? {}) as { message?: unknown; data?: { message?: unknown; name?: unknown } };
    const inner = typeof e.data?.message === 'string' ? e.data.message : '';
    const outer = typeof e.message === 'string' ? e.message : '';
    const text = (inner || outer || 'Odoo returned an error').split('\n')[0].trim();
    return text.length > 200 ? `${text.slice(0, 197)}...` : text;
}

export class OdooClient {
    private uid: number | null = null;
    private nextId = 1;

    constructor(private readonly conn: OdooConnection, private readonly fetchImpl: FetchLike) {
        if (!normalizeOdooUrl(conn.base_url) || normalizeOdooUrl(conn.base_url) !== conn.base_url) {
            throw new OdooError('The Odoo address is not a public https address.');
        }
        if (!conn.db_name || !conn.login || !conn.api_key) {
            throw new OdooError('The Odoo connection is missing its database, login or API key.');
        }
    }

    private async call(service: string, method: string, args: unknown[]): Promise<unknown> {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
        let res: Response;
        try {
            res = await this.fetchImpl(`${this.conn.base_url}/jsonrpc`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                body: JSON.stringify({ jsonrpc: '2.0', method: 'call', params: { service, method, args }, id: this.nextId++ }),
                redirect: 'manual',
                signal: controller.signal,
            });
        } catch (err) {
            const aborted = (err as { name?: string })?.name === 'AbortError';
            throw new OdooError(aborted ? 'Odoo took too long to answer.' : 'Tagdeer could not reach this Odoo address.');
        } finally {
            clearTimeout(timer);
        }
        if (res.status >= 300 && res.status < 400) {
            throw new OdooError('The Odoo address redirects elsewhere. Use the final https address of your Odoo.');
        }
        if (!res.ok) {
            throw new OdooError(`Odoo answered with HTTP ${res.status}.`);
        }
        const text = await res.text();
        if (text.length > MAX_RESPONSE_BYTES) {
            throw new OdooError('Odoo sent back more data than Tagdeer accepts in one go.');
        }
        let body: { result?: unknown; error?: unknown };
        try {
            body = JSON.parse(text);
        } catch {
            throw new OdooError('This address did not answer like Odoo. Check the address.');
        }
        if (body && body.error) {
            throw new OdooError(shortOdooMessage(body.error));
        }
        return body?.result;
    }

    async version(): Promise<number> {
        const v = (await this.call('common', 'version', [])) as { server_version_info?: unknown[] } | null;
        const major = Number(v?.server_version_info?.[0]);
        return Number.isFinite(major) ? major : 0;
    }

    async login(): Promise<number> {
        const uid = await this.call('common', 'authenticate', [this.conn.db_name, this.conn.login, this.conn.api_key, {}]);
        if (typeof uid !== 'number' || uid <= 0) {
            throw new OdooError('Odoo did not accept this database, login and API key.');
        }
        this.uid = uid;
        return uid;
    }

    private async execute(model: string, method: string, args: unknown[], kwargs: Record<string, unknown> = {}): Promise<unknown> {
        if (this.uid === null) await this.login();
        return this.call('object', 'execute_kw', [this.conn.db_name, this.uid, this.conn.api_key, model, method, args, kwargs]);
    }

    /** Checks the version, logs in and lists active programs of type "coupons". */
    async listCouponPrograms(): Promise<{ version: number; programs: OdooProgram[] }> {
        const version = await this.version();
        if (version && version < 17) {
            throw new OdooError(`This is Odoo ${version}. Tagdeer works with Odoo 17 or later.`);
        }
        await this.login();
        const rows = (await this.execute('loyalty.program', 'search_read', [[['program_type', '=', 'coupons']]], {
            fields: ['id', 'name'],
            order: 'name asc',
            limit: 200,
        })) as Array<{ id: number; name: unknown }>;
        const programs = (Array.isArray(rows) ? rows : [])
            .filter((r) => Number.isInteger(r?.id) && r.id > 0)
            .map((r) => ({ id: r.id, name: typeof r.name === 'string' ? r.name : String(r.name ?? r.id) }));
        return { version, programs };
    }

    /** Every coupon of one program, with whether a customer is set on it (not who). */
    async fetchProgramCards(programId: number, today: Date = new Date()): Promise<SyncCard[]> {
        if (!Number.isInteger(programId) || programId <= 0) {
            throw new OdooError('Pick an Odoo coupon program first.');
        }
        const domain = [['program_id', '=', programId]];
        const rows = (await this.execute('loyalty.card', 'search_read', [domain], {
            fields: ['id', 'code', 'points', 'expiration_date'],
            order: 'id asc',
            limit: MAX_CARDS + 1,
        })) as Array<{ id: number; code: unknown; points: unknown; expiration_date: unknown }>;
        if (!Array.isArray(rows)) throw new OdooError('Odoo did not return the program coupons.');
        if (rows.length > MAX_CARDS) {
            throw new OdooError(`This Odoo program has more than ${MAX_CARDS.toLocaleString('en')} coupons. Use a smaller program.`);
        }
        const freeIds = (await this.execute('loyalty.card', 'search', [[...domain, ['partner_id', '=', false]]], {
            limit: MAX_CARDS + 1,
        })) as number[];
        const free = new Set(Array.isArray(freeIds) ? freeIds : []);
        return rows
            .filter((r) => Number.isInteger(r?.id) && r.id > 0 && typeof r.code === 'string' && r.code.trim() !== '')
            .map((r) => ({
                id: r.id,
                code: (r.code as string).trim(),
                points: Number(r.points) || 0,
                expired: isExpired(r.expiration_date, today),
                free: free.has(r.id),
            }));
    }

    /** Sets points to 0 on cards used through Tagdeer. Returns how many were written. */
    async markCardsUsed(cardIds: number[]): Promise<number> {
        const ids = [...new Set(cardIds.filter((id) => Number.isInteger(id) && id > 0))];
        let done = 0;
        for (let i = 0; i < ids.length; i += WRITE_BATCH) {
            const batch = ids.slice(i, i + WRITE_BATCH);
            await this.execute('loyalty.card', 'write', [batch, { points: 0 }]);
            done += batch.length;
        }
        return done;
    }
}

/** How many coupons a new Tagdeer campaign would get from these cards. */
export function countAvailable(cards: SyncCard[]): number {
    const codes = new Set<string>();
    for (const c of cards) {
        if (c.points > 0 && !c.expired && c.free) codes.add(c.code);
    }
    return codes.size;
}
