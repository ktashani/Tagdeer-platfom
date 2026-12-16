import { createClient } from '@supabase/supabase-js';
import { headers } from 'next/headers';
import { isLinkPreviewAgent } from '@/lib/merchantPaths';
import { offerStartUrl, offerSummary, offerResultMessage } from '@/lib/planOffers';

// Public page for a free-plan offer an admin made (PL-3).
// The shop signs in, claims its business page, and the free months start
// when the claim is approved. Nothing is charged at the end.

const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

const TOKEN_RE = /^[0-9a-f]{40}$/;

const TEXT = {
    ar: {
        intro: 'هدية من تقدير لأصحاب المحلات: كل مزايا الباقة المدفوعة بلا مقابل.',
        steps: [
            ['سجّل الدخول', 'أنشئ حساب تاجر أو ادخل إلى حسابك.'],
            ['وثّق صفحة نشاطك', 'ابحث عن نشاطك وأرسل إثبات الملكية، أو أضفه إن لم يكن موجوداً.'],
            ['تبدأ الأشهر المجانية', 'عند موافقتنا على التوثيق، وترى تاريخ انتهائها في صفحة الفوترة.'],
        ],
        after: 'في النهاية تعود إلى الباقة المجانية تلقائياً. لا يُخصم أي مبلغ ولا يُحذف شيء، ونذكّرك قبل الانتهاء بأسبوع ويوم.',
        rules: 'العرض مرة واحدة لكل نشاط ولكل رقم هاتف، ولا يحل محل باقة مدفوعة.',
        start: 'ابدأ',
        until: (d) => `يمكن الانضمام حتى ${d}`,
        badHelp: 'تواصل مع فريق تقدير إن كان لديك سؤال.',
    },
    en: {
        intro: 'A gift from Tagdeer to shop owners: every feature of the paid plan, at no cost.',
        steps: [
            ['Sign in', 'Create a merchant account or sign in to yours.'],
            ['Claim your business page', 'Find your business and send proof you own it, or add it if it is not listed.'],
            ['Your free months start', 'When we approve the claim. Billing shows the end date.'],
        ],
        after: 'At the end you move back to the Free plan on your own. Nothing is charged and nothing is deleted, and we remind you a week and a day before.',
        rules: 'Once per business and per phone number. It does not replace a paid plan.',
        start: 'Start',
        until: (d) => `Join by ${d}`,
        badHelp: 'Contact the Tagdeer team if you have a question.',
    },
};

async function loadOffer(token, count) {
    if (!TOKEN_RE.test(token || '')) return { status: 'not_found' };
    const { data } = await supabase.rpc('plan_offer_info', { p_token: token, p_count: count });
    return data || { status: 'not_found' };
}

export async function generateMetadata({ searchParams }) {
    const lang = (await searchParams)?.lang === 'en' ? 'en' : 'ar';
    return {
        title: lang === 'en' ? 'A free plan for your shop | Tagdeer' : 'باقة مجانية لمحلك | تقدير',
        robots: { index: false, follow: false },
        referrer: 'no-referrer',
    };
}

export default async function PlanOfferPage({ params, searchParams }) {
    const token = String((await params).token || '').toLowerCase();
    const lang = (await searchParams)?.lang === 'en' ? 'en' : 'ar';
    const t = TEXT[lang];
    const isRTL = lang === 'ar';

    const h = await headers();
    const offer = await loadOffer(token, !isLinkPreviewAgent(h.get('user-agent')));

    if (offer.status !== 'open') {
        return (
            <main dir={isRTL ? 'rtl' : 'ltr'} className="max-w-xl mx-auto px-4 py-12">
                <h1 className="text-2xl font-black text-slate-900 dark:text-white mb-3">{offerResultMessage(offer.status, lang)}</h1>
                <p className="text-slate-600 dark:text-slate-300">{t.badHelp}</p>
            </main>
        );
    }

    const until = offer.ends_at
        ? new Date(offer.ends_at).toLocaleDateString(lang === 'ar' ? 'ar-LY' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Tripoli' })
        : null;

    return (
        <main dir={isRTL ? 'rtl' : 'ltr'} className="max-w-xl mx-auto px-4 py-12">
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white mb-2">{offerSummary(offer, lang)}</h1>
            <p className="text-slate-600 dark:text-slate-300 mb-8 leading-relaxed">{t.intro}</p>

            <ol className="space-y-4 mb-6">
                {t.steps.map(([title, body], i) => (
                    <li key={title} className="flex gap-4 items-start">
                        <span className="w-8 h-8 shrink-0 rounded-full bg-emerald-600 text-white font-bold flex items-center justify-center">{i + 1}</span>
                        <div>
                            <div className="font-bold text-slate-900 dark:text-white">{title}</div>
                            <div className="text-sm text-slate-500 dark:text-slate-400">{body}</div>
                        </div>
                    </li>
                ))}
            </ol>

            <p className="text-sm text-slate-600 dark:text-slate-300 mb-2 leading-relaxed">{t.after}</p>
            <p className="text-xs text-slate-500 mb-8">{t.rules}</p>

            <a
                href={offerStartUrl(h.get('host'), token)}
                rel="nofollow noreferrer"
                className="block w-full text-center px-6 py-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-2xl shadow-lg shadow-emerald-600/20 transition-colors"
            >
                {t.start}
            </a>
            {until && <p className="text-xs text-slate-500 text-center mt-3">{t.until(until)}</p>}
        </main>
    );
}
