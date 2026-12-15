// Small helpers for the merchant's Odoo connection (P6).

export async function callOdooSync(supabase, businessId, action) {
    if (!supabase?.functions?.invoke) return { success: false, error: 'Not available' };
    const { data, error } = await supabase.functions.invoke('odoo-sync', {
        body: { business_id: businessId, action },
    });
    if (!error) return data || { success: false, error: 'No answer' };
    try {
        const body = await error.context?.json?.();
        if (body?.error) return { success: false, ...body };
    } catch {
        // fall through to the generic message
    }
    return { success: false, error: error.message || 'Something went wrong' };
}

export function lastRunLine(run, isRTL = false) {
    if (!run) return '';
    if (run.ok === false) {
        return isRTL ? `آخر مزامنة فشلت: ${run.error || ''}`.trim() : `Last sync failed: ${run.error || ''}`.trim();
    }
    const parts = isRTL
        ? [`أُضيف ${run.stocked || 0}`, `استُخدم في Odoo ${run.used_in_odoo || 0}`, `أُرسل إلى Odoo ${run.sent_to_odoo || 0}`, `أُزيل ${run.removed || 0}`]
        : [`${run.stocked || 0} added`, `${run.used_in_odoo || 0} used in Odoo`, `${run.sent_to_odoo || 0} sent to Odoo`, `${run.removed || 0} removed`];
    return parts.join(' · ');
}

export function isEnterprise(tier) {
    return String(tier || '').toLowerCase() === 'enterprise';
}
