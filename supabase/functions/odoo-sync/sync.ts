// One sync of one Odoo connection: read the program's coupons, let the
// database decide what to stock, void or mark used, then tell Odoo which
// coupons were used through Tagdeer. Pure code so it can be tested.

import { OdooClient, OdooError, type FetchLike, type SyncCard } from './odoo.ts';

export interface SyncTarget {
    integration_id: string;
    base_url: string;
    db_name: string;
    login: string;
    api_key: string;
    odoo_program_id: number | null;
    campaign_id: string | null;
}

export interface ApplyResult {
    run_id: string;
    stocked: number;
    used_in_odoo: number;
    removed: number;
    push_refs: number[];
}

/** What the database side has to offer. The edge function wires this to Supabase RPCs. */
export interface SyncDb {
    target(integrationId: string): Promise<SyncTarget>;
    apply(integrationId: string, cards: SyncCard[], trigger: 'schedule' | 'manual'): Promise<ApplyResult>;
    finish(runId: string, sent: number, error: string | null): Promise<void>;
    recordCheck(integrationId: string, ok: boolean, error: string | null, trigger: 'schedule' | 'manual' | 'test'): Promise<void>;
}

export interface SyncOutcome {
    ok: boolean;
    stocked: number;
    used_in_odoo: number;
    sent_to_odoo: number;
    removed: number;
    error: string | null;
}

export function safeError(err: unknown): string {
    if (err instanceof OdooError) return err.message;
    return 'The sync stopped on an unexpected error. Tagdeer will try again on the next run.';
}

export async function syncIntegration(
    db: SyncDb,
    integrationId: string,
    trigger: 'schedule' | 'manual',
    fetchImpl: FetchLike,
    today: Date = new Date(),
): Promise<SyncOutcome> {
    let target: SyncTarget;
    try {
        target = await db.target(integrationId);
    } catch {
        return { ok: false, stocked: 0, used_in_odoo: 0, sent_to_odoo: 0, removed: 0, error: 'Connection not found.' };
    }
    if (!target.odoo_program_id) {
        const error = 'Pick an Odoo coupon program first.';
        await db.recordCheck(integrationId, false, error, trigger);
        return { ok: false, stocked: 0, used_in_odoo: 0, sent_to_odoo: 0, removed: 0, error };
    }

    let cards: SyncCard[];
    let client: OdooClient;
    try {
        client = new OdooClient(target, fetchImpl);
        cards = await client.fetchProgramCards(target.odoo_program_id, today);
    } catch (err) {
        const error = safeError(err);
        await db.recordCheck(integrationId, false, error, trigger);
        return { ok: false, stocked: 0, used_in_odoo: 0, sent_to_odoo: 0, removed: 0, error };
    }

    const applied = await db.apply(integrationId, cards, trigger);

    let sent = 0;
    let pushError: string | null = null;
    if (applied.push_refs.length > 0) {
        try {
            sent = await client.markCardsUsed(applied.push_refs);
        } catch (err) {
            pushError = `Codes used through Tagdeer could not be marked used in Odoo: ${safeError(err)}`;
        }
    }
    await db.finish(applied.run_id, sent, pushError);
    if (pushError) {
        await db.recordCheck(integrationId, false, pushError, trigger);
    }
    return {
        ok: pushError === null,
        stocked: applied.stocked,
        used_in_odoo: applied.used_in_odoo,
        sent_to_odoo: sent,
        removed: applied.removed,
        error: pushError,
    };
}

// The schedule's token is a long random string with no dots; a user sign-in
// (JWT) always has dots, so only plausible tokens cost a database check.
export function looksLikeScheduleToken(token: string): boolean {
    return token.length >= 32 && token.length <= 512 && !token.includes(".");
}
