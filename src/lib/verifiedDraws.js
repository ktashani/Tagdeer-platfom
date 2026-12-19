/**
 * Verified Draws (Çekiliş / السحب الموثّق) shared domain helpers — Owner Decision D-25.
 *
 * Rules:
 *  - Business draws allow follow_opt_in or walk_in_scan only (never voting on that shop — D-02).
 *  - Platform draws allow free_opt_in or community_votes (honest unflagged Tagdeer across any shop).
 *  - 100% free promotional giveaways: zero Gader deducted (D-10, D-18).
 *  - Merchant/Admin can configure equal (1x) or tier-weighted chances (Bronze/Silver/Gold/VIP).
 */

export const DEFAULT_TIER_WEIGHTS = Object.freeze({
    Bronze: 1,
    Silver: 2,
    Gold: 3,
    VIP: 5,
});

export const ENTRY_MODES = Object.freeze({
    business: ['follow_opt_in', 'walk_in_scan'],
    platform: ['free_opt_in', 'community_votes'],
});

export const MIN_TIER_OPTIONS = Object.freeze([
    { id: 'ALL', ar: 'جميع الأعضاء الموثّقين', en: 'All verified members' },
    { id: 'SILVER_ONLY', ar: 'فضي فأعلى (Silver+)', en: 'Silver & above' },
    { id: 'GOLD_ONLY', ar: 'ذهبي فأعلى (Gold+)', en: 'Gold & above' },
    { id: 'VIP_ONLY', ar: 'فئة VIP فقط', en: 'VIP only' },
]);

export function drawLimitForPlan(tier) {
    const k = String(tier || 'Free').toLowerCase();
    if (k === 'enterprise' || k === 'business') return 3;
    if (k === 'pro') return 1;
    return 0;
}

export function describeEntryMode(entryMode, lang = 'ar') {
    const ar = lang === 'ar';
    switch (entryMode) {
        case 'follow_opt_in':
            return ar
                ? 'متابعة النشاط + اشتراك مجاني بضغطة زر (حساب موثّق بالواتساب)'
                : 'Follow business + free 1-tap entry (WhatsApp-verified member)';
        case 'walk_in_scan':
            return ar
                ? 'مسح بطاقة القَدْر عند الكاشير (تذكرة واحدة لكل يوم زيارة)'
                : 'Scan Gader Pass at counter (1 ticket per visit day)';
        case 'community_votes':
            return ar
                ? 'اشتراك مجاني + تذاكر إضافية تلقائياً مع كل تقدير صادق لأي نشاط'
                : 'Free entry + automatic bonus tickets from honest Tagdeer on any business';
        case 'free_opt_in':
        default:
            return ar
                ? 'اشتراك مجاني لجميع أعضاء تقدير الموثّقين برقم هاتف'
                : 'Free entry for all WhatsApp-verified Tagdeer members';
    }
}

export function describeChanceRules(draw, lang = 'ar') {
    const ar = lang === 'ar';
    if (!draw || draw.chance_mode !== 'tier_weighted') {
        return ar
            ? 'فرص متساوية (1× للجميع) · مجاني بدون خصم قَدْر'
            : 'Equal chances (1× for everyone) · Free, zero Gader spent';
    }
    const w = draw.tier_weights || DEFAULT_TIER_WEIGHTS;
    const summary = `Bronze ${w.Bronze ?? 1}× · Silver ${w.Silver ?? 2}× · Gold ${w.Gold ?? 3}× · VIP ${w.VIP ?? 5}×`;
    return ar
        ? `فرص مضاعفة حسب مستواك (${summary}) · بدون خصم قَدْر`
        : `Tier-weighted chances (${summary}) · Zero Gader spent`;
}

export function describeMinTier(minTier, lang = 'ar') {
    const hit = MIN_TIER_OPTIONS.find((o) => o.id === minTier) || MIN_TIER_OPTIONS[0];
    return lang === 'ar' ? hit.ar : hit.en;
}

export function formatCountdown(endsAt, lang = 'ar', nowMs = Date.now()) {
    const ar = lang === 'ar';
    if (!endsAt) return '';
    const diff = new Date(endsAt).getTime() - nowMs;
    if (Number.isNaN(diff)) return '';
    if (diff <= 0) {
        return ar ? 'انتهى وقت التسجيل — جاري السحب التلقائي' : 'Entry closed — auto-draw running';
    }
    const totalMins = Math.floor(diff / 60000);
    const days = Math.floor(totalMins / (60 * 24));
    const hours = Math.floor((totalMins % (60 * 24)) / 60);
    const mins = totalMins % 60;

    if (days > 0) {
        return ar ? `متبقي ${days} يوم و ${hours} ساعة` : `${days}d ${hours}h left`;
    }
    if (hours > 0) {
        return ar ? `متبقي ${hours} ساعة و ${mins} دقيقة` : `${hours}h ${mins}m left`;
    }
    return ar ? `متبقي ${Math.max(1, mins)} دقيقة` : `${Math.max(1, mins)}m left`;
}

export function mapDrawRpcError(errorMessage = '', lang = 'ar') {
    const ar = lang === 'ar';
    const msg = String(errorMessage || '');
    if (msg.includes('NOT_SIGNED_IN')) {
        return ar ? 'سجّل الدخول أولاً للاشتراك في السحب.' : 'Please sign in first to join the draw.';
    }
    if (msg.includes('PHONE_NOT_VERIFIED')) {
        return ar
            ? 'وثّق رقم هاتفك عبر واتساب من ملفك الشخصي للاشتراك في السحب.'
            : 'Verify your phone via WhatsApp in your profile to join draws.';
    }
    if (msg.includes('SCAN_ONLY')) {
        return ar
            ? 'هذا السحب للزيارات الموثّقة فقط — اطلب مسح بطاقة القَدْر عند الكاشير.'
            : 'This draw is for verified counter visits — scan your Gader Pass at the till.';
    }
    if (msg.includes('TIER_REQUIRED')) {
        return ar
            ? 'هذا السحب مخصّص لفئة قَدْر أعلى.'
            : 'A higher Gader tier is required to join this draw.';
    }
    if (msg.includes('OWNER_CANNOT_JOIN')) {
        return ar
            ? 'لا يمكن لصاحب النشاط الاشتراك في سحب محله.'
            : 'Business owners cannot enter their own draw.';
    }
    if (msg.includes('ACCOUNT_SUSPENDED')) {
        return ar ? 'حسابك موقوف حالياً ولا يمكنه الاشتراك.' : 'Suspended accounts cannot join draws.';
    }
    if (msg.includes('PLAN_REQUIRED')) {
        return ar
            ? 'السحوبات الموثّقة متاحة لباقة برو (سحب واحد) وباقة أعمال (3 سحوبات).'
            : 'Verified draws require the Pro (1 active) or Business (3 active) plan.';
    }
    if (msg.includes('DRAW_LIMIT')) {
        return ar
            ? 'وصلت للحد الأقصى للسحوبات النشطة في باقتك الحالية.'
            : 'You reached your active draw limit for your current plan.';
    }
    if (msg.includes('DRAW_CLOSED')) {
        return ar ? 'أُغلق التسجيل في هذا السحب.' : 'Entries for this draw are closed.';
    }
    if (msg.includes('MAX_ENTRIES')) {
        return ar ? 'وصلت للحد الأقصى للتذاكر في هذا السحب.' : 'Maximum entries reached for this draw.';
    }
    if (msg.includes('BAD_IMAGE_URL')) {
        return ar
            ? 'استخدم صورة مرفوعة للسحب أو رابطاً يبدأ بـ https:// فقط.'
            : 'Use an uploaded draw image or an https:// image URL only.';
    }
    return ar ? 'تعذّر إتمام الطلب، حاول مرة أخرى.' : 'Could not complete the request. Please try again.';
}

export const DRAW_IMAGE_MAX_BYTES = 5 * 1024 * 1024;

export function drawImageFileProblem(file) {
    if (!file) return 'missing';
    const type = String(file.type || '').toLowerCase();
    const okType = type.startsWith('image/') && !type.includes('svg');
    if (!okType) return 'type';
    if (file.size > DRAW_IMAGE_MAX_BYTES) return 'size';
    return null;
}

export function resolveDrawImageUrl(raw) {
    const clean = String(raw || '').trim();
    if (!clean) return null;
    if (/^draw_images\/[A-Za-z0-9._-]+$/.test(clean)) {
        return `/api/storage/view?key=${encodeURIComponent(clean)}`;
    }
    if (clean.startsWith('/api/storage/view?key=draw_images/')) {
        return clean;
    }
    if (/^https:\/\//i.test(clean) && clean.length <= 500) {
        return clean;
    }
    return null;
}
