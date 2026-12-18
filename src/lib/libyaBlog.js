import { getSiteUrl } from '@/lib/seo';
import { getRegionGeoCoordinates } from '@/lib/seoTaxonomy';
import { LIBYA_OCCASION_POSTS } from '@/lib/libyaBlogOccasions';

/**
 * Tagdeer Libya Editorial Journal & Visitor Advisory Catalog ("مدونة تقدير ليبيا")
 *
 * High-intent bilingual (Arabic + English) editorial articles targeting:
 *  - International tourists, business travelers & diaspora asking:
 *    "what to do in Tripoli", "where to go in Libya", "Libya travel guide",
 *    "best hotels in Tripoli", "SIM cards & payments in Libya", "where to eat in Tripoli"
 *  - Libyan locals & domestic travelers discovering top neighborhoods, dining, coffee & stays.
 *
 * Every article links directly into live Tagdeer `/b/[slug]` storefronts and `/guides/[slug]`
 * community rankings so organic search traffic converts seamlessly into Tagdeer engagement.
 */

export const BLOG_CATEGORIES = [
    { id: 'all', ar: 'جميع المقالات', en: 'All Stories' },
    { id: 'women', ar: 'عالم المرأة والجمال', en: 'Women & Lifestyle' },
    { id: 'gold', ar: 'الذهب والمجوهرات', en: 'Gold & Jewelry' },
    { id: 'fitness', ar: 'الرياضة واللياقة', en: 'Gyms & Fitness' },
    { id: 'transport', ar: 'تأجير السيارات والتنقل', en: 'Rent a Car & Mobility' },
    { id: 'travel', ar: 'السياحة ودليل الزوار', en: 'Travel & Itineraries' },
    { id: 'culture', ar: 'الثقافة والأكل الشعبي', en: 'Culture & Street Food' },
    { id: 'essentials', ar: 'نصائح المسافرين', en: 'Visitor Essentials' },
    { id: 'dining', ar: 'المطبخ والمطاعم', en: 'Food & Dining' },
    { id: 'coffee', ar: 'ثقافة القهوة', en: 'Café Culture' },
    { id: 'cities', ar: 'مدن ليبيا', en: 'City Escapes' },
    { id: 'lifestyle', ar: 'الفنادق والعائلة', en: 'Stay & Family' },
    { id: 'occasions', ar: 'رمضان والأفراح والمناسبات', en: 'Ramadan, Weddings & Occasions' },
    { id: 'shipping', ar: 'الشحن والتسوق من الخارج', en: 'Shipping & Shopping from Abroad' },
    { id: 'internet', ar: 'الإنترنت والاتصالات', en: 'Internet & Mobile' },
    { id: 'money', ar: 'المصارف والدفع الإلكتروني', en: 'Banks & Payments' },
    { id: 'health', ar: 'الصحة والعيادات', en: 'Health & Clinics' },
    { id: 'home-energy', ar: 'الطاقة الشمسية وخدمات المنزل', en: 'Solar & Home Services' },
];

export const LIBYA_BLOG_POSTS = [
    {
        slug: 'what-to-do-in-tripoli-libya-48-hour-guide',
        category: 'travel',
        featured: true,
        publishedAt: '2026-12-06',
        updatedAt: '2026-12-06',
        readMinutes: 7,
        coverImage: '/images/blog/tripoli-old-city-guide.jpg',
        coverAltAr: 'السرايا الحمراء (القلعة الحمراء) في طرابلس، ليبيا منعكسة على المياه',
        coverAltEn: 'Assaraya Al-Hamra (Red Castle of Tripoli), Libya reflected on the water',
        photoCredit: {
            author: 'Abdulaziz alkeelani',
            authorAr: 'عبدالعزيز الكيلاني (Abdulaziz alkeelani)',
            locationAr: 'السرايا الحمراء — طرابلس، ليبيا',
            locationEn: 'Assaraya Al-Hamra (Red Castle), Tripoli, Libya',
            license: 'CC BY-SA 4.0',
            licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
            sourceUrl: 'https://commons.wikimedia.org/wiki/File:Red_Castle_of_Tripoli.jpg',
            sourceLabel: 'Wikimedia Commons',
        },
        cityTagAr: 'طرابلس',
        cityTagEn: 'Tripoli',
        badgeAr: 'دليل الزوار والسياحة',
        badgeEn: 'Tripoli Visitor Guide',
        titleAr: 'أين تذهب في طرابلس؟ دليل الزائر لأجمل 48 ساعة في العاصمة الليبية',
        titleEn: 'What to Do in Tripoli, Libya: The Ultimate 48-Hour First-Timer’s Guide',
        excerptAr: 'من أزقة المدينة القديمة وقوس ماركوس أوريليوس إلى مقاهي القهوة المختصة على كورنيش حي الأندلس ومطاعم الأسماك الطازجة — خطة متكاملة وموثّقة لاستكشاف طرابلس بثقة.',
        excerptEn: 'From Roman arches and hidden courtyard cafés inside the historic Medina to Corniche specialty coffee and Mediterranean seafood — a practical, community-vetted 2-day Tripoli itinerary.',
        seoTitleAr: 'أين تذهب في طرابلس ليبيا؟ دليل السياحة وأفضل الأماكن 2026 | مدونة تقدير',
        seoTitleEn: 'What to Do in Tripoli, Libya (2026): 48-Hour Travel & Food Guide | Tagdeer',
        seoDescAr: 'اكتشف ماذا تفعل وأين تذهب في طرابلس ليبيا: المدينة القديمة، السراي الحمراء، أفضل المقاهي في حي الأندلس وقرقارش، مطاعم الأسماك، والفنادق الموثّقة حسب مؤشر القَدْر.',
        seoDescEn: 'Planning a visit to Tripoli, Libya? Discover top places to see, eat, and unwind — from the Old City and Corniche cafés to seafood restaurants and coastal hotels verified on Tagdeer.',
        keywords: [
            'أين تذهب في طرابلس',
            'السياحة في طرابلس ليبيا',
            'أفضل أماكن الخروج في طرابلس',
            'what to do in Tripoli Libya',
            'where to go in Tripoli',
            'Tripoli Libya travel guide 2026',
            'things to do in Libya',
        ],
        highlightsAr: [
            'أفضل أوقات المشي في المدينة القديمة: الصباح الباكر أو قبل الغروب بساعتين.',
            'الأحياء الأكثر حيوية للمقاهي والمطاعم الحديثة: حي الأندلس، بن عاشور، وطريق قرقارش.',
            'تحقق دائماً من مؤشر القَدْر وتجارب الزوار على تقدير قبل الحجز أو اختيار مطعمك.',
        ],
        highlightsEn: [
            'Best time to explore Tripoli’s Old City: weekday mornings or golden hour before sunset.',
            'Most vibrant modern neighborhoods for coffee & dining: Hay Al-Andalus, Ben Ashour & Gargaresh.',
            'Check live community Gader Index scores on Tagdeer before booking hotels or choosing dining spots.',
        ],
        sections: [
            {
                id: 'old-city-heritage',
                headingAr: 'اليوم الأول صباحاً: جولة في المدينة القديمة وقوس ماركوس أوريليوس',
                headingEn: 'Day 1 Morning: Wander Tripoli’s Historic Medina & Arch of Marcus Aurelius',
                paragraphsAr: [
                    'لا تكتمل أي زيارة إلى طرابلس دون البدء من قلبها التاريخي: المدينة القديمة (المدينة العتيقة) المحاذية لميدان الشهداء والسراي الحمراء. ستمر عبر أسواق تقليدية عمرها قرون مثل سوق المشير وسوق الترك وسوق الصاغة، حيث تتجاور الحرف النحاسية والملابس التراثية مع رائحة القهوة الطازجة.',
                    'في قلب المدينة القديمة يقف قوس ماركوس أوريليوس الروماني العائد للقرن الثاني الميلادي. بعد الجولة، توقف للغداء في أجواء تراثية أصيلة في مطعم الآثار المطل مباشرة على القوس، أو جرّب الأكلات البيتية في مطعم المدينة ومطعم الزرناق، ولا تغادر الأزقة قبل تذوق الجزرية الطرابلسية من محل نوح الحداد العريق.',
                ],
                paragraphsEn: [
                    'Every memorable visit to Tripoli begins in the walled Old City (Medina) beside Martyrs’ Square and the iconic Red Castle (Assaraya Al-Hamra). Stroll through centuries-old covered souks — Souk Al-Mushir, Souk Al-Turk, and the gold market — where brass artisans, textile weavers, and spice stalls line sunlit arches.',
                    'At the northern edge sits the 2nd-century Roman Arch of Marcus Aurelius. Pause for a scenic traditional lunch at Al Athar Restaurant overlooking the arch, or explore home-style Libyan platters at Al Medina and Al Zarnaq. Before leaving the Medina, pick up traditional Tripolitan jazariyah sweets from heritage confectioner Nouh Al-Haddad.',
                ],
                proTipAr: 'نصيحة زائر: ارتدِ حذاءً مريحاً للمشي في الأزقة المرصوفة، وخصّص يوم الجمعة للراحة صباحاً لأن معظم أسواق المدينة القديمة تفتح حيويتها بعد العصر.',
                proTipEn: 'Insider tip: Wear comfortable walking shoes for stone alleyways. On Fridays, most souks and cafés come alive from mid-afternoon onward rather than early morning.',
            },
            {
                id: 'corniche-sunset-seafood',
                headingAr: 'مساء اليوم الأول: قهوة الكورنيش وعشاء بحري متوسطي',
                headingEn: 'Day 1 Sunset & Dinner: Hay Al-Andalus Corniche Coffee & Mediterranean Seafood',
                paragraphsAr: [
                    'مع اقتراب الغروب، تنتقل الحياة اليومية في طرابلس نحو الواجهة البحرية وطريق الشط وحي الأندلس. يمكنك احتساء قهوة مختصة (V60 أو إسبريسو) بإطلالة مفتوحة في إسبريسولاب ليبيا على طريق الكورنيش، أو قضاء سهرة مسائية خفيفة قرب البحر في ديب إن ديب.',
                    'ولأن طرابلس مدينة ساحلية بامتياز، فإن عشاء الأسماك الطازجة (المناني، الشاقور، أو الجمبري) تجربة لا تُفوّت. يُعد مطعم باب البحر للمأكولات البحرية من أشهر الوجهات الساحلية، بينما يفضّل الشباب والعائلات العصرية مطعم شرمب نيشن في حي الأندلس وقرقارش.',
                ],
                paragraphsEn: [
                    'As the Mediterranean sun dips, Tripoli’s social pulse shifts west toward Al-Shatt Waterfront and Hay Al-Andalus. Grab a single-origin V60 pour-over or espresso overlooking the Corniche at Espressolab Libya, or enjoy coastal evening desserts and coffee at Dip n Dip.',
                    'Tripoli’s coastline makes fresh Mediterranean fish (red snapper, grouper, and grilled shrimp) a must-have dinner. Bab Al Bahr Seafood is a classic seafront landmark, while Shrimp Nation draws younger crowds and families for seasoned seafood platters.',
                ],
                proTipAr: 'أفضل توقيت للكورنيش: بين الساعة 5:00 و8:00 مساءً للاستمتاع بنسيم البحر وألوان الغروب بعيداً عن الزحام الليلي.',
                proTipEn: 'Best sunset window: 5:00 PM – 8:00 PM along the Corniche before evening dining crowds peak around 9:00 PM.',
            },
            {
                id: 'modern-tripoli-day2',
                headingAr: 'اليوم الثاني: طرابلس العصرية بين بن عاشور وقرقارش وشارع الزاوية',
                headingEn: 'Day 2: Modern Tripoli — Ben Ashour Cafés, Gargaresh & Classic Local Eats',
                paragraphsAr: [
                    'خصّص صباح اليوم الثاني لاكتشاف الوجه العصري للعاصمة الليبية. ابدأ بإفطار راقٍ وكرواسون طازج في كازاميا كافيه بقلب بن عاشور أو في الأجواء الهادئة لـ إيلا كافيه قرب حي الأندلس، ثم مرّ بطريق قرقارش النابض بالحياة وتوقف عند مقهى الحاج فتحي لتجربة القهوة الطرابلسية والبريوش وسط أجواء محلية حقيقية.',
                    'بعد الظهيرة، يمكنك التسوق أو أخذ استراحة عائلية مكيفة في ليبيا مول على طريق المطار أو بوابة الأندلس في حي الأندلس. وللعشاء الختامي، جرّب البيتزا الكلاسيكية العريقة في بيتزا فخري بشارع الزاوية (منذ 1991) أو بيتزا الفرن الحجري من بيتزا الفورنو.',
                ],
                paragraphsEn: [
                    'Dedicate your second day to modern Tripoli. Start with pistachio croissants and specialty breakfast at Casamia Caffè in Ben Ashour or the calm floral ambiance of Ella Café near Hay Al-Andalus. Then walk Gargaresh Road and grab an espresso and warm brioche at beloved neighborhood staple Alhaj Fathi Cafe.',
                    'Spend the afternoon browsing boutiques or relaxing with family at Libya Mall (Airport Road) or Bawabat Al-Andalus. Wrap up your evening with Tripoli’s most nostalgic classic pie at Pizza Fakhry on Zawiya Street (serving since 1991) or crispy stone-oven slices from El Forno Pizza.',
                ],
                proTipAr: 'تخطيط الإقامة: لإقامة مريحة قريبة من المدينة القديمة وطريق الشط، راجع تقييمات فندق كورنثيا وفندق المهاري راديسون بلو على تقدير.',
                proTipEn: 'Where to base yourself: For easy access to both the Old City and Hay Al-Andalus, compare live Gader Index feedback for Corinthia Hotel and Radisson Blu Al Mahary on Al-Shatt Waterfront.',
            },
        ],
        featuredPlaceSlugs: [
            'al-athar-restaurant-tripoli',
            'espressolab-tripoli',
            'bab-al-bahr-seafood-tripoli',
            'corinthia-hotel-tripoli',
            'pizza-fakhry-tripoli',
            'nouh-al-haddad-tripoli',
        ],
        relatedGuideSlugs: ['best-cafes-tripoli', 'best-restaurants-tripoli'],
        faqs: [
            {
                qAr: 'ما هي أفضل الأماكن السياحية التي يمكن زيارتها في طرابلس خلال يومين؟',
                aAr: 'تشمل أبرز محطات 48 ساعة في طرابلس: المدينة القديمة وقوس ماركوس أوريليوس والسراي الحمراء، ثم كورنيش حي الأندلس وطريق الشط، تليها جولة في مقاهي ومطاعم بن عاشور وطريق قرقارش.',
                qEn: 'What are the top places to visit in Tripoli in 48 hours?',
                aEn: 'A well-paced 48-hour Tripoli visit covers the historic Old City (Medina), Arch of Marcus Aurelius, and Red Castle, followed by Hay Al-Andalus Corniche cafés, coastal seafood, and modern dining in Ben Ashour and Gargaresh.',
            },
            {
                qAr: 'كيف أعرف أفضل المطاعم والمقاهي الموثوقة في طرابلس قبل زيارتها؟',
                aAr: 'يمكنك مراجعة مؤشر القَدْر على منصة تقدير ليبيا لقراءة تجارب الزوار والمقيمين الحقيقية مرتّبة حسب الحي والشارع بدون إعلانات مدفوعة.',
                qEn: 'How can visitors find trustworthy restaurants and cafés in Tripoli?',
                aEn: 'Browse live Gader Index scores and community Tagdeer logs on Tagdeer Libya — organized cleanly by neighborhood and street, free from paid ranking boosts.',
            },
        ],
    },
    {
        slug: 'first-time-visiting-libya-essential-travel-advisory',
        category: 'essentials',
        featured: false,
        publishedAt: '2026-12-06',
        updatedAt: '2026-12-06',
        readMinutes: 8,
        coverImage: '/images/blog/libya-travel-essentials.jpg',
        coverAltAr: 'قوس ماركوس أوريليوس الروماني في المدينة القديمة بطرابلس، ليبيا',
        coverAltEn: 'The Roman Arch of Marcus Aurelius in Tripoli’s Old City, Libya',
        photoCredit: {
            author: 'Yonisab',
            authorAr: 'Yonisab',
            locationAr: 'قوس ماركوس أوريليوس، المدينة القديمة — طرابلس',
            locationEn: 'Arch of Marcus Aurelius, Old City, Tripoli',
            license: 'CC BY-SA 4.0',
            licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
            sourceUrl: 'https://commons.wikimedia.org/wiki/File:The_Arch_of_Marcus_Aurelius_libya.jpg',
            sourceLabel: 'Wikimedia Commons',
        },
        cityTagAr: 'ليبيا',
        cityTagEn: 'All Libya',
        badgeAr: 'نصائح المسافرين والزوار',
        badgeEn: 'Practical Libya Advisory',
        titleAr: 'دليل المسافر لأول مرة إلى ليبيا 2026: الاتصالات، الدفع الإلكتروني، الفنادق والمصحات الموثّقة',
        titleEn: 'Visiting Libya for the First Time (2026): SIM Cards, Payments, Ride Apps & Trusted Clinics',
        excerptAr: 'كل ما يحتاج الزائر، المغترب العائد، أو المسافر بغرض العمل معرفته فور وصوله إلى ليبيا: أفضل شبكات الجوال والإنترنت، تطبيقات الدفع والتوصيل، وأهم الفنادق والمصحات الخاصة.',
        excerptEn: 'Everything first-time visitors, business travelers, and returning diaspora need upon landing in Libya: local 4G SIMs, cash & e-payment apps, ride-hailing, coastal hotels, and reputable private clinics.',
        seoTitleAr: 'دليل السفر والزيارة إلى ليبيا 2026 — شرائح الاتصال، الدفع، الفنادق والمصحات | تقدير',
        seoTitleEn: 'First-Time Visitor Guide to Libya (2026): SIM Cards, Money, Hotels & Clinics | Tagdeer',
        seoDescAr: 'دليل عملي للزوار والمسافرين إلى ليبيا: مقارنة ليبيانا والمدار الجديد، الدفع عبر سداد وإدفع لي، تطبيقات التوصيل مثل ركاب وبريستو، وأعلى المصحات والفنادق قدراً.',
        seoDescEn: 'Practical travel advisory for Libya: compare Libyana & Almadar SIMs, Sadad & Moamalat e-payments, Rakeb ride-hailing, top Tripoli & Benghazi hotels, and trusted private clinics on Tagdeer.',
        keywords: [
            'دليل السفر إلى ليبيا',
            'نصائح زيارة ليبيا',
            'أفضل شريحة إنترنت في ليبيا',
            'Libya travel tips 2026',
            'SIM card in Libya',
            'visiting Tripoli Libya practical guide',
            'best hospitals in Tripoli Libya',
        ],
        highlightsAr: [
            'شبكات الاتصال الأساسية: ليبيانا والمدار الجديد (توفران تغطية 4G واسعة في طرابلس وبنغازي ومصراتة).',
            'احمل دائماً نقداً بالدينار الليبي إلى جانب بطاقات الدفع المحلية أو تطبيقات الدفع الإلكتروني.',
            'تطبيقات التنقل والتوصيل مثل ركاب وبريستو تسهّل حركتك اليومية داخل المدن الكبرى.',
        ],
        highlightsEn: [
            'Primary mobile carriers: Libyana and Almadar Aljadid offer wide 4G coverage across Tripoli, Benghazi & Misrata.',
            'Carry Libyan Dinar cash alongside local cards — international Visa/Mastercard acceptance is still limited to major hotels.',
            'Local mobility and delivery apps like Rakeb and Presto simplify daily logistics across Tripoli.',
        ],
        sections: [
            {
                id: 'sim-internet-libya',
                headingAr: '1. الاتصالات والإنترنت: أي شريحة تختار عند الوصول؟',
                headingEn: '1. Staying Connected: Mobile SIM Cards & Fiber Internet',
                paragraphsAr: [
                    'فور وصولك إلى طرابلس أو بنغازي، أول خطوة عملية هي الحصول على شريحة محلية للبيانات والمكالمات. الشركتان الرئيسيتان هما ليبيانا للهاتف المحمول والمدار الجديد، ولكل منهما باقات إنترنت 4G بأسعار مناسبة، بينما تتصدر ليبيا للاتصالات والتقنية (LTT) خدمات الإنترنت المنزلي والفايبر.',
                    'قبل شراء شريحة أو باقة إنترنت لإقامتك أو عملك، يمكنك مقارنة تجارب المستخدمين الحالية حول جودة التغطية وسرعة البيانات عبر دليل الاتصالات على تقدير.',
                ],
                paragraphsEn: [
                    'Upon arriving in Tripoli or Benghazi, getting a local SIM card is the easiest way to navigate, call hotels, and use ride apps. Libya’s two main mobile operators are Libyana and Almadar Aljadid, both offering affordable 4G data bundles, while LTT (Libya Telecom & Technology) is the primary fixed-broadband and fiber provider.',
                    'Signal strength can vary by neighborhood, so check live subscriber feedback and Gader Index scores in Tagdeer’s Telecom Directory before choosing a provider for an extended business stay.',
                ],
                proTipAr: 'احتفظ بصورة جواز سفرك عند زيارة مراكز الخدمات الرسمية لتسجيل الشريحة بسهولة وسرعة.',
                proTipEn: 'Bring your passport to an official carrier service center for smooth, instant SIM registration.',
            },
            {
                id: 'money-payments-mobility',
                headingAr: '2. المال والدفع الإلكتروني والتنقل داخل المدن',
                headingEn: '2. Cash, Local E-Payments & Getting Around Easily',
                paragraphsAr: [
                    'بينما تقبل الفنادق الكبرى وبعض المتاجر الراقية بطاقات الدفع، يظل النقد بالدينار الليبي ضرورياً للمطاعم المحلية والأسواق التراثية والمقاهي. كما يعتمد السكان يومياً على حلول الدفع الإلكتروني الليبية مثل خدمة سداد، شركة معاملات، إدفع لي، وموبي كاش.',
                    'للتنقل السهل والمريح داخل طرابلس بدون التفاوض على الأجرة، يعتمد الزوار والسكان على تطبيقات النقل الذكي مثل ركاب للنقل الذكي، ولطلبات الطعام والمشتريات اليومية يبرز تطبيق بريستو للتوصيل، بينما تتولى شركات مثل ڤانكس وأرامكس ليبيا شحن الطرود بين المدن وخارجها.',
                ],
                paragraphsEn: [
                    'While flagship hotels accept cards, Libyan Dinar cash remains essential for Medina markets, taxis, and casual eateries. Locally, digital payments are booming through Libyan fintech networks including Sadad, Moamalat, Adfali, and MobiCash.',
                    'For stress-free rides around Tripoli, locals and visitors widely use smart ride-hailing app Rakeb, while Presto handles fast restaurant and grocery delivery and Vanex or Aramex Libya cover domestic and international courier needs.',
                ],
                proTipAr: 'تأكد من حفظ موقع فندقك بالعربية والإنجليزية لتسهيل التوجيه مع السائقين وتطبيقات التوصيل.',
                proTipEn: 'Save your hotel or meeting address in both Arabic and English for seamless ride-hailing and deliveries.',
            },
            {
                id: 'hotels-healthcare-safety',
                headingAr: '3. الفنادق الموثوقة والمصحات الخاصة عند الحاجة',
                headingEn: '3. Trusted Hotels & Reputable Private Clinics (Peace of Mind)',
                paragraphsAr: [
                    'لإقامة فندقية مريحة بمستوى خدمات عالمي في طرابلس، يتصدر فندق كورنثيا وفندق المهاري راديسون بلو على طريق الشط خيارات رجال الأعمال والوفود والزوار، بينما يبرز فندق أوزو وفندق توليب في بنغازي.',
                    'ومع أن أي مسافر يتمنى رحلة صحية هادئة، من الحكمة معرفة أبرز المصحات الخاصة الموثوقة في المدينة: في طرابلس تشتهر مصحة المسرة الطبية والمركز الليبي السويسري الطبي والمركز الليبي المالطي (سانت جيمس)، وفي بنغازي مستشفى السلام الدولي ومستشفى فينيسيا.',
                ],
                paragraphsEn: [
                    'For comfortable business or leisure stays in Tripoli, Corinthia Hotel and Radisson Blu Al Mahary along Al-Shatt Road lead the way; in Benghazi, Uzu Hotel and Tolip Hotel are top choices.',
                    'For peace of mind during your trip, bookmark reputable private clinics with verified community feedback: Al-Masarra Medical Clinic, Libyan Swiss Medical Center, and Saint James Clinic in Tripoli, and Al-Salam International Hospital or Venezia Hospital in Benghazi.',
                ],
                proTipAr: 'على منصة تقدير يمكنك تصفح قطاع المصحات والعيادات في كل مدينة ومراجعة تجارب المرضى والمراجعين الحقيقية.',
                proTipEn: 'Tagdeer’s Healthcare hubs let you compare real patient experiences by city and neighborhood before booking an appointment.',
            },
        ],
        featuredPlaceSlugs: [
            'libyana-libya',
            'almadar-aljadid-libya',
            'corinthia-hotel-tripoli',
            'rakeb-libya',
            'al-masarra-clinic-tripoli',
            'sadad-libya',
        ],
        relatedGuideSlugs: ['best-hangouts-malls-libya', 'best-cafes-tripoli'],
        faqs: [
            {
                qAr: 'هل تعمل البطاقات البنكية الدولية في جميع المحلات في ليبيا؟',
                aAr: 'لا، قبول البطاقات الدولية لا يزال محدوداً في الفنادق الكبرى وبعض المراكز؛ لذا يُنصح دائماً بحمل نقد بالدينار الليبي للإنفاق اليومي.',
                qEn: 'Do international credit cards work everywhere in Libya?',
                aEn: 'No — international card acceptance is mostly limited to major hotels and select upscale venues. Visitors should always carry local Libyan Dinar cash for daily expenses.',
            },
            {
                qAr: 'ما أفضل تطبيقات التوصيل والتنقل للزائر في طرابلس؟',
                aAr: 'يُعد تطبيق ركاب للنقل الذكي خياراً شائعاً للتنقل، وتطبيق بريستو للتوصيل للوجبات والطلبات اليومية، ويمكنك مراجعة مؤشر القَدْر لكل خدمة على تقدير.',
                qEn: 'Which ride-hailing and delivery apps are popular in Tripoli?',
                aEn: 'Rakeb is widely used for city rides and Presto for food and local deliveries — check both services’ live community feedback on Tagdeer.',
            },
        ],
    },
    {
        slug: 'libyan-food-guide-bazeen-couscous-seafood',
        category: 'dining',
        featured: false,
        publishedAt: '2026-12-06',
        updatedAt: '2026-12-06',
        readMinutes: 6,
        coverImage: '/images/blog/libyan-food-seafood.jpg',
        coverAltAr: 'تحضير حبات الكسكسي الليبي الذهبي يدوياً — تصوير المصوّر الليبي صالح الزحاف',
        coverAltEn: 'Traditional hand-rolled golden Libyan couscous preparation — photographed by Libyan artist Saleh Al-Zahaf',
        photoCredit: {
            author: 'Saleh Al-Zahaf',
            authorAr: 'المصوّر الليبي صالح الزحاف (Saleh Al-Zahaf)',
            locationAr: 'تراث المطبخ الليبي الأصيل — ليبيا',
            locationEn: 'Authentic Libyan Culinary Heritage, Libya',
            license: 'CC BY-SA 4.0',
            licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
            sourceUrl: 'https://commons.wikimedia.org/wiki/File:714A0211.jpg',
            sourceLabel: 'Wikimedia Commons',
        },
        cityTagAr: 'ليبيا',
        cityTagEn: 'Tripoli, Benghazi & Misrata',
        badgeAr: 'المطبخ الليبي والأسماك',
        badgeEn: 'Food Lover’s Guide',
        titleAr: 'دليل المطبخ الليبي للزوار: أين تأكل أفضل بازين وكسكسي وأسماك متوسطية طازجة؟',
        titleEn: 'Where to Eat in Libya: A Traveler’s Guide to Bazeen, Couscous & Mediterranean Seafood',
        excerptAr: 'المطبخ الليبي مزيج ساحر بين النكهات المغاربية، التوابل المتوسطية، والموروث الإيطالي. تعرّف على أشهر الأطباق التي يجب تذوقها وأين تجدها بأعلى جودة في طرابلس وبنغازي ومصراتة.',
        excerptEn: 'Libyan cuisine blends North African spice, Italian coastal heritage, and freshly caught Mediterranean seafood. Here is what to order — and the most talked-about kitchens to try.',
        seoTitleAr: 'دليل الأكل الليبي الشعبي والأسماك الطازجة 2026 — أفضل المطاعم | مدونة تقدير',
        seoTitleEn: 'Where to Eat in Libya (2026): Bazeen, Couscous & Seafood Guide | Tagdeer',
        seoDescAr: 'تعرّف على أشهر الأكلات الليبية (البازين، الكسكسي بالبصلة، المبكبكة، الأسماك المشوية والبقلاوة) وأفضل المطاعم الموثّقة لتجربتها في طرابلس وبنغازي ومصراتة.',
        seoDescEn: 'Discover iconic Libyan dishes — bazeen, couscous bil-bousla, mbakbka, grilled Mediterranean fish, and Tripolitan baklava — plus community-ranked restaurants on Tagdeer.',
        keywords: [
            'الأكل الليبي الشعبي',
            'أفضل مطعم بازين طرابلس',
            'أفضل مطعم أسماك في ليبيا',
            'Libyan food guide',
            'where to eat in Tripoli Libya',
            'best seafood restaurants Libya',
        ],
        highlightsAr: [
            'لا تفوّت تجربة «الشربة الليبية»، «الكسكسي بالبصلة»، و«البازين» في المطاعم الشعبية الأصيلة.',
            'الساحل الليبي يمتد لأكثر من 1,770 كم، ما يجعل الأسماك الطازجة (المناني والفروج والجمبري) خياراً مذهلاً.',
            'اختم وجبتك بالبقلاوة الطرابلسية أو الجزرية مع كوب شاي أخضر ليبي بالرغوة واللوز.',
        ],
        highlightsEn: [
            'Must-try classics: Libyan spiced lamb soup (Shorba), Couscous bil-Bousla, Bazeen, and Mbakbka pasta.',
            'With over 1,770 km of Mediterranean coast, fresh grilled fish and shrimp are standout dining experiences.',
            'Finish with Tripolitan baklava or jazariyah paired with frothy Libyan green tea topped with roasted almonds.',
        ],
        sections: [
            {
                id: 'traditional-libyan-dishes',
                headingAr: 'أطباق ليبية أصيلة لا بد أن يتذوقها كل زائر',
                headingEn: 'Five Iconic Libyan Dishes Every Visitor Should Taste',
                paragraphsAr: [
                    'يجمع المطبخ الليبي بين دفء البهارات العربية (الحرارات) ولمسة البحر الأبيض المتوسط. في طليعة الأطباق يأتي «الكسكسي بالبصلة» الغني بالبصل المكرمل والحمص واللحم، و«البازين» المصنوع من دقيق الشعير والمغمور بمرق الطماطم الحار واللحم، إضافة إلى «المبكبكة» التي تُعد رمز الضيافة السريعة والدافئة في كل بيت ليبي.',
                    'لتجربة هذه الأطباق بنكهتها الحقيقية في طرابلس، يتصدر مطعم الشريف للأكلات الشعبية في شارع عمر المختار ومطعم الآثار ومطعم الزرناق داخل المدينة القديمة قائمة التوصيات اليومية.',
                ],
                paragraphsEn: [
                    'Libyan cooking combines aromatic spice blends (bzar and hararat) with generous Mediterranean warmth. Start with Couscous bil-Bousla (steamed couscous crowned with caramelized spiced onions, chickpeas, and tender lamb), hearty barley-dough Bazeen in rich tomato-lamb stew, and Mbakbka — Libya’s comforting one-pot spiced pasta.',
                    'For authentic flavors in Tripoli, locals consistently point visitors to Al-Sharif Traditional Restaurant on Omar Al-Mukhtar Street, as well as heritage kitchens Al Athar and Al Zarnaq inside the Old City.',
                ],
                proTipAr: 'إذا كنت لا تفضّل الطعام الحار جداً، اطلب من المطعم تقديم الفلفل الأخضر أو «الهريسة» جانباً.',
                proTipEn: 'Libyan stews can pack delicious heat — ask for harissa (chili paste) on the side if you prefer milder spice.',
            },
            {
                id: 'mediterranean-seafood',
                headingAr: 'مأكولات بحرية طازجة من طرابلس إلى بنغازي ومصراتة',
                headingEn: 'Fresh Mediterranean Seafood: From Tripoli’s Port to Benghazi & Misrata',
                paragraphsAr: [
                    'على امتداد الساحل الليبي، تُعد مطاعم الأسماك وجهة رئيسية للعائلات والضيوف. في طرابلس، يشتهر مطعم باب البحر للمأكولات البحرية ومطعم الروبيان، بينما يقدم شرمب نيشن تجربة حديثة لمحبي الجمبري بالصوصات المتنوعة.',
                    'وفي الشرق والوسط، لا تفوّت مطعم بالة للمأكولات البحرية في منطقة الحدائق ببنغازي، ومطعم الربان في قصر أحمد بمصراتة لتجربة الأسماك المشوية على الفحم وثمار البحر الطازجة.',
                ],
                paragraphsEn: [
                    'Along Libya’s sunlit coast, seafood dining is a beloved ritual. In Tripoli, Bab Al Bahr Seafood and Al-Roubian serve daily Mediterranean catches grilled or fried to order, while Shrimp Nation puts a modern spin on spiced shrimp platters.',
                    'Traveling east? Bala Seafood in Benghazi’s Al-Hadayeq district and Al-Rabban near Misrata’s Qasr Ahmed coast are celebrated local benchmarks for charcoal-grilled fish.',
                ],
                proTipAr: 'اسأل دائماً عن «حوت اليوم الطازج» واختر السمكة مباشرة قبل الشوي للحصول على أفضل طعم.',
                proTipEn: 'Ask for the catch of the day and inspect the fresh display before choosing grilled or oven-baked preparation.',
            },
            {
                id: 'libyan-sweets-tea',
                headingAr: 'الحلويات الليبية والشاي الأخضر: مسك الختام',
                headingEn: 'Sweet Finale: Tripolitan Baklava, Maqroud & Frothy Libyan Tea',
                paragraphsAr: [
                    'لا تكتمل الضيافة الليبية بدون الحلويات التقليدية التي تتوارثها عائلات عريقة منذ عقود. في طرابلس، تبرز حلويات العالم وحلويات البيت الطرابلسي ونوح الحداد، وفي بنغازي تتألق حلويات الفايدي وحلويات مسايا في الهواري بتشكيلات البقلاوة والمقروض والبسكويت الفاخر.',
                ],
                paragraphsEn: [
                    'No Libyan meal wraps up without delicate pastry trays and ceremonial sweet mint tea. Look for Al-Aalam Sweets, Al-Bayt Al-Tarabulsi, and Nouh Al-Haddad in Tripoli, or Benghazi classics Al-Faydi Sweets and Massaya Sweets for pistachio baklava and date-filled maqroud.',
                ],
                proTipAr: 'الشاي الليبي يُقدَّم في ثلاث جولات صغيرة ويكون غنياً بالرغوة واللوز المحمص أو الفول السوداني في الكوب الأخير.',
                proTipEn: 'Traditional Libyan tea is poured high to build a signature foam and is often finished with roasted almonds or peanuts.',
            },
        ],
        featuredPlaceSlugs: [
            'al-sharif-traditional-tripoli',
            'bab-al-bahr-seafood-tripoli',
            'bala-seafood-benghazi',
            'al-rabban-misrata',
            'al-aalam-sweets-tripoli',
        ],
        relatedGuideSlugs: ['best-traditional-libyan-food', 'best-sweets-bakeries-libya'],
        faqs: [
            {
                qAr: 'ما هو أشهر طبق تقليدي يجب تجربته عند زيارة ليبيا؟',
                aAr: 'يأتي الكسكسي بالبصلة، البازين الليبي، والمبكبكة على رأس قائمة الأطباق التراثية، إلى جانب الأسماك المتوسطية الطازجة في المدن الساحلية.',
                qEn: 'What is the most famous traditional dish to try in Libya?',
                aEn: 'Couscous bil-Bousla, Bazeen, and Mbakbka top the list of traditional Libyan dishes, alongside freshly caught Mediterranean seafood along the coast.',
            },
        ],
    },
    {
        slug: 'specialty-coffee-culture-tripoli-neighborhood-walk',
        category: 'coffee',
        featured: false,
        publishedAt: '2026-12-06',
        updatedAt: '2026-12-06',
        readMinutes: 5,
        coverImage: '/images/blog/tripoli-specialty-coffee.jpg',
        coverAltAr: 'كوب كابتشينو ولاتيه آرت بالقهوة المختصة — ثقافة المقاهي العصرية في طرابلس ليبيا',
        coverAltEn: 'Velvety specialty cappuccino with rosetta latte art — Tripoli’s thriving café & espresso culture',
        photoCredit: {
            author: 'Drew Coffman',
            authorAr: 'درو كوفمان (Drew Coffman)',
            locationAr: 'ثقافة القهوة المختصة والإسبريسو — دليل مقاهي طرابلس',
            locationEn: 'Specialty Espresso & Latte Art — Tripoli Café Walk',
            license: 'CC0 (Unsplash)',
            licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
            sourceUrl: 'https://commons.wikimedia.org/wiki/File:Latte_art_on_cappuccino_(Unsplash).jpg',
            sourceLabel: 'Wikimedia Commons',
        },
        cityTagAr: 'طرابلس',
        cityTagEn: 'Tripoli',
        badgeAr: 'ثقافة القهوة والمقاهي',
        badgeEn: 'Tripoli Coffee Walk',
        titleAr: 'ثقافة القهوة المختصة في طرابلس: جولة بين أرقى مقاهي حي الأندلس، بن عاشور وقرقارش',
        titleEn: 'Tripoli’s Booming Café Culture: A Neighborhood Coffee Walk Through Hay Al-Andalus, Ben Ashour & Gargaresh',
        excerptAr: 'من إرث الإسبريسو الإيطالي الكلاسيكي إلى موجة القهوة المختصة والماتشا والكرواسون الفرنسي — اكتشف كيف أصبحت مقاهي طرابلس قلب الحياة الاجتماعية والعمل العصري.',
        excerptEn: 'Where classic Italian espresso heritage meets third-wave V60 pour-overs, iced matcha, and French pastries — map out Tripoli’s three essential café districts.',
        seoTitleAr: 'ثقافة القهوة المختصة في طرابلس 2026 — حي الأندلس وبن عاشور وقرقارش | مدونة تقدير',
        seoTitleEn: 'Tripoli Specialty Coffee & Café Culture Guide (2026) | Tagdeer Journal',
        seoDescAr: 'جولة في أرقى مقاهي القهوة المختصة في طرابلس عبر أحياء حي الأندلس، بن عاشور، قرجي وطريق قرقارش مع تقييمات الزوار ومؤشر القَدْر المباشر.',
        seoDescEn: 'Explore Tripoli’s vibrant specialty coffee scene across Hay Al-Andalus, Ben Ashour, Gurji, and Gargaresh Road — with live Tagdeer community rankings.',
        keywords: [
            'قهوة مختصة طرابلس',
            'أفضل كافيهات حي الأندلس',
            'مقاهي بن عاشور طرابلس',
            'specialty coffee Tripoli Libya',
            'best cafes Hay Al Andalus Tripoli',
        ],
        highlightsAr: [
            'تشتهر طرابلس بذوق رفيع جداً في الإسبريسو بفضل الإرث المتوسطي والإيطالي القديم.',
            'مقاهي الكورنيش مثالية للعمل وجلسات الصباح، بينما تنشط مقاهي بن عاشور وقرجي بعد العصر وحتى منتصف الليل.',
            'شارك تقديرك لمقهاك المفضل في دليل مقاهي طرابلس ليرتفع مؤشر القَدْر الخاص به.',
        ],
        highlightsEn: [
            'Tripoli’s espresso standards are remarkably high thanks to decades of Mediterranean café heritage.',
            'Corniche coffee bars shine for morning laptop sessions; Ben Ashour and Gurji buzz well past sunset.',
            'Share your Tagdeer in our live Tripoli Cafés Guide to help push the best baristas to #1.',
        ],
        sections: [
            {
                id: 'hay-al-andalus-corniche',
                headingAr: 'المحطة الأولى: حي الأندلس وطريق الكورنيش',
                headingEn: 'Stop 1: Hay Al-Andalus & The Corniche',
                paragraphsAr: [
                    'يمثل حي الأندلس الواجهة الأنيقة للقهوة الحديثة في طرابلس. هنا تجد إسبريسولاب ليبيا بجلساته الرحبة وإطلالته القريبة من البحر لمحبي القهوة المقطرة ومحاصيل البن أحادية المصدر، كما يجذب ديب إن ديب عشاق الشوكولاتة والقهوة المسائية، بينما يتألق موزارت باتيسري بالحلويات الفرنسية والتورتات الراقية.',
                ],
                paragraphsEn: [
                    'Hay Al-Andalus is Tripoli’s sleek coastal coffee district. Start at Espressolab Libya for airy workspaces and single-origin V60 pour-overs near the Corniche, drop by Mozart Patisserie for refined French pastries, or join the lively evening crowd at Dip n Dip by the sea.',
                ],
                proTipAr: 'مناسب للعمل عن بُعد: مقاهي حي الأندلس صباحاً بين 9:00 و12:00 تكون هادئة ومثالية للاجتماعات.',
                proTipEn: 'Remote-work friendly: Visit Hay Al-Andalus cafés between 9:00 AM and noon for quiet seating and business meetings.',
            },
            {
                id: 'ben-ashour-gurji',
                headingAr: 'المحطة الثانية: بن عاشور وقرجي — قلب اللقاءات اليومية',
                headingEn: 'Stop 2: Ben Ashour & Gurji — Aesthetic Brunches & Classic Meetups',
                paragraphsAr: [
                    'إذا كنت تبحث عن جلسة إفطار أنيقة أو لقاء أصدقاء وسط المدينة، فإن بن عاشور وقرجي هما الوجهة الأبرز. يجمع كازاميا كافيه بين كرواسون الفستق والقهوة المختصة نهاراً والمطعم العصري مساءً، ويخطف إيلا كافيه الأنظار بتصميمه الهادئ والماتشا والحلويات، بينما يظل مقهى القبطان وشوغر كافيه من أبرز نقاط الالتقاء اليومية في بن عاشور.',
                ],
                paragraphsEn: [
                    'For stylish brunches and central catch-ups, head to Ben Ashour and neighboring Gurji. Casamia Caffè blends flaky pistachio croissants and espresso with upscale dining, Ella Café wins over visitors with calm aesthetics and iced matcha, while Al Kobtan Cafe and SUGAR Cafe anchor daily neighborhood hangouts.',
                ],
                proTipAr: 'جرب الماتشا المثلجة أو الإسبانيش لاتيه مع حلويات الفستق — الأكثر طلباً في مقاهي طرابلس حالياً.',
                proTipEn: 'Try an iced Spanish latte or matcha alongside pistachio pastries — currently Tripoli’s most popular pairings.',
            },
            {
                id: 'gargaresh-local-roasteries',
                headingAr: 'المحطة الثالثة: طريق قرقارش والمحامص الليبية المحلية',
                headingEn: 'Stop 3: Gargaresh Road Classics & Local Roasteries',
                paragraphsAr: [
                    'على طريق قرقارش النابض بالحياة، يقف مقهى الحاج فتحي كمعلم يومي أصيل للقهوة السريعة والعصائر والبريوش الدافئ. وللباحثين عن جلسة هادئة للقراءة يبرز كوزي كوفي لاونج، بينما تقدم محمصة ومقهى إل كابو إسبريسو في عين زارة خلطات بن طازجة محمّصة محلياً على الطريقة النابولية الإيطالية.',
                ],
                paragraphsEn: [
                    'Along bustling Gargaresh Road, Alhaj Fathi Cafe is a quintessential local experience for rich espresso, fresh juices, and warm brioche. Seek out Cozy Coffee Lounge for quiet reading time, or pick up freshly roasted Neapolitan-style beans from Tripoli roastery IL CAPO Espresso.',
                ],
                proTipAr: 'لعشاق الهدايا التذكارية من ليبيا: شراء كيس بن محمّص طازج من محمصة محلية هدية أنيقة ومختلفة.',
                proTipEn: 'Souvenir idea: Pick up a bag of locally roasted espresso beans from a Tripoli roastery to bring home.',
            },
        ],
        featuredPlaceSlugs: [
            'espressolab-tripoli',
            'ella-cafe-tripoli',
            'casamia-caffe-tripoli',
            'alhaj-fathi-cafe-tripoli',
            'il-capo-espresso-tripoli',
        ],
        relatedGuideSlugs: ['best-cafes-tripoli', 'best-sweets-bakeries-libya'],
        faqs: [
            {
                qAr: 'ما أفضل أحياء طرابلس لمقاهي القهوة المختصة والعمل على اللابتوب؟',
                aAr: 'تتصدر أحياء حي الأندلس، بن عاشور، قرجي، وطريق قرقارش قائمة مناطق القهوة المختصة والجلسات الحديثة المناسبة للعمل والاجتماعات.',
                qEn: 'Which neighborhoods in Tripoli are best for specialty coffee and working remotely?',
                aEn: 'Hay Al-Andalus, Ben Ashour, Gurji, and Gargaresh Road host Tripoli’s best specialty coffee bars and work-friendly lounges.',
            },
        ],
    },
    {
        slug: 'visiting-benghazi-and-misrata-local-hangouts-guide',
        category: 'cities',
        featured: false,
        publishedAt: '2026-12-06',
        updatedAt: '2026-12-06',
        readMinutes: 6,
        coverImage: '/images/blog/benghazi-misrata-coastal.jpg',
        coverAltAr: 'ساحة فيوري للمطاعم والمقاهي في منطقة الفويهات بمدينة بنغازي، ليبيا مساءً',
        coverAltEn: 'Fiori Square outdoor cafés, restaurants, and fountain plaza in Al-Fuwaihat, Benghazi, Libya at night',
        photoCredit: {
            author: 'Jawad Elhusuni',
            authorAr: 'جواد الحسوني (Jawad Elhusuni)',
            locationAr: 'ساحة فيوري، الفويهات — بنغازي، ليبيا',
            locationEn: 'Fiori Square, Al-Fuwaihat, Benghazi, Libya',
            license: 'CC BY-SA 4.0',
            licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
            sourceUrl: 'https://commons.wikimedia.org/wiki/File:Benghazi_Libya_Fiori_Square_AlFwayhat.jpg',
            sourceLabel: 'Wikimedia Commons',
        },
        cityTagAr: 'بنغازي ومصراتة',
        cityTagEn: 'Benghazi & Misrata',
        badgeAr: 'استكشاف المدن الليبية',
        badgeEn: 'City Escapes',
        titleAr: 'خارج طرابلس: دليل الزائر لأجمل أماكن الخروج والمطاعم في بنغازي ومصراتة',
        titleEn: 'Beyond Tripoli: Where to Go, Dine & Unwind in Benghazi and Misrata',
        excerptAr: 'هل تخطط لزيارة بنغازي أو مصراتة؟ اكتشف الشوارع الأكثر حيوية مثل شارع فينيسيا والفويهات في بنغازي، وشارع طرابلس وقصر أحمد في مصراتة مع ترشيحات موثّقة من أهالي المدينتين.',
        excerptEn: 'Heading to Libya’s eastern and central hubs? Navigate Benghazi’s Venezia Street and Fuwaihat, and Misrata’s Tripoli Street and coastal seafood spots with local-vetted recommendations.',
        seoTitleAr: 'أين تذهب في بنغازي ومصراتة 2026 — دليل المقاهي والمطاعم والمعالم | مدونة تقدير',
        seoTitleEn: 'Visiting Benghazi & Misrata, Libya (2026): Best Cafés, Dining & Tips | Tagdeer',
        seoDescAr: 'دليل الزائر إلى بنغازي ومصراتة: أفضل المقاهي والمطاعم في شارع فينيسيا والفويهات وشارع طرابلس، أبرز المولات والفنادق، وشركات الطيران الداخلي في ليبيا.',
        seoDescEn: 'Explore Benghazi and Misrata beyond Tripoli: Venezia Street cafés, Fuwaihat BBQ, Al-Hadayeq seafood, Misrata’s Tripoli Street gelato, coastal hotels, and domestic flights.',
        keywords: [
            'أين تذهب في بنغازي',
            'أفضل أماكن الخروج في بنغازي',
            'السياحة في مصراتة',
            'what to do in Benghazi Libya',
            'visiting Misrata Libya',
            'Venezia Street Benghazi',
        ],
        highlightsAr: [
            'في بنغازي: شارع فينيسيا والفويهات الغربية هما مركز الجلسات العصرية والمقاهي والمشاوي.',
            'في مصراتة: يجمع شارع طرابلس أشهر المقاهي والآيس كريم، وتتميز قصر أحمد بالأسماك الطازجة.',
            'للتنقل الجوي بين طرابلس وبنغازي ومصراتة، راجع مؤشر القَدْر لشركات الطيران الليبية قبل الحجز.',
        ],
        highlightsEn: [
            'In Benghazi: Venezia Street and Western Fuwaihat are the beating heart of cafés, grills, and evening life.',
            'In Misrata: Tripoli Street leads for cafés and gelato, while Qasr Ahmed shines for coastal seafood.',
            'Compare live traveler Tagdeer scores for domestic Libyan airlines before booking inter-city flights.',
        ],
        sections: [
            {
                id: 'benghazi-venezia-fuwaihat',
                headingAr: 'بنغازي: حيوية شارع فينيسيا، الفويهات، والحدائق',
                headingEn: 'Benghazi: Strolling Venezia Street, Western Fuwaihat & Al-Hadayeq',
                paragraphsAr: [
                    'تشهد بنغازي نهضة واضحة في قطاع الضيافة والمقاهي الحديثة، ويتصدر شارع فينيسيا ومنطقة الفويهات الغربية خريطة الخروج اليومي للعائلات والشباب. ابدأ جولتك في مقهى ومطعم فينيسيا أو بوز كافيه للقهوة الهادئة، وللغداء أو العشاء يتألق مطعم بريسكيت باللحوم المدخنة في الفويهات ومطعم روستيك بأطباقه الغربية في فينيسيا.',
                    'ولعشاق الأسماك والتسوق، لا تفوّت مطعم بالة للمأكولات البحرية في الحدائق، ولتسوق العائلة يتصدر مول بنغازي على الطريق الدائري، مع خيارات إقامة مريحة مثل فندق أوزو وفندق توليب.',
                ],
                paragraphsEn: [
                    'Benghazi’s hospitality scene is energetic and welcoming, centered around Venezia Street and Western Fuwaihat. Start with coffee and social vibes at Venesia Cafe & Restaurant or relaxed specialty brews at Pause Café, then head to Brisket for slow-smoked BBQ or Rustic Restaurant for modern steaks and grills.',
                    'Seafood lovers should visit Bala Seafood in Al-Hadayeq, while families gravitate to Mall of Benghazi on the Ring Road and comfortable stays at Uzu Hotel or Tolip Hotel.',
                ],
                proTipAr: 'أهل بنغازي معروفون بحفاوة الضيافة — استمتع بأجواء الأمسيات المتأخرة في شارع فينيسيا حيث تبلغ الحيوية ذروتها بعد الساعة 8 مساءً.',
                proTipEn: 'Benghazi evenings come alive after 8:00 PM along Venezia Street, with warm family hospitality everywhere.',
            },
            {
                id: 'misrata-tripoli-street-coast',
                headingAr: 'مصراتة: شارع طرابلس الحيوي وأسماك الساحل',
                headingEn: 'Misrata: Tripoli Street Cafés, Gelato & Coastal Seafood',
                paragraphsAr: [
                    'تمزج مصراتة بين الهدوء التجاري المنظم والضيافة الساحلية الدافئة. يُعد شارع طرابلس الشريان الأبرز للمقاهي والحلويات والمطاعم العصرية: توقف في مقهى ومطعم أهلاً وسهلاً للجلسات العائلية، وتذوق المثلجات في بيلاميا للحلويات والآيس كريم، أو استمتع ببرجر وستيك فاخر في ميت هاوس وبرجر هاوس.',
                    'وعند الرغبة في غداء بحري أصيل، يبرز مطعم الربان قرب قصر أحمد كأحد أعلى العناوين توصية بين أهالي مصراتة.',
                ],
                paragraphsEn: [
                    'Misrata pairs clean, well-organized city life with relaxed Mediterranean charm. Tripoli Street is the social epicenter: stop by landmark Ahlan Wa Sahlan for coffee and family seating, grab gelato and waffles at Bellamia, or dine at Meathouse & Burger House.',
                    'For a standout coastal lunch, head toward Qasr Ahmed for fresh grilled fish at Al-Rabban Restaurant.',
                ],
                proTipAr: 'المسافة بين طرابلس ومصراتة بالسيارة نحو ساعتين ونصف على الطريق الساحلي، ما يجعلها مثالية لرحلة نهاية أسبوع.',
                proTipEn: 'Misrata is roughly a 2.5-hour coastal drive east of Tripoli, making it an easy business or weekend trip.',
            },
            {
                id: 'domestic-flights-libya',
                headingAr: 'التنقل الجوي بين المدن الليبية',
                headingEn: 'Flying Between Tripoli, Benghazi & Misrata',
                paragraphsAr: [
                    'للمسافة الطويلة بين طرابلس وبنغازي، يُعد الطيران الداخلي الخيار الأسرع (قرابة ساعة وعشر دقائق). توفر شركات مثل برنيق للطيران، الأجنحة الليبية، وميد سكاي للطيران رحلات منتظمة، ويمكنك التحقق من التزام المواعيد وتجارب المسافرين عبر دليل الطيران والسفر على تقدير قبل حجز تذكرتك.',
                ],
                paragraphsEn: [
                    'Flying is by far the quickest link between Tripoli and Benghazi (around 70 minutes). Carriers including Berniq Airways, Libyan Wings, and MedSky Airways operate regular routes — check traveler Tagdeer feedback on punctuality and service before booking.',
                ],
                proTipAr: 'احجز رحلات الطيران الداخلي قبل موعدك بعدة أيام خصوصاً في عطلة نهاية الأسبوع (الخميس والسبت).',
                proTipEn: 'Book domestic Libyan flights several days in advance, especially around Thursday and Saturday travel peaks.',
            },
        ],
        featuredPlaceSlugs: [
            'venesia-cafe-benghazi',
            'brisket-benghazi',
            'mall-of-benghazi',
            'ahlan-wa-sahlan-misrata',
            'bellamia-misrata',
            'berniq-airways-libya',
        ],
        relatedGuideSlugs: ['best-cafes-restaurants-benghazi', 'best-cafes-restaurants-misrata'],
        faqs: [
            {
                qAr: 'ما أشهر شوارع المقاهي والمطاعم في بنغازي ومصراتة؟',
                aAr: 'في بنغازي يتصدر شارع فينيسيا والفويهات الغربية والحدائق، وفي مصراتة يتصدر شارع طرابلس ومنطقة قصر أحمد الساحلية.',
                qEn: 'Which streets are best for cafés and dining in Benghazi and Misrata?',
                aEn: 'Venezia Street, Western Fuwaihat, and Al-Hadayeq lead in Benghazi; Tripoli Street and Qasr Ahmed are the main hubs in Misrata.',
            },
        ],
    },
    {
        slug: 'best-hotels-malls-family-outings-libya',
        category: 'lifestyle',
        featured: false,
        publishedAt: '2026-12-06',
        updatedAt: '2026-12-06',
        readMinutes: 5,
        coverImage: '/images/blog/tripoli-hotels-malls.jpg',
        coverAltAr: 'لقطة جوية ساحرة وقت الغروب لأبراج ذات العماد وفنادق الكورنيش والواجهة البحرية في طرابلس — تصوير المصوّر الليبي سليمان البرغوثي',
        coverAltEn: 'Twilight aerial view of Tripoli’s iconic Five Towers, luxury waterfront hotels, and Mediterranean coastline — photographed by Libyan artist Sulaiman Al-Barghouthi',
        photoCredit: {
            author: 'Sulaiman Al-Barghouthi',
            authorAr: 'المصوّر الليبي سليمان البرغوثي (Sulaiman Al-Barghouthi)',
            locationAr: 'أبراج ذات العماد وواجهة طرابلس البحرية — ليبيا',
            locationEn: 'Tripoli Towers & Waterfront Skyline, Libya',
            license: 'CC BY-SA 4.0',
            licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
            sourceUrl: 'https://commons.wikimedia.org/wiki/File:%D8%A7%D8%AD%D8%AF_%D8%B2%D9%88%D8%A7%D9%8A%D8%A7_%D8%A7%D9%84%D8%B9%D8%A7%D8%B5%D9%85%D8%A9_%D8%B7%D8%B1%D8%A7%D8%A8%D9%84%D8%B3_01.jpg',
            sourceLabel: 'Wikimedia Commons',
        },
        cityTagAr: 'طرابلس وبنغازي',
        cityTagEn: 'Tripoli & Benghazi',
        badgeAr: 'الإقامة والخروج العائلي',
        badgeEn: 'Stay & Family Guide',
        titleAr: 'أين تقيم وتخرج مع العائلة في ليبيا؟ دليل أفضل الفنادق الساحلية والمولات العصرية',
        titleEn: 'Where to Stay & Take the Family in Libya: Top Coastal Hotels & Modern Shopping Malls',
        excerptAr: 'سواء كنت تزور ليبيا في رحلة عمل أو تخطط لعطلة عائلية مريحة، تعرّف على أبرز الفنادق الساحلية والمولات الحديثة وأماكن التسوق والترفيه العائلي الموثّقة في طرابلس وبنغازي.',
        excerptEn: 'Whether visiting for business or planning a relaxed weekend with family, explore Libya’s premier coastal hotels and modern air-conditioned shopping malls across Tripoli and Benghazi.',
        seoTitleAr: 'أفضل الفنادق والمولات العائلية في طرابلس وبنغازي 2026 | مدونة تقدير',
        seoTitleEn: 'Best Hotels & Family Shopping Malls in Tripoli & Benghazi (2026) | Tagdeer',
        seoDescAr: 'قارن أفضل الفنادق الساحلية والمولات العائلية في طرابلس وبنغازي (فندق كورنثيا، المهاري راديسون بلو، ليبيا مول، تاج مول، مول بنغازي، فندق توليب) عبر مؤشر القَدْر.',
        seoDescEn: 'Compare Libya’s flagship coastal hotels and modern family malls — Corinthia, Radisson Blu Al Mahary, Libya Mall, Taj Mall, Mall of Benghazi, and Tolip — via live Gader Index.',
        keywords: [
            'أفضل فنادق طرابلس',
            'فنادق بنغازي',
            'أفضل مولات ليبيا',
            'أماكن خروج عائلية طرابلس',
            'best hotels in Tripoli Libya',
            'shopping malls in Tripoli Benghazi',
        ],
        highlightsAr: [
            'فنادق طريق الشط في طرابلس تمنحك إطلالة بحرية وموقعاً مركزياً للعمل والزيارات.',
            'المولات الحديثة مثل ليبيا مول، تاج مول، ومول بنغازي تجمع التسوق والمقاهي ومناطق الأطفال في مكان واحد.',
            'استفد من مؤشر القَدْر لمعرفة آراء العائلات حول النظافة والمواقف وجودة الخدمة قبل الذهاب.',
        ],
        highlightsEn: [
            'Al-Shatt Waterfront hotels in Tripoli combine sea views with quick access to meetings and the Old City.',
            'Modern malls (Libya Mall, Taj Mall, Mall of Benghazi) pair shopping, coffee bars, and kids’ play zones.',
            'Check community Tagdeer logs for honest feedback on parking, cleanliness, and hospitality before booking.',
        ],
        sections: [
            {
                id: 'coastal-hotels',
                headingAr: 'أبرز الفنادق الساحلية للإقامة واجتماعات العمل',
                headingEn: 'Flagship Coastal Hotels for Business & Leisure Stays',
                paragraphsAr: [
                    'في طرابلس، يظل فندق كورنثيا على طريق الشط المعلم الأبرز لفئة الخمس نجوم بفضل مرافقه الفندقية ومطاعمه وإطلالته على البحر المتوسط، إلى جانب فندق المهاري راديسون بلو وفندق باب البحر بموقعهما القريب من وسط العاصمة.',
                    'وفي بنغازي، يوفر فندق أوزو وفندق توليب إقامة حديثة ومريحة للزوار والوفود التجارية مع قربهما من أبرز الشوارع والمراكز الحيوية.',
                ],
                paragraphsEn: [
                    'In Tripoli, Corinthia Hotel on Al-Shatt Waterfront stands as the flagship 5-star choice for business delegations and leisure travelers alike, complemented by Radisson Blu Al Mahary and seafront Bab Al Bahr Hotel.',
                    'In Benghazi, Uzu Hotel and Tolip Hotel deliver modern hospitality and convenient access to commercial hubs and Venezia Street dining.',
                ],
                proTipAr: 'تأكد من تأكيد خدمة النقل من المطار مباشرة مع الفندق مسبقاً عند الحجز.',
                proTipEn: 'Arrange official airport pickup directly with your hotel concierge before arrival for a smooth transfer.',
            },
            {
                id: 'family-malls-outings',
                headingAr: 'أفضل المولات وأماكن الخروج العائلي في عطلة نهاية الأسبوع',
                headingEn: 'Top Modern Malls & Weekend Family Hangouts',
                paragraphsAr: [
                    'تطوّرت تجربة المولات في ليبيا بشكل لافت، لتصبح الوجهة الأولى للعائلات خصوصاً في الأمسيات وأيام الصيف. في طرابلس يتصدر ليبيا مول على طريق المطار وتاج مول في تاجوراء، إلى جانب بوابة الأندلس في حي الأندلس ومول الجرابة للتسوق اليومي وسط العاصمة.',
                    'وفي بنغازي، يجمع مول بنغازي على الطريق الدائري أبرز العلامات التجارية والمطاعم ومناطق ألعاب الأطفال تحت سقف واحد.',
                ],
                paragraphsEn: [
                    'Modern shopping malls have become Libya’s favorite air-conditioned family outing spots, especially on summer evenings and weekends. In Tripoli, Libya Mall (Airport Road) and Taj Mall (Tajoura) lead for full family outings, while Bawabat Al-Andalus and Al-Jaraba Mall excel for quick retail and coffee stops.',
                    'In Benghazi, Mall of Benghazi along the Ring Road brings together retail boutiques, dining courts, and family entertainment under one roof.',
                ],
                proTipAr: 'لتفادي ازدحام مواقف السيارات في المولات، يُفضَّل الوصول قبل الساعة 6:30 مساءً في أيام الخميس والجمعة.',
                proTipEn: 'For stress-free mall parking on Thursday and Friday evenings, aim to arrive before 6:30 PM.',
            },
        ],
        featuredPlaceSlugs: [
            'corinthia-hotel-tripoli',
            'radisson-blu-mahari-tripoli',
            'libya-mall-tripoli',
            'taj-mall-tripoli',
            'mall-of-benghazi',
            'tolip-hotel-benghazi',
        ],
        relatedGuideSlugs: ['best-hangouts-malls-libya', 'best-restaurants-tripoli'],
        faqs: [
            {
                qAr: 'ما أفضل فنادق الخمس نجوم والإقامة المريحة في طرابلس؟',
                aAr: 'يتصدر فندق كورنثيا وفندق المهاري راديسون بلو وفندق باب البحر قائمة الفنادق الساحلية الأبرز في طرابلس، ويمكنك مراجعة تجارب النزلاء ومؤشر القَدْر لكل منها على تقدير.',
                qEn: 'Which are the top coastal hotels to stay at in Tripoli, Libya?',
                aEn: 'Corinthia Hotel, Radisson Blu Al Mahary, and Bab Al Bahr Hotel are Tripoli’s best-known seafront stays — compare guest Tagdeer logs live on Tagdeer.',
            },
        ],
    },
    {
        slug: 'unesco-world-heritage-sites-libya-traveler-guide',
        category: 'travel',
        featured: false,
        publishedAt: '2026-12-06',
        updatedAt: '2026-12-06',
        readMinutes: 8,
        coverImage: '/images/landmarks/leptis-magna.jpg',
        coverAltAr: 'المسرح الروماني المطل على البحر المتوسط في مدينة لبدة الكبرى الأثرية، ليبيا',
        coverAltEn: 'The marble-columned Roman Theatre overlooking the Mediterranean Sea at Leptis Magna, Libya',
        photoCredit: {
            author: 'Luca Galuzzi (Lucag)',
            authorAr: 'لوكا غالوتزي (Luca Galuzzi)',
            locationAr: 'لبدة الكبرى الأثرية — الخمس، ليبيا (اليونسكو)',
            locationEn: 'Leptis Magna UNESCO World Heritage Site, Al-Khums, Libya',
            license: 'CC BY-SA 2.5',
            licenseUrl: 'https://creativecommons.org/licenses/by-sa/2.5/',
            sourceUrl: 'https://commons.wikimedia.org/wiki/File:Libya_5453_Leptis_Magna_Luca_Galuzzi_2007.jpg',
            sourceLabel: 'Wikimedia Commons',
        },
        cityTagAr: 'مواقع اليونسكو • ليبيا',
        cityTagEn: 'UNESCO Heritage • Libya',
        badgeAr: 'تراث عالمي وسياحة',
        badgeEn: 'UNESCO Heritage Guide',
        titleAr: 'مواقع اليونسكو الخمسة في ليبيا: كيف تصل إلى لبدة وصبراتة وشحات وغدامس وأكاكوس؟',
        titleEn: 'Libya’s 5 UNESCO World Heritage Sites: How to Visit Leptis Magna, Sabratha, Cyrene, Ghadames & Acacus',
        excerptAr: 'من أعمدة لبدة الكبرى ومسرح صبراتة على المتوسط إلى معابد قورينا في الجبل الأخضر، واحة غدامس البيضاء، وجبال تادرارت أكاكوس — دليلك العملي بالصور الحقيقية وروابط الوصول.',
        excerptEn: 'From the seaside Roman masterpieces of Leptis Magna and Sabratha to Cyrene’s Green Mountain temples, whitewashed Ghadames, and the Saharan arches of Tadrart Acacus — a practical traveler’s guide with directions.',
        seoTitleAr: 'مواقع اليونسكو في ليبيا 2026: دليل زيارة لبدة الكبرى، صبراتة، شحات، غدامس وأكاكوس | مدونة تقدير',
        seoTitleEn: 'UNESCO World Heritage Sites in Libya (2026): Leptis Magna, Sabratha, Cyrene, Ghadames & Acacus Guide | Tagdeer',
        seoDescAr: 'اكتشف مواقع التراث العالمي الخمسة في ليبيا المسجّلة في اليونسكو بالإضافة إلى السرايا الحمراء وأبولونيا وبحيرات أوباري: كيف تصل إليها، أفضل المواسم، وتجارب الزوار على تقدير.',
        seoDescEn: 'Explore all 5 UNESCO World Heritage Sites in Libya plus Tripoli’s Red Castle, Apollonia, and Ubari Oasis Lakes: how to reach each landmark, best travel seasons, and visitor Tagdeer.',
        keywords: [
            'مواقع اليونسكو في ليبيا',
            'السياحة الأثرية في ليبيا',
            'لبدة الكبرى صبراتة شحات غدامس أكاكوس',
            'UNESCO World Heritage Sites in Libya',
            'how to visit Leptis Magna Libya',
            'Libya landmarks travel guide',
            'Ubari Lakes and Tadrart Acacus',
        ],
        highlightsAr: [
            'صبراتة (ساعة غرب طرابلس) ولبدة الكبرى (ساعتان شرقاً) مثاليتان كرحلات يوم واحد انطلاقاً من العاصمة.',
            'اجمع بين قورينا (شحات) وأبولونيا الساحلية (سوسة) في رحلة واحدة عبر الجبل الأخضر شرق ليبيا.',
            'خصّص فصل الشتاء (نوفمبر – مارس) لزيارة واحة غدامس، بحيرات أوباري، وجبال تادرارت أكاكوس مع مرشدين محليين.',
        ],
        highlightsEn: [
            'Sabratha (1h west) and Leptis Magna (1.5–2h east) are effortless coastal day trips based out of Tripoli.',
            'Pair ancient Greek Cyrene (Shahat) with cliffside coastal Apollonia (Susa) — just 20 minutes apart in Al-Jabal Al-Akhdar.',
            'Plan Ghadames, Ubari Oasis Lakes, and Tadrart Acacus between November and March with licensed local desert guides.',
        ],
        sections: [
            {
                id: 'mediterranean-roman-wonders',
                headingAr: '1. روائع المتوسط الرومانية: لبدة الكبرى وصبراتة (رحلات من طرابلس)',
                headingEn: '1. Mediterranean Roman Masterpieces: Leptis Magna & Sabratha (From Tripoli)',
                paragraphsAr: [
                    'تُعد لبدة الكبرى الأثرية (قرب مدينة الخمس، نحو 120 كم شرق طرابلس) واحدة من أكثر المدن الرومانية اكتمالاً وروعة في العالم بأسره، وموقع تراث عالمي في اليونسكو منذ 1982. ستشاهد فيها قوس سيبتيموس سيفيروس، البازيليكا الضخمة، الحمامات الهادريانية، والمسرح الروماني المطل مباشرة على مياه المتوسط الزرقاء.',
                    'وعلى بُعد ساعة واحدة غرب طرابلس تقع صبراتة الأثرية (يونسكو 1982)، بمسرحها الروماني الشهير المكوّن من ثلاثة طوابق من الأعمدة الرخامية التي تتوهج باللون الذهبي قبل الغروب. يمكنك الجمع بين زيارة السرايا الحمراء وقوس ماركوس أوريليوس في طرابلس ثم التوجه إلى صبراتة ولبدة في يومين منفصلين.',
                ],
                paragraphsEn: [
                    'Roughly 120 km east of Tripoli near Al-Khums, Leptis Magna (UNESCO 1982) stands among the grandest and best-preserved Roman cities anywhere on Earth. Visitors walk uninterrupted through the Arch of Septimius Severus, Severan Basilica, Hadrianic Baths, and a sweeping marble-columned theatre gazing directly onto the turquoise Mediterranean.',
                    'Just an hour west of Tripoli, Sabratha (UNESCO 1982) dazzles with its iconic three-story Roman Theatre backdrop rising above coastal pines. Base yourself in Tripoli to explore Assaraya Al-Hamra (Red Castle), the Arch of Marcus Aurelius, and Tripoli’s Old City souks, then take easy day trips west to Sabratha and east to Leptis Magna.',
                ],
                proTipAr: 'انطلق إلى لبدة الكبرى قبل الساعة 8:30 صباحاً لتتجنب حرارة الظهيرة وتستمتع بالمشي المريح على طول المدينة الأثرية الواسعة.',
                proTipEn: 'Leave Tripoli by 8:30 AM for Leptis Magna so you have crisp morning light and comfortable temperatures to cover the expansive ruins.',
            },
            {
                id: 'green-mountain-cyrene-apollonia',
                headingAr: '2. شرق ليبيا والجبل الأخضر: شحات (قورينا) وأبولونيا الساحلية',
                headingEn: '2. Eastern Libya & The Green Mountains: Cyrene (Shahat) & Coastal Apollonia',
                paragraphsAr: [
                    'في قلب الجبل الأخضر (نحو 200 كم شرق بنغازي) تتربع مدينة شحات الأثرية (قورينا — يونسكو 1982)، إحدى أهم حواضر العالم الإغريقي القديم. تحيط بمعبد أبولو ومعبد زيوس تلال خضراء ووديان خصبة تمنح الزائر مشهداً مختلفاً تماماً عن الصورة النمطية لليبيا.',
                    'لا تغادر المنطقة قبل النزول 20 دقيقة فقط نحو الساحل إلى أبولونيا الأثرية (سوسة)، الميناء الإغريقي والبيزنطي القديم لقورينا، حيث ينحدر مسرح إغريقي تاريخي فوق صخور الشاطئ وأمواج المتوسط مباشرة.',
                ],
                paragraphsEn: [
                    'Roughly 200 km east of Benghazi in the pine-covered hills of Al-Jabal Al-Akhdar sits Cyrene (Shahat, UNESCO 1982) — one of antiquity’s greatest Greek cities. Its Sanctuary of Apollo, massive Temple of Zeus, and ancient baths overlook verdant cedar valleys that surprise every first-time traveler.',
                    'Just 20 minutes down the scenic coastal road lies Apollonia (Susa), Cyrene’s ancient Mediterranean harbor, where a cliffside Greek amphitheatre sits steps above crashing surf alongside Byzantine basilica columns.',
                ],
                proTipAr: 'اجمع قورينا صباحاً مع غداء بحري وجولة غروب في أبولونيا (سوسة) في برنامج يوم واحد متكامل.',
                proTipEn: 'Tour Cyrene’s mountain terraces in the morning, then descend to Susa for coastal lunch and sunset over Apollonia’s seaside theatre.',
            },
            {
                id: 'sahara-ghadames-acacus-ubari',
                headingAr: '3. سحر الصحراء الليبية: غدامس القديمة، تادرارت أكاكوس وبحيرات أوباري',
                headingEn: '3. Libya’s Saharan Treasures: Ghadames, Tadrart Acacus & Ubari Oasis Lakes',
                paragraphsAr: [
                    'جنوب غرب طرابلس تقع مدينة غدامس القديمة (يونسكو 1986)، الملقّبة بلؤلؤة الصحراء؛ مدينة طينية ناصعة البياض بممرات مسقوفة تحفظ البرودة في قيظ الصيف وشبكة أسطح تاريخية مترابطة ونبع عين الفرس العذب.',
                    'أما في أقصى الجنوب الغربي (فزان)، فتفتح جبال تادرارت أكاكوس (يونسكو 1985) متحفاً صحراوياً مفتوحاً يضم آلاف الرسوم الصخرية التي تعود إلى 12 ألف سنة قبل الميلاد وأقواساً حجرية عملاقة مثل قوس فوزيجارين، تليها بحيرات أوباري (قبر عون وأم الماء) الزمردية المحاطة بأشجار النخيل والكثبان الذهبية.',
                ],
                paragraphsEn: [
                    'Southwest of Tripoli near the Algerian-Tunisian border rises the Old Town of Ghadames (UNESCO 1986), celebrated as the "Pearl of the Desert." Its whitewashed mud-brick houses, shaded tunnel-like alleys, interconnected rooftops, and palm-lined Ain Al-Faras spring showcase centuries of climate-smart oasis design.',
                    'Deeper south in Fezzan, Tadrart Acacus (UNESCO 1985) unveils an open-air prehistoric gallery of rock art spanning 12,000 BCE alongside soaring natural sandstone arches like Fozzigiaren Arch. Pair an Acacus 4x4 expedition with the surreal emerald oasis lakes of Idehan Ubari — Gaberoun and Umm Al-Maa — nestled inside towering golden sand dunes.',
                ],
                proTipAr: 'أفضل شهور الصحراء من نوفمبر إلى مارس. استعن دائماً بمرشدين محليين مرخّصين وسيارات دفع رباعي مجهزة لرحلات أكاكوس وأوباري.',
                proTipEn: 'Travel between November and March for cool Saharan days, and always book licensed local 4x4 expedition drivers and Tuareg guides for Acacus and Ubari.',
            },
        ],
        featuredPlaceSlugs: [
            'leptis-magna-libya',
            'sabratha-archaeological-site-libya',
            'cyrene-shahat-libya',
            'ghadames-old-town-libya',
            'tadrart-acacus-libya',
            'red-castle-tripoli-libya',
            'apollonia-susa-libya',
            'ubari-lakes-gaberoun-libya',
        ],
        relatedGuideSlugs: ['unesco-heritage-tourist-landmarks-libya', 'best-traditional-libyan-food'],
        faqs: [
            {
                qAr: 'ما هي مواقع اليونسكو الخمسة في ليبيا؟',
                aAr: 'هي: لبدة الكبرى الأثرية، صبراتة الأثرية، شحات الأثرية (قورينا)، مواقع الفن الصخري في تادرارت أكاكوس، ومدينة غدامس القديمة — وجميعها مدرجة الآن على تقدير مع روابط الاتجاهات وتقييمات الزوار.',
                qEn: 'What are the 5 UNESCO World Heritage Sites in Libya?',
                aEn: 'Leptis Magna, Sabratha, Cyrene (Shahat), Rock-Art Sites of Tadrart Acacus, and Old Town of Ghadames — all featured on Tagdeer with direct Google Maps directions and live visitor Tagdeer.',
            },
            {
                qAr: 'هل يمكن للزوار تقييم المعالم السياحية ومشاركة نصائحهم على تقدير؟',
                aAr: 'نعم! كل معلم سياحي في دليل تقدير يملك صفحة مفتوحة بمؤشر القَدْر وخريطة الوصول المباشر، بحيث يستطيع الزوار والسياح مشاركة تجاربهم الحقيقية وأفضل أوقات الزيارة لمساعدة المسافرين القادمين.',
                qEn: 'Can travelers rate Libyan landmarks and leave practical visitor tips on Tagdeer?',
                aEn: 'Yes — every landmark has a dedicated bilingual profile with direct Google Maps navigation and a live Gader Index where travelers share authentic visit tips and rankings.',
            },
        ],
    },
    {
        slug: 'libyan-traditional-sandwiches-street-food-culture-guide',
        category: 'culture',
        featured: false,
        publishedAt: '2026-12-06',
        updatedAt: '2026-12-06',
        readMinutes: 7,
        coverImage: '/images/blog/libyan-bazeen-culture.jpg',
        coverAltAr: 'تحضير العصبان الليبي التقليدي بالأعشاب والتوابل العطرية — تصوير المصوّر الليبي وسام الهمالي',
        coverAltEn: 'Artisanal preparation of traditional herb-spiced Libyan Usban — photographed by Libyan photographer Wesam alhmale',
        photoCredit: {
            author: 'Wesam alhmale',
            authorAr: 'المصوّر الليبي وسام الهمالي (Wesam alhmale)',
            locationAr: 'فن الطهي الشعبي الليبي — ليبيا',
            locationEn: 'Libyan Heritage Culinary Craft, Libya',
            license: 'CC BY-SA 4.0',
            licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
            sourceUrl: 'https://commons.wikimedia.org/wiki/File:Inbound5341948087640157830.jpg',
            sourceLabel: 'Wikimedia Commons',
        },
        cityTagAr: 'الثقافة الليبية • طرابلس وبنغازي',
        cityTagEn: 'Libyan Culture • Food & Street Eats',
        badgeAr: 'الثقافة والأكل الشعبي',
        badgeEn: 'Food Culture & Sandwiches',
        titleAr: 'ثقافة الأكل الشعبي والسندويتشات الليبية: التن بالهريسة، الكبدة، المبطن والبازين — وأين تجرّبها؟',
        titleEn: 'Libyan Traditional Food & Street Sandwiches Explained: Tuna Harissa, Spiced Liver, Bazeen & Where to Try Them',
        excerptAr: 'تعرّف على حكاية أشهر السندويتشات والأطباق التراثية في الثقافة الليبية — كيف تُحضّر، بمَ تُتبّل، وكيف يطلبها الليبيون — مع روابط مباشرة للأماكن التي يمكنك زيارتها لتعيش التجربة بنفسك.',
        excerptEn: 'A cultural & culinary deep dive into Libya’s beloved everyday sandwiches and heritage dishes — from fiery Tuna & Harissa rolls and spiced Kebda to ceremonial Bazeen and Mbattan — paired with real places to try each one.',
        seoTitleAr: 'الأكل الشعبي والسندويتشات الليبية: التن بالهريسة، الكبدة، البازين والمبطن وأماكن تجربتها | مدونة تقدير',
        seoTitleEn: 'Libyan Street Food & Traditional Sandwiches Guide: Tuna Harissa, Kebda, Bazeen & Where to Eat | Tagdeer',
        seoDescAr: 'دليل ثقافي يشرح أشهر السندويتشات والأطباق الليبية الشعبية (ساندويتش التن بالهريسة والزيتون، الكبدة والمفروم، البازين، الكسكسي بالبصلة، المبكبكة، المبطن والبوريك) مع أفضل الأماكن لتجربتها في ليبيا.',
        seoDescEn: 'Understand Libyan food culture: what is a Libyan Tuna & Harissa sandwich, spiced Kebda, Bazeen, Couscous bil-Bousla, Mbakbka, and Mbattan — plus real verified places across Libya to experience them.',
        keywords: [
            'ساندويتش التن بالهريسة الليبي',
            'ساندويتش كبدة ومفروم طرابلس',
            'الأكل الشعبي الليبي',
            'ما هو البازين الليبي',
            'البطاطا المبطنة والبوريك الليبي',
            'Libyan traditional sandwiches tuna harissa',
            'Libyan street food culture guide',
            'what to eat in Libya bazeen mbattan',
        ],
        highlightsAr: [
            'ساندويتش التن بالهريسة العربية والزيتون والليمون المخلل هو أيقونة الإفطار والوجبة السريعة على الساحل الليبي.',
            'الكبدة الليبية المشوّحة بالفلفل الأخضر والبهارات و«مفروم المقاهي» تجربة شارع أصيلة في قلب طرابلس وبنغازي.',
            'كل قسم في هذا الدليل يربطك مباشرة بالأماكن الحقيقية التي يمكنك التوجه إليها لتذوق الطبق وتقييم تجربتك عبر مؤشر القَدْر.',
        ],
        highlightsEn: [
            'The Libyan Tuna & Harissa sandwich (crisp local khubza, fiery garlic-caraway harissa, tuna, olives & preserved lemon) is the everyday coastal icon.',
            'Sizzling spiced Kebda (liver) and Mafroum Al-Maqahi sandwiches define street-food evenings in central Tripoli and Benghazi.',
            'Every cultural dish below links straight to real, vetted venues on Tagdeer with one-tap Google Maps directions.',
        ],
        sections: [
            {
                id: 'tuna-harissa-sandwich',
                headingAr: '1. ساندويتش التن بالهريسة العربية: أيقونة الشارع الليبي',
                headingEn: '1. The Libyan Tuna & Harissa Sandwich (Khobza bil-Ton wal-Harissa)',
                paragraphsAr: [
                    'إذا سألت أي ليبي عن أسرع وألذ ساندويتش يعبّر عن طعم الحياة اليومية من طرابلس إلى بنغازي، فالإجابة الفورية هي «ساندويتش التن بالهريسة». يبدأ السر بالخبز الليبي المقرمش من الخارج والطري من الداخل (خبز الحمام أو الكوشة)، يُدهن بطبقة سخية من الهريسة العربية المصنوعة من الفلفل الأحمر الليبي المدقوق بالثوم والكمون والكراوية وزيت الزيتون، ثم يُضاف إليه التن الليبي الغني، شرائح الزيتون، القبار أو الليمون المخلل، ورشة بقدونس طازج.',
                    'هذه الوجبة ليست مجرد طعام سريع، بل طقس صباحي وعصري يجمع الطلاب والموظفين وزوار الأسواق العتيقة والواجهة البحرية. ولإكمال التجربة على الأصول، اطلبها بجانب كوب قهوة إسبريسو طرابلسية أو عصير طازج في مقاهي الأحياء العريقة.',
                ],
                paragraphsEn: [
                    'Ask any Libyan to name the single sandwich that captures everyday coastal life from Tripoli to Benghazi, and the answer is instant: the Tuna & Harissa sandwich (Khobza bil-Ton wal-Harissa). Crusty-on-the-outside, pillowy-inside Libyan rolls are spread generously with authentic Harissa Arabia — red chili paste pounded with garlic, caraway, coriander, and olive oil — then layered with rich Mediterranean tuna, briny olives, pickled lemon or capers, and fresh parsley.',
                    'More than a quick bite, it is a beloved daily ritual shared by commuters, students, and visitors strolling Tripoli’s Old City souks and seaside neighborhoods. Pair it with a bold Tripolitan espresso or fresh juice at a classic local café.',
                ],
                proTipAr: 'عند الطلب، يمكنك أن تطلب «هريسة خفيفة» إذا كنت لا تعتاد الأكل الحار، ولا تنسَ إضافة شرائح الزيتون والجبن أو البيض المسلوق على الطريقة الشعبية.',
                proTipEn: 'Ordering tip: Ask for "Harissa khafeefa" (light harissa) if you prefer mild heat, and try adding sliced boiled egg or olives like locals do.',
                tryAtPlaces: [
                    {
                        slug: 'tripoli-old-city-medina',
                        dishNoteAr: 'ابدأ جولتك في أزقة سوق المشير وسوق الترك لتذوق خبز الكوشة والتن بالهريسة وسط الأجواء العتيقة.',
                        dishNoteEn: 'Stroll the vaulted Medina alleys around Souk Al-Mushir & Al-Turk for authentic street-side tuna rolls and local bakeries.',
                    },
                    {
                        slug: 'alhaj-fathi-cafe-tripoli',
                        dishNoteAr: 'معلم طرابلسي يومي على طريق قرقارش للبريوش، الفطور السريع، القهوة الطرابلسية والعصائر الطازجة.',
                        dishNoteEn: 'Beloved Gargaresh Road institution for warm brioche, quick morning bites, classic espresso, and fresh juices.',
                    },
                ],
            },
            {
                id: 'kebda-mafroum-shawarma',
                headingAr: '2. الكبدة الليبية، مفروم المقاهي والشاورما الشعبية',
                headingEn: '2. Spiced Libyan Kebda, Mafroum Sandwiches & Classic Street Shawarma',
                paragraphsAr: [
                    'في شوارع وسط طرابلس (مثل شارع عمر المختار وفشلوم) ووسط بنغازي، تفوح رائحة «ساندويتش الكبدة» و«مفروم المقاهي» منذ الصباح وحتى ساعات الليل. تُشوّح شرائح الكبدة الطازجة على صاج ساخن مع الفلفل الأخضر الحار والبصل وبهارات «البزار» والكمون والصلصة الحارة، وتُقدّم ساخنة داخل الخبز مع رشة ليمون أو بطاطا مقلية.',
                    'إلى جانب الكبدة والمفروم، تحظى الشاورما والبيتزا الشعبية الليبية (بلمسة الهريسة والزيتون والتن) بمكانة خاصة في سهرات الشباب والعائلات — ومن أشهر الأسماء التي ارتبطت بذاكرة أجيال في طرابلس «شاورما أبو صبحي» و«بيتزا فخري» بشارع الزاوية منذ عام 1991.',
                ],
                paragraphsEn: [
                    'Along lively hubs like Tripoli’s Omar Al-Mukhtar Street, Fashloum, and downtown Benghazi, sizzling griddles turn out two unforgettable Libyan street sandwiches: Kebda (pan-seared spiced liver with green chili, onions, cumin, and fiery tomato-chili sauce) and Mafroum Al-Maqahi (seasoned minced beef simmered in peppery Libyan gravy).',
                    'Alongside them, Libyan-style shawarma and nostalgic local street pizza (often topped with tuna, olives, and a dash of harissa) anchor evening hangouts — led by generational Tripoli favorites like Abu Sobhi Shawarma and Pizza Fakhry on Zawiya Street (serving since 1991).',
                ],
                proTipAr: 'أفضل وقت لتجربة ساندويتشات الشارع والوجبات الشعبية الساخنة هو بين الساعة 6:00 و10:30 مساءً عندما تنشط الشوارع الليبية بالكامل.',
                proTipEn: 'Prime street-food hours run from 6:00 PM to 10:30 PM when griddles are sizzling nonstop and neighborhood sidewalks come alive.',
                tryAtPlaces: [
                    {
                        slug: 'abu-sobhi-shawarma-tripoli',
                        dishNoteAr: 'من أشهر عناوين الشاورما والسندويتشات الساخنة المحبوبة في طرابلس.',
                        dishNoteEn: 'One of Tripoli’s most popular spots for freshly carved, generously seasoned shawarma sandwiches.',
                    },
                    {
                        slug: 'pizza-fakhry-tripoli',
                        dishNoteAr: 'بيتزا فخري العريقة في شارع الزاوية (منذ 1991) — جرّب بيتزا التن والزيتون الكلاسيكية.',
                        dishNoteEn: 'Tripoli’s nostalgic Zawiya Street classic since 1991 — try the local tuna & olive pizza.',
                    },
                ],
            },
            {
                id: 'bazeen-couscous-mbakbka-culture',
                headingAr: '3. البازين، الكسكسي بالبصلة، المبكبكة والعصبان: مائدة الكرم الليبي',
                headingEn: '3. Bazeen, Couscous bil-Bousla, Mbakbka & Usban: Libya’s Heritage Feast',
                paragraphsAr: [
                    'عندما يجتمع الليبيون يوم الجمعة أو للاحتفاء بضيف عزيز، تتصدر المائدة أطباق لها تاريخ عميق: «البازين» وهو قبة متماسكة من عجين الشعير المسلوق تحيط بها مرقة حمراء غنية باللحم الضاني والبطاطا والبيض المسلوق والفلفل الأخضر، يُؤكل جماعياً باليد من «القصعة» كرمز للألفة والكرم. و«الكسكسي بالبصلة» حيث يُبخّر السميد ويُغطّى بصلصة البصل المكرمل والحمص والقرفة والزبيب مع لحم الضأن الطري.',
                    'ولا يقلّ عنه شهرة طبق «المبكبكة» (مكرونة مطهوة بالكامل داخل مرقة طماطم حارة باللحم والحلبة والبزار حتى تتشرب النكهة وتصدر صوت «البكبكة»)، إلى جانب «العصبان» المحشو بالأرز والأعشاب الطازجة والنعناع والبقدونس والبهارات.',
                ],
                paragraphsEn: [
                    'When Libyan families gather for Friday lunch or welcome an honored guest, four storied dishes define national hospitality: Bazeen — a firm dome of steamed barley dough surrounded by crimson lamb stew, potatoes, boiled eggs, and green chili, eaten communally from a wooden bowl — and Couscous bil-Bousla, fluffy steamed semolina crowned with sweet-spiced caramelized onions, chickpeas, cinnamon, and tender lamb.',
                    'Equally iconic is Mbakbka (one-pot spiced Libyan pasta simmered directly in fiery tomato-lamb broth until bubbling — hence its onomatopoeic name) and Usban (aromatic herb, parsley, mint, and spiced-rice stuffed delicacies).',
                ],
                proTipAr: 'تُحضّر أطباق البازين والكسكسي والعصبان طازجة غالباً وقت الغداء (من 1:00 ظهراً إلى 4:30 عصراً)، لذا يُفضّل زيارتها ظهراً قبل نفاد القدر اليومي.',
                proTipEn: 'Traditional dishes like Bazeen and Couscous bil-Bousla are freshly prepared for lunch (1:00 PM – 4:30 PM) and frequently sell out by evening — go early!',
                tryAtPlaces: [
                    {
                        slug: 'al-sharif-traditional-tripoli',
                        dishNoteAr: 'المرجع الأشهر وسط طرابلس (شارع عمر المختار) لتجربة البازين والكسكسي والمبكبكة والشربة الليبية.',
                        dishNoteEn: 'Central Tripoli’s benchmark on Omar Al-Mukhtar St. for authentic Bazeen, Couscous, Mbakbka, and Libyan soup.',
                    },
                    {
                        slug: 'al-athar-restaurant-tripoli',
                        dishNoteAr: 'تجربة ضيافة ليبية راقية بإطلالة مباشرة على قوس ماركوس أوريليوس في المدينة القديمة.',
                        dishNoteEn: 'Atmospheric heritage dining right beside the 2nd-century Roman Arch of Marcus Aurelius.',
                    },
                    {
                        slug: 'al-medina-old-city-tripoli',
                        dishNoteAr: 'أطباق بيتية ليبية أصيلة وسط أزقة المدينة القديمة طرابلس.',
                        dishNoteEn: 'Home-style Libyan heritage recipes served inside Tripoli’s historic walled Medina.',
                    },
                    {
                        slug: 'al-zarnaq-tripoli',
                        dishNoteAr: 'مطبخ تراثي دافئ ومحبوب بين أهل المدينة والزوار في قلب المدينة القديمة.',
                        dishNoteEn: 'Cozy traditional kitchen cherished by locals and curious travelers exploring the Old City.',
                    },
                ],
            },
            {
                id: 'mbattan-bureek-sweets',
                headingAr: '4. البطاطا المبطنة، البوريك، الفطيرة والحلويات التراثية مع الشاهي الليبي',
                headingEn: '4. Mbattan, Bureek, Libyan Fteera & Heritage Sweets With Spiced Tea',
                paragraphsAr: [
                    'لا تكتمل أي سفرة ليبية دون المقبلات الساخنة المقرمشة: «البطاطا المبطنة» (شرائح بطاطا محشوة بلحم مفروم متبّل ومغمّسة في البقسماط ومقلية حتى الذهبي)، و«البوريك» الليبي المقرمش برقائق العجين الرقيقة بحشوة المفروم أو الجبن والبقدونس، و«الفطيرة» الساخنة التي تُؤكل صباحاً بالعسل أو بالهريسة والتن.',
                    'وختام كل وجبة ليبية أصيلة هو «الشاهي الليبي» الأحمر أو الأخضر الرغوي الثقيل المزيّن باللوز أو الكاكاوية (الفول السوداني)، إلى جانب «الجزرية الطرابلسية» الغنية بالمكسرات والقرنفل، المقروض المحشو بالتمر، والكعك الليبي الحلو والمالح.',
                ],
                paragraphsEn: [
                    'No Libyan feast is complete without golden savory bites: Mbattan (thick potato wedges stuffed with spiced minced meat, breaded, and fried crisp), flaky Bureek pastries filled with herbed meat or cheese, and hot street Fteera served either sweet with honey or savory with tuna and harissa.',
                    'Every Libyan meal closes with legendary frothy Libyan tea (Shahi bil-Louz — strong red or green tea crowned with thick foam and toasted almonds or peanuts) alongside traditional Tripolitan Jazariyah (spiced carrot-and-nut confection), date-stuffed Makroudh, and crispy Libyan Kaak.',
                ],
                proTipAr: 'اصطحب علبة جزرية أو مقروض أو كعك مالح من محلات الحلويات التراثية كأجمل هدية تذكارية ليبية أصيلة لعائلتك وأصدقائك.',
                proTipEn: 'Pick up a gift box of Tripolitan Jazariyah, date Makroudh, or savory Kaak — they travel beautifully and make the finest Libyan culinary souvenir.',
                tryAtPlaces: [
                    {
                        slug: 'nouh-al-haddad-tripoli',
                        dishNoteAr: 'أشهر صانع للجزرية الطرابلسية والحلويات التراثية الأصيلة داخل المدينة القديمة.',
                        dishNoteEn: 'Historic Old City confectioner legendary for traditional Tripolitan Jazariyah and heritage sweets.',
                    },
                    {
                        slug: 'al-bayt-al-tarabulsi-tripoli',
                        dishNoteAr: 'حلويات ليبية فاخرة: مقروض، غريبة، وكعك ليبي مثالي للضيافة والهدايا.',
                        dishNoteEn: 'Refined Libyan heritage pastries — Makroudh, Ghraiba, and festive Kaak gift boxes.',
                    },
                    {
                        slug: 'al-faydi-sweets-benghazi',
                        dishNoteAr: 'من أعرق محلات الحلويات الشرقية والتقليدية الموثّقة في بنغازي.',
                        dishNoteEn: 'One of Benghazi’s most beloved institutions for traditional Libyan and oriental sweets.',
                    },
                ],
            },
        ],
        featuredPlaceSlugs: [
            'al-sharif-traditional-tripoli',
            'al-athar-restaurant-tripoli',
            'al-medina-old-city-tripoli',
            'al-zarnaq-tripoli',
            'abu-sobhi-shawarma-tripoli',
            'pizza-fakhry-tripoli',
            'alhaj-fathi-cafe-tripoli',
            'nouh-al-haddad-tripoli',
        ],
        relatedGuideSlugs: ['best-traditional-libyan-food', 'best-sweets-bakeries-libya'],
        faqs: [
            {
                qAr: 'ما هو أشهر ساندويتش شعبي يجب أن يجرّبه الزائر في ليبيا؟',
                aAr: 'ساندويتش التن بالهريسة العربية والزيتون والليمون المخلل هو الأشهر على الإطلاق، يليه ساندويتش الكبدة الليبية المشوّحة بالفلفل الأخضر ومفروم المقاهي.',
                qEn: 'What is the most iconic traditional sandwich a visitor should try in Libya?',
                aEn: 'The Libyan Tuna & Harissa sandwich (packed with spicy garlic-caraway harissa, Mediterranean tuna, olives, and pickled lemon in crusty bread), closely followed by sizzling spiced Kebda (liver) and Mafroum sandwiches.',
            },
            {
                qAr: 'ما الفرق بين البازين والكسكسي والمبكبكة الليبية؟',
                aAr: 'البازين عجينة شعير متماسكة تُقدّم في قصعة مع مرق أحمر ولحم وبيض مسلوق، والكسكسي سميد مطهو على البخار يُزيّن بالبصلة المكرملة والحمص واللحم، أما المبكبكة فمكرونة تُطهى مباشرة داخل مرقة الطماطم الحارة واللحم.',
                qEn: 'What is the difference between Libyan Bazeen, Couscous, and Mbakbka?',
                aEn: 'Bazeen is a steamed barley dough dome served in red lamb stew with boiled eggs; Couscous bil-Bousla is steamed semolina topped with sweet-spiced caramelized onions and chickpeas; Mbakbka is one-pot pasta simmered in spicy tomato-meat broth.',
            },
        ],
    },
    {
        slug: 'international-restaurants-libya-indian-italian-turkish-asian-guide',
        category: 'dining',
        featured: false,
        publishedAt: '2026-12-06',
        updatedAt: '2026-12-06',
        readMinutes: 6,
        coverImage: '/images/blog/international-dining-libya.jpg',
        coverAltAr: 'دجاج بالزبدة الهندي الساخن مع خبز النان الطازج وصلصة الرايتا — دليل المطاعم العالمية في ليبيا',
        coverAltEn: 'Steaming Indian Butter Chicken with freshly baked warm Naan and Raita — International Restaurants in Libya',
        photoCredit: {
            author: 'cyclonebill',
            authorAr: 'cyclonebill',
            locationAr: 'المطبخ الهندي والعالمي الفاخر — دليل المطاعم العالمية في ليبيا',
            locationEn: 'Fine Indian & Global Dining — Libya Restaurant Guide',
            license: 'CC BY-SA 2.0',
            licenseUrl: 'https://creativecommons.org/licenses/by-sa/2.0/',
            sourceUrl: 'https://commons.wikimedia.org/wiki/File:Butter_chicken_med_raita_og_naan_(5158340847).jpg',
            sourceLabel: 'Wikimedia Commons',
        },
        cityTagAr: 'طرابلس • بنغازي • مصراتة',
        cityTagEn: 'Tripoli • Benghazi • Misrata',
        badgeAr: 'المطاعم العالمية في ليبيا',
        badgeEn: 'International Dining',
        titleAr: 'المطاعم العالمية في ليبيا: من «مطعم السفير» الهندي إلى المطبخ الإيطالي والتركي واللبناني والسوشي',
        titleEn: 'International Restaurants in Libya: From Al-Safeer Indian Restaurant to Italian, Turkish, Lebanese & Sushi',
        excerptAr: 'إلى جانب المطبخ الليبي العريق، تزخر طرابلس وبنغازي ومصراتة بمطاعم عالمية مميزة — تعرّف على أفضل عناوين الأكل الهندي، الإيطالي، التركي، اللبناني والآسيوي مع روابط الوصول المباشر.',
        excerptEn: 'Beyond Libya’s beloved local dishes, Tripoli, Benghazi, and Misrata boast vibrant international dining — explore verified Indian, Italian, Turkish, Lebanese, and Asian sushi restaurants with live Gader Index scores.',
        seoTitleAr: 'أفضل المطاعم العالمية في ليبيا 2026: مطعم السفير الهندي، فلامينيو، بيغ شيفز وفتوش | مدونة تقدير',
        seoTitleEn: 'Best International Restaurants in Libya (2026): Indian, Italian, Turkish, Lebanese & Sushi Guide | Tagdeer',
        seoDescAr: 'دليل الزوار والمقيمين لأشهر المطاعم العالمية في ليبيا: مطعم السفير الهندي (The Ambassador)، كشمير، زعفران بنغازي، فلامينيو الإيطالي، فينيسيا، بيغ شيفز، فتوش اللبناني، وفورنيلو سوشي.',
        seoDescEn: 'Looking for international food in Tripoli or Benghazi? Explore Al-Safeer Indian Restaurant, Kashmir, Zafaran, Flaminio Italian, Venezia, Big Chefs, Fattoush Lebanese, Orient Asian, and Fornello Sushi on Tagdeer.',
        keywords: [
            'مطعم السفير الهندي طرابلس',
            'أفضل مطاعم عالمية في ليبيا',
            'مطعم هندي في طرابلس وبنغازي',
            'مطعم إيطالي بنغازي طرابلس',
            'مطعم سوشي طرابلس ليبيا',
            'best international restaurants Tripoli Benghazi',
            'Al-Safeer Indian restaurant Tripoli Libya',
            'Italian Turkish Lebanese sushi dining Libya',
        ],
        highlightsAr: [
            'المطبخ الهندي له جمهور واسع في ليبيا يتصدره «مطعم السفير» و«كشمير» في طرابلس و«زعفران» في بنغازي.',
            'بفضل الارتباط التاريخي المتوسطي، تتألق المطاعم الإيطالية في ليبيا مثل «فلامينيو» ببنغازي و«فينيسيا» بطرابلس.',
            'خيارات عصرية واسعة للسياح والعائلات تشمل المطبخ التركي (بيغ شيفز)، اللبناني (فتوش والدمشقي)، والسوشي الآسيوي.',
        ],
        highlightsEn: [
            'Indian & South Asian food is a longtime Libyan favorite, led by Al-Safeer (The Ambassador) & Kashmir in Tripoli and Zafaran in Benghazi.',
            'Mediterranean ties shine in authentic Italian kitchens like Flaminio in Benghazi and Venezia at Corinthia Tripoli.',
            'Modern global flavors thrive across Turkish brasseries (Big Chefs), Lebanese grills (Fattoush, El-Damasqy), and fresh sushi spots.',
        ],
        sections: [
            {
                id: 'indian-south-asian-libya',
                headingAr: '1. المطبخ الهندي وجنوب آسيا: «مطعم السفير» وكشمير وزعفران',
                headingEn: '1. Indian & South Asian Favorites: Al-Safeer (The Ambassador), Kashmir & Zafaran',
                paragraphsAr: [
                    'عند الحديث عن المطبخ الهندي في ليبيا، يحضر فوراً اسم «مطعم السفير للمأكولات الهندية» (The Ambassador) في طرابلس، الذي أصبح على مدار سنوات عنواناً مفضلاً للعائلات والجاليات ومحبي البهارات الدافئة من دجاج بالزبدة (Butter Chicken)، تيكا ماسالا، برياني اللحم والدجاج، وخبز النان بالثوم الطازج.',
                    'كما يبرز في طرابلس «مطعم كشمير الهندي» الكلاسيكي، وفي الشرق الليبي يتألق «مطعم زعفران» على الطريق الدائري الرابع ببنغازي بتوليفة مميزة تجمع المطبخ الهندي والأفغاني والباكستاني في أجواء عائلية دافئة.',
                ],
                paragraphsEn: [
                    'Mention Indian cuisine in Libya and one name leads every conversation: Al-Safeer Indian Restaurant (The Ambassador) in Tripoli. Cherished by Libyan families, expats, and visiting travelers alike, it is the go-to table for creamy butter chicken, chicken tikka masala, spiced lamb biryani, tandoori grills, and blistered garlic naan.',
                    'Rounding out South Asian dining are long-standing Kashmir Restaurant in central Tripoli and Benghazi’s vibrant Zafaran Restaurant on the Fourth Ring Road, serving a celebrated fusion of Indian, Afghan, and Pakistani dishes.',
                ],
                proTipAr: 'شارك أطباق الكاري والبرياني مع العائلة أو الأصدقاء واطلب خبز النان بالثوم والجبن فور خروجه من التنور.',
                proTipEn: 'Go family-style: split two curries, one lamb biryani, and piping-hot garlic naan straight from the tandoor.',
                tryAtPlaces: [
                    {
                        slug: 'al-safeer-indian-tripoli',
                        dishNoteAr: 'الأشهر للأكل الهندي في طرابلس: دجاج بالزبدة، برياني، ومشاوي التندوري مع النان.',
                        dishNoteEn: 'Tripoli’s signature Indian landmark for butter chicken, fragrant biryani, and tandoori platters.',
                    },
                    {
                        slug: 'kashmir-indian-tripoli',
                        dishNoteAr: 'مطعم هندي عريق وسط طرابلس للكاري والماسالا والأطباق الهندية الكلاسيكية.',
                        dishNoteEn: 'Long-running central Tripoli spot for classic North Indian curries and masala dishes.',
                    },
                    {
                        slug: 'zafaran-benghazi',
                        dishNoteAr: 'توليفة هندية وأفغانية وباكستانية مميزة في بنغازي.',
                        dishNoteEn: 'Benghazi’s favorite Indian, Afghan & Pakistani fusion restaurant.',
                    },
                ],
            },
            {
                id: 'italian-dining-libya',
                headingAr: '2. المطبخ الإيطالي في ليبيا: باستا طازجة وبيتزا الفرن الحجري',
                headingEn: '2. Authentic Italian Dining: Handmade Pasta & Wood-Fired Pizza',
                paragraphsAr: [
                    'يرتبط الذوق الليبي تاريخياً بالمطبخ الإيطالي — من الإسبريسو الصباحي إلى الباستا والبيتزا الأصيلة. في بنغازي، يُعد «مطعم فلامينيو الإيطالي» (في الهواري وداون تاون) من أبرز التجارب الإيطالية العائلية بتحضيره اليومي للباستا الطازجة وبيتزا الحطب النابولية بمكونات إيطالية مستوردة.',
                    'وفي العاصمة طرابلس، يمنحك «مطعم فينيسيا الإيطالي» داخل فندق كورنثيا تجربة عشاء إيطالية فاخرة (ريزوتو، باستا، ومشاوي)، بينما يقدّم «بيتزا الفورنو» بيتزا فرن حجري مقرمشة محبوبة لدى الشباب والعائلات.',
                ],
                paragraphsEn: [
                    'Thanks to deep Mediterranean culinary roots, Libyans hold high standards for Italian food. In Benghazi, Flaminio Italian Restaurant (Al-Hawari & Downtown) stands out for daily handmade pasta, wood-fired Neapolitan pizza, and imported Italian ingredients.',
                    'In Tripoli, Venezia Italian Restaurant at Corinthia Hotel delivers polished fine dining for business and traveler dinners, while El Forno Pizza draws loyal locals for crisp stone-oven slices.',
                ],
                tryAtPlaces: [
                    {
                        slug: 'flaminio-italian-benghazi',
                        dishNoteAr: 'باستا إيطالية طازجة يومياً وبيتزا فرن حطب نابولية في بنغازي.',
                        dishNoteEn: 'Handmade daily Italian pasta and Neapolitan wood-fired pizza in Benghazi.',
                    },
                    {
                        slug: 'venezia-italian-corinthia-tripoli',
                        dishNoteAr: 'عشاء إيطالي فاخر داخل فندق كورنثيا على طريق الشط بطرابلس.',
                        dishNoteEn: 'Upscale Italian fine dining inside Corinthia Hotel Tripoli.',
                    },
                    {
                        slug: 'el-forno-pizza-tripoli',
                        dishNoteAr: 'بيتزا الفرن الحجري الإيطالية الخفيفة والمقرمشة في طرابلس.',
                        dishNoteEn: 'Crisp stone-oven Italian pizza favorite in Tripoli.',
                    },
                ],
            },
            {
                id: 'turkish-lebanese-levantine-libya',
                headingAr: '3. المطبخ التركي واللبناني والشامي: من «بيغ شيفز» و«فتوش» إلى «الدمشقي»',
                headingEn: '3. Turkish & Levantine Dining: Big Chefs, Fattoush, El-Damasqy & Grills',
                paragraphsAr: [
                    'تحظى المطابخ التركية واللبنانية والشامية بشعبية هائلة في ليبيا لتقارب النكهات وجودة الضيافة. في طرابلس، جلبت سلسلة «بيغ شيفز» (Big Chefs) التركية العالمية تجربة الإفطار التركي والبرنش والعشاء العصري، فيما يتربّع «مطعم فتوش اللبناني» بفروعه المتعددة كخيار أول للمقبلات اللبنانية والمشاوي الفاخرة.',
                    'وفي بنغازي يبرز «مطعم الدمشقي» في شارع دبي للمأكولات الشامية الأصيلة، وفي مصراتة يُعد «مطعم الحرية للمشاوي التركية» عنواناً مفضلاً للكباب والمشاوي على الفحم.',
                ],
                paragraphsEn: [
                    'Turkish and Levantine kitchens enjoy massive popularity across Libya. International Turkish chain Big Chefs brings an elevated all-day brasserie experience to Tripoli, while multi-branch Fattoush Lebanese Restaurant is the benchmark for mezze, kibbeh, and charcoal grills.',
                    'In Benghazi, El-Damasqy on Dubai Street shines for Syrian and Levantine platters, while Al-Hurriya Turkish Grills anchors charcoal kebab dining in Misrata.',
                ],
                tryAtPlaces: [
                    {
                        slug: 'big-chefs-tripoli',
                        dishNoteAr: 'إفطار تركي عالمي، برنش، وستيك وحلويات في طرابلس.',
                        dishNoteEn: 'Turkish breakfast spreads, international mains, and stylish dining in Tripoli.',
                    },
                    {
                        slug: 'fattoush-lebanese-tripoli',
                        dishNoteAr: 'أشهر مطاعم المقبلات اللبنانية والمشاوي في حي الأندلس والسياحية.',
                        dishNoteEn: 'Classic Lebanese mezze, fattoush, and charcoal mixed grills.',
                    },
                    {
                        slug: 'el-damasqy-benghazi',
                        dishNoteAr: 'مشاوي ومقبلات شامية وسورية أصيلة في شارع دبي ببنغازي.',
                        dishNoteEn: 'Authentic Syrian & Damascus grills on Dubai Street in Benghazi.',
                    },
                    {
                        slug: 'al-hurriya-grills-misrata',
                        dishNoteAr: 'كباب ومشاوي على الطريقة التركية في مصراتة.',
                        dishNoteEn: 'Charcoal-grilled Turkish kebabs and flatbreads in Misrata.',
                    },
                ],
            },
            {
                id: 'asian-sushi-healthy-libya',
                headingAr: '4. السوشي، المطبخ الآسيوي والوجبات الصحية العالمية في طرابلس',
                headingEn: '4. Sushi, Pan-Asian & Modern Healthy Bowls in Tripoli',
                paragraphsAr: [
                    'شهدت العاصمة طرابلس توسعاً لافتاً في المأكولات الآسيوية والصحية العصرية. إذا كنت تبحث عن عشاء آسيوي فاخر، يقدّم «مطعم أورينت الآسيوي» في فندق كورنثيا أطباق الووك والنودلز والبحريات الآسيوية، بينما يلبّي «فورنيلو سوشي» شغف محبي السوشي واللفائف اليابانية الطازجة.',
                    'أما للمسافرين ومحبي الأكل الصحي المتوازن، فيوفر «مطعم إيت ويل» (Eeetwell) بولز متوسطية طازجة، سوشي، راب صحي، وعصائر طبيعية مضغوطة على البارد.',
                ],
                paragraphsEn: [
                    'Tripoli’s contemporary food scene has also embraced East Asian and modern healthy dining. For polished pan-Asian noodles, wok plates, and curries, Orient Asian Restaurant at Corinthia Tripoli sets the pace, while Fornello Sushi caters directly to sushi roll and tempura lovers.',
                    'Health-conscious travelers and locals looking for light, fresh meals also gravitate to international brand Eeetwell for Mediterranean bowls, sushi rolls, wraps, and cold-pressed juices.',
                ],
                tryAtPlaces: [
                    {
                        slug: 'orient-asian-corinthia-tripoli',
                        dishNoteAr: 'مطبخ آسيوي وهندي فاخر داخل فندق كورنثيا طرابلس.',
                        dishNoteEn: 'Fine pan-Asian wok specialties and curries at Corinthia Hotel Tripoli.',
                    },
                    {
                        slug: 'fornello-sushi-tripoli',
                        dishNoteAr: 'لفائف السوشي اليابانية والتمبورا الطازجة في طرابلس.',
                        dishNoteEn: 'Handcrafted Japanese sushi rolls and crispy tempura in Tripoli.',
                    },
                    {
                        slug: 'eeetwell-tripoli',
                        dishNoteAr: 'بولز صحية عالمية، سوشي، وراب وعصائر طازجة في طرابلس.',
                        dishNoteEn: 'Fresh international bowls, sushi, wraps, and juices in Tripoli.',
                    },
                ],
            },
        ],
        featuredPlaceSlugs: [
            'al-safeer-indian-tripoli',
            'fattoush-lebanese-tripoli',
            'big-chefs-tripoli',
            'flaminio-italian-benghazi',
            'venezia-italian-corinthia-tripoli',
            'orient-asian-corinthia-tripoli',
            'fornello-sushi-tripoli',
            'eeetwell-tripoli',
            'zafaran-benghazi',
            'el-damasqy-benghazi',
        ],
        relatedGuideSlugs: ['best-international-restaurants-libya', 'best-restaurants-tripoli'],
        faqs: [
            {
                qAr: 'أين أجد أفضل أكل هندي في طرابلس ليبيا؟',
                aAr: 'يتصدر مطعم السفير للمأكولات الهندية (The Ambassador) ومطعم كشمير ومطعم أورينت الآسيوي (كورنثيا) قائمة أفضل خيارات المطبخ الهندي في طرابلس، ويمكنك مقارنة تقييمات الزوار ومؤشر القَدْر لكل منها على تقدير.',
                qEn: 'Where can I eat authentic Indian food in Tripoli, Libya?',
                aEn: 'Al-Safeer Indian Restaurant (The Ambassador), Kashmir Indian Restaurant, and Orient Asian Restaurant at Corinthia Hotel are Tripoli’s best-known Indian dining spots.',
            },
            {
                qAr: 'هل توجد مطاعم عالمية في بنغازي ومصراتة أيضاً؟',
                aAr: 'نعم، تضم بنغازي مطعم فلامينيو الإيطالي، مطعم زعفران (هندي وأفغاني)، ومطعم الدمشقي الشامي، كما تضم مصراتة مطعم الحرية للمشاوي التركية وغيرها.',
                qEn: 'Are there international restaurants outside Tripoli in Benghazi and Misrata?',
                aEn: 'Yes — Benghazi is home to Flaminio Italian Restaurant, Zafaran (Indian/Afghan), and El-Damasqy (Levantine), while Misrata offers Al-Hurriya Turkish Grills and coastal dining.',
            },
        ],
    },
    {
        slug: 'best-ladies-salons-spas-skincare-tripoli-benghazi',
        category: 'women',
        featured: false,
        publishedAt: '2026-12-07',
        updatedAt: '2026-12-07',
        readMinutes: 7,
        coverImage: '/images/blog/women-beauty-spa-libya.jpg',
        coverAltAr: 'أدوات مكياج وفرش تجميل فاخرة للعناية بجمال المرأة — دليل صالونات التجميل والسبا في طرابلس وبنغازي',
        coverAltEn: 'Luxury rose-gold makeup brushes and beauty vanity essentials — Ladies Salons, Spas & Skincare in Tripoli & Benghazi',
        photoCredit: {
            author: 'Shixart1985',
            authorAr: 'Shixart1985',
            locationAr: 'عالم الجمال والعناية النسائية — طرابلس وبنغازي، ليبيا',
            locationEn: 'Beauty, Bridal Makeup & Wellness — Tripoli & Benghazi, Libya',
            license: 'CC BY 2.0',
            licenseUrl: 'https://creativecommons.org/licenses/by/2.0/',
            sourceUrl: 'https://commons.wikimedia.org/wiki/File:Various_makeup_brushes.jpg',
            sourceLabel: 'Wikimedia Commons',
        },
        cityTagAr: 'طرابلس وبنغازي • عالم المرأة',
        cityTagEn: 'Tripoli & Benghazi • Women’s Beauty',
        badgeAr: 'عالم المرأة والجمال',
        badgeEn: 'Women’s Beauty & Wellness',
        titleAr: 'دليل المرأة الليبية 2026: أفضل صالونات التجميل، سبا السيدات وعيادات العناية بالبشرة في طرابلس وبنغازي',
        titleEn: 'Libya Women’s Beauty & Wellness Guide (2026): Best Ladies’ Salons, Private Spas & Skincare Clinics in Tripoli & Benghazi',
        excerptAr: 'قبل حجز موعدكِ للشعر، مكياج العروس، جلسة الهيدرا فيشل، الليزر، أو يوم استرخاء في سبا نسائي خاص — اكتشفي أشهر الصالونات والعيادات الجلدية الموثّقة في طرابلس وبنغازي وراجعي مؤشر القَدْر الحقيقي من تجارب السيدات.',
        excerptEn: 'Before booking bridal makeup, hair treatments, HydraFacials, laser dermatology, or a private ladies-only spa day — explore Tripoli and Benghazi’s most talked-about salons and skincare clinics ranked live by women’s Tagdeer.',
        seoTitleAr: 'أفضل صالونات التجميل، سبا السيدات وعيادات العناية بالبشرة في طرابلس وبنغازي 2026 | تقدير',
        seoTitleEn: 'Best Ladies Beauty Salons, Private Spas & Skincare Clinics in Tripoli & Benghazi Libya (2026) | Tagdeer',
        seoDescAr: 'دليل شامل للمرأة الليبية حول أفضل صالونات التجميل النسائية (أيكونيك بن عاشور)، سبا السيدات الخاص (فيلا سيلين)، وعيادات الجلدية والليزر في طرابلس وبنغازي (كليوباترا، لاروز، لمسات كلينك، ديرميكا) عبر مؤشر القَدْر.',
        seoDescEn: 'Trusted women’s guide to ladies-only beauty salons, bridal styling, private spas (ICONIC, Villa Celine), and dermatologist-led skincare & laser clinics (Cleopatra, La Rose, Lamasat, Dermica) in Tripoli and Benghazi.',
        keywords: [
            'أفضل صالونات التجميل في طرابلس',
            'سبا سيدات طرابلس',
            'عيادات تجميل وجلدية طرابلس',
            'أفضل عيادة ليزر وبشرة بنغازي',
            'صالون أيكونيك بن عاشور',
            'فيلا سيلين سبا طرابلس',
            'عيادة كليوباترا طرابلس',
            'ديرميكا بنغازي',
            'مكياج عرائس طرابلس وبنغازي',
            'best ladies beauty salons Tripoli Libya',
            'women spa Tripoli Benghazi',
            'skincare dermatology clinics Libya',
            'bridal makeup Tripoli Libya',
        ],
        highlightsAr: [
            'تتميّز أرقى صالونات وسبا طرابلس وبنغازي بخصوصية نسائية كاملة (Ladies-Only) وأجواء هادئة مخصّصة للراحة.',
            'احرصي عند حجز جلسات الليزر أو الفيلر أو التقشير على اختيار عيادة طبية بإشراف أطباء جلدية مرخّصين.',
            'شاركي تقديركِ الحقيقي على تقدير بعد كل زيارة لتساعدي آلاف السيدات في اختيار الصالون أو العيادة الأكثر نظافة والتزاماً بالمواعيد.',
        ],
        highlightsEn: [
            'Top salons and spas across Tripoli and Benghazi operate as serene, strictly ladies-only spaces with full privacy.',
            'For laser treatments, clinical peels, or injectables, always verify that sessions are supervised by licensed dermatologists.',
            'Share your real Tagdeer after every appointment so Libyan women can compare hygiene, staff skill, and pricing transparently.',
        ],
        sections: [
            {
                id: 'luxury-salons-and-private-spas-tripoli',
                headingAr: 'أرقى صالونات التجميل وسبا السيدات الخاص في طرابلس',
                headingEn: 'Premier Ladies’ Salons & Private Boutique Spas in Tripoli',
                paragraphsAr: [
                    'شهدت طرابلس خلال السنوات الأخيرة نقلة نوعية في مستوى صالونات التجميل ومراكز الاسترخاء النسائية، خصوصاً في أحياء بن عاشور، حي الأندلس وقرقارش. لم تعد الزيارة تقتصر على تصفيف الشعر السريع، بل أصبحت تجربة عناية متكاملة تشمل الهيد سبا، علاجات الشعر بالبروتين والكافيار، المانيكير والباديكير العلاجي، وباقات تجهيز العروس.',
                    'للباحثات عن أجواء عصرية راقية في قلب بن عاشور يبرز صالون وسبا أيكونيك للسيدات بخدمات الشعر والمكياج والعناية بالأظافر، بينما تقدّم فيلا سيلين تجربة فريدة عبر حجز سبا نسائي خاص بالكامل للاسترخاء أو حفلات صديقات العروس في خصوصية تامة.',
                ],
                paragraphsEn: [
                    'Tripoli’s beauty and wellness scene — centered around Ben Ashour, Hay Al-Andalus, and Gargaresh — has evolved into full-service luxury sanctuaries offering Japanese head spas, restorative hair treatments, therapeutic nail care, and bespoke bridal suites.',
                    'ICONIC Beauty Salon & Spa in Ben Ashour leads for modern hair, bridal styling, and HydraFacials, while Villa Celine introduces an exclusive private-villa spa concept designed for unhurried wellness rituals and intimate bridal parties.',
                ],
                proTipAr: 'نصيحة حجز: في مواسم الأعراس (الصيف وبعد الأعياد)، احجزي موعدكِ قبل أسبوعين إلى شهر على الأقل، واسألي عن تجربة المكياج (Trial) للعرائس.',
                proTipEn: 'Booking tip: During peak Libyan wedding seasons (summer and post-Eid), reserve salon and bridal slots 2–4 weeks ahead and ask about bridal makeup trials.',
                tryAtPlaces: [
                    {
                        slug: 'iconic-beauty-salon-spa-tripoli',
                        dishNoteAr: 'تصفيف شعر، هيد سبا، مكياج عرائس، وعناية بالأظافر والبشرة في بن عاشور.',
                        dishNoteEn: 'Luxury hair, head spa, nail care, HydraFacial & bridal packages in Ben Ashour.',
                    },
                    {
                        slug: 'villa-celine-ladies-spa-tripoli',
                        dishNoteAr: 'فيلا سبا نسائية خاصة بالكامل لجلسات المساج والاسترخاء وحفلات العروس.',
                        dishNoteEn: 'Exclusive private ladies-only spa villa for massage rituals & bridal pampering.',
                    },
                ],
            },
            {
                id: 'dermatology-and-skincare-clinics-tripoli',
                headingAr: 'عيادات الجلدية، الليزر والنضارة الطبية في طرابلس',
                headingEn: 'Dermatologist-Led Skincare, Laser & Aesthetics Clinics in Tripoli',
                paragraphsAr: [
                    'تبحث الكثير من السيدات في طرابلس عن نتائج آمنة وطويلة المدى لبشرتهن بعيداً عن العشوائية، سواء في إزالة الشعر بالليزر، علاج حب الشباب وآثاره، جلسات الهيدرا فيشل العميقة، أو إبر النضارة.',
                    'تتصدر عيادات طبية معروفة مثل عيادة كليوباترا للجلدية والتجميل، مركز لاروز للجلدية والتجميل، ولمسات كلينك قائمة الاختيارات التي تعتمد على تشخيص طبي مسبق وأجهزة أصلية معقمة.',
                ],
                paragraphsEn: [
                    'More women across Tripoli are choosing clinical, dermatologist-led centers over unverified studios for medical laser hair removal, acne therapy, microneedling, and HydraFacials.',
                    'Established names such as Cleopatra Beauty & Dermatology Clinic, La Rose Dermatology & Beauty Center, and Lamasat Clinic focus on pre-treatment skin assessments and medical-grade hygiene.',
                ],
                proTipAr: 'اسألي دائماً قبل أول جلسة ليزر عن نوع الجهاز وملاءمته للون بشرتكِ، واطلبي خطة واضحة لعدد الجلسات والأسعار.',
                proTipEn: 'Before starting laser sessions, always confirm the laser wavelength suits your skin tone and request transparent per-session pricing.',
                tryAtPlaces: [
                    {
                        slug: 'cleopatra-beauty-clinic-tripoli',
                        dishNoteAr: 'أطباء جلدية مختصون: ليزر، هيدرا فيشل، تقشير طبي، وعناية متقدمة بالبشرة.',
                        dishNoteEn: 'Medical dermatology, clinical peels, laser & HydraFacials.',
                    },
                    {
                        slug: 'la-rose-beauty-center-tripoli',
                        dishNoteAr: 'برامج علاج حب الشباب، الليزر الحديث، وجلسات النضارة الطبية.',
                        dishNoteEn: 'Acne care, modern laser technology & tailored skin rejuvenation.',
                    },
                    {
                        slug: 'lamasat-clinic-tripoli',
                        dishNoteAr: 'عيادة جلدية وتجميل طبي غير جراحي وجلسات نضارة البشرة.',
                        dishNoteEn: 'Non-surgical aesthetic dermatology and clinical facial care.',
                    },
                ],
            },
            {
                id: 'benghazi-beauty-skincare-destinations',
                headingAr: 'أبرز وجهات العناية بالبشرة والجمال للسيدات في بنغازي',
                headingEn: 'Top Women’s Skincare, Brow Artistry & Beauty Centers in Benghazi',
                paragraphsAr: [
                    'في بنغازي، تمتلك السيدات خيارات طبية وتجميلية مميزة في مناطق الليثي، الحدائق، الفويهات وشارع فينيسيا. يبرز مركز ديرميكا للجلدية والتجميل في الليثي بالاستشارات الطبية وعلاجات البشرة والليزر، كما يحظى مركز العناية الطبية بالبشرة في الحدائق بإقبال واسع لخدمات تنظيف البشرة العميق وتنسيق الحواجب والرموش بدقة عالية.',
                ],
                paragraphsEn: [
                    'In Benghazi, ladies’ wellness and dermatology hotspots span Al-Leithi, Al-Hadayeq, Al-Fuwaihat, and Venezia Street. Dermica Dermatology & Aesthetics Center in Al-Leithi is trusted for clinical skin care, while Benghazi Medical Skin Care & Brow Studio in Al-Hadayeq is widely sought after for facials and brow artistry.',
                ],
                proTipAr: 'هل لديكِ صالونكِ المفضل في بنغازي أو مصراتة غير مدرج بعد؟ أضيفيه في ثوانٍ عبر صفحة «أضف نشاط» وشاركي تقديركِ مع سيدات مدينتكِ!',
                proTipEn: 'Love a ladies salon in Benghazi or Misrata that is not listed yet? Add it in seconds on Tagdeer and help women in your city discover it.',
                tryAtPlaces: [
                    {
                        slug: 'dermica-dermatology-benghazi',
                        dishNoteAr: 'جلدية، ليزر، وعناية طبية متقدمة بالبشرة في منطقة الليثي ببنغازي.',
                        dishNoteEn: 'Clinical dermatology, laser & anti-aging care in Al-Leithi, Benghazi.',
                    },
                    {
                        slug: 'microblading-skincare-benghazi',
                        dishNoteAr: 'تنظيف بشرة طبي وتنسيق حواجب ورموش بدقة عالية في الحدائق.',
                        dishNoteEn: 'Precision brow artistry, lashes & clinical facials in Al-Hadayeq.',
                    },
                ],
            },
        ],
        featuredPlaceSlugs: [
            'iconic-beauty-salon-spa-tripoli',
            'villa-celine-ladies-spa-tripoli',
            'cleopatra-beauty-clinic-tripoli',
            'la-rose-beauty-center-tripoli',
            'lamasat-clinic-tripoli',
            'dermica-dermatology-benghazi',
            'microblading-skincare-benghazi',
        ],
        relatedGuideSlugs: ['best-ladies-salons-spas-boutiques-libya', 'best-cafes-tripoli'],
        faqs: [
            {
                qAr: 'كيف أختار أفضل صالون تجميل أو عيادة بشرة موثوقة في طرابلس وبنغازي؟',
                aAr: 'تحققي أولاً من مؤشر القَدْر وتجارب السيدات الحقيقية على منصة تقدير ليبيا حول النظافة والتعقيم، الالتزام بالمواعيد، وشفافية الأسعار قبل الحجز.',
                qEn: 'How can women find trustworthy beauty salons and skincare clinics in Tripoli and Benghazi?',
                aEn: 'Check live community Tagdeer logs and the Gader Index on Tagdeer Libya to compare verified feedback on hygiene, punctuality, specialist credentials, and fair pricing before booking.',
            },
            {
                qAr: 'هل صالونات التجميل ومراكز السبا في ليبيا مخصّصة للسيدات فقط؟',
                aAr: 'نعم، جميع صالونات التجميل النسائية ومراكز السبا مثل أيكونيك وفيلا سيلين توفر خصوصية كاملة للسيدات فقط بطاقم نسائي متخصص.',
                qEn: 'Are beauty salons and spas in Libya women-only?',
                aEn: 'Yes — virtually all luxury beauty salons and boutique spas in Libya operate as strictly ladies-only spaces staffed by female specialists for complete privacy.',
            },
        ],
    },
    {
        slug: 'best-women-friendly-cafes-brunch-boutiques-libya',
        category: 'women',
        featured: false,
        publishedAt: '2026-12-07',
        updatedAt: '2026-12-07',
        readMinutes: 6,
        coverImage: '/images/blog/women-cafes-brunch-libya.jpg',
        coverAltAr: 'جلسة فطور صباحي راقية بالكرواسون الطازج والقهوة والعصير — أجمل المقاهي النسائية والعائلية في ليبيا',
        coverAltEn: 'Sunlit aesthetic café brunch with warm flaky croissants, specialty coffee, and fresh juice — Best Women-Friendly Cafés in Libya',
        photoCredit: {
            author: 'Shixart1985',
            authorAr: 'Shixart1985',
            locationAr: 'ثقافة الفطور والمقاهي الراقية للسيدات والعائلات — طرابلس وبنغازي',
            locationEn: 'Women-Friendly Brunch, Cafés & Shopping — Tripoli & Benghazi',
            license: 'CC BY 2.0',
            licenseUrl: 'https://creativecommons.org/licenses/by/2.0/',
            sourceUrl: 'https://commons.wikimedia.org/wiki/File:Delicious_coffee_and_pastries_on_a_wooden_table_in_a_cozy_cafe_setting_during_a_sunny_morning.jpg',
            sourceLabel: 'Wikimedia Commons',
        },
        cityTagAr: 'طرابلس وبنغازي • جلسات السيدات',
        cityTagEn: 'Tripoli & Benghazi • Ladies Outings',
        badgeAr: 'جلسات نسائية وتسوق راقٍ',
        badgeEn: 'Ladies Cafés, Brunch & Shopping',
        titleAr: 'أين تخرج السيدات والصديقات في طرابلس وبنغازي؟ أجمل مقاهي الفطور الهادئة، الحلويات والتسوق العصري',
        titleEn: 'Where Women & Friends Go Out in Tripoli & Benghazi: Aesthetic Brunch Cafés, Dessert Lounges & Modern Shopping',
        excerptAr: 'تبحثين عن مقهى هادئ ومريح للفطور الصباحي مع صديقاتكِ، مكان راقٍ للحلويات والماتشا، أو جولة تسوق عصرية في مولات طرابلس وبنغازي؟ إليكِ دليل الخروج النسائي والعائلي الموثّق عبر مؤشر القَدْر.',
        excerptEn: 'Looking for sunlit aesthetic cafés for morning brunch with girlfriends, calm dessert & matcha lounges, or modern boutique shopping in Tripoli and Benghazi? Explore community-vetted women-friendly venues on Tagdeer.',
        seoTitleAr: 'أفضل مقاهي السيدات والعائلات، جلسات الفطور والتسوق النسائي في طرابلس وبنغازي 2026 | تقدير',
        seoTitleEn: 'Best Women-Friendly Cafés, Brunch Spots & Boutique Shopping in Tripoli & Benghazi (2026) | Tagdeer',
        seoDescAr: 'اكتشفي أجمل مقاهي الفطور الهادئة وجلسات الصديقات والحلويات الراقية والتسوق في طرابلس وبنغازي: إيلا كافيه، كازاميا، بيغ شيفز، إيت ويل، شوغر كافيه، ليبيا مول، بوابة الأندلس وفينيسيا.',
        seoDescEn: 'Curated guide to aesthetic women-friendly cafés, brunch spots, healthy bowls, desserts, and shopping malls in Tripoli & Benghazi: Ella Café, Casamia, Big Chefs, Eeetwell, SUGAR, Libya Mall, Bawabat Al-Andalus & Venezia.',
        keywords: [
            'أماكن خروج للبنات في طرابلس',
            'مقاهي عائلية وهادئة طرابلس',
            'أفضل فطور صباحي طرابلس',
            'كافيهات بنات بنغازي',
            'تسوق نسائي طرابلس',
            'إيلا كافيه طرابلس',
            'كازاميا كافيه بن عاشور',
            'بيغ شيفز طرابلس',
            'ليبيا مول طرابلس',
            'women friendly cafes Tripoli Libya',
            'best brunch spots Tripoli Benghazi',
            'aesthetic cafes Tripoli',
            'shopping malls Tripoli Libya',
        ],
        highlightsAr: [
            'صباح أيام الأسبوع (9:30 صباحاً – 1:00 ظهراً) هو التوقيت الذهبي لجلسات الفطور الهادئة مع الصديقات في بن عاشور وحي الأندلس.',
            'تجمع وجهات مثل إيلا كافيه، كازاميا، وبيغ شيفز بين التصميم الأنيق، الخصوصية العائلية، وقوائم الفطور والماتشا والحلويات.',
            'لجولات التسوق المتكاملة تبرز بوابة الأندلس، ليبيا مول، وشارع قرقارش في طرابلس، وساحة فيوري وشارع فينيسيا في بنغازي.',
        ],
        highlightsEn: [
            'Weekday mornings (9:30 AM – 1:00 PM) offer the calmest, sunniest vibe for ladies’ brunch across Ben Ashour and Hay Al-Andalus.',
            'Spots like Ella Café, Casamia Caffè, and Big Chefs pair floral/modern interiors with family-friendly seating, matcha, and pastries.',
            'Combine coffee with modern boutique shopping at Bawabat Al-Andalus, Libya Mall, Gargaresh Road, and Benghazi’s Fiori Square.',
        ],
        sections: [
            {
                id: 'aesthetic-morning-brunch-tripoli',
                headingAr: 'جلسات الفطور الصباحي والقهوة الهادئة في طرابلس',
                headingEn: 'Sunlit Morning Brunch, Matcha & Aesthetic Cafés in Tripoli',
                paragraphsAr: [
                    'أصبحت جلسة الفطور الصباحي أو قهوة الضحى مع الصديقات طقساً أسبوعياً محبباً لدى السيدات في طرابلس. وتتميّز مناطق بن عاشور وقرجي وحي الأندلس بباقة من المقاهي التي تهتم بالتصميم الداخلي الأنيق، الإضاءة الطبيعية، والخدمة الراقية المناسبة للجلسات النسائية والعائلية.',
                    'يتصدر إيلا كافيه القائمة بديكوره الزهري الهادئ ومشروبات الماتشا والحلويات، بينما يقدّم كازاميا كافيه في بن عاشور كرواسون الفستق والفطور الفاخر، كما يشتهر بيغ شيفز في السياحية بأطباق الفطور التركي الغنية والجلسات الواسعة المريحة للعائلات.',
                ],
                paragraphsEn: [
                    'Mid-morning brunch and coffee catch-ups have become a signature social ritual for women in Tripoli. Ben Ashour, Gurji, and Hay Al-Andalus shine for sunlit interiors, comfortable seating, and respectful family-first hospitality.',
                    'Ella Café charms with floral decor, iced matcha, and photogenic pastries; Casamia Caffè in Ben Ashour is a go-to for pistachio croissants and upscale breakfast; and Big Chefs in Al-Siyahiya delivers generous Turkish breakfast spreads ideal for group outings.',
                ],
                proTipAr: 'لعشاق الخيارات الصحية بعد النادي الرياضي، جرّبي أطباق البولز والسلطات الطازجة والعصائر الطبيعية في إيت ويل بشارع أحمد رفيق المهدوي.',
                proTipEn: 'Looking for post-gym healthy dining? Eeetwell on Ahmed Rafiq Al-Mahdawi Street serves fresh Mediterranean bowls, wraps, and cold-pressed juices.',
                tryAtPlaces: [
                    {
                        slug: 'ella-cafe-tripoli',
                        dishNoteAr: 'ديكور أنيق وهادئ، ماتشا باردة، فطور صباحي وحلويات عصرية.',
                        dishNoteEn: 'Floral aesthetic lounge beloved for brunch, iced matcha & desserts.',
                    },
                    {
                        slug: 'casamia-caffe-tripoli',
                        dishNoteAr: 'كرواسون الفستق الطازج، قهوة مختصة، وجلسات راقية في بن عاشور.',
                        dishNoteEn: 'Pistachio croissants, specialty espresso & stylish Ben Ashour seating.',
                    },
                    {
                        slug: 'big-chefs-tripoli',
                        dishNoteAr: 'فطور تركي فاخر وجلسات عائلية ونسائية واسعة في السياحية.',
                        dishNoteEn: 'Spacious Turkish brasserie perfect for ladies’ breakfast & group lunches.',
                    },
                    {
                        slug: 'eeetwell-tripoli',
                        dishNoteAr: 'خيارات صحية متوازنة، سوشي طازج، سلطات وعصائر طبيعية.',
                        dishNoteEn: 'Healthy bowls, fresh salads, wraps & juices for wellness-minded outings.',
                    },
                ],
            },
            {
                id: 'desserts-shopping-malls-tripoli',
                headingAr: 'الحلويات المسائية وجولات التسوق العصرية في طرابلس',
                headingEn: 'Evening Desserts, Perfume Boutiques & Modern Mall Shopping in Tripoli',
                paragraphsAr: [
                    'في المساء، تجمع طرابلس بين متعة التسوق في المولات المكيفة وجلسات الشوكولاتة والحلويات. توفّر بوابة الأندلس في حي الأندلس وليبيا مول على طريق المطار خيارات متنوعة من الأزياء، العطور، الإكسسوارات ومناطق العائلة.',
                    'وبعد جولة التسوق، تتجه الصديقات والعائلات إلى ديب إن ديب على الواجهة البحرية بحي الأندلس لعشاق الشوكولاتة البلجيكية، أو إلى شوغر كافيه في بن عاشور للحلويات الخفيفة والمشروبات الباردة.',
                ],
                paragraphsEn: [
                    'By late afternoon and evening, Tripoli pairs relaxed indoor mall browsing with rich dessert lounges. Bawabat Al-Andalus and Libya Mall bring together fashion boutiques, perfumery, cosmetics, and family-friendly dining under one roof.',
                    'Wrap up a shopping trip with seaside Belgian chocolate crepes at Dip n Dip in Hay Al-Andalus or sweet treats and iced lattes at SUGAR Café in Ben Ashour.',
                ],
                proTipAr: 'أيام السبت إلى الأربعاء مساءً تكون المولات أكثر هدوءاً من زحمة مساء الخميس والجمعة.',
                proTipEn: 'Saturday through Wednesday evenings offer noticeably calmer shopping than busy Thursday and Friday nights.',
                tryAtPlaces: [
                    {
                        slug: 'bawabat-al-andalus-tripoli',
                        dishNoteAr: 'وجهة تسوق وعطور وأزياء راقية ومطاعم عائلية في قلب حي الأندلس.',
                        dishNoteEn: 'Upscale fashion, perfumes, and family dining in Hay Al-Andalus.',
                    },
                    {
                        slug: 'libya-mall-tripoli',
                        dishNoteAr: 'مول عائلي متكامل للتسوق والترفيه والمقاهي على طريق المطار.',
                        dishNoteEn: 'Comprehensive indoor shopping, fashion & café hub on Airport Road.',
                    },
                    {
                        slug: 'dip-n-dip-tripoli',
                        dishNoteAr: 'جلسة مسائية بحرية لعشاق الشوكولاتة والكريب والقهوة.',
                        dishNoteEn: 'Seaside Belgian chocolate crepes, waffles & evening coffee.',
                    },
                    {
                        slug: 'sugar-cafe-tripoli',
                        dishNoteAr: 'حلويات خفيفة ومشروبات باردة بأجواء شبابية أنيقة في بن عاشور.',
                        dishNoteEn: 'Modern dessert & iced coffee lounge in Ben Ashour.',
                    },
                ],
            },
            {
                id: 'benghazi-ladies-cafes-venezia',
                headingAr: 'أجمل جلسات السيدات والعائلات في بنغازي: شارع فينيسيا والفويهات',
                headingEn: 'Benghazi’s Best Ladies & Family Café Hangouts: Venezia Street & Fuwaihat',
                paragraphsAr: [
                    'تنبض مناطق شارع فينيسيا، ساحة فيوري (Fiori Square)، والفويهات في بنغازي بحياة مسائية عائلية وراقية. يوفّر مقهى ومطعم فينيسيا وبوز كافيه جلسات مريحة وعصرية للقاءات الصديقات والعائلات، إلى جانب سهرة هادئة حول نوافير ساحة فيوري ومطاعمها المتنوعة.',
                ],
                paragraphsEn: [
                    'In Benghazi, Venezia Street, Fiori Square, and Al-Fuwaihat set the gold standard for elegant family and ladies’ evenings — with Venesia Cafe and Pause Café offering stylish coffee, desserts, and welcoming seating.',
                ],
                proTipAr: 'قارني مؤشر القَدْر لمقاهي بنغازي وشاركي تجربتكِ حول جودة القهوة والخدمة والخصوصية العائلية.',
                proTipEn: 'Compare live Gader Index ratings for Benghazi cafés and leave your Tagdeer on seating comfort, service, and dessert quality.',
                tryAtPlaces: [
                    {
                        slug: 'venesia-cafe-benghazi',
                        dishNoteAr: 'مقهى ومطعم عائلي معروف في شارع فينيسيا للقهوة والحلويات والجلسات الراقية.',
                        dishNoteEn: 'Signature Venezia Street family-friendly café & dining lounge.',
                    },
                    {
                        slug: 'pause-cafe-benghazi',
                        dishNoteAr: 'قهوة مختصة وحلويات عصرية بأجواء هادئة في بنغازي.',
                        dishNoteEn: 'Calm modern café for specialty coffee & pastries in Benghazi.',
                    },
                ],
            },
        ],
        featuredPlaceSlugs: [
            'ella-cafe-tripoli',
            'casamia-caffe-tripoli',
            'big-chefs-tripoli',
            'eeetwell-tripoli',
            'bawabat-al-andalus-tripoli',
            'libya-mall-tripoli',
            'venesia-cafe-benghazi',
            'pause-cafe-benghazi',
        ],
        relatedGuideSlugs: ['best-ladies-salons-spas-boutiques-libya', 'best-cafes-tripoli', 'best-malls-hotels-family-libya'],
        faqs: [
            {
                qAr: 'ما هي أفضل المقاهي الهادئة والمناسبة للسيدات والعائلات في طرابلس؟',
                aAr: 'تحظى مقاهي إيلا كافيه، كازاميا كافيه في بن عاشور، بيغ شيفز في السياحية، شوغر كافيه، وإسبريسولاب على الكورنيش بإقبال واسع للجلسات النسائية والعائلية الراقية.',
                qEn: 'Which cafés in Tripoli are best for women, friends, and families?',
                aEn: 'Ella Café, Casamia Caffè (Ben Ashour), Big Chefs (Al-Siyahiya), SUGAR Café, and Espressolab Corniche are widely favored for stylish, comfortable women- and family-friendly seating.',
            },
            {
                qAr: 'أين يمكن الجمع بين التسوق والقهوة في مكان واحد بطرابلس؟',
                aAr: 'تتيح بوابة الأندلس في حي الأندلس، ليبيا مول على طريق المطار، وشارع قرقارش الجمع بسهولة بين التسوق للأزياء والعطور وجلسات القهوة والحلويات.',
                qEn: 'Where can women combine boutique shopping and coffee in one Tripoli trip?',
                aEn: 'Bawabat Al-Andalus (Hay Al-Andalus), Libya Mall (Airport Road), and Gargaresh Road pair fashion/perfume shopping directly with modern cafés and family dining.',
            },
        ],
    },
    {
        slug: 'libyan-bridal-guide-gold-souk-rida-preparations',
        category: 'women',
        featured: false,
        publishedAt: '2026-12-07',
        updatedAt: '2026-12-07',
        readMinutes: 7,
        coverImage: '/images/blog/libyan-bridal-gold-souk.jpg',
        coverAltAr: 'سوق الصياغة وسوق الذهب التاريخي في المدينة القديمة بطرابلس — تصوير المصوّر الليبي عبدالجواد الحسوني',
        coverAltEn: 'Historic Gold & Jewelry Souk (Souq Al-Siagha) in Tripoli’s Old City Medina — photographed by Libyan photographer Abdul-Jawad Elhusuni',
        photoCredit: {
            author: 'Abdul-Jawad Elhusuni',
            authorAr: 'المصوّر الليبي عبدالجواد الحسوني (Abdul-Jawad Elhusuni)',
            locationAr: 'سوق الصياغة وسوق الذهب، المدينة القديمة — طرابلس، ليبيا',
            locationEn: 'Souq Al-Siagha (Gold Souk), Old City Medina, Tripoli, Libya',
            license: 'CC BY-SA 3.0',
            licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
            sourceUrl: 'https://commons.wikimedia.org/wiki/File:Souq_el_Siagha_Tripoli_Libya.JPG',
            sourceLabel: 'Wikimedia Commons',
        },
        cityTagAr: 'العروس الليبية والتراث • طرابلس',
        cityTagEn: 'Libyan Bridal Heritage • Tripoli Medina',
        badgeAr: 'دليل العروس والتراث الليبي',
        badgeEn: 'Libyan Bridal & Heritage Style',
        titleAr: 'دليل العروس الليبية والتجهيز: من سوق الذهب والرداء التقليدي في المدينة القديمة إلى صالون العروس والضيافة',
        titleEn: 'The Libyan Bridal & Heritage Style Guide: Tripoli’s Gold Souk, Traditional Rida, Beauty Prep & Ceremonial Sweets',
        excerptAr: 'سواء كنتِ عروساً ليبية تخططين لجهازكِ خطوة بخطوة، أو زائرة تريد فهم جمال التراث النسائي الليبي — إليكِ الدليل الكامل لسوق المشير وسوق الصياغة، الرداء الطرابلسي المطرز، تحضير البشرة والسبا، وحلويات الضيافة الأصيلة.',
        excerptEn: 'Whether you are a Libyan bride planning your trousseau step by step or a traveler fascinated by North African heritage — discover Tripoli’s Gold Souk, hand-embroidered Rida textiles, bridal beauty prep, and ceremonial sweets.',
        seoTitleAr: 'دليل تجهيز العروس الليبية 2026: سوق الذهب وسوق المشير، الرداء الطرابلسي، الصالونات والحلويات | تقدير',
        seoTitleEn: 'Libyan Bridal & Gold Souk Guide (2026): Souq Al-Mushir, Traditional Rida, Beauty Prep & Sweets | Tagdeer',
        seoDescAr: 'كل ما تحتاجه العروس الليبية والزوار عن سوق المشير وسوق الصياغة (الذهب) في المدينة القديمة بطرابلس، الرداء الليبي التقليدي والمرتعشة، جدول العناية بالبشرة والسبا، وأعرق محلات حلويات المناسبات الليبية.',
        seoDescEn: 'Explore Libyan bridal traditions and shopping: Tripoli’s Souq Al-Mushir & Gold Souk, traditional embroidered Rida, bridal skincare & spa countdown, and iconic Tripolitan & Benghazi wedding sweets.',
        keywords: [
            'تجهيز العروس الليبية',
            'سوق المشير سوق الذهب طرابلس',
            'سوق الصياغة المدينة القديمة طرابلس',
            'الرداء الليبي الطرابلسي',
            'الزي الليبي التقليدي للعروس',
            'حلويات أعراس طرابلس وبنغازي',
            'سبا وتجهيز العروس طرابلس',
            'Libyan bridal traditions Rida',
            'Tripoli Gold Souk Souq Al Mushir',
            'Libyan wedding jewelry shopping',
            'traditional Libyan women dress',
        ],
        highlightsAr: [
            'يظل سوق المشير وسوق الصياغة في المدينة القديمة بطرابلس المرجع الأول للذهب الليبي التقليدي (المرتعشة، الدملج، الخلال، والشرتة).',
            'لأجمل إطلالة تقليدية بالرداء الحصيرة أو الفضي المطرز، زوري ورش النسيج والملابس التراثية في أزقة المدينة القديمة قبل الزفاف بشهرين.',
            'ابدئي خطة العناية بالبشرة والليزر قبل 3–6 أشهر، وخصّصي الأسبوع الأخير لجلسة استرخاء في سبا نسائي خاص.',
        ],
        highlightsEn: [
            'Souq Al-Mushir and Souq Al-Siagha in Tripoli’s Old City remain the heart of traditional Libyan bridal gold jewelry.',
            'For custom handwoven Libyan Rida and embroidered silver/gold ceremonial attire, visit Medina heritage tailors at least 6–8 weeks ahead.',
            'Begin dermatologist-led skincare 3–6 months before the wedding and reserve your final week for a private bridal spa ritual.',
        ],
        sections: [
            {
                id: 'souq-al-mushir-gold-and-rida',
                headingAr: 'سوق المشير وسوق الصياغة: قلب الذهب الليبي والرداء الطرابلسي',
                headingEn: 'Souq Al-Mushir & Souq Al-Siagha: Tripoli’s Iconic Gold & Rida District',
                paragraphsAr: [
                    'في قلب المدينة القديمة بطرابلس، تمتد أزقة سوق المشير وسوق الصياغة (سوق الذهب) التي شهدت تجهيز أجيال متعاقبة من العرائس الليبيات. هنا تتلألأ واجهات الصاغة بأطقم الذهب الليبي العريق مثل «المرتعشة»، «الدملج»، «الخلال»، و«الشرتة»، جنباً إلى جنب مع التصاميم الإيطالية والتركية الحديثة.',
                    'وعلى بُعد خطوات داخل السوق، تنتشر محلات الأقمشة الحريرية و«الرداء الليبي» المطرز بخيوط الفضة والذهب (رداء الحصيرة، رداء الكتان، والفرملة)، بالإضافة إلى سوق العطارة الذي يوفر البخور الليبي الأصيل وماء الزهر والعطور الشرقية للضيافة وليلة الحناء.',
                ],
                paragraphsEn: [
                    'Inside Tripoli’s walled Medina, Souq Al-Mushir and Souq Al-Siagha (the Gold Souk) have outfitted generations of Libyan brides. Gleaming shop windows display traditional heirloom gold pieces — from intricate Murtasha necklaces and Khilal brooches to contemporary Italian designs.',
                    'Steps away, heritage textile merchants showcase the iconic Libyan Rida (ceremonial handwoven silk wrap embroidered with silver and gold thread), alongside Souq Al-Attara’s fragrant bukhoor incense, orange-blossom water, and henna-night essentials.',
                ],
                proTipAr: 'نصيحة ذهبية عند شراء الذهب: تحققي دائماً من ختم العيار (18 أو 21 قيراط) واطلبي فاتورة مفصّلة بالوزن والمصنعية، وقارني بين أكثر من محل داخل سوق الصياغة.',
                proTipEn: 'Gold-buying tip: Always verify the hallmark (18K or 21K), compare craftsmanship charges across two or three shops in Souq Al-Siagha, and keep a detailed weight receipt.',
                tryAtPlaces: [
                    {
                        slug: 'souq-al-mushir-gold-souk-tripoli',
                        dishNoteAr: 'الذهب التقليدي والحديث، الرداء الطرابلسي المطرز، وتجهيزات ليلة الحناء.',
                        dishNoteEn: 'Traditional Libyan bridal gold, embroidered Rida textiles & Medina boutiques.',
                    },
                    {
                        slug: 'tripoli-old-city-medina',
                        dishNoteAr: 'سوق العطارة والبخور وماء الزهر والحرف التراثية الطرابلسية.',
                        dishNoteEn: 'Historic Souq Al-Attara spices, bukhoor incense & artisanal crafts.',
                    },
                ],
            },
            {
                id: 'bridal-beauty-skincare-countdown',
                headingAr: 'جدول العناية بالعروس: من عيادة البشرة إلى يوم السبا وصالون الزفاف',
                headingEn: 'The Bridal Beauty Countdown: Clinical Skincare, Private Spa & Wedding Makeup',
                paragraphsAr: [
                    'سرّ إشراقة العروس في ليلة السيرة والزفاف يبدأ مبكراً وليس في ليلة الحفل فقط. قبل 3 إلى 6 أشهر يُنصح بزيارة عيادة جلدية موثوقة لوضع برنامج متكامل للبشرة أو جلسات الليزر، ثم قبل أسبوعين تبدأ جلسات الهيدرا فيشل وعلاجات الشعر.',
                    'وفي الأيام الأخيرة قبل الزفاف، تختار الكثير من العرائس الليبيات وصديقاتهن قضاء يوم استرخاء خاص في فيلا سبا نسائية مثل فيلا سيلين، متبوعاً بباقة تجهيز العروس الكاملة في صالون متخصص مثل أيكونيك بن عاشور لضمان إطلالة راقية وثابتة طوال السهرة.',
                ],
                paragraphsEn: [
                    'A radiant bridal glow starts months before the henna night. Schedule dermatologist consultations and laser sessions 3–6 months out, transition to gentle HydraFacials and nourishing hair masks two weeks prior, and avoid trying harsh new treatments right before the big day.',
                    'During wedding week, gather bridesmaids for an intimate relaxation day at a private spa villa like Villa Celine, followed by full bridal hair and makeup prep at a trusted luxury studio like ICONIC in Ben Ashour.',
                ],
                proTipAr: 'لا تجرّبي أي تقشير كيميائي أو مستحضر جديد قوي قبل موعد الزفاف بأقل من أسبوعين لتجنّب أي تهيّج مفاجئ للبشرة.',
                proTipEn: 'Never introduce strong chemical peels or unfamiliar actives within 14 days of your wedding events to keep skin calm and glowing.',
                tryAtPlaces: [
                    {
                        slug: 'iconic-beauty-salon-spa-tripoli',
                        dishNoteAr: 'باقات تجهيز العروس (أساسية وVIP)، مكياج وشعر وهيد سبا في بن عاشور.',
                        dishNoteEn: 'Full bridal VIP packages, hair styling, head spa & makeup artistry.',
                    },
                    {
                        slug: 'villa-celine-ladies-spa-tripoli',
                        dishNoteAr: 'حجز فيلا سبا خاصة ليوم استرخاء العروس وصديقاتها بخصوصية تامة.',
                        dishNoteEn: 'Private spa villa bookings for bridal parties & pre-wedding relaxation.',
                    },
                    {
                        slug: 'cleopatra-beauty-clinic-tripoli',
                        dishNoteAr: 'برنامج تجهيز بشرة العروس قبل الزفاف بإشراف أطباء جلدية.',
                        dishNoteEn: 'Dermatologist-guided pre-wedding skincare & glow programs.',
                    },
                ],
            },
            {
                id: 'ceremonial-sweets-and-hosting',
                headingAr: 'حلويات الضيافة والمناسبات الليبية: اللمسة الفاخرة لكل فرح',
                headingEn: 'Ceremonial Libyan Wedding Sweets: Baklava, Maqroud & Heritage Confectionery',
                paragraphsAr: [
                    'تُعد صواني الحلويات الليبية الفاخرة باللوز والفستق — من المقروض والغريبة والكعك المالح والحلو إلى البقلاوة الطرابلسية والجزرية — عنوان الكرم في كل مناسبة وفرح ليبي.',
                    'لتجهيز ضيافة تشرّفكِ أمام ضيوفكِ، قارني تجارب العائلات ومؤشر القَدْر لأعرق بيوت الحلويات في طرابلس وبنغازي مثل حلويات نوح الحداد، حلويات العالم، وحلويات البيت الطرابلسي.',
                ],
                paragraphsEn: [
                    'Lavish platters of almond-and-pistachio pastries — maqroud, ghraiba, Tripolitan baklava, and heritage jazariyah — are the centerpiece of Libyan wedding hospitality.',
                    'Compare live community Tagdeer ratings before ordering large bridal trays from heritage confectioners such as Nouh Al-Haddad, Al-Aalam Sweets, and Al-Bayt Al-Tarabulsi.',
                ],
                proTipAr: 'احجزي طلبيات حلويات المناسبات قبل 10 أيام على الأقل واطلبي عينة تذوق طازجة قبل تأكيد الكمية الكبيرة.',
                proTipEn: 'Order ceremonial wedding sweet trays at least 10 days ahead and sample a fresh box before finalizing large quantities.',
                tryAtPlaces: [
                    {
                        slug: 'nouh-al-haddad-tripoli',
                        dishNoteAr: 'أشهر الجزرية الطرابلسية والحلويات التراثية الأصيلة في المدينة القديمة.',
                        dishNoteEn: 'Historic Old City confectioner famous for traditional Tripolitan sweets.',
                    },
                    {
                        slug: 'al-aalam-sweets-tripoli',
                        dishNoteAr: 'تشكيلات بقلاوة وحلويات مناسبات فاخرة للضيافة والأعراس.',
                        dishNoteEn: 'Signature Libyan baklava and ceremonial wedding pastry trays.',
                    },
                    {
                        slug: 'al-bayt-al-tarabulsi-tripoli',
                        dishNoteAr: 'حلويات ليبية تقليدية راقية بمذاق بيتي أصيل للمناسبات.',
                        dishNoteEn: 'Refined traditional Tripolitan sweets crafted for family celebrations.',
                    },
                ],
            },
        ],
        featuredPlaceSlugs: [
            'souq-al-mushir-gold-souk-tripoli',
            'tripoli-old-city-medina',
            'iconic-beauty-salon-spa-tripoli',
            'villa-celine-ladies-spa-tripoli',
            'cleopatra-beauty-clinic-tripoli',
            'nouh-al-haddad-tripoli',
        ],
        relatedGuideSlugs: ['best-gold-jewelry-stores-libya', 'best-ladies-salons-spas-boutiques-libya', 'best-sweets-bakeries-libya'],
        faqs: [
            {
                qAr: 'أين يقع سوق الذهب وسوق المشير لتجهيز العروس في طرابلس؟',
                aAr: 'يقع سوق المشير وسوق الصياغة (الذهب) مباشرةً داخل المدينة القديمة بطرابلس بجوار السرايا الحمراء وميدان الشهداء، ويضم عشرات محلات الذهب التقليدي والرداء الليبي والملابس التراثية.',
                qEn: 'Where is Tripoli’s Gold Souk for bridal jewelry and traditional Libyan Rida?',
                aEn: 'Souq Al-Mushir and Souq Al-Siagha (the Gold Souk) sit right inside Tripoli’s historic Old City Medina beside the Red Castle and Martyrs’ Square.',
            },
            {
                qAr: 'ما هو الرداء الليبي التقليدي الذي ترتديه العروس في ليبيا؟',
                aAr: 'الرداء الطرابلسي (مثل رداء الحصيرة أو الفضي أو الكتان) هو زي نسائي ليبي عريق منسوج بعناية ومطرّز بالخيوط الفضية والذهبية، تتألق به العروس الليبية في ليلة الحناء أو السيرة مع أطقم الذهب التراثية.',
                qEn: 'What is the traditional Libyan Rida worn by brides?',
                aEn: 'The Libyan Rida is an iconic handwoven ceremonial silk wrap embroidered with silver and gold threads, worn by Libyan brides alongside heirloom gold jewelry during henna nights and wedding celebrations.',
            },
        ],
    },
    // ── 13. LIBYA GOLD MARKETS & TRUSTED JEWELERS GUIDE ───────────────────────
    {
        slug: 'libya-gold-markets-jewelry-buying-guide',
        category: 'gold',
        featured: true,
        publishedAt: '2026-12-08',
        updatedAt: '2026-12-08',
        readMinutes: 7,
        coverImage: '/images/blog/gold-jewelry-libya.jpg',
        photoCredit: {
            author: 'A S M Jobaer',
            authorAr: 'المصوّر A S M Jobaer (Wikimedia Commons)',
            license: 'CC BY-SA 4.0',
            sourceUrl: 'https://commons.wikimedia.org/wiki/File:Gold_bangles_with_intricate_patterns_in_a_jewelry_display_Bangladesh_01.jpg',
        },
        heroAccent: 'gold',
        cityTagAr: 'طرابلس، بنغازي ومصراتة',
        cityTagEn: 'Tripoli, Benghazi & Misrata',
        titleAr: 'دليل أسواق الذهب والمجوهرات في ليبيا: كيف تشتري بثقة من سوق المشير إلى شارع 20؟',
        titleEn: 'Libya Gold Markets Guide: Where to Buy 18K & 21K Jewelry Safely in Tripoli, Benghazi & Misrata',
        excerptAr: 'خريطة شاملة لأشهر أسواق وصاغة الذهب في ليبيا — من عراقة سوق المشير وسوق الترك في طرابلس إلى سوق شارع 20 في بنغازي وسوق مصراتة، مع نصائح العيارات والمصنعية والفواتير.',
        excerptEn: 'Your complete buyer’s roadmap across Libya’s storied gold souks — from Tripoli’s Medina jewelers (est. 1958) and modern Gargaresh boutiques to Benghazi’s Sharee 20 and Misrata’s Gold Souk.',
        seoTitleAr: 'دليل أسواق ومحلات الذهب في ليبيا (طرابلس، بنغازي، مصراتة) 2026 | مدونة تقدير',
        seoTitleEn: 'Libya Gold Souks & Trusted Jewelers Guide 2026 | Tagdeer Editorial',
        seoDescAr: 'تعرف على أشهر أسواق ومحلات الذهب والمجوهرات في ليبيا: سوق المشير، مجوهرات أبوحجر، مجوهرات حمزة، سوق النافورة أبوسليم، شارع 20 بنغازي وسوق مصراتة وفق مؤشر القَدْر.',
        seoDescEn: 'Compare Tripoli, Benghazi, and Misrata gold markets, karat standards (18K vs 21K), and trusted jewelers on Tagdeer Libya.',
        keywords: [
            'أسواق الذهب في ليبيا',
            'سوق المشير للذهب',
            'أسعار والمصنعية ذهب طرابلس',
            'سوق الذهب بنغازي شارع 20',
            'محلات الذهب مصراتة',
            'Libya gold market guide',
            'Tripoli Gold Souk',
            'Abu Hajar Jewelry Libya',
            'Benghazi Sharee 20 gold',
        ],
        highlightsAr: [
            'أسواق الذهب في ليبيا أصبحت في قائمة وتصنيف مستقل كلياً عن دليل صالونات السيدات لتسهيل البحث والمقارنة.',
            'طرابلس تضم المثلث التاريخي في سوق المشير وسوق الترك (مثل مجوهرات أبوحجر منذ 1958 ومجوهرات حمزة) إلى جانب المجمعات الحديثة في أبوسليم وقرقارش.',
            'بنغازي ومصراتة تعتمدان على أسواق متخصصة مثل شارع 20 وسط بنغازي وشارع طرابلس في مصراتة للبيع والشراء والسبائك.',
        ],
        highlightsEn: [
            'Libya’s Gold & Jewelry stores now have a dedicated, independent Tagdeer category and directory separate from beauty & salon listings.',
            'Tripoli blends 60-year heritage houses inside Souq Al-Mushir & Souq Al-Turk with modern gold complexes in Abu Salim and Gargaresh.',
            'Benghazi’s Sharee 20 and Misrata’s Tripoli Street anchor eastern and central Libya’s bullion and bridal gold trade.',
        ],
        sections: [
            {
                id: 'tripoli-gold-triangle',
                headingAr: 'طرابلس: من أزقة سوق الصياغة العريقة إلى معارض أبوسليم وقرقارش',
                headingEn: 'Tripoli: From Historic Medina Craftsmanship to Modern Arcades',
                paragraphsAr: [
                    'يظل سوق المشير وسوق الصياغة وسوق الترك في المدينة القديمة بطرابلس الوجهة الأبرز للذهب الليبي التراثي وأطقم العرائس، حيث تحافظ بيوت عريقة مثل «مجوهرات أبوحجر» (تأسست 1958) و«مجوهرات حمزة» على إرث الصياغة الدقيقة للذهب عيار 18 و21 قيراط.',
                    'ولمن يفضلون سهولة المواقف والخيارات العصرية خارج الأسوار التاريخية، يوفر «سوق النافورة» في أبوسليم تجمّعاً متعدد المعارض لمقارنة الأسعار والمصنعية في دقائق، بينما تستقطب بوتيكات «شارع قرقارش» الباحثين عن التصاميم الأوروبية الحديثة وخواتم الألماس.',
                ],
                paragraphsEn: [
                    'Tripoli’s walled Old City — anchored by Souq Al-Mushir, Souq Al-Siagha, and Souq Al-Turk — remains the gold capital for bridal trousseaus and classic Libyan craftsmanship, led by multi-generational houses like Abu Hajar Jewelry (since 1958) and Hamza Jewelry.',
                    'Outside the Medina walls, shoppers seeking easier parking and fast price comparison gravitate toward Abu Salim’s Souq Al-Nafoura Gold Center or Gargaresh Street’s contemporary diamond and Italian gold boutiques.',
                ],
                proTipAr: 'عند شراء أطقم الذهب الثقيلة أو السبائك في ليبيا، اسأل عن سعر الغرام الصافي منفصلاً عن «المصنعية»، وتأكد من استلام فاتورة مكتوبة ومختومة.',
                proTipEn: 'When buying heavy gold sets or bars, ask the jeweler to break down the per-gram spot price separately from craftsmanship fees (Masna’iya) and secure a stamped itemized invoice.',
                tryAtPlaces: [
                    {
                        slug: 'souq-al-mushir-gold-souk-tripoli',
                        dishNoteAr: 'أشهر سوق تاريخي للذهب الليبي التراثي والعرائس في المدينة القديمة.',
                        dishNoteEn: 'Historic Old City epicenter for Libyan bridal sets & 18K/21K craft.',
                    },
                    {
                        slug: 'abu-hajar-jewelry-tripoli',
                        dishNoteAr: 'بيت مجوهرات عريق في سوق المشير منذ عام 1958 للذهب والألماس.',
                        dishNoteEn: 'Heritage Tripoli jeweler operating since 1958 in Souq Al-Mushir.',
                    },
                    {
                        slug: 'hamza-jewelry-tripoli',
                        dishNoteAr: 'تشكيلات ذهب عيار 18 و21 موثوقة في سوق الترك التاريخي.',
                        dishNoteEn: 'Trusted family storefront inside historic Souq Al-Turk.',
                    },
                    {
                        slug: 'souq-al-nafoura-gold-tripoli',
                        dishNoteAr: 'مجمع صاغة حديث في أبوسليم لمقارنة الأسعار والمصنعية بسهولة.',
                        dishNoteEn: 'Abu Salim multi-dealer arcade ideal for quick side-by-side comparison.',
                    },
                ],
            },
            {
                id: 'benghazi-misrata-gold-hubs',
                headingAr: 'بنغازي ومصراتة: مراكز تجارة الذهب في الشرق والوسط',
                headingEn: 'Benghazi & Misrata: Eastern & Central Libya’s Premier Souks',
                paragraphsAr: [
                    'في شرق ليبيا، يمثّل «سوق الذهب في شارع 20» وسط بنغازي المحور الرئيسي لتسعير وتداول الذهب، وتبرز فيه معارض معروفة مثل «مجوهرات أبناء التاورغي» التي تجمع بين الذهب الجديد والمستعمل المضمون مع قبول التحويلات المصرفية الحديثة.',
                    'أما في مصراتة، فيتركّز صاغة المدينة على امتداد «شارع طرابلس» و«شارع الإذاعة» حيث تتنافس المعارض في توفير تشكيلات الذهب التركي والإيطالي والخليجي لعموم المنطقة الوسطى.',
                ],
                paragraphsEn: [
                    'In eastern Libya, Benghazi’s bustling Sharee 20 Downtown Gold Souk serves as the city’s commercial benchmark for gold trading, complemented by trusted dealers like Abnaa Al-Tawerghi Jewelry offering transparent weighing and bank transfer options.',
                    'Central Libya’s commercial hub centers on Misrata’s Tripoli Street and Radio Street, lined with established jewelers stocking Turkish, Italian, Gulf, and traditional Libyan pieces.',
                ],
                tryAtPlaces: [
                    {
                        slug: 'gold-souk-sharee-20-benghazi',
                        dishNoteAr: 'السوق المركزي لتجارة الذهب والمجوهرات في شارع 20 ببنغازي.',
                        dishNoteEn: 'Benghazi’s core gold trading district downtown on Sharee 20.',
                    },
                    {
                        slug: 'abnaa-al-tawerghi-jewelry-benghazi',
                        dishNoteAr: 'بيع وشراء المصاغ الجديد والمستعمل المضمون مع دعم الدفع المصرفي.',
                        dishNoteEn: 'Known Benghazi dealer for inspected gold & digital payment support.',
                    },
                    {
                        slug: 'misrata-gold-jewelry-market',
                        dishNoteAr: 'المجمع التجاري الأبرز لصاغة الذهب في مصراتة على شارع طرابلس.',
                        dishNoteEn: 'Misrata’s primary gold & wedding jewelry corridor.',
                    },
                    {
                        slug: 'gargaresh-gold-jewelry-tripoli',
                        dishNoteAr: 'معارض المجوهرات العصرية وهدايا الألماس على طريق قرقارش.',
                        dishNoteEn: 'Contemporary jewelry boutiques along Tripoli’s Gargaresh Avenue.',
                    },
                ],
            },
        ],
        featuredPlaceSlugs: [
            'souq-al-mushir-gold-souk-tripoli',
            'abu-hajar-jewelry-tripoli',
            'hamza-jewelry-tripoli',
            'souq-al-nafoura-gold-tripoli',
            'gargaresh-gold-jewelry-tripoli',
            'gold-souk-sharee-20-benghazi',
            'abnaa-al-tawerghi-jewelry-benghazi',
            'misrata-gold-jewelry-market',
        ],
        relatedGuideSlugs: ['best-gold-jewelry-stores-libya', 'best-ladies-salons-spas-boutiques-libya'],
        faqs: [
            {
                qAr: 'ما الفرق بين الذهب الإيطالي والتركي والليبي في السوق؟',
                aAr: 'الذهب الإيطالي (عادة عيار 18) يتميز بالنعومة والتصاميم الهندسية العصرية، بينما يشتهر الذهب الليبي والتركي والليبي التراثي (غالباً عيار 21 أو 18) بمتانة الصياغة وأوزانه الأكبر المناسبة للعرائس والادخار.',
                qEn: 'What is the difference between Italian, Turkish, and traditional Libyan gold sold in souks?',
                aEn: 'Italian jewelry (usually 18K) is prized for lightweight contemporary links and fine finishes, whereas traditional Libyan and Turkish pieces (often 21K or 18K) feature heavier craftsmanship ideal for bridal heirlooms and value retention.',
            },
        ],
    },
    // ── 14. GYMS, FITNESS CLUBS & LADIES FITNESS STUDIOS IN LIBYA ────────────
    {
        slug: 'best-gyms-fitness-salons-clubs-libya-guide',
        category: 'fitness',
        featured: true,
        publishedAt: '2026-12-08',
        updatedAt: '2026-12-08',
        readMinutes: 6,
        coverImage: '/images/blog/gyms-fitness-libya.jpg',
        photoCredit: {
            author: 'Shixart1985',
            authorAr: 'المصوّر Shixart1985 (Wikimedia Commons)',
            license: 'CC BY 2.0',
            sourceUrl: 'https://commons.wikimedia.org/wiki/File:Fitness_equipment_in_a_modern_gym_with_various_machines_and_workout_space_during_the_morning_hours.jpg',
        },
        heroAccent: 'emerald',
        cityTagAr: 'طرابلس وبنغازي',
        cityTagEn: 'Tripoli & Benghazi',
        titleAr: 'دليل أفضل صالات الرياضة والجيم في ليبيا: من الأندية الفندقية إلى صالات السيدات',
        titleEn: 'Where to Work Out in Libya: Best Gyms, Strength Clubs & Ladies Fitness Studios (2026)',
        excerptAr: 'سواء كنت تبحث عن نادٍ صحي فندقي متكامل بمسبح وساونا، أو صالة حديد قوية في طرابلس، أو صالة لياقة وسبا بخصوصية تامة للسيدات في بنغازي — إليك قائمة تقدير الموثّقة.',
        excerptEn: 'From Corinthia’s 5-star Technogym & heated pool to serious lifting complexes in Tripoli and dedicated ladies-only fitness & pilates studios in Benghazi — explore Libya’s top gyms.',
        seoTitleAr: 'أفضل صالات الرياضة واللياقة البدنية في طرابلس وبنغازي 2026 | مدونة تقدير',
        seoTitleEn: 'Best Gyms & Fitness Salons in Tripoli & Benghazi Libya 2026 | Tagdeer',
        seoDescAr: 'استكشف دليل صالات الجيم في ليبيا: النادي الصحي كورنثيا، فلوريدا جيم، إليت فتنس، ماكس فت، أيرون جيم، نادي الشط، وسوبر ليدي وفور سيزونز للسيدات في بنغازي.',
        seoDescEn: 'Find the right gym in Libya: hotel health clubs, strength & bodybuilding gyms, functional training studios, and women-only fitness centers ranked by community Tagdeer.',
        keywords: [
            'أفضل جيم في طرابلس',
            'نادي رياضي نسائي بنغازي',
            'أسعار اشتراك الجيم ليبيا',
            'فلوريدا جيم طرابلس',
            'النادي الصحي كورنثيا طرابلس',
            'best gyms Tripoli Libya',
            'ladies fitness Benghazi',
            'Corinthia Tripoli gym',
            'MaxxFit Tripoli',
        ],
        highlightsAr: [
            'طرابلس تشهد طفرة في الصالات الحديثة المجهزة بأجهزة Technogym وLife Fitness في حي الأندلس وطريق المطار وباب البحر.',
            'الأندية الفندقية مثل كورنثيا توفر خياراً مثالياً للمسافرين ورجال الأعمال عبر المسبح الداخلي والساونا والجاكوزي.',
            'بنغازي تحتضن صالات مخصصة بالكامل للسيدات مثل «سوبر ليدي» و«فور سيزونز» تجمع اللياقة والبيلاتس والسبا.',
        ],
        highlightsEn: [
            'Tripoli’s gym scene now spans 5-star hotel wellness clubs, heavy bodybuilding halls on Airport Road, and structured boutique studios in Hay Al-Andalus.',
            'Visiting executives can book flexible day or weekly access at Corinthia Hotel Health Club without annual contracts.',
            'Benghazi features dedicated women-only fitness & spa studios (Super Lady and Four Seasons Ladies Gym) offering group classes in complete privacy.',
        ],
        sections: [
            {
                id: 'tripoli-gyms-and-hotel-clubs',
                headingAr: 'طرابلس: الأندية الفندقية وصالات القوة واللياقة الحديثة',
                headingEn: 'Tripoli: Luxury Hotel Clubs, Strength Halls & Boutique Studios',
                paragraphsAr: [
                    'إذا كنت تزور طرابلس في رحلة عمل أو تبحث عن تجربة متكاملة تشمل الأجهزة الحديثة والمسبح المدفأ والساونا، يتصدّر «النادي الصحي والسبا في فندق كورنثيا» القائمة في باب البحر.',
                    'أما للمقيمين وعشاق التمرين اليومي، فتوفر العاصمة طيفاً واسعاً من الصالات الشهيرة: مثل «فلوريدا جيم» ذي المساحة الواسعة على طريق المطار، و«إليت فتنس» و«ماكس فت» في محيط حي الأندلس وجرابة، إضافةً إلى «أيرون جيم» في الخضراء و«نادي الشط» في شارع الجمهورية و«بودي ستيشن».',
                ],
                paragraphsEn: [
                    'Travelers and executives staying downtown consistently choose the Corinthia Hotel Health Club & Spa for its Italian Technogym floor, heated indoor lap pool, sauna, and steam rooms.',
                    'Local lifters and daily athletes spread across established strength hubs like Florida Gym on Airport Road, clean boutique studios like Elite Fitness and MaxxFit near Hay Al-Andalus & Jaraba, Iron Gym in Al-Khadra, and central Al-Shatt Club Gym.',
                ],
                proTipAr: 'أغلب الصالات في ليبيا مزدحمة بين الساعة 5:00 و9:30 مساءً؛ أوقات الصباح وحتى الثانية ظهراً هي الأنسب للتمرين بهدوء أو لحصص السيدات الصباحية.',
                proTipEn: 'Peak hours in Libyan gyms run from 5:00 PM to 9:30 PM. Morning and early-afternoon slots offer quieter floors — and many Tripoli gyms dedicate late mornings exclusively to women.',
                tryAtPlaces: [
                    {
                        slug: 'corinthia-spa-gym-tripoli',
                        dishNoteAr: 'نادي فندقي 5 نجوم بمعدات تكنوجيم ومسبح داخلي مدفأ وساونا.',
                        dishNoteEn: '5-star Technogym studio, heated pool, sauna & guest day passes.',
                    },
                    {
                        slug: 'florida-gym-tripoli',
                        dishNoteAr: 'من أكبر صالات القوة وبناء الأجسام والكارديو على طريق المطار.',
                        dishNoteEn: 'Spacious Airport Road strength, bodybuilding & cardio landmark.',
                    },
                    {
                        slug: 'elite-fitness-tripoli',
                        dishNoteAr: 'نادي حديث في حي الأندلس للتدريب الشخصي واللياقة المنظمة.',
                        dishNoteEn: 'Clean, modern Hay Al-Andalus club focused on personal coaching.',
                    },
                    {
                        slug: 'maxfit-gym-tripoli',
                        dishNoteAr: 'أوزان حرة وتمارين وظيفية في قلب حي الأندلس وجرابة.',
                        dishNoteEn: 'Functional conditioning & free weights in central Tripoli.',
                    },
                ],
            },
            {
                id: 'ladies-and-benghazi-fitness',
                headingAr: 'بنغازي وصالات اللياقة والسبا الخاصة بالسيدات',
                headingEn: 'Benghazi Fitness & Dedicated Ladies-Only Workout Salons',
                paragraphsAr: [
                    'توفر بنغازي بيئة رياضية متكاملة للسيدات والرجال على حد سواء؛ حيث تشتهر منطقة الحدائق والأحياء السكنية بصالات نسائية مخصصة بخصوصية كاملة مثل «سوبر ليدي فتنس آند سبا» و«فور سيزونز ليديز جيم» التي تدمج تمارين الكارديو والزومبا والبيلاتس مع جلسات الاسترخاء.',
                    'كما يخدم «باور جيم بنغازي» متدربي القوة البدنية وبناء الأجسام في المدينة.',
                ],
                paragraphsEn: [
                    'Women seeking completely private workout studios in eastern Libya turn to Super Lady Fitness & Spa and Four Seasons Ladies Gym & Spa in Al-Hadayeq, where cardio zones, Zumba/Pilates classes, and spa recovery sit under one roof.',
                    'For men’s strength and heavy weight training, Power Gym Benghazi stands out as a dedicated local staple.',
                ],
                tryAtPlaces: [
                    {
                        slug: 'super-lady-gym-benghazi',
                        dishNoteAr: 'صالة نسائية متكاملة في بنغازي للتمارين الجماعية والأجهزة والسبا.',
                        dishNoteEn: 'Private ladies gym in Benghazi offering group classes & spa care.',
                    },
                    {
                        slug: 'four-seasons-ladies-gym-benghazi',
                        dishNoteAr: 'مركز بيلاتس ولياقة وعناية نسائية في منطقة الحدائق ببنغازي.',
                        dishNoteEn: 'Al-Hadayeq women-only pilates, toning & wellness lounge.',
                    },
                    {
                        slug: 'power-gym-benghazi',
                        dishNoteAr: 'صالة بناء أجسام وأوزان ثقيلة في بنغازي.',
                        dishNoteEn: 'Dedicated strength and bodybuilding facility in Benghazi.',
                    },
                    {
                        slug: 'iron-gym-tripoli',
                        dishNoteAr: 'وجهة تمارين القوة والأوزان الثقيلة في منطقة الخضراء بطرابلس.',
                        dishNoteEn: 'Al-Khadra lifting gym built for dedicated strength athletes.',
                    },
                ],
            },
        ],
        featuredPlaceSlugs: [
            'corinthia-spa-gym-tripoli',
            'florida-gym-tripoli',
            'elite-fitness-tripoli',
            'maxfit-gym-tripoli',
            'super-lady-gym-benghazi',
            'four-seasons-ladies-gym-benghazi',
        ],
        relatedGuideSlugs: ['best-gyms-fitness-clubs-libya', 'best-ladies-salons-spas-boutiques-libya'],
        faqs: [
            {
                qAr: 'ما هو متوسط أسعار الاشتراكات الشهرية في صالات الرياضة الليبية؟',
                aAr: 'تبدأ اشتراكات الصالات الشعبية والمتوسطة عادةً من نحو 100 إلى 200 دينار ليبي شهرياً، بينما تتراوح الصالات الحديثة ومراكز التدريب النسائية والسبا بين 200 و450 ديناراً، وترتفع في الأندية الفندقية ذات الخمس نجوم مثل كورنثيا.',
                qEn: 'What should I expect for monthly gym membership pricing in Libya?',
                aEn: 'Neighborhood gyms generally range from 100–200 LYD/month, modern multi-zone clubs and ladies wellness studios typically run 200–450 LYD/month, and 5-star hotel health clubs like Corinthia sit in the premium tier.',
            },
        ],
    },
    // ── 15. HOW TO RENT A CAR IN LIBYA (TOURIST & VISITOR ADVISORY) ─────────
    {
        slug: 'how-to-rent-a-car-libya-tourist-driving-guide',
        category: 'transport',
        featured: true,
        publishedAt: '2026-12-08',
        updatedAt: '2026-12-08',
        readMinutes: 8,
        coverImage: '/images/blog/rent-a-car-libya.jpg',
        photoCredit: {
            author: 'Nicolai Berntsen',
            authorAr: 'المصوّر Nicolai Berntsen (Unsplash / CC0)',
            license: 'CC0',
            sourceUrl: 'https://commons.wikimedia.org/wiki/File:Driving_a_Mercedes_(Unsplash).jpg',
        },
        heroAccent: 'blue',
        cityTagAr: 'مطار معيتيقة، طرابلس، بنغازي ومصراتة',
        cityTagEn: 'Mitiga Airport, Tripoli, Benghazi & Misrata',
        titleAr: 'كيف تستأجر سيارة في ليبيا؟ دليل السياح والزوار للشروط، المكاتب والقيادة 2026',
        titleEn: 'How to Rent a Car in Libya (2026): Where to Rent, Requirements & Tourist Road Tips',
        excerptAr: 'كل ما يحتاج الزائر والسائح معرفته قبل استئجار سيارة في ليبيا: الفروع العالمية في مطار معيتيقة وبنغازي، المكاتب المحلية الموثوقة، الرخصة الدولية، التأمين، وتوصيات السفر إلى لبدة وصبراتة.',
        excerptEn: 'A practical tourist handbook for renting a car in Libya: airport desks (SIXT & Europcar) vs. local offices in Tripoli & Misrata, IDP & passport rules, deposits, fuel costs, and coastal driving tips.',
        seoTitleAr: 'كيفية تأجير سيارة في ليبيا للسياح: الشروط وأفضل الشركات 2026 | مدونة تقدير',
        seoTitleEn: 'How to Rent a Car in Libya for Tourists (2026 Guide & Agencies) | Tagdeer',
        seoDescAr: 'تعرف على شروط استئجار سيارة في ليبيا: سيكست مطار معيتيقة وبنغازي، يوروبكار طرابلس، الرفاهية، الجميرة، القلعة والأجواد في مصراتة، مع تفاصيل الرخصة الدولية والتأمين والوقود.',
        seoDescEn: 'Step-by-step guide to renting a car in Libya: Mitiga Airport pickup, SIXT & Europcar vs. trusted local fleets, International Driving Permit rules, cash/card deposits, and safety tips.',
        keywords: [
            'كيف أستأجر سيارة في ليبيا',
            'تأجير سيارات مطار معيتيقة',
            'شروط استئجار سيارة في طرابلس',
            'شركات تأجير السيارات بنغازي ومصراتة',
            'القيادة للسياح في ليبيا',
            'how to rent a car in Libya',
            'Mitiga airport car rental',
            'SIXT Libya Tripoli Benghazi',
            'Libya tourist driving guide',
        ],
        highlightsAr: [
            'تتوفر الوكالات العالمية (SIXT في مطار معيتيقة وشارع جرابة وبنغازي، وEuropcar في طرابلس) بعقود قياسية للزوار الأجانب.',
            'للمسافر الأجنبي: يلزم جواز السفر بتأشيرة دخول سارية + رخصة قيادة دولية (IDP) + العمر 21–25 سنة فأكثر + مبلغ تأمين مسترد.',
            'الشركات المحلية مثل الرفاهية والجميرة في سوق الجمعة (قرب المطار) والقلعة والأجواد في مصراتة تمنح أسعاراً تنافسية ومرونة في التسليم.',
        ],
        highlightsEn: [
            'Global brands operate in Libya — notably SIXT (Mitiga Airport, Jaraba St., and Benghazi) and Europcar (Tripoli) — offering standardized visitor contracts.',
            'Tourists need a valid passport + visa, International Driving Permit (IDP) paired with home license, minimum age 21–25+, and a refundable deposit.',
            'Trusted local offices near Mitiga (Al-Rafahia, Al-Jumaira) and in Misrata (Al-Qalaa, Al-Ajwad) offer competitive daily rates and SUVs.',
        ],
        sections: [
            {
                id: 'where-to-rent-global-vs-local',
                headingAr: 'من أين تستأجر؟ الوكالات العالمية في المطار مقابل المكاتب المحلية',
                headingEn: 'Where to Rent: Airport International Desks vs. Trusted Local Fleets',
                paragraphsAr: [
                    'للزوار القادمين جواً أو رجال الأعمال الذين يفضلون عقوداً واضحة باللغتين الإنجليزية والعربية واستلاماً فورياً عند الوصول، تمثّل شركة «SIXT» (المتواجدة في مطار معيتيقة الدولي وشارع جرابة بطرابلس، وكذلك في شارع فينيسيا ببنغازي) وشركة «Europcar Libya» نقطة الانطلاق الأكثر راحة وتنظيماً.',
                    'أما إذا كنت تقيم لعدة أيام داخل طرابلس أو مصراتة وتبحث عن أسعار يومية أقل وخيارات متنوعة من سيارات السيدان أو الدفع الرباعي، فستجد مكاتب ليبية مرموقة مثل «شركة الرفاهية» و«الجميرة» في سوق الجمعة على بعد دقائق من مطار معيتيقة، و«كاتو» في طرابلس، بالإضافة إلى «القلعة» و«الأجواد» في مصراتة.',
                ],
                paragraphsEn: [
                    'International arrivals and corporate guests who prioritize standardized bilingual contracts, insurance coverage, and terminal convenience usually book with SIXT (operating at Mitiga Airport and Jaraba Street in Tripoli, plus Venezia Street in Benghazi) or Europcar Libya.',
                    'For extended stays or competitive local pricing, well-established Libyan agencies such as Al-Rafahia and Al-Jumaira in Souq Al-Juma (minutes from Mitiga Airport), Kato in Tripoli, and Al-Qalaa or Al-Ajwad in Misrata provide modern sedans and 4x4s with flexible city delivery.',
                ],
                proTipAr: 'احجز سيارة المطار مسبقاً قبل السفر بيومين على الأقل لتأكيد فئة السيارة وتفادي نفاد السيارات الأوتوماتيك في مواسم المؤتمرات والأعياد.',
                proTipEn: 'Reserve airport pickups at least 48 hours ahead — automatic sedans and SUVs book out quickly during trade fairs and holidays.',
                tryAtPlaces: [
                    {
                        slug: 'sixt-tripoli-mitiga-libya',
                        dishNoteAr: 'استلام مباشر من مطار معيتيقة وشارع جرابة بعقود دولية.',
                        dishNoteEn: 'Mitiga Airport & Jaraba St. branch with standardized visitor contracts.',
                    },
                    {
                        slug: 'sixt-benghazi-libya',
                        dishNoteAr: 'فرع سيكست الرسمي في طريق فينيسيا ببنغازي لخدمة شرق ليبيا.',
                        dishNoteEn: 'Official Benghazi agency on Venezia St. for business & coastal SUVs.',
                    },
                    {
                        slug: 'europcar-tripoli-libya',
                        dishNoteAr: 'تأجير سيارات مؤمّن بعقود يومية وشهرية في طرابلس.',
                        dishNoteEn: 'International Tripoli fleet for insured corporate & tourist hires.',
                    },
                    {
                        slug: 'al-rafahia-rent-a-car-tripoli',
                        dishNoteAr: 'مكتب موثوق في سوق الجمعة قرب مطار معيتيقة بأسعار تنافسية.',
                        dishNoteEn: 'Well-rated Souq Al-Juma local agency minutes from Mitiga Airport.',
                    },
                ],
            },
            {
                id: 'how-to-rent-requirements-and-tips',
                headingAr: 'كيف تستأجر خطوة بخطوة: المستندات، التأمين ونصائح القيادة في ليبيا',
                headingEn: 'How to Rent Step-by-Step: Documents, Deposits, Fuel & Coastal Road Tips',
                paragraphsAr: [
                    '١. الأوراق المطلوبة للسياح: جواز سفر ساري المفعول يحمل تأشيرة الدخول أو الإقامة، رخصة قيادة دولية (IDP) سارية مرفقة برخصة القيادة الوطنية، وأن يستوفي السائق السن القانوني (عادة 21–25 عاماً حسب فئة السيارة). للمواطنين والمقيمين يكفي غالباً إثبات الهوية ورخصة القيادة الليبية وضمان التعاقد المتفق عليه.',
                    '٢. الاستلام والفحص والوقود: التقط صوراً واضحة لهيكل السيارة والإطارات والزجاج ومستوى العداد عند الاستلام. أسعار الوقود في ليبيا من بين الأرخص عالمياً، وتعمل معظم سيارات التأجير بالبنزين عبر طرق ساحلية معبّدة تربط طرابلس بصبراتة (75 كم غرباً) والخمس/لبدة الكبرى ومصراتة (120–210 كم شرقاً).',
                    '٣. القيادة الذاتية أم مع سائق؟ القيادة الساحلية في النهار واضحة؛ لكن للرحلات الصحراوية (غدامس، جبال نفوسة، واو الناموس) أو للسياح الأجانب في الزيارات الأولى، نوصي بطلب سيارة مع سائق مرخّص عبر شركة التأجير أو دليل سياحي لتسهيل المسارات البعيدة.',
                ],
                paragraphsEn: [
                    '1. Required Documents: International travelers should bring their valid passport (with visa), an International Driving Permit (IDP) alongside their home license, and be aged 21–25+ depending on vehicle class. Be ready for a refundable security deposit (cash LYD/USD/EUR at local agencies, or card/cash guarantee at global offices).',
                    '2. Pickup Inspection & Fuel: Take time-stamped photos of body panels, tires, windshield, and fuel gauge before leaving the lot. Fuel in Libya is remarkably inexpensive, and paved coastal highways connect Tripoli straight west to Sabratha (75 km) and east to Leptis Magna (120 km) and Misrata (210 km).',
                    '3. Self-Drive vs. Chauffeur: Self-drive suits trips within Tripoli, Benghazi, and Misrata. For deep-south desert expeditions (Ghadames, Akakus) or first-time travelers heading across multiple regions, adding an agency-vetted driver keeps checkpoints and logistics effortless.',
                ],
                proTipAr: 'احتفظ دائماً بنسخة ورقية من عقد التأجير وإثبات التأمين وجواز السفر في متناول اليد أثناء القيادة بين المدن.',
                proTipEn: 'Always keep your physical rental agreement, insurance certificate, and passport (or stamped visa copy) inside the glovebox on intercity highways.',
                tryAtPlaces: [
                    {
                        slug: 'al-jumaira-rent-a-car-tripoli',
                        dishNoteAr: 'سيارات عائلية واقتصادية في سوق الجمعة بطرابلس.',
                        dishNoteEn: 'Clean economy & SUV options near Tripoli’s eastern corridor.',
                    },
                    {
                        slug: 'kato-rent-a-car-tripoli',
                        dishNoteAr: 'تأجير يومي وأسبوعي سريع الإجراءات في طرابلس.',
                        dishNoteEn: 'Quick daily & weekly rentals in Tripoli for returning visitors.',
                    },
                    {
                        slug: 'al-qalaa-rent-a-car-misrata',
                        dishNoteAr: 'تأجير سيارات في مصراتة للرحلات الساحلية والمنطقة الحرة.',
                        dishNoteEn: 'Top Misrata agency for business trips & Leptis Magna road excursions.',
                    },
                    {
                        slug: 'al-ajwad-rent-a-car-misrata',
                        dishNoteAr: 'أسطول مجهز وسط مصراتة للرحلات الطويلة بين المدن.',
                        dishNoteEn: 'Well-maintained central Misrata fleet built for coastal travel.',
                    },
                ],
            },
        ],
        featuredPlaceSlugs: [
            'sixt-tripoli-mitiga-libya',
            'sixt-benghazi-libya',
            'europcar-tripoli-libya',
            'al-rafahia-rent-a-car-tripoli',
            'al-qalaa-rent-a-car-misrata',
        ],
        relatedGuideSlugs: ['best-car-rental-companies-libya', 'libya-unesco-cultural-landmarks'],
        faqs: [
            {
                qAr: 'هل تعمل بطاقات الفيزا والماستركارد في مكاتب تأجير السيارات في ليبيا؟',
                aAr: 'لا تزال معظم المكاتب الليبية تعتمد على الدفع النقدي (بالدينار الليبي أو الدولار/اليورو حسب الاتفاق) أو البطاقات المصرفية المحلية، بينما تقبل بعض الفروع العالمية والشركات الكبرى حجوزات الشركات والدفع الدولي المسبق — لذا يُنصح بتأكيد طريقة الدفع والتأمين قبل الوصول.',
                qEn: 'Do car rental offices in Libya accept international credit cards?',
                aEn: 'Most local Libyan rental companies settle in cash (LYD or major foreign currency) or local bank cards, while international brands and corporate desks may arrange pre-authorized guarantees. Always confirm accepted deposit methods when booking.',
            },
            {
                qAr: 'هل يمكنني القيادة بالسيارة المستأجرة من طرابلس إلى لبدة الكبرى وصبراتة؟',
                aAr: 'نعم، تبعد صبراتة قرابة 75 كم غرب طرابلس، ولبدة الكبرى نحو 120 كم شرقها عبر الطريق الساحلي السريع، وهي رحلات يومية مريحة بالسيارة.',
                qEn: 'Can I drive a rental car from Tripoli to Sabratha or Leptis Magna?',
                aEn: 'Yes — Sabratha is roughly 75 km west of Tripoli and Leptis Magna is about 120 km east along the paved coastal highway, making both easy single-day drives.',
            },
        ],
    },
    ...LIBYA_OCCASION_POSTS,
];

export function getBlogPostBySlug(slug) {
    if (!slug) return null;
    const normalized = String(slug).trim().toLowerCase();
    return LIBYA_BLOG_POSTS.find((p) => p.slug === normalized) || null;
}

export function getRelatedBlogPosts(currentSlug, limit = 3) {
    const current = getBlogPostBySlug(currentSlug);
    const others = LIBYA_BLOG_POSTS.filter((p) => p.slug !== currentSlug);
    if (!current) return others.slice(0, limit);
    return others
        .sort((a, b) => {
            const aSame = a.category === current.category ? 1 : 0;
            const bSame = b.category === current.category ? 1 : 0;
            return bSame - aSame;
        })
        .slice(0, limit);
}

export function buildBlogIndexMetadata(lang = 'ar') {
    const siteUrl = getSiteUrl();
    const isAr = lang !== 'en';
    const baseUrl = `${siteUrl}/blog`;
    const selfCanonical = isAr ? baseUrl : `${baseUrl}?lang=en`;
    const title = isAr
        ? 'مدونة تقدير ليبيا — أدلة السياحة، أين تذهب في طرابلس وبنغازي، وعالم المرأة | تقدير'
        : 'Tagdeer Libya Journal — What to Do in Tripoli, Travel Guides, Food & Women’s Lifestyle | Tagdeer';
    const description = isAr
        ? 'مقالات وأدلة تحريرية فاخرة للزوار والسياح والمقيمين: أين تذهب في طرابلس، أفضل المطاعم والمقاهي والصالونات وسبا السيدات ومواقع اليونسكو في ليبيا مرتبطة بمؤشر القَدْر المباشر.'
        : 'Curated Libya travel, culinary & women’s lifestyle advisory: what to do in Tripoli, UNESCO landmarks, Libyan & international dining, specialty coffee walks, and top ladies’ salons & cafés backed by live Tagdeer ratings.';
    const ogImage = `${siteUrl}/images/blog/tripoli-old-city-guide.jpg`;

    return {
        title,
        description,
        keywords: [
            'مدونة تقدير ليبيا',
            'أين تذهب في طرابلس',
            'السياحة في ليبيا',
            'مواقع اليونسكو في ليبيا',
            'أفضل صالونات التجميل طرابلس وبنغازي',
            'أفضل مقاهي ومطاعم ليبيا',
            'Tagdeer Libya blog',
            'what to do in Tripoli Libya',
            'Libya travel guide 2026',
            'best beauty salons cafes Tripoli Benghazi',
        ],
        alternates: {
            canonical: selfCanonical,
            languages: {
                'ar-LY': baseUrl,
                ar: baseUrl,
                'en-LY': `${baseUrl}?lang=en`,
                en: `${baseUrl}?lang=en`,
                'x-default': baseUrl,
            },
        },
        openGraph: {
            title,
            description,
            url: selfCanonical,
            siteName: 'تقدير ليبيا | Tagdeer Libya',
            locale: isAr ? 'ar_LY' : 'en_US',
            alternateLocale: isAr ? ['en_US'] : ['ar_LY'],
            type: 'website',
            images: [{ url: ogImage, width: 1200, height: 630, alt: title }],
        },
        twitter: {
            card: 'summary_large_image',
            title,
            description,
            images: [ogImage],
        },
    };
}

export function buildBlogPostMetadata(post, lang = 'ar') {
    const siteUrl = getSiteUrl();
    const isAr = lang !== 'en';
    const baseUrl = `${siteUrl}/blog/${post.slug}`;
    const selfCanonical = isAr ? baseUrl : `${baseUrl}?lang=en`;
    const title = isAr ? post.seoTitleAr : post.seoTitleEn;
    const description = isAr ? post.seoDescAr : post.seoDescEn;
    const coverAbsolute = post.coverImage?.startsWith('http')
        ? post.coverImage
        : `${siteUrl}${post.coverImage}`;

    return {
        title,
        description,
        keywords: post.keywords,
        alternates: {
            canonical: selfCanonical,
            languages: {
                'ar-LY': baseUrl,
                ar: baseUrl,
                'en-LY': `${baseUrl}?lang=en`,
                en: `${baseUrl}?lang=en`,
                'x-default': baseUrl,
            },
        },
        openGraph: {
            title,
            description,
            url: selfCanonical,
            siteName: 'تقدير ليبيا | Tagdeer Libya',
            locale: isAr ? 'ar_LY' : 'en_US',
            alternateLocale: isAr ? ['en_US'] : ['ar_LY'],
            type: 'article',
            publishedTime: post.publishedAt,
            modifiedTime: post.updatedAt,
            images: [
                {
                    url: coverAbsolute,
                    width: 1400,
                    height: 788,
                    alt: isAr ? post.coverAltAr : post.coverAltEn,
                },
            ],
        },
        twitter: {
            card: 'summary_large_image',
            title,
            description,
            images: [coverAbsolute],
        },
        robots: { index: true, follow: true },
    };
}

export function buildBlogPostJsonLd(post, linkedPlaces = [], lang = 'ar') {
    const siteUrl = getSiteUrl();
    const isAr = lang !== 'en';
    const postUrl = isAr ? `${siteUrl}/blog/${post.slug}` : `${siteUrl}/blog/${post.slug}?lang=en`;
    const coverAbsolute = post.coverImage?.startsWith('http')
        ? post.coverImage
        : `${siteUrl}${post.coverImage}`;
    const geoInfo = getRegionGeoCoordinates(post.cityTagEn || post.cityTagAr || 'Libya');

    const totalWords = (post.sections || []).reduce((acc, s) => {
        const paras = isAr ? s.paragraphsAr : s.paragraphsEn;
        return acc + (paras || []).join(' ').split(/\s+/).filter(Boolean).length;
    }, 0);

    const imageObject = {
        '@type': 'ImageObject',
        url: coverAbsolute,
        width: 1400,
        height: 788,
        caption: isAr ? post.coverAltAr : post.coverAltEn,
        ...(post.photoCredit
            ? {
                  creditText: `${post.photoCredit.author} / ${post.photoCredit.sourceLabel} (${post.photoCredit.license})`,
                  creator: {
                      '@type': 'Person',
                      name: post.photoCredit.author,
                  },
                  license: post.photoCredit.licenseUrl || undefined,
                  acquireLicensePage: post.photoCredit.sourceUrl || undefined,
              }
            : {}),
    };

    const articleJsonLd = {
        '@context': 'https://schema.org',
        '@type': 'BlogPosting',
        '@id': `${postUrl}#article`,
        headline: isAr ? post.titleAr : post.titleEn,
        alternativeHeadline: isAr ? post.titleEn : post.titleAr,
        description: isAr ? post.seoDescAr : post.seoDescEn,
        articleSection: isAr ? post.badgeAr : post.badgeEn,
        image: imageObject,
        datePublished: post.publishedAt,
        dateModified: post.updatedAt,
        inLanguage: isAr ? 'ar-LY' : 'en',
        isAccessibleForFree: true,
        ...(totalWords > 0 ? { wordCount: totalWords } : {}),
        ...(post.readMinutes ? { timeRequired: `PT${post.readMinutes}M` } : {}),
        mainEntityOfPage: {
            '@type': 'WebPage',
            '@id': postUrl,
        },
        about: {
            '@type': 'Place',
            name: isAr ? geoInfo.nameAr : geoInfo.nameEn,
            address: {
                '@type': 'PostalAddress',
                addressCountry: 'LY',
            },
            geo: {
                '@type': 'GeoCoordinates',
                latitude: geoInfo.latitude,
                longitude: geoInfo.longitude,
            },
        },
        speakable: {
            '@type': 'SpeakableSpecification',
            cssSelector: ['h1', '#article-highlights', '#blog-faq-heading'],
        },
        author: {
            '@type': 'Organization',
            name: 'تقدير ليبيا | Tagdeer Editorial',
            url: siteUrl,
        },
        publisher: {
            '@type': 'Organization',
            '@id': `${siteUrl}/#organization`,
            name: 'تقدير ليبيا | Tagdeer Libya',
            url: siteUrl,
            logo: {
                '@type': 'ImageObject',
                url: `${siteUrl}/icon-512x512.png`,
                width: 512,
                height: 512,
            },
        },
        keywords: Array.isArray(post.keywords) ? post.keywords.join(', ') : undefined,
        ...(linkedPlaces.length > 0
            ? {
                  mentions: linkedPlaces.map((place) => ({
                      '@type': 'LocalBusiness',
                      name: isAr ? place.name : (place.englishName || place.name),
                      url: `${siteUrl}/b/${place.slug}${isAr ? '' : '?lang=en'}`,
                  })),
              }
            : {}),
    };

    const breadcrumbJsonLd = {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
            {
                '@type': 'ListItem',
                position: 1,
                name: isAr ? 'الرئيسية' : 'Home',
                item: siteUrl,
            },
            {
                '@type': 'ListItem',
                position: 2,
                name: isAr ? 'المدونة' : 'Blog',
                item: isAr ? `${siteUrl}/blog` : `${siteUrl}/blog?lang=en`,
            },
            {
                '@type': 'ListItem',
                position: 3,
                name: isAr ? post.titleAr : post.titleEn,
                item: postUrl,
            },
        ],
    };

    const faqJsonLd =
        Array.isArray(post.faqs) && post.faqs.length > 0
            ? {
                  '@context': 'https://schema.org',
                  '@type': 'FAQPage',
                  mainEntity: post.faqs.map((faq) => ({
                      '@type': 'Question',
                      name: isAr ? faq.qAr : faq.qEn,
                      acceptedAnswer: {
                          '@type': 'Answer',
                          text: isAr ? faq.aAr : faq.aEn,
                      },
                  })),
              }
            : null;

    return { articleJsonLd, breadcrumbJsonLd, faqJsonLd };
}
