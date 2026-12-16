/**
 * Written content for the /discover hub pages: a longer intro built from the hub's
 * own listings, a "top rated" list, choosing tips per category, and common questions.
 *
 * Every number on the page comes from the listings passed in, so no two hubs read the
 * same and nothing is claimed that the data doesn't show (Google's scaled-content rules
 * punish near-identical generated pages).
 */
import { extractCleanNeighborhood } from './locationDisplay';
import { resolveCategoryByDbName, SEO_CATEGORIES } from './seoTaxonomy';

/** How many listings a hub needs before we write "the best X" style answers. */
export const TOP_RATED_LIMIT = 5;

/**
 * What to look for when choosing a business in each category. Hand-written per
 * category, in plain Arabic with Libyan usage, and in English.
 */
export const CATEGORY_TIPS = {
    healthcare: {
        ar: [
            'تأكّد من التخصص المطلوب ووجود الطبيب في الأيام التي تناسبك قبل الحجز.',
            'اسأل عن سعر الكشف والتحاليل مسبقاً، وهل تقبل المصحة التأمين الذي لديك.',
            'اقرأ تجارب المراجعين عن مدة الانتظار ونظافة المكان وطريقة التعامل.',
        ],
        en: [
            'Check that the specialty you need is covered and the doctor is in on the days that suit you.',
            'Ask about the consultation and lab prices up front, and whether your insurance is accepted.',
            'Read what other patients say about waiting times, cleanliness and how staff treat people.',
        ],
    },
    telecom: {
        ar: [
            'قارن سرعة الباقة الفعلية في منطقتك، وليس السرعة المكتوبة في الإعلان فقط.',
            'اسأل عن مدة التركيب وتكلفته، وهل يوجد التزام بعقد لمدة معيّنة.',
            'تجارب الجيران في نفس الحي أصدق مؤشر على جودة التغطية والدعم الفني.',
        ],
        en: [
            'Compare the real speed people get in your area, not only the advertised speed.',
            'Ask how long installation takes, what it costs, and whether there is a minimum contract.',
            'Reviews from people in your own neighbourhood say the most about coverage and support.',
        ],
    },
    'banks-fintech': {
        ar: [
            'اسأل عن الأوراق المطلوبة لفتح الحساب والمدة حتى استلام البطاقة.',
            'تحقّق من رسوم السحب والتحويل وحدود الدفع الإلكتروني الشهرية.',
            'اقرأ التجارب عن توفّر السيولة وسرعة خدمة العملاء عند المشاكل.',
        ],
        en: [
            'Ask which documents you need to open an account and how long the card takes.',
            'Check the fees for withdrawals and transfers, and the monthly limits for online payments.',
            'Read what customers say about cash availability and how fast problems get solved.',
        ],
    },
    shipping: {
        ar: [
            'اسأل عن السعر للكيلو أو للحجم، ومدة الوصول الفعلية وليس المتوقعة فقط.',
            'تأكّد من طريقة التتبّع ومن يتحمّل المسؤولية عند التلف أو الضياع.',
            'التجارب الحديثة أهم من القديمة، لأن المواعيد تتغيّر مع المواسم.',
        ],
        en: [
            'Ask for the price per kilo or per volume, and the real delivery time, not just the estimate.',
            'Check how tracking works and who pays if a parcel is damaged or lost.',
            'Recent reviews matter more than old ones, because delivery times change with the season.',
        ],
    },
    travel: {
        ar: [
            'قارن السعر النهائي شاملاً الضرائب والحقائب قبل الدفع.',
            'اسأل عن سياسة الإلغاء وتغيير الموعد بوضوح، ويفضّل أن تكون مكتوبة.',
            'تجارب المسافرين عن الالتزام بالمواعيد تكشف الكثير عن الشركة.',
        ],
        en: [
            'Compare the final price including taxes and baggage before you pay.',
            'Ask for the cancellation and change rules clearly, ideally in writing.',
            'What travellers say about punctuality tells you a lot about a company.',
        ],
    },
    shopping: {
        ar: [
            'اسأل عن سياسة الاستبدال والإرجاع قبل الشراء، واحتفظ بالفاتورة.',
            'قارن الأسعار بين أكثر من محل، خصوصاً في المواسم والأعياد.',
            'اقرأ التجارب عن جودة البضاعة ومطابقتها للصور في الطلبات الإلكترونية.',
        ],
        en: [
            'Ask about exchanges and returns before you buy, and keep the receipt.',
            'Compare prices across shops, especially around seasons and Eid.',
            'Read what buyers say about quality, and whether online orders match the photos.',
        ],
    },
    restaurants: {
        ar: [
            'اقرأ التجارب الحديثة عن الطعم والنظافة، لأن الجودة تتغيّر مع الوقت.',
            'اسأل عن التوصيل والحجز للعائلات والجلسات الخارجية قبل الذهاب.',
            'انتبه للتعليقات عن الأسعار وحجم الوجبة، وليس الطعم فقط.',
        ],
        en: [
            'Read recent reviews on taste and cleanliness, because quality changes over time.',
            'Ask about delivery, family seating and outdoor tables before you go.',
            'Look at what people say about prices and portion size, not only taste.',
        ],
    },
    automotive: {
        ar: [
            'اطلب تشخيص العطل وتقدير السعر قبل بدء العمل.',
            'اسأل عن مصدر قطع الغيار، أصلية أو تجارية، وعن الضمان على التصليح.',
            'تجارب الزبائن عن الالتزام بموعد التسليم مهمة مثل جودة الشغل.',
        ],
        en: [
            'Ask for a diagnosis and a price estimate before any work starts.',
            'Ask whether spare parts are original or aftermarket, and whether the repair has a warranty.',
            'What customers say about finishing on time matters as much as the quality of the work.',
        ],
    },
    education: {
        ar: [
            'اسأل عن الاعتماد والشهادة التي تحصل عليها في النهاية.',
            'تأكّد من عدد الطلاب في الفصل ومؤهلات المدرّبين.',
            'تجارب الطلاب السابقين تخبرك بمدى الاستفادة الفعلية.',
        ],
        en: [
            'Ask about accreditation and the certificate you get at the end.',
            'Check class sizes and the trainers\' qualifications.',
            'Former students\' experiences tell you how much people really learn.',
        ],
    },
    landmarks: {
        ar: [
            'تحقّق من أوقات الزيارة وهل تحتاج إلى إذن أو مرشد قبل الذهاب.',
            'خطّط لزيارتك في الصباح الباكر أو قبل الغروب في أشهر الصيف.',
            'اقرأ تجارب الزوار عن الطريق والخدمات المتوفرة قرب الموقع.',
        ],
        en: [
            'Check visiting hours and whether you need a permit or a guide before you go.',
            'Plan to visit early in the morning or before sunset in the summer months.',
            'Read what visitors say about the road and the services near the site.',
        ],
    },
    'beauty-wellness': {
        ar: [
            'اسأل عن المنتجات المستخدمة ونظافة الأدوات قبل الجلسة.',
            'اطلب السعر النهائي للخدمة مسبقاً، خصوصاً في مواسم الأعراس.',
            'تجارب الزبونات عن الالتزام بالمواعيد مهمة في أيام الزحمة.',
        ],
        en: [
            'Ask which products are used and how tools are cleaned before your session.',
            'Ask for the final price up front, especially in wedding season.',
            'Reviews about keeping appointments matter most on busy days.',
        ],
    },
    'gold-jewelry': {
        ar: [
            'اسأل عن سعر الجرام اليوم وتكلفة المصنعية بشكل منفصل.',
            'اطلب فاتورة توضّح العيار والوزن.',
            'اقرأ التجارب عن سياسة البيع والاستبدال لاحقاً.',
        ],
        en: [
            'Ask for today\'s price per gram and the making charge separately.',
            'Ask for an invoice that shows the karat and the weight.',
            'Read what buyers say about selling back or exchanging later.',
        ],
    },
    'gyms-fitness': {
        ar: [
            'جرّب حصة أو يوماً قبل الاشتراك إن أمكن.',
            'اسأل عن أوقات الزحمة وأوقات النساء إن وجدت، وعن نظافة غرف التبديل.',
            'تجارب المشتركين عن المدرّبين وصيانة الأجهزة أهم من الصور.',
        ],
        en: [
            'Try a session or a day pass before you sign up, if you can.',
            'Ask about peak hours, ladies\' hours if any, and how clean the changing rooms are.',
            'What members say about trainers and equipment upkeep matters more than photos.',
        ],
    },
    'car-rental': {
        ar: [
            'اسأل عن التأمين المشمول وقيمة التحمّل عند الحادث.',
            'صوّر السيارة من كل الجهات عند الاستلام، واتفق على مستوى الوقود.',
            'اقرأ التجارب عن إرجاع العربون وحالة السيارات.',
        ],
        en: [
            'Ask what insurance is included and what you pay if there is an accident.',
            'Photograph the car from every side at pick-up, and agree on the fuel level.',
            'Read what renters say about deposits being returned and the condition of the cars.',
        ],
    },
    'wedding-halls': {
        ar: [
            'احجز مبكراً، خصوصاً في الصيف وبعد العيد، واسأل عن العربون وشروط الإلغاء.',
            'اسأل عن السعة الفعلية والضيافة المشمولة ومواقف السيارات.',
            'تجارب العرسان عن الصوت والتكييف والالتزام بالوقت مهمة جداً.',
        ],
        en: [
            'Book early, especially in summer and after Eid, and ask about the deposit and cancellation terms.',
            'Ask about the real capacity, what hospitality is included and the parking.',
            'What couples say about sound, air conditioning and timing matters a lot.',
        ],
    },
};

function votesOf(b) {
    return (b?.recommends || 0) + (b?.complains || 0);
}

/** Listings that have at least one rating, best first (score, then number of ratings). Shielded businesses are left out, as on the home page. */
export function topRatedListings(storefronts = [], limit = TOP_RATED_LIMIT) {
    return storefronts
        .filter((sf) => sf?.slug && sf.businesses && !sf.businesses.is_shielded && votesOf(sf.businesses) > 0 && sf.businesses.display_score != null)
        .slice()
        .sort((a, b) => {
            const diff = (b.businesses.display_score || 0) - (a.businesses.display_score || 0);
            if (diff !== 0) return diff;
            return votesOf(b.businesses) - votesOf(a.businesses);
        })
        .slice(0, limit);
}

/** The most common neighbourhoods among a hub's listings (most listings first). */
export function topNeighbourhoods(storefronts = [], lang = 'ar', limit = 4) {
    const counts = new Map();
    for (const sf of storefronts) {
        const b = sf?.businesses;
        if (!b) continue;
        const name = extractCleanNeighborhood({
            neighborhood: b.neighborhood,
            seoMetadata: sf.seo_metadata,
            region: b.region,
            lang,
        });
        if (!name) continue;
        counts.set(name, (counts.get(name) || 0) + 1);
    }
    return [...counts.entries()]
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(0, limit)
        .map(([name]) => name);
}

/** For a city-wide hub: the categories with the most listings. */
export function topCategories(storefronts = [], limit = 4) {
    const counts = new Map();
    for (const sf of storefronts) {
        const cat = resolveCategoryByDbName(sf?.businesses?.category);
        if (!cat) continue;
        counts.set(cat.slug, (counts.get(cat.slug) || 0) + 1);
    }
    return [...counts.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, limit)
        .map(([slug, count]) => ({ category: SEO_CATEGORIES.find((c) => c.slug === slug), count }))
        .filter((x) => x.category);
}

function joinList(items, isRTL) {
    if (items.length <= 1) return items.join('');
    if (isRTL) return `${items.slice(0, -1).join('، ')} و${items[items.length - 1]}`;
    if (items.length === 2) return `${items[0]} and ${items[1]}`;
    return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

/**
 * Everything the hub page writes about itself.
 * Returns { paragraphs, tipsHeading, tips, topRated, faqs }.
 */
export function buildHubContent({ region, category = null, storefronts = [], lang = 'ar' }) {
    const isRTL = lang !== 'en';
    const total = storefronts.length;
    const rated = storefronts.filter((sf) => votesOf(sf?.businesses) > 0).length;
    const topRated = topRatedListings(storefronts);
    const hoods = topNeighbourhoods(storefronts, lang);
    const cats = category ? [] : topCategories(storefronts);

    const subjectAr = category ? category.ar : 'الأنشطة التجارية والخدمات';
    const subjectEn = category ? category.en.toLowerCase() : 'businesses and services';
    const paragraphs = [];

    // 1. What's here, in numbers.
    if (total === 0) {
        paragraphs.push(
            isRTL
                ? `لم يُدرج أحد ${subjectAr} ${region.arIn} على تقدير بعد. إذا كنت تعرف مكاناً يستحق، أضفه مجاناً وكن أول من يشارك تجربته.`
                : `Nobody has listed ${subjectEn} ${region.enIn} on Tagdeer yet. If you know a place worth sharing, add it for free and be the first to rate it.`
        );
    } else {
        let line = isRTL
            ? `يضم تقدير حالياً ${total} من ${subjectAr} ${region.arIn}`
            : `Tagdeer currently lists ${total} ${subjectEn} ${region.enIn}`;
        if (rated === 0) {
            line += isRTL
                ? '، ولم يحصل أي منها على تقدير من الأعضاء بعد. افتح صفحة المكان الذي جرّبته وكن أول من يقيّمه.'
                : ', and none has been rated by members yet. Open the page of a place you know and be the first to rate it.';
        } else {
            line += isRTL
                ? `، منها ${rated} حصلت على تقديرات من أعضاء جرّبوها بأنفسهم.`
                : `, and ${rated} of them have ratings from members who used them.`;
        }
        paragraphs.push(line);
    }

    // 2. Where they are, or what's most listed.
    if (hoods.length >= 2) {
        paragraphs.push(
            isRTL
                ? `أكثر المناطق حضوراً في هذه القائمة: ${joinList(hoods, true)}.`
                : `The areas with the most listings here are ${joinList(hoods, false)}.`
        );
    }
    if (cats.length >= 2) {
        const parts = cats.map(({ category: c, count }) => (isRTL ? `${c.ar} (${count})` : `${c.en} (${count})`));
        paragraphs.push(
            isRTL
                ? `أكثر القطاعات إدراجاً ${region.arIn}: ${joinList(parts, true)}.`
                : `The most listed categories ${region.enIn} are ${joinList(parts, false)}.`
        );
    }

    // 3. How the order is decided.
    paragraphs.push(
        isRTL
            ? 'نرتّب القائمة حسب عدد التقديرات ثم مؤشر القَدْر. المؤشر مبني على توصيات وشكاوى الأعضاء المسجّلين فقط، ولا يستطيع صاحب النشاط تعديله.'
            : 'The list is ordered by number of ratings, then by Gader Index. The index comes only from the recommendations and complaints of signed-in members, and owners cannot edit it.'
    );

    // 4. Choosing tips.
    const tipSet = category ? CATEGORY_TIPS[category.slug] : null;
    const tips = tipSet ? (isRTL ? tipSet.ar : tipSet.en) : [];
    const tipsHeading = category
        ? isRTL
            ? `ما الذي تنتبه له عند اختيار ${category.arSingular || category.ar}`
            : `What to check when choosing ${category.en.toLowerCase()}`
        : null;

    // 5. Common questions, answered from this hub's own data.
    const faqs = [];
    const bestQ = isRTL ? `ما أفضل ${subjectAr} ${region.arIn}؟` : `What are the best ${subjectEn} ${region.enIn}?`;
    if (topRated.length > 0) {
        const names = topRated.slice(0, 3).map((sf) => sf.businesses.name);
        faqs.push({
            q: bestQ,
            a: isRTL
                ? `حسب تقديرات الأعضاء حتى الآن، الأعلى قدراً: ${joinList(names, true)}. يتغيّر الترتيب مع كل تقدير جديد.`
                : `Based on member ratings so far, the highest rated are ${joinList(names, false)}. The order changes with every new rating.`,
        });
    } else if (total > 0) {
        faqs.push({
            q: bestQ,
            a: isRTL
                ? 'لم تحصل الأنشطة المدرجة هنا على تقديرات بعد، لذلك لا يوجد ترتيب حتى الآن. شارك تجربتك لتساعد غيرك على الاختيار.'
                : 'The places listed here have no ratings yet, so there is no ranking so far. Share your experience to help others choose.',
        });
    }
    faqs.push({
        q: isRTL ? `كم عدد ${subjectAr} المدرجة ${region.arIn}؟` : `How many ${subjectEn} ${region.enIn} are on Tagdeer?`,
        a: isRTL
            ? `${total} حتى الآن، والعدد يزيد كلما أضاف الأعضاء والتجار أماكن جديدة.`
            : `${total} so far, and the number grows as members and owners add new places.`,
    });
    faqs.push({
        q: isRTL ? 'كيف يُحسب مؤشر القَدْر؟' : 'How is the Gader Index calculated?',
        a: isRTL
            ? 'من توصيات وشكاوى الأعضاء المسجّلين على النشاط. يكون أثر أول تقدير محدوداً حتى تتراكم التقديرات، حتى لا يتحكم شخص واحد في النتيجة.'
            : 'From the recommendations and complaints that signed-in members give a business. The first ratings count for less until more come in, so no single person decides the result.',
    });
    faqs.push({
        q: isRTL ? 'هل أكسب قَدْراً عندما أقيّم؟' : 'Do I earn Gader when I rate?',
        a: isRTL
            ? 'نعم، تكسب رصيد قَدْر عن كل تقدير موثّق ضمن الحدود اليومية، وتكسب أكثر عندما تكتب تعليقاً حقيقياً عن تجربتك. وعندما يصل رصيدك إلى المستوى المطلوب تحصل على كوبونات من التجار.'
            : 'Yes. You earn Gader for each verified rating, within daily limits, and more when you write a real comment about your experience. Once your Gader reaches the required level, you get merchant coupons.',
    });
    faqs.push({
        q: isRTL ? 'المكان الذي أبحث عنه غير موجود، ماذا أفعل؟' : 'The place I want is not listed. What can I do?',
        a: isRTL
            ? 'أضفه مجاناً من صفحة إضافة نشاط. وإذا كنت صاحب النشاط، وثّق صفحتك من بوابة التجار لترد على عملائك.'
            : 'Add it for free from the Add a Business page. If you own it, claim the page in the merchant portal to reply to customers.',
    });

    return { paragraphs, tipsHeading, tips, topRated, faqs };
}
