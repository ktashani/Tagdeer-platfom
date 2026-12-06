import { getSiteUrl } from '@/lib/seo';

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
    { id: 'travel', ar: 'السياحة ودليل الزوار', en: 'Travel & Itineraries' },
    { id: 'essentials', ar: 'نصائح المسافرين', en: 'Visitor Essentials' },
    { id: 'dining', ar: 'المطبخ والمطاعم', en: 'Food & Seafood' },
    { id: 'coffee', ar: 'ثقافة القهوة', en: 'Café Culture' },
    { id: 'cities', ar: 'مدن ليبيا', en: 'City Escapes' },
    { id: 'lifestyle', ar: 'الفنادق والعائلة', en: 'Stay & Family' },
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
        coverAltAr: 'طبق كسكسي ليبي تقليدي باللحم والحمص والخضار والسلطة الطازجة',
        coverAltEn: 'Authentic traditional Libyan couscous with tender lamb, chickpeas, spiced sauce, and fresh salad',
        photoCredit: {
            author: 'HGGI 777',
            authorAr: 'HGGI 777 (Wiki Loves Africa — ليبيا)',
            locationAr: 'المطبخ الليبي الأصيل — ليبيا',
            locationEn: 'Authentic Libyan Cuisine, Libya',
            license: 'CC BY-SA 4.0',
            licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
            sourceUrl: 'https://commons.wikimedia.org/wiki/File:%D8%B7%D8%A8%D9%82_%D9%83%D8%B3%D9%83%D8%B3%D9%8A.jpg',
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
                    'وفي الشرق والوسط، لا تفوّت مطعم بالاس للمأكولات البحرية في منطقة الحدائق ببنغازي، ومطعم الربان في قصر أحمد بمصراتة لتجربة الأسماك المشوية على الفحم وثمار البحر الطازجة.',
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
        coverAltAr: 'طويسة شاهي ليبي بالرغوة على صينية تقليدية — رمز الضيافة والمقاهي في ليبيا',
        coverAltEn: 'Authentic frothy Libyan tea served on a traditional silver tray — iconic hospitality in Libya',
        photoCredit: {
            author: 'HGGI 777',
            authorAr: 'HGGI 777 (Wiki Loves Africa — ليبيا)',
            locationAr: 'الضيافة والمقاهي الليبية — ليبيا',
            locationEn: 'Libyan Tea & Café Hospitality, Libya',
            license: 'CC BY-SA 4.0',
            licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
            sourceUrl: 'https://commons.wikimedia.org/wiki/File:%D8%B7%D9%88%D9%8A%D8%B3%D8%A9_%D8%B4%D8%A7%D9%87%D9%8A.jpg',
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
                    'ولعشاق الأسماك والتسوق، لا تفوّت مطعم بالاس للمأكولات البحرية في الحدائق، ولتسوق العائلة يتصدر مول بنغازي على الطريق الدائري، مع خيارات إقامة مريحة مثل فندق أوزو وفندق توليب.',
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
        coverAltAr: 'فندق كورنثيا وأبراج طريق الشط والكورنيش في طرابلس، ليبيا',
        coverAltEn: 'Corinthia Hotel and coastal towers along Al-Shatt Corniche Road in Tripoli, Libya',
        photoCredit: {
            author: 'Jaw101ie',
            authorAr: 'Jaw101ie (ملكية عامة — Wikimedia Commons)',
            locationAr: 'فندق كورنثيا وأبراج طريق الشط — طرابلس',
            locationEn: 'Corinthia Hotel & Al-Shatt Corniche, Tripoli, Libya',
            license: 'Public Domain',
            licenseUrl: 'https://creativecommons.org/publicdomain/mark/1.0/',
            sourceUrl: 'https://commons.wikimedia.org/wiki/File:Tripoli_CBD.JPG',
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
    const canonical = `${siteUrl}/blog`;
    const title = isAr
        ? 'مدونة تقدير ليبيا — أدلة السياحة، أين تذهب في طرابلس وبنغازي، ونصائح الزوار | تقدير'
        : 'Tagdeer Libya Journal — What to Do in Tripoli, Travel Guides & Local Advisory | Tagdeer';
    const description = isAr
        ? 'مقالات وأدلة تحريرية فاخرة للزوار والسياح والمقيمين: أين تذهب في طرابلس، أفضل المطاعم والمقاهي والفنادق في ليبيا، ونصائح السفر العملية مرتبطة بمؤشر القَدْر المباشر.'
        : 'Curated Libya travel & lifestyle advisory: what to do in Tripoli, where to eat Libyan food & seafood, specialty coffee walks, Benghazi & Misrata guides, and practical first-timer tips backed by live Tagdeer ratings.';
    const ogImage = `${siteUrl}/images/blog/tripoli-old-city-guide.jpg`;

    return {
        title,
        description,
        alternates: {
            canonical,
            languages: {
                'ar-LY': canonical,
                'en-US': `${canonical}?lang=en`,
            },
        },
        openGraph: {
            title,
            description,
            url: canonical,
            siteName: 'تقدير | Tagdeer Libya',
            locale: isAr ? 'ar_LY' : 'en_US',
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
    const canonical = `${siteUrl}/blog/${post.slug}`;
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
            canonical,
            languages: {
                'ar-LY': canonical,
                'en-US': `${canonical}?lang=en`,
            },
        },
        openGraph: {
            title,
            description,
            url: canonical,
            siteName: 'تقدير | Tagdeer Libya',
            locale: isAr ? 'ar_LY' : 'en_US',
            type: 'article',
            publishedTime: post.publishedAt,
            modifiedTime: post.updatedAt,
            images: [
                {
                    url: coverAbsolute,
                    width: 1200,
                    height: 675,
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
    const postUrl = `${siteUrl}/blog/${post.slug}`;
    const coverAbsolute = post.coverImage?.startsWith('http')
        ? post.coverImage
        : `${siteUrl}${post.coverImage}`;

    const imageObject = {
        '@type': 'ImageObject',
        url: coverAbsolute,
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
        headline: isAr ? post.titleAr : post.titleEn,
        description: isAr ? post.seoDescAr : post.seoDescEn,
        image: imageObject,
        datePublished: post.publishedAt,
        dateModified: post.updatedAt,
        inLanguage: isAr ? 'ar-LY' : 'en',
        mainEntityOfPage: {
            '@type': 'WebPage',
            '@id': postUrl,
        },
        author: {
            '@type': 'Organization',
            name: 'تقدير ليبيا | Tagdeer Editorial',
            url: siteUrl,
        },
        publisher: {
            '@type': 'Organization',
            name: 'تقدير ليبيا | Tagdeer',
            url: siteUrl,
            logo: {
                '@type': 'ImageObject',
                url: `${siteUrl}/api/og?name=Tagdeer+Libya&region=Libya&category=Verified+Trust+Ledger`,
            },
        },
        keywords: Array.isArray(post.keywords) ? post.keywords.join(', ') : undefined,
        ...(linkedPlaces.length > 0
            ? {
                  mentions: linkedPlaces.map((place) => ({
                      '@type': 'LocalBusiness',
                      name: place.name,
                      url: `${siteUrl}/b/${place.slug}`,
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
                item: `${siteUrl}/blog`,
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
