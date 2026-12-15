'use client';

import React from 'react';
import { useTagdeer } from '@/context/TagdeerContext';
import {
    ShieldCheck,
    Scale,
    Users,
    FileText,
    Eye,
    BarChart3,
    Trash2,
    UserX,
    Ban,
    Gavel,
    AlertTriangle,
    MessageSquareWarning,
    Ticket,
} from 'lucide-react';

export default function TermsPage() {
    const { lang, isRTL } = useTagdeer();
    const isAr = lang === 'ar';

    const sections = [
        {
            icon: ShieldCheck,
            color: 'blue',
            titleAr: '1. صفة المنصة التقنية الوسيطة وحيادها الكامل',
            titleEn: '1. Neutral Intermediary Platform Status',
            contentAr: 'منصة تقدير (tagdeer.app) هي منصة تقنية وسيطة محايدة توفّر البنية التحتية الرقمية لتوثيق وتبادل التقييمات المجتمعية («التقدير») حول الأنشطة التجارية والخدمات في ليبيا. لا تقوم تقدير بإنشاء أو طلب أو كتابة أو تحرير أو تعديل أو تأييد أو التحقق المسبق من أي محتوى ينشره المستخدمون، ولا تتحمل أي مسؤولية تحريرية أو قانونية عن الآراء أو التجارب المنشورة من قِبل الغير. دور المنصة يقتصر حصرياً على الاستضافة التقنية المحايدة وإتاحة أدوات الإبلاغ والرد الرسمي.',
            contentEn: 'Tagdeer (tagdeer.app) is strictly a neutral technical intermediary platform providing digital infrastructure for community-generated evaluations ("Tagdeer") of commercial businesses and services in Libya. Tagdeer does not author, solicit, write, edit, modify, endorse, or pre-verify any user-generated content, and assumes zero editorial or legal responsibility for opinions or experiences published by third-party users. The platform operates solely as a neutral technical host providing reporting and right-of-reply tools.',
        },
        {
            icon: Ban,
            color: 'rose',
            titleAr: '2. الحظر القاطع للتشهير والسب والقذف وإساءة الاستخدام',
            titleEn: '2. Strict Prohibition of Defamation, Libel, Slander & Abuse',
            contentAr: 'يُحظر حظراً قاطعاً وبشكل مطلق استخدام منصة تقدير في أي من الأفعال الآتية: (أ) التشهير أو القذف أو السب أو الشتم أو توجيه اتهامات جنائية أو أخلاقية غير ثابتة بحكم قضائي بات؛ (ب) نشر ادعاءات كاذبة أو ملفّقة أو غير مبنية على تجربة تعامل فعلية وشخصية بحسن نية؛ (ج) الابتزاز التجاري أو التهديد بترك تقدير سلبي للحصول على منافع أو خصومات أو تعويضات؛ (د) الحملات الكيدية أو المنظمة أو التقييمات الوهمية الصادرة من منافسين أو حسابات وهمية؛ (هـ) نشر البيانات الشخصية الخاصة لأي فرد (كأرقام الهواتف الخاصة أو الصور الشخصية أو العناوين المنزلية أو وثائق الهوية) أو التحريض على الكراهية أو العنف. أي محتوى يخالف هذا البند يُعد خرقاً جسيماً ويخضع للإزالة الفورية وحظر الحساب.',
            contentEn: 'Users are strictly and unconditionally prohibited from using Tagdeer for any of the following: (a) defamation, libel, slander, insults, profanity, or unsubstantiated criminal or moral accusations not established by a final court judgment; (b) publishing false, fabricated, or malicious statements not grounded in an actual personal consumer experience shared in good faith; (c) commercial extortion, blackmail, or threatening negative evaluations to extract benefits or refunds; (d) coordinated smear campaigns, astroturfing, or competitor sabotage; (e) publishing private personal data (doxxing, private phone numbers, personal photos, home addresses, or ID documents) or inciting hatred or violence. Any violation constitutes a material breach subject to immediate removal and permanent account ban.',
        },
        {
            icon: Scale,
            color: 'indigo',
            titleAr: '3. المسؤولية القانونية الحصرية للمستخدم والتعويض وإبراء الذمة',
            titleEn: '3. Sole User Legal Liability & Indemnification',
            contentAr: 'يتحمل كل مستخدم — سواء كان موثقاً أو مجهولاً — المسؤولية القانونية المدنية والجنائية الكاملة والحصرية عن كل كلمة أو تقدير أو محتوى ينشره عبر المنصة بموجب القوانين الليبية النافذة (بما في ذلك قانون العقوبات وقانون مكافحة الجرائم الإلكترونية). وبمجرد إرسال أي تقدير، يُقرّ المستخدم صراحةً بأن كلامه يعكس تجربته الشخصية الحقيقية بحسن نية ويخلو تماماً من التشهير أو الإضرار المتعمد. كما يتعهد المستخدم بتعويض منصة تقدير ومالكيها وموظفيها وإبراء ذمتهم بالكامل عن أي دعاوى أو مطالبات أو تعويضات أو أتعاب قانونية تنشأ عن أي محتوى مخالف أو تشهيري يقوم بنشره.',
            contentEn: 'Every user — whether verified or anonymous — bears sole and exclusive civil and criminal liability under applicable Libyan law (including the Libyan Penal Code and Cybercrime legislation) for every word, evaluation, or statement they submit. By submitting any Tagdeer, the user expressly warrants that it reflects their genuine personal experience in good faith and contains no defamation or malicious falsehood. The user further agrees to defend, indemnify, and hold harmless Tagdeer, its founders, affiliates, and staff from any claims, lawsuits, damages, fines, or legal fees arising from unlawful or defamatory content they publish.',
        },
        {
            icon: UserX,
            color: 'rose',
            titleAr: '4. سياسة قصر المنصة على الأنشطة التجارية (منع إدراج الأشخاص الطبيعيين)',
            titleEn: '4. Businesses-Only Policy (No Real Persons)',
            contentAr: 'منصة تقدير مخصصة حصرياً لتقييم الأنشطة التجارية، الشركات، المصحات، المتاجر، والمؤسسات، وليست منصة لتقييم الأفراد أو الأشخاص الطبيعيين بأي حال من الأحوال. يُحظر تماماً إنشاء سجلات بأسماء أفراد أو شخصيات طبيعية خاصة. تحتفظ منصة تقدير بالحق الكامل والمطلق في إخفاء أو أرشفة أو حذف أي سجل يخص شخصاً طبيعياً فوراً عند استلام بلاغ من الشخص المعني أو من أي زائر أو بناءً على المراجعة الداخلية، ودون إشعار مسبق. يمكن الإبلاغ الفوري عبر زر «الإبلاغ عن سجل» في أي صفحة (دون الحاجة لحساب) أو عبر legal@tagdeer.app.',
            contentEn: 'Tagdeer is strictly reserved for evaluating commercial businesses, companies, clinics, shops, and institutions — NEVER private individuals or real persons. Creating listings targeting private individuals is strictly prohibited. Tagdeer reserves the absolute right to immediately hide, archive, or permanently remove any person-based record upon receiving a report from the affected individual, any visitor, or internal moderation review, without prior notice. Anyone may report a person-based listing via the "Report Listing" button on any profile (no account required) or via legal@tagdeer.app.',
        },
        {
            icon: MessageSquareWarning,
            color: 'amber',
            titleAr: '5. آلية الإبلاغ والإزالة السريعة (الملاذ الآمن) وحق الرد الرسمي',
            titleEn: '5. Notice-and-Takedown Safe Harbor & Official Right of Reply',
            contentAr: 'تلتزم منصة تقدير بتوفير آليات فعالة وفورية لحماية السمعة التجارية ومنع إساءة الاستخدام: (1) نظام الفلترة الآلي («القاضي») الذي يكتشف الألفاظ المسيئة والتشهيرية بالعربية والإنجليزية واللهجة الليبية ويعزل أي سجل مُبلّغ عنه تلقائياً بحيث لا يؤثر في مؤشر القَدْر حتى المراجعة؛ (2) حق الرد الرسمي المجاني لأصحاب الأنشطة التجارية الموثقين للرد العلني وتوضيح الحقائق وفتح محادثات التسوية مع العملاء؛ (3) دروع الحماية (درع الثقة ودرع الفاتورة) التي تشترط توثيق الهوية أو إرفاق فاتورة شراء فعلية قبل قبول أي شكوى؛ (4) قناة الإشعارات القانونية وبلاغات التشهير عبر legal@tagdeer.app أو زر «الإبلاغ عن سجل»، حيث تلتزم إدارة تقدير بفحص البلاغات الموثقة واتخاذ إجراء (إخفاء أو إزالة) خلال 48 إلى 72 ساعة عمل.',
            contentEn: 'Tagdeer provides robust, good-faith safeguards against abuse and defamation: (1) Automated Content Filter ("The Judge") covering Arabic, English, and Libyan dialect that holds flagged entries off the Gader Index pending review; (2) Free Official Right of Reply allowing verified merchants to publish public responses and resolve complaints directly with customers; (3) Protection Shields (Trust Shield & Fatora Shield) requiring verified identity or proof-of-purchase receipts for complaints; (4) A dedicated Notice-and-Takedown channel via legal@tagdeer.app and the in-page "Report Listing" button — Tagdeer commits to reviewing substantiated defamation or privacy notices and acting (hiding or removing offending content) within 48 to 72 business hours.',
        },
        {
            icon: Eye,
            color: 'violet',
            titleAr: '6. إدارة المحتوى الثنائية والحفاظ على صفة الوسيط',
            titleEn: '6. Binary Content Moderation & Neutrality',
            contentAr: 'تستخدم تقدير فلاتر آلية ومراجعة بشرية لفرض هذه الشروط. لن تقوم تقدير أبداً بتعديل أو إعادة صياغة نص كتبه مستخدم — تقتصر إجراءات المنصة على قرار ثنائي فقط: الإبقاء كما هو أو الإخفاء/الإزالة الكاملة. هذه القاعدة الصارمة تضمن نزاهة المحتوى وتحافظ على الصفة القانونية لمنصة تقدير كوسيط تقني محايد.',
            contentEn: 'Tagdeer employs automated filters and human moderation to enforce these Terms. Tagdeer will NEVER edit, alter, or rewrite user-authored text — moderation actions are strictly binary: keep as submitted or hide/remove completely. This strict rule protects authenticity and preserves Tagdeer\'s legal status as a neutral technical intermediary.',
        },
        {
            icon: Users,
            color: 'emerald',
            titleAr: '7. الدليل المجتمعي للأنشطة التجارية',
            titleEn: '7. Community Business Directory',
            contentAr: 'قد تُنشأ صفحات الأنشطة التجارية في تقدير من قِبل أعضاء المجتمع الموثقين ضمن دليل عام لخدمة المستهلك. إدراج اسم نشاط تجاري على تقدير لا يعني وجود شراكة أو تأييد أو علاقة تجارية، ولا يمنح مُنشئ السجل أي ملكية. يحق لصاحب النشاط التجاري المطالبة بصفحته وتوثيقها مجاناً عبر بوابة التاجر في أي وقت.',
            contentEn: 'Commercial business profiles on Tagdeer may be added by authenticated community members as part of a public consumer directory. Listing a business name does not imply endorsement, affiliation, or partnership, and grants the submitter zero ownership rights. Business owners may claim and verify their profile for free via the Merchant Portal at any time.',
        },
        {
            icon: FileText,
            color: 'amber',
            titleAr: '8. بند الاستدعاء القضائي والإفصاح القانوني',
            titleEn: '8. Judicial Subpoena & Legal Disclosure',
            contentAr: 'لا تخزّن تقدير بيانات هوية شخصية للمستخدمين غير المسجلين (المجهولين)، وتُخزَّن معرفات الشبكة بصيغة تشفير أحادي الاتجاه (Hash) لأغراض منع التكرار والرسائل المزعجة فقط. ومع ذلك، تلتزم منصة تقدير بالتعاون الكامل مع الجهات القضائية الليبية المختصة، وقد تقوم بتسليم البيانات المتوفرة لديها قانوناً (بما في ذلك بيانات الحساب الموثق أو البيانات الوصفية التقنية المتاحة) حصراً بناءً على أمر قضائي رسمي وصالح صادر عن محكمة ليبية مختصة.',
            contentEn: 'Tagdeer does not store personally identifiable information for unauthenticated (anonymous) visitors, and network identifiers are stored as one-way cryptographic hashes solely for anti-spam protection. However, Tagdeer cooperates fully with competent Libyan judicial authorities and may disclose lawfully retained records (including verified account records or technical anti-abuse metadata) strictly pursuant to a valid formal court order or subpoena issued by a Libyan court of competent jurisdiction.',
        },
        {
            icon: BarChart3,
            color: 'blue',
            titleAr: '9. شفافية مؤشر القَدْر (Gader Index)',
            titleEn: '9. Gader Index Scoring Transparency',
            contentAr: 'يُعد مؤشر القَدْر تعبيراً حسابياً آلياً عن مجموع تجارب المستخدمين المسجلة، وليس شهادة رسمية أو تقييماً صادراً من إدارة تقدير. تعتمد الخوارزمية على أوزان الفئات (0.25x للمجهول، ومن 1.0x حتى 2.5x للموثقين حسب فئة القَدْر) مع قاعدة تناقص الأثر عند التكرار خلال 30 يوماً لمنع التلاعب.',
            contentEn: 'The Gader Index is an automated mathematical reflection of aggregated user submissions — NOT an official certification or endorsement issued by Tagdeer. The algorithm applies transparent tier weights (0.25x anonymous; 1.0x up to 2.5x verified by Gader tier) alongside 30-day diminishing returns to prevent score manipulation.',
        },
        {
            icon: AlertTriangle,
            color: 'slate',
            titleAr: '10. إخلاء المسؤولية وتحديد نطاقها',
            titleEn: '10. Disclaimer & Limitation of Liability',
            contentAr: 'تُقدَّم منصة تقدير وخدماتها «كما هي» و«حسب التوفر» دون أي ضمانات صريحة أو ضمنية بشأن دقة أو اكتمال أو صحة آراء المستخدمين. لا تتحمل منصة تقدير أو مؤسسوها أو فريقها بأي حال من الأحوال أي مسؤولية قانونية أو مالية عن أي أضرار مباشرة أو غير مباشرة أو تبعية أو خسائر تجارية أو معنوية قد تنشأ عن استخدام المنصة أو عن التقييمات والآراء المنشورة فيها من قِبل المستخدمين.',
            contentEn: 'Tagdeer is provided "as is" and "as available" without express or implied warranties regarding the accuracy, completeness, or truthfulness of user-submitted opinions. Under no circumstances shall Tagdeer, its founders, or its team be liable for any direct, indirect, incidental, consequential, reputational, or commercial damages arising from use of the platform or third-party user evaluations.',
        },
        {
            icon: Gavel,
            color: 'indigo',
            titleAr: '11. الإخطار المسبق، طلبات الإزالة، والقانون الواجب التطبيق',
            titleEn: '11. Pre-Action Notice, Removal Requests & Governing Law',
            contentAr: 'تخضع هذه الشروط وتُفسَّر وفقاً للقوانين النافذة في دولة ليبيا. حرصاً على المعالجة السريعة والعادلة لأي اعتراض، يلتزم أي طرف متضرر — قبل اتخاذ أي إجراء قانوني ضد المنصة — بإرسال إخطار خطي واضح يحدد الرابط والمحتوى محل الاعتراض إلى البريد القانوني legal@tagdeer.app ومنح المنصة مهلة 7 أيام عمل لفحص الطلب وتنفيذ الإزالة المستحقة. كما يحق لأصحاب الأنشطة التجارية الموثقين طلب إزالة أو مراجعة قائمة نشاطهم مع إثبات الملكية عبر support@tagdeer.app.',
            contentEn: 'These Terms are governed by and construed in accordance with the applicable laws of Libya. To enable prompt and fair resolution of any dispute, any aggrieved party agrees — prior to initiating legal proceedings against the platform — to deliver written notice identifying the specific URL and contested content to legal@tagdeer.app and afford Tagdeer a 7-business-day cure window to review and remove any unlawful content. Verified business owners may also request listing review or removal with proof of ownership via support@tagdeer.app.',
        },
        {
            icon: Ticket,
            color: 'emerald',
            titleAr: '12. القَدْر والكوبونات',
            titleEn: '12. Gader and Coupons',
            contentAr: 'تسري البنود التالية على القَدْر والكوبونات في منصة تقدير. وعند أي اختلاف بين النص العربي والإنجليزي لهذا البند، يُعتمد النص العربي.',
            contentEn: 'The following clauses apply to Gader and coupons on Tagdeer. If the Arabic and English texts of this section differ, the Arabic text prevails.',
            clausesAr: [
                { title: 'ما هو القَدْر.', text: 'القَدْر مؤشر تقدير تمنحه منصة تقدير مقابل المساهمة فيها. وهو ليس نقودًا ولا نقودًا إلكترونية ولا وديعة ولا أداة دفع ولا مالًا مملوكًا، وليست له قيمة نقدية، ولا يجوز شراؤه أو بيعه أو استبداله بنقود أو بأي عملة أو نقله إلى شخص آخر أو توريثه.' },
                { title: 'ترخيص لا ملكية.', text: 'القَدْر ترخيص شخصي قابل للإلغاء تمنحه منصة تقدير وتديره. ويحق للمنصة تصحيح القَدْر الممنوح خطأً أو عن طريق الاحتيال أو إساءة الاستخدام أو بالمخالفة لهذه الشروط، أو تخفيضه أو إلغاؤه، كما يحق لها تعديل طريقة كسب القَدْر وما يتيحه بعد إشعار داخل التطبيق.' },
                { title: 'وظيفة القَدْر.', text: 'يحدد القَدْر مكانتك في المنصة (برونزي، فضي، ذهبي، VIP) ووزن تقديرك وأهليتك للعروض. ولا يُنفق القَدْر ولا يُخصم منه شيء للحصول على أي عرض.' },
                { title: 'الكوبونات عروض من التجار.', text: 'كل كوبون عرض يقدمه النشاط التجاري المذكور فيه ويتحمل تكلفته. تتولى منصة تقدير إيصال العرض فقط، وليست بائعًا لأي سلعة أو خدمة. ويتم أي شراء بينك وبين النشاط التجاري مباشرة، وتدفع له مباشرة أي مبلغ لا يغطيه الكوبون.' },
                { title: 'قواعد الكوبونات.', text: 'الكوبون شخصي ويُستخدم مرة واحدة، وصالح لدى النشاط التجاري المذكور فيه فقط وحتى التاريخ الظاهر عليه، وليست له قيمة نقدية. ولا يُردّ عنه باقٍ، ولا يجوز بيعه أو نقله أو جمعه مع عرض آخر ما لم ينص العرض على ذلك. ويُلغى كل كوبون يُحصل عليه بالاحتيال أو بالمخالفة لهذه الشروط.' },
                { title: 'توفر العروض.', text: 'تتوقف العروض على التجار وقد تنتهي بنفاد الكمية. وتُوجَّه الاستفسارات عن السلع والخدمات إلى النشاط التجاري، ويمكن لمنصة تقدير المساعدة عبر قناة النزاعات دون أن تكون مسؤولة عن سلع التاجر.' },
                { title: 'إغلاق الحساب.', text: 'عند إغلاق الحساب، أو عدم نشاطه مدة 24 شهرًا بعد الإشعار، ينتهي ما فيه من قَدْر وكوبونات غير مستخدمة دون أي تعويض.' },
            ],
            clausesEn: [
                { title: 'What Gader is.', text: 'Gader is a recognition score that Tagdeer awards for contributions to the platform. It is not money, electronic money, a deposit, a payment instrument or property. It has no cash value and cannot be bought, sold, exchanged for cash or any currency, transferred to another person or inherited.' },
                { title: 'Licence, not ownership.', text: 'Gader is a personal, revocable licence that Tagdeer grants and manages. Tagdeer may correct, reduce or remove Gader awarded by error, through fraud or abuse, or in breach of these Terms, and may change how Gader is earned and what it unlocks, with notice in the app.' },
                { title: 'What Gader does.', text: 'Gader sets your standing on Tagdeer (Bronze, Silver, Gold, VIP), the weight of your Tagdeer, and your eligibility for offers. Gader is not spent and is never deducted to obtain an offer.' },
                { title: "Coupons are merchants' offers.", text: 'Each coupon is an offer made and paid for by the business named on it. Tagdeer delivers the offer and is not the seller of any goods or services. Any purchase is between you and the business, and you pay the business directly for any amount the coupon does not cover.' },
                { title: 'Coupon rules.', text: 'A coupon is personal and single-use, valid only at the named business and until the date shown, and has no cash value. No change is given, and it cannot be sold, transferred or combined unless the offer says so. Coupons obtained through fraud or breach of these Terms are void.' },
                { title: 'Availability.', text: "Offers depend on merchants and may end when stock runs out. Questions about goods or services go to the business; Tagdeer can help through its dispute channel but is not responsible for the merchant's goods." },
                { title: 'Closing an account.', text: 'When an account is closed, or inactive for 24 months after notice, its Gader and unused coupons end without compensation.' },
            ],
        },
    ];

    const colorMap = {
        blue: { bg: 'bg-emerald-100', text: 'text-emerald-700', border: 'border-emerald-100', heading: 'text-emerald-700' },
        indigo: { bg: 'bg-indigo-100', text: 'text-indigo-600', border: 'border-indigo-100', heading: 'text-indigo-700' },
        emerald: { bg: 'bg-emerald-100', text: 'text-emerald-600', border: 'border-emerald-100', heading: 'text-emerald-700' },
        amber: { bg: 'bg-amber-100', text: 'text-amber-600', border: 'border-amber-100', heading: 'text-amber-700' },
        rose: { bg: 'bg-rose-100', text: 'text-rose-600', border: 'border-rose-100', heading: 'text-rose-700' },
        violet: { bg: 'bg-violet-100', text: 'text-violet-600', border: 'border-violet-100', heading: 'text-violet-700' },
        slate: { bg: 'bg-slate-100', text: 'text-slate-600', border: 'border-slate-100', heading: 'text-slate-700' },
    };

    return (
        <div className="bg-gray-50 min-h-screen py-12" dir={isRTL ? 'rtl' : 'ltr'}>
            <div className="max-w-4xl mx-auto px-4 sm:px-6">

                {/* Header */}
                <div className="text-center mb-10">
                    <div className="inline-flex items-center gap-2 bg-emerald-600 text-white px-4 py-2 rounded-full text-sm font-semibold mb-4 shadow-lg">
                        <Scale className="w-4 h-4" />
                        {isAr ? 'وثيقة قانونية ملزمة' : 'Binding Legal Policy'}
                    </div>
                    <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 mb-3">
                        {isAr ? 'شروط الاستخدام وسياسة منع التشهير وإساءة الاستخدام' : 'Terms of Service & Anti-Defamation Policy'}
                    </h1>
                    <p className="text-gray-500 font-medium">
                        {isAr ? 'تاريخ السريان: 15 ديسمبر 2026 — الإصدار 1.3' : 'Effective Date: December 15, 2026 — Version 1.3'}
                    </p>
                </div>

                {/* Intro Card */}
                <div className="bg-white p-6 rounded-xl shadow-sm mb-6 border border-gray-100">
                    <p className="text-gray-700 leading-relaxed">
                        {isAr
                            ? 'باستخدامك لمنصة تقدير (tagdeer.app) أو تصفحها أو إرسال أي تقدير أو إضافة نشاط تجاري، فإنك تقر وتوافق على الالتزام الكامل بهذه الشروط والأحكام، وبخاصة أحكام منع التشهير والسب والقذف وإساءة الاستخدام، والمسؤولية القانونية الحصرية للمستخدم عن محتواه. إذا كنت لا توافق على هذه الشروط، يُرجى التوقف عن استخدام المنصة فوراً.'
                            : 'By accessing, browsing, submitting any Tagdeer, or adding a listing on Tagdeer (tagdeer.app), you agree to be fully bound by these Terms of Service, including our strict Anti-Defamation & Anti-Abuse rules and sole user legal responsibility provisions. If you do not agree, please discontinue use immediately.'}
                    </p>
                </div>

                {/* Sections */}
                {sections.map((section, i) => {
                    const colors = colorMap[section.color];
                    const Icon = section.icon;
                    return (
                        <div key={i} className={`bg-white p-6 rounded-xl shadow-sm mb-6 border ${colors.border}`}>
                            <div className="flex items-center gap-3 mb-4">
                                <div className={`w-10 h-10 ${colors.bg} ${colors.text} rounded-xl flex items-center justify-center shrink-0`}>
                                    <Icon className="w-5 h-5" />
                                </div>
                                <h2 className={`text-xl font-bold ${colors.heading}`}>
                                    {isAr ? section.titleAr : section.titleEn}
                                </h2>
                            </div>
                            <p className="text-gray-700 leading-relaxed">
                                {isAr ? section.contentAr : section.contentEn}
                            </p>
                            {(isAr ? section.clausesAr : section.clausesEn) && (
                                <ol className="mt-4 space-y-3 list-decimal ps-6 text-gray-700 leading-relaxed">
                                    {(isAr ? section.clausesAr : section.clausesEn).map((clause, j) => (
                                        <li key={j}>
                                            <strong className="font-semibold text-slate-900">{clause.title}</strong>{' '}
                                            {clause.text}
                                        </li>
                                    ))}
                                </ol>
                            )}
                        </div>
                    );
                })}

                {/* Legal & Support Contact */}
                <div className="bg-slate-900 text-white p-6 rounded-xl shadow-lg mt-8 space-y-4">
                    <div>
                        <h3 className="font-bold text-lg mb-2">
                            {isAr ? 'القناة القانونية وبلاغات التشهير والإزالة السريعة' : 'Legal Notices, Defamation & Takedown Channel'}
                        </h3>
                        <p className="text-slate-300 text-sm leading-relaxed">
                            {isAr
                                ? 'لتقديم بلاغ تشهير أو طلب إزالة سجل مخالف أو إرسال إخطار أو أمر قضائي رسمي (الرد خلال 48–72 ساعة عمل):'
                                : 'To file a defamation notice, person-record removal request, or formal judicial order (reviewed within 48–72 business hours):'}
                        </p>
                        <div className="flex flex-wrap gap-4 mt-3">
                            <a href="mailto:legal@tagdeer.app" className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-rose-500/20 border border-rose-400/40 text-rose-300 hover:bg-rose-500/30 font-semibold text-sm transition-colors">
                                legal@tagdeer.app
                            </a>
                            <a href="mailto:support@tagdeer.app" className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 hover:bg-emerald-500/30 font-semibold text-sm transition-colors">
                                support@tagdeer.app
                            </a>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
