/**
 * Minimal chainable Supabase query-builder mock for component tests.
 *
 *   const q = createQueryMock({ merchant_coupons: [{ id: 'c1' }] });
 *   supabase.from = q.from;
 *   ...
 *   expect(q.calls('merchant_coupons')).toContainEqual(['eq', 'distribution_rule', 'VIP_SCAN']);
 */
export function createQueryMock(tables = {}) {
    const log = {};

    const from = (table) => {
        const calls = [];
        (log[table] = log[table] || []).push(calls);
        const result = () => {
            const value = tables[table];
            const data = typeof value === 'function' ? value(calls) : value;
            return Promise.resolve({ data: data ?? [], error: null, count: Array.isArray(data) ? data.length : 0 });
        };
        const builder = {};
        ['select', 'eq', 'neq', 'in', 'gt', 'lt', 'gte', 'lte', 'order', 'range', 'limit', 'update', 'insert', 'delete', 'is', 'not']
            .forEach((method) => {
                builder[method] = (...args) => {
                    calls.push([method, ...args]);
                    return builder;
                };
            });
        builder.single = () => result();
        builder.maybeSingle = () => result();
        builder.then = (resolve, reject) => result().then(resolve, reject);
        return builder;
    };

    return {
        from,
        /** Flattened list of [method, ...args] for every query on a table. */
        calls: (table) => (log[table] || []).flat(),
    };
}
