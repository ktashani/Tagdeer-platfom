// P5: helpers for campaigns of imported codes (the merchant's own POS codes).

const MAX_CODE_LENGTH = 128;

// Reads a TXT (one code per line) or CSV (code in the first column) file.
// Keeps the order and the repeats: the server says which codes it left out and why.
export function parseCodeFile(text) {
    if (typeof text !== 'string' || text.length === 0) return [];
    const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
    const codes = [];
    lines.forEach((line, index) => {
        let first = line.split(/[,;\t]/)[0] ?? '';
        first = first.trim().replace(/^"(.*)"$/, '$1').trim();
        if (!first) return;
        // A header such as "code" or "coupon code" on the first line is not a code.
        if (index === 0 && /^(coupon\s*)?codes?$/i.test(first)) return;
        codes.push(first);
    });
    return codes;
}

const REASONS = {
    duplicate_in_file: { en: 'Repeated in the file', ar: 'مكرر في الملف' },
    too_long: { en: `Longer than ${MAX_CODE_LENGTH} characters`, ar: `أطول من ${MAX_CODE_LENGTH} حرفًا` },
    already_imported: { en: 'Already in one of your campaigns', ar: 'موجود في إحدى حملاتك' },
    already_in_use: { en: 'Already used in Tagdeer', ar: 'مستخدم مسبقًا في تقدير' },
    empty: { en: 'Empty', ar: 'فارغ' },
};

export function reasonLabel(reason, isRTL = false) {
    const entry = REASONS[reason];
    if (!entry) return isRTL ? 'غير صالح' : 'Not valid';
    return isRTL ? entry.ar : entry.en;
}

// "12 left · 30 with customers · 8 used"
export function stockLine(stock, isRTL = false) {
    if (!stock) return '';
    const left = Number(stock.in_stock) || 0;
    const out = Number(stock.with_customers) || 0;
    const used = Number(stock.used_count) || 0;
    return isRTL
        ? `متبقٍ ${left} · لدى العملاء ${out} · مستخدم ${used}`
        : `${left} left · ${out} with customers · ${used} used`;
}

export function stockByProgram(rows) {
    const map = {};
    (rows || []).forEach((row) => {
        if (row?.program_id) map[row.program_id] = row;
    });
    return map;
}

export function topUpMessage(result, isRTL = false) {
    if (!result?.success) return result?.error || (isRTL ? 'تعذّرت إضافة الأكواد' : 'Could not add the codes');
    const added = Number(result.added) || 0;
    const left = Number(result.rejected_count) || 0;
    let msg = isRTL ? `أُضيف ${added} كود` : `Added ${added} code${added === 1 ? '' : 's'}`;
    if (left > 0) msg += isRTL ? `، وتُرك ${left}` : `, ${left} left out`;
    if (result.resumed) msg += isRTL ? '. الحملة تعمل مجددًا.' : '. The campaign is running again.';
    return msg;
}

// One line per outcome of a till upload, only for outcomes that happened.
export function tillReportLines(report, isRTL = false) {
    if (!report?.success) return [];
    const parts = [
        ['redeemed', 'Marked as used for the customer who held it', 'عُلّم كمستخدم لدى العميل الذي يملكه'],
        ['taken_out_of_stock', 'Taken out of stock (not given out yet)', 'أُخرج من المخزون (لم يُوزَّع بعد)'],
        ['used_after_expiry', 'Used after the coupon expired', 'استُخدم بعد انتهاء صلاحية الكوبون'],
        ['already_used', 'Already marked as used', 'معلَّم كمستخدم مسبقًا'],
        ['not_found', 'Not found in your imported codes', 'غير موجود في أكوادك المستوردة'],
    ];
    return parts
        .filter(([key]) => Number(report[key]) > 0)
        .map(([key, en, ar]) => `${isRTL ? ar : en}: ${Number(report[key])}`);
}
