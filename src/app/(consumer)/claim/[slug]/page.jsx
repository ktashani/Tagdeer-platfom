import { createClient } from '@supabase/supabase-js';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { merchantClaimStartUrl } from '@/lib/merchantPaths';

// Public page that explains how an owner claims one listed business, and starts
// the claim. Linked from the business's page (/b/<slug>) and from business cards.
// Claim review step B: the claimant signs in, verifies their phone on WhatsApp,
// and sends a licence photo or a shop-front photo with their code.

const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);


const TEXT = {
    ar: {
        title: (name) => `وثّق ملكيتك لـ ${name}`,
        intro: 'إذا كنت صاحب هذا النشاط أو مديره، وثّقه مجاناً لترد على العملاء وتضيف أرقام التواصل الرسمية وتطلق عروضك.',
        steps: [
            ['سجّل الدخول', 'أنشئ حساب تاجر أو ادخل إلى حسابك.'],
            ['أكّد رقم هاتفك', 'نرسل لك رمزاً عبر واتساب.'],
            ['أرسل إثبات الملكية', 'صورة الرخصة التجارية أو السجل، أو صورة لواجهة المحل مع رمز نعطيك إياه مكتوباً على ورقة.'],
            ['ننظر في طلبك', 'يراجع فريق تقدير الطلب ويرسل لك إشعاراً بالنتيجة.'],
        ],
        start: 'ابدأ التوثيق',
        free: 'التوثيق مجاني.',
        claimedTitle: (name) => `${name} له مالك موثّق`,
        claimedBody: 'إذا كنت المالك الحقيقي لهذا النشاط، تواصل معنا وسنراجع الأمر.',
        back: 'العودة إلى صفحة النشاط',
    },
    en: {
        title: (name) => `Claim ${name}`,
        intro: 'If you own or manage this business, claim it for free to reply to customers, add your official contacts and run your offers.',
        steps: [
            ['Sign in', 'Create a merchant account or sign in to yours.'],
            ['Verify your phone', 'We send you a code on WhatsApp.'],
            ['Send proof of ownership', 'A photo of the trade licence or register, or a photo of the shop front with a code we give you written on a paper.'],
            ['We review it', 'The Tagdeer team checks your claim and notifies you of the result.'],
        ],
        start: 'Start my claim',
        free: 'Claiming is free.',
        claimedTitle: (name) => `${name} has a confirmed owner`,
        claimedBody: 'If you are the real owner of this business, contact us and we will look into it.',
        back: 'Back to the business page',
    },
};

async function loadBusiness(slug) {
    const { data } = await supabase
        .from('storefronts')
        .select('slug, businesses ( id, name, region, category, claimed_by )')
        .eq('slug', slug)
        .eq('status', 'published')
        .maybeSingle();
    return data?.businesses ? { slug: data.slug, business: data.businesses } : null;
}

export async function generateMetadata({ params, searchParams }) {
    const slug = (await params).slug;
    const lang = (await searchParams)?.lang === 'en' ? 'en' : 'ar';
    const found = await loadBusiness(slug);
    const name = found?.business?.name || (lang === 'en' ? 'your business' : 'نشاطك');
    return {
        title: `${TEXT[lang].title(name)} | ${lang === 'en' ? 'Tagdeer' : 'تقدير'}`,
        robots: { index: false, follow: true },
    };
}

export default async function ClaimBusinessPage({ params, searchParams }) {
    const slug = (await params).slug;
    const lang = (await searchParams)?.lang === 'en' ? 'en' : 'ar';
    const t = TEXT[lang];
    const isRTL = lang === 'ar';

    const found = await loadBusiness(slug);
    if (!found) notFound();
    const { business } = found;
    const businessPage = `/b/${encodeURIComponent(found.slug)}${lang === 'en' ? '?lang=en' : ''}`;

    if (business.claimed_by) {
        return (
            <main dir={isRTL ? 'rtl' : 'ltr'} className="max-w-xl mx-auto px-4 py-12">
                <h1 className="text-2xl font-black text-slate-900 dark:text-white mb-3">{t.claimedTitle(business.name)}</h1>
                <p className="text-slate-600 dark:text-slate-300 mb-8">{t.claimedBody}</p>
                <Link href={businessPage} className="text-emerald-700 dark:text-emerald-400 font-bold hover:underline">{t.back}</Link>
            </main>
        );
    }

    const host = (await headers()).get('host');
    const startUrl = merchantClaimStartUrl(host, business.id);

    return (
        <main dir={isRTL ? 'rtl' : 'ltr'} className="max-w-xl mx-auto px-4 py-12">
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white mb-3">{t.title(business.name)}</h1>
            <p className="text-slate-600 dark:text-slate-300 mb-8 leading-relaxed">{t.intro}</p>

            <ol className="space-y-4 mb-10">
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

            <a
                href={startUrl}
                rel="nofollow"
                className="block w-full text-center px-6 py-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-2xl shadow-lg shadow-emerald-600/20 transition-colors"
            >
                {t.start}
            </a>
            <p className="text-xs text-slate-500 text-center mt-3">{t.free}</p>

            <div className="text-center mt-8">
                <Link href={businessPage} className="text-sm text-slate-500 hover:text-emerald-700 hover:underline">{t.back}</Link>
            </div>
        </main>
    );
}
