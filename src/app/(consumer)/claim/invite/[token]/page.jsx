import { createClient } from '@supabase/supabase-js';
import { headers } from 'next/headers';
import { isLinkPreviewAgent, merchantInviteStartUrl } from '@/lib/merchantPaths';
import { offerClaimNote } from '@/lib/planOffers';

// Public page for a claim link an admin made (claim review step C).
// In person: the owner signs in, verifies their phone and the business is theirs.
// Remote: the owner signs in, verifies their phone and sends proof for review.
// The token is a secret, so this page is never indexed and never shows it.

const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

const TOKEN_RE = /^[0-9a-f]{40}$/;

const TEXT = {
    ar: {
        title: (name) => `رابط توثيق ${name}`,
        intro: {
            in_person: 'أعطاك فريق تقدير هذا الرابط لتوثيق ملكيتك لهذا النشاط. التوثيق مجاني ويتم في دقيقة.',
            remote: 'أرسل لك فريق تقدير هذا الرابط لتوثيق ملكيتك لهذا النشاط. التوثيق مجاني.',
        },
        steps: {
            in_person: [
                ['سجّل الدخول', 'أنشئ حساب تاجر أو ادخل إلى حسابك.'],
                ['أكّد رقم هاتفك', 'نرسل لك رمزاً عبر واتساب.'],
                ['أكّد أنك المالك', 'تصبح صفحة النشاط لك مباشرة.'],
            ],
            remote: [
                ['سجّل الدخول', 'أنشئ حساب تاجر أو ادخل إلى حسابك.'],
                ['أكّد رقم هاتفك', 'نرسل لك رمزاً عبر واتساب.'],
                ['أرسل إثبات الملكية', 'صورة الرخصة التجارية أو السجل، أو صورة لواجهة المحل مع رمز نعطيك إياه مكتوباً على ورقة.'],
                ['ننظر في طلبك', 'يراجع فريق تقدير الطلب ويرسل لك إشعاراً بالنتيجة.'],
            ],
        },
        start: 'متابعة',
        bad: {
            used: 'تم استخدام رابط التوثيق هذا من قبل.',
            cancelled: 'تم إلغاء رابط التوثيق هذا.',
            expired: 'انتهت صلاحية رابط التوثيق هذا.',
            claimed: 'لهذا النشاط مالك موثّق بالفعل.',
            not_found: 'رابط التوثيق هذا غير صالح.',
        },
        badHelp: 'تواصل مع فريق تقدير لطلب رابط جديد.',
        expires: (d) => `صالح حتى ${d}`,
    },
    en: {
        title: (name) => `Claim link for ${name}`,
        intro: {
            in_person: 'The Tagdeer team gave you this link to claim this business. It is free and takes a minute.',
            remote: 'The Tagdeer team sent you this link to claim this business. Claiming is free.',
        },
        steps: {
            in_person: [
                ['Sign in', 'Create a merchant account or sign in to yours.'],
                ['Verify your phone', 'We send you a code on WhatsApp.'],
                ['Confirm you own it', 'The business page is yours straight away.'],
            ],
            remote: [
                ['Sign in', 'Create a merchant account or sign in to yours.'],
                ['Verify your phone', 'We send you a code on WhatsApp.'],
                ['Send proof of ownership', 'A photo of the trade licence or register, or a photo of the shop front with a code we give you written on a paper.'],
                ['We review it', 'The Tagdeer team checks your claim and notifies you of the result.'],
            ],
        },
        start: 'Continue',
        bad: {
            used: 'This claim link was already used.',
            cancelled: 'This claim link was cancelled.',
            expired: 'This claim link has expired.',
            claimed: 'This business already has a confirmed owner.',
            not_found: 'This claim link is not valid.',
        },
        badHelp: 'Contact the Tagdeer team for a new link.',
        expires: (d) => `Valid until ${d}`,
    },
};

async function loadInvite(token, count) {
    if (!TOKEN_RE.test(token || '')) return { status: 'not_found' };
    const { data } = await supabase.rpc('claim_invite_info', { p_token: token, p_count: count });
    return data || { status: 'not_found' };
}

export async function generateMetadata({ searchParams }) {
    const lang = (await searchParams)?.lang === 'en' ? 'en' : 'ar';
    // No business name here: a shared preview should not reveal the link's business.
    return {
        title: lang === 'en' ? 'Claim your business | Tagdeer' : 'وثّق نشاطك | تقدير',
        robots: { index: false, follow: false },
        referrer: 'no-referrer',
    };
}

export default async function ClaimInvitePage({ params, searchParams }) {
    const token = String((await params).token || '').toLowerCase();
    const lang = (await searchParams)?.lang === 'en' ? 'en' : 'ar';
    const t = TEXT[lang];
    const isRTL = lang === 'ar';

    const h = await headers();
    const invite = await loadInvite(token, !isLinkPreviewAgent(h.get('user-agent')));

    if (invite.status !== 'valid') {
        return (
            <main dir={isRTL ? 'rtl' : 'ltr'} className="max-w-xl mx-auto px-4 py-12">
                <h1 className="text-2xl font-black text-slate-900 dark:text-white mb-3">{t.bad[invite.status] || t.bad.not_found}</h1>
                <p className="text-slate-600 dark:text-slate-300">{t.badHelp}</p>
            </main>
        );
    }

    const mode = invite.mode === 'in_person' ? 'in_person' : 'remote';
    const startUrl = merchantInviteStartUrl(h.get('host'), token);
    const expires = invite.expires_at
        ? new Date(invite.expires_at).toLocaleDateString(lang === 'ar' ? 'ar-LY' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Tripoli' })
        : null;

    return (
        <main dir={isRTL ? 'rtl' : 'ltr'} className="max-w-xl mx-auto px-4 py-12">
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white mb-1">{t.title(invite.business_name)}</h1>
            {invite.region && <p className="text-sm text-slate-500 mb-4">{invite.region}</p>}
            <p className="text-slate-600 dark:text-slate-300 mb-8 leading-relaxed">{t.intro[mode]}</p>
            {invite.offer && (
                <p className="mb-8 p-4 rounded-2xl bg-indigo-50 dark:bg-indigo-900/20 border border-indigo-200 dark:border-indigo-800 text-sm text-indigo-800 dark:text-indigo-200 leading-relaxed">
                    {offerClaimNote(invite.offer, lang)}
                </p>
            )}

            <ol className="space-y-4 mb-10">
                {t.steps[mode].map(([title, body], i) => (
                    <li key={title} className="flex gap-4 items-start">
                        <span className="w-8 h-8 shrink-0 rounded-full bg-emerald-600 text-white font-bold flex items-center justify-center">{i + 1}</span>
                        <div>
                            <div className="font-bold text-slate-900 dark:text-white">{title}</div>
                            <div className="text-sm text-slate-500 dark:text-slate-400">{body}</div>
                        </div>
                    </li>
                ))}
            </ol>

            <a
                href={startUrl}
                rel="nofollow noreferrer"
                className="block w-full text-center px-6 py-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-2xl shadow-lg shadow-emerald-600/20 transition-colors"
            >
                {t.start}
            </a>
            {expires && <p className="text-xs text-slate-500 text-center mt-3">{t.expires(expires)}</p>}
        </main>
    );
}
