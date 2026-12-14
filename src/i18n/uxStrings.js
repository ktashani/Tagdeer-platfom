/**
 * Strings for the U1 UX quick wins (bottom tab bar, first-rating prompts,
 * toasts, accessibility labels).
 *
 * Kept apart from `translations.js` on purpose: W1 is editing that file on
 * another branch, so these can move into it once both branches have merged.
 * Glossary rules from AGENTS.md apply: Tagdeer (تقدير), Gader (قَدْر).
 */
export const UX_STRINGS = {
    ar: {
        tab_home: 'الرئيسية',
        tab_discover: 'اكتشف',
        tab_give: 'أعطِ تقديرك',
        tab_wallet: 'محفظتي',
        tab_account: 'حسابي',
        tab_login: 'دخول',
        tab_bar_label: 'التنقل السفلي',
        wallet_balance: (n) => `محفظتي، رصيدك ${n} قَدْر`,
        rate_hint: 'ابحث عن النشاط الذي زرته، ثم اختر "أنصح به" أو "لا أنصح به" لتعطيه تقديرك.',
        first_rating_title: 'كن أول من يقدّر هذا النشاط',
        first_rating_body: 'لا يوجد تقدير بعد. شارك تجربتك واكسب قَدْرك.',
        first_rating_cta_up: 'أنصح به',
        first_rating_cta_down: 'لا أنصح به',
        new_badge: 'جديد',
        all_cities: 'كل المدن',
        all_categories: 'كل الفئات',
        close: 'إغلاق',
    },
    en: {
        tab_home: 'Home',
        tab_discover: 'Discover',
        tab_give: 'Give Tagdeer',
        tab_wallet: 'Wallet',
        tab_account: 'Account',
        tab_login: 'Log in',
        tab_bar_label: 'Bottom navigation',
        wallet_balance: (n) => `Wallet, your balance is ${n} Gader`,
        rate_hint: 'Search for the place you visited, then choose "Recommend" or "Not recommended" to give your Tagdeer.',
        first_rating_title: 'Be the first to give this place your Tagdeer',
        first_rating_body: 'No Tagdeer yet. Share your experience and earn your Gader.',
        first_rating_cta_up: 'Recommend',
        first_rating_cta_down: 'Not recommended',
        new_badge: 'New',
        all_cities: 'All cities',
        all_categories: 'All categories',
        close: 'Close',
    },
};

/** Look up a U1 string; functions are called with `args`. Falls back to Arabic. */
export function ux(lang, key, ...args) {
    const table = UX_STRINGS[lang] || UX_STRINGS.ar;
    const value = table[key] ?? UX_STRINGS.ar[key];
    return typeof value === 'function' ? value(...args) : value;
}
