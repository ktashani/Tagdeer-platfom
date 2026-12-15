/**
 * Canonical Libyan SEO Taxonomy for Tagdeer programmatic hubs,
 * localized titles/descriptions, breadcrumbs, and Schema.org types.
 */

export const SEO_REGIONS = [
    {
        slug: 'libya',
        dbValues: null, // Matches all regions
        ar: 'ليبيا',
        arIn: 'في ليبيا',
        en: 'Libya',
        enIn: 'in Libya',
        introAr: 'دليل الثقة الشامل لأبرز الشركات، المصحات، المصارف، وشركات الشحن والخدمات في ليبيا مرتّبة حسب مؤشر القَدْر وتجارب المجتمع الموثّقة.',
        introEn: 'The verified trust ledger of top companies, clinics, banks, shipping services, and businesses across Libya ranked by Gader Index.',
    },
    {
        slug: 'tripoli',
        dbValues: ['Tripoli', 'طرابلس'],
        ar: 'طرابلس',
        arIn: 'في طرابلس',
        en: 'Tripoli',
        enIn: 'in Tripoli',
        introAr: 'اكتشف تقييمات وتجارب سكان طرابلس لأشهر المصحات الخاصة، الشركات، المولات، والمطاعم في حي الأندلس، بن عاشور، قرقارش، والسياحية عبر مؤشر القَدْر.',
        introEn: 'Explore real community evaluations and Gader Index scores for top clinics, companies, malls, and services across Tripoli, Libya.',
    },
    {
        slug: 'benghazi',
        dbValues: ['Benghazi', 'بنغازي'],
        ar: 'بنغازي',
        arIn: 'في بنغازي',
        en: 'Benghazi',
        enIn: 'in Benghazi',
        introAr: 'تعرّف على أعلى الأنشطة والمصحات والمولات والشركات قدراً في بنغازي بناءً على تجارب حقيقية وموثّقة من سكان الفويهات، فينيسيا، والكيش.',
        introEn: 'Discover the highest-trust clinics, malls, hospitality, and service providers in Benghazi based on verified Tagdeer logs.',
    },
    {
        slug: 'misrata',
        dbValues: ['Misrata', 'مصراتة'],
        ar: 'مصراتة',
        arIn: 'في مصراتة',
        en: 'Misrata',
        enIn: 'in Misrata',
        introAr: 'دليل التقييمات الموثّق لأبرز المستشفيات التخصصية، الشركات التجارية، والخدمات في مصراتة حسب مؤشر القَدْر.',
        introEn: 'Verified community evaluations and Gader Index scores for leading hospitals, commercial companies, and services in Misrata.',
    },
];

export const SEO_CATEGORIES = [
    {
        slug: 'healthcare',
        dbValues: ['Healthcare', 'Pharmacy', 'Health', 'المصحات والعيادات', 'الرعاية الصحية'],
        ar: 'المصحات والعيادات',
        arSingular: 'مصحة أو عيادة',
        en: 'Hospitals & Clinics',
        schemaType: 'MedicalClinic',
        introAr: 'قارن بين أبرز المصحات الخاصة والمستشفيات التخصصية والمختبرات حسب تجارب المرضى والمراجعين ومؤشر القَدْر قبل الحجز.',
        introEn: 'Compare private hospitals, polyclinics, and medical labs using real patient Tagdeer evaluations and Gader Index.',
    },
    {
        slug: 'telecom',
        dbValues: ['Tech & Telecommunication', 'Telecom', 'الاتصالات والإنترنت'],
        ar: 'شركات الاتصالات والإنترنت',
        arSingular: 'شركة اتصالات وإنترنت',
        en: 'Telecom & Fiber ISPs',
        schemaType: 'Organization',
        introAr: 'تابع تقييمات المشتركين وتجاربهم الفعلية مع شبكات الهاتف المحمول ومزودي الإنترنت والألياف البصرية (الفايبر) ومؤشر القَدْر لكل مزوّد.',
        introEn: 'Check real subscriber feedback and Gader Index ratings for Libyan mobile carriers and fiber ISP providers.',
    },
    {
        slug: 'banks-fintech',
        dbValues: ['Banking & Finance', 'Services', 'المصارف والدفع الإلكتروني'],
        ar: 'المصارف وتطبيقات الدفع الإلكتروني',
        arSingular: 'مصرف أو خدمة دفع إلكتروني',
        en: 'Banks & Fintech Apps',
        schemaType: 'BankOrCreditUnion',
        introAr: 'اطلع على تجارب العملاء مع المصارف التجارية وتطبيقات الدفع الإلكتروني والمحافظ المالية الرقمية من حيث السرعة والموثوقية وخدمة العملاء.',
        introEn: 'See verified customer experiences with commercial banks, digital wallets, and e-payment gateways across Libya.',
    },
    {
        slug: 'shipping',
        dbValues: ['Delivery & Shipping', 'Shipping', 'الشحن والتوصيل'],
        ar: 'شركات الشحن والتوصيل',
        arSingular: 'شركة شحن وتوصيل',
        en: 'Delivery & Shipping',
        schemaType: 'LocalBusiness',
        introAr: 'اعرف أسرع وأكثر شركات الشحن الداخلي والدولي وتطبيقات التوصيل موثوقية بناءً على تجارب حقيقية في الالتزام بالمواعيد وسلامة الطرود.',
        introEn: 'Find reliable local couriers, international freight forwarders, and delivery apps rated by real customers.',
    },
    {
        slug: 'travel',
        dbValues: ['Travel', 'الطيران والفنادق والسفر'],
        ar: 'شركات الطيران والفنادق والسفر',
        arSingular: 'شركة طيران أو فندق',
        en: 'Airlines, Hotels & Travel',
        schemaType: 'TravelAgency',
        introAr: 'تقييمات المسافرين وتجاربهم مع شركات الطيران الليبية والفنادق ووكالات السفر من حيث الالتزام بالمواعيد وجودة الضيافة.',
        introEn: 'Traveler evaluations and Gader Index scores for Libyan airlines, flagship hotels, and travel agencies.',
    },
    {
        slug: 'shopping',
        dbValues: ['Fashion & Retail', 'Retail', 'Supermarket', 'Electronics', 'المولات والمتاجر'],
        ar: 'المولات والمتاجر والتسوق الإلكتروني',
        arSingular: 'مول أو متجر',
        en: 'Malls, Retail & E-Commerce',
        schemaType: 'Store',
        introAr: 'دليل المولات الكبرى، المتاجر الإلكترونية، ومحلات الإلكترونيات والأسواق الموثّقة بناءً على آراء المتسوقين وتجارب ما بعد البيع.',
        introEn: 'Browse major malls, online marketplaces, and electronics stores ranked by verified shopper experiences.',
    },
    {
        slug: 'restaurants',
        dbValues: ['Café & Restaurants', 'Cafes', 'Restaurants', 'Bakery', 'Sweets', 'Food & Beverage', 'المطاعم والمقاهي'],
        ar: 'المطاعم والمقاهي والحلويات',
        arSingular: 'مطعم أو مقهى',
        en: 'Restaurants & Cafés',
        schemaType: 'Restaurant',
        introAr: 'اكتشف أعلى المطاعم والمقاهي ومحلات الحلويات قدراً حسب جودة الطعام، النظافة، وسرعة الخدمة بتقييمات موثّقة.',
        introEn: 'Discover top restaurants, specialty cafés, and bakeries ranked by authentic local Tagdeer evaluations.',
    },
    {
        slug: 'automotive',
        dbValues: ['Automotive', 'السيارات والصيانة'],
        ar: 'السيارات ومراكز الصيانة',
        arSingular: 'مركز سيارات وصيانة',
        en: 'Automotive & Repair',
        schemaType: 'AutoRepair',
        introAr: 'تقييمات السائقين لأفضل ورش الصيانة، قطع الغيار، ومعارض السيارات الموثّقة.',
        introEn: 'Driver evaluations for trusted mechanics, auto parts suppliers, and dealerships.',
    },
    {
        slug: 'education',
        dbValues: ['Education', 'التعليم والتدريب'],
        ar: 'التعليم ومراكز التدريب',
        arSingular: 'مركز تعليمي أو تدريبي',
        en: 'Education & Training',
        schemaType: 'EducationalOrganization',
        introAr: 'آراء الطلاب وأولياء الأمور في الجامعات الخاصة، المعاهد، ومراكز اللغات والتدريب.',
        introEn: 'Student and parent evaluations for private institutes, language centers, and academies.',
    },
    {
        slug: 'landmarks',
        dbValues: ['Tourism & Landmarks', 'Landmarks', 'المعالم السياحية والتراثية', 'معالم سياحية وتراثية'],
        ar: 'المعالم السياحية والتراثية (اليونسكو)',
        arSingular: 'معلم سياحي أو تراثي',
        en: 'Tourist Landmarks & UNESCO Heritage',
        schemaType: 'TouristAttraction',
        introAr: 'استكشف أبرز المعالم السياحية ومواقع التراث العالمي المسجّلة في اليونسكو في ليبيا (لبدة الكبرى، صبراتة، شحات، غدامس، أكاكوس، والسرايا الحمراء) مرتّبة حسب تجارب الزوار ومؤشر القَدْر مع روابط الوصول المباشر.',
        introEn: 'Explore Libya’s UNESCO World Heritage Sites and iconic tourist landmarks (Leptis Magna, Sabratha, Cyrene, Ghadames, Tadrart Acacus, Tripoli’s Red Castle) with live visitor Tagdeer and direct Google Maps navigation.',
    },
    {
        slug: 'beauty-wellness',
        dbValues: ['Beauty & Salon', 'Beauty & Wellness', 'Spa', 'تجميل وصالونات', 'الجمال والعناية والسبا'],
        ar: 'صالونات التجميل والسبا والعناية بالبشرة',
        arSingular: 'صالون تجميل أو عيادة عناية بالبشرة',
        en: 'Beauty Salons, Ladies Spas & Skincare',
        schemaType: 'BeautySalon',
        introAr: 'تصفّحي تقييمات وتجارب السيدات لأفضل صالونات التجميل، مكياج العرائس، سبا السيدات، وعيادات الجلدية والليزر والعناية بالبشرة في طرابلس وبنغازي وليبيا عبر مؤشر القَدْر الموثّق.',
        introEn: 'Browse verified women’s community Tagdeer evaluations and Gader Index rankings for ladies-only beauty salons, bridal makeup studios, private wellness spas, and dermatology clinics across Tripoli, Benghazi, and Libya.',
    },
    {
        slug: 'gold-jewelry',
        dbValues: ['Gold & Jewelry', 'Jewelry', 'Gold', 'الذهب والمجوهرات', 'مجوهرات'],
        ar: 'أسواق الذهب ومحلات المجوهرات',
        arSingular: 'محل ذهب ومجوهرات',
        en: 'Gold Markets & Jewelry Stores',
        schemaType: 'JewelryStore',
        introAr: 'دليل الثقة لأشهر أسواق الذهب ومحلات المجوهرات في ليبيا (سوق المشير وسوق الترك والنافورة وقرقارش في طرابلس، وشارع عشرين في بنغازي، وشارع طرابلس في مصراتة) عبر مؤشر القَدْر.',
        introEn: 'Browse verified community evaluations and Gader Index scores for Libya’s renowned gold souks and jewelry houses across Tripoli, Benghazi, and Misrata.',
    },
    {
        slug: 'gyms-fitness',
        dbValues: ['Gyms & Fitness', 'Gym', 'Fitness', 'Sports Club', 'صالات الرياضة واللياقة', 'نوادي رياضية'],
        ar: 'الصالات الرياضية (الجيم) ونوادي اللياقة',
        arSingular: 'صالة رياضية أو نادي لياقة',
        en: 'Gyms, Fitness Salons & Health Clubs',
        schemaType: 'ExerciseGym',
        introAr: 'قارن واختر أفضل صالات الجيم، النوادي الصحية، ونوادي اللياقة النسائية والرجالية في طرابلس وبنغازي ومصراتة حسب النظافة وجودة الأجهزة وتجارب المشتركين.',
        introEn: 'Compare Tripoli, Benghazi, and Misrata’s top gyms, luxury hotel health clubs, bodybuilding studios, and ladies-only fitness centers via verified Gader Index scores.',
    },
    {
        slug: 'car-rental',
        dbValues: ['Car Rental', 'Rent a Car', 'تأجير السيارات', 'تأجير سيارات'],
        ar: 'شركات ومكاتب تأجير السيارات',
        arSingular: 'شركة أو مكتب تأجير سيارات',
        en: 'Car Rental Agencies (Rent-a-Car)',
        schemaType: 'AutoRental',
        introAr: 'دليل شركات ومكاتب تأجير السيارات في طرابلس ومطار معيتيقة وبنغازي ومصراتة — قارن جودة الأسطول، التأمين، وخدمة الزوار قبل الحجز.',
        introEn: 'Compare verified international and local car rental agencies in Tripoli (Mitiga Airport), Benghazi, and Misrata before booking your rental vehicle in Libya.',
    },
    {
        slug: 'wedding-halls',
        dbValues: ['Wedding Halls', 'Wedding Hall', 'Event Halls', 'Event Venue', 'قاعات الأفراح', 'قاعات افراح', 'قاعة أفراح', 'قاعات المناسبات', 'صالات الأفراح'],
        ar: 'قاعات الأفراح والمناسبات',
        arSingular: 'قاعة أفراح ومناسبات',
        en: 'Wedding & Event Halls',
        schemaType: 'EventVenue',
        introAr: 'قارن قاعات الأفراح والمناسبات في طرابلس وبنغازي ومصراتة من خلال تجارب العرسان والعائلات: السعة، قسم النساء، المولّد والتكييف، الضيافة، والالتزام بالعقد.',
        introEn: 'Compare wedding and event halls in Tripoli, Benghazi and Misrata through the experiences of couples and families: capacity, women’s section, generator and air conditioning, catering, and sticking to the contract.',
    },
];

const EXTRA_REGION_LABELS = [
    { slug: 'libya', dbValues: ['Al-Khums', 'Khoms', 'الخمس'], ar: 'الخمس', arIn: 'في الخمس', en: 'Al-Khums', enIn: 'in Al-Khums' },
    { slug: 'libya', dbValues: ['Sabratha', 'صبراتة'], ar: 'صبراتة', arIn: 'في صبراتة', en: 'Sabratha', enIn: 'in Sabratha' },
    { slug: 'libya', dbValues: ['Ghadames', 'غدامس'], ar: 'غدامس', arIn: 'في غدامس', en: 'Ghadames', enIn: 'in Ghadames' },
    { slug: 'libya', dbValues: ['Al-Bayda', 'Shahat', 'البيضاء', 'شحات', 'الجبل الأخضر'], ar: 'الجبل الأخضر (شحات)', arIn: 'في الجبل الأخضر', en: 'Al-Bayda / Green Mountain', enIn: 'in Al-Bayda' },
    { slug: 'libya', dbValues: ['Ghat', 'Acacus', 'غات'], ar: 'غات (أكاكوس)', arIn: 'في غات', en: 'Ghat / Acacus', enIn: 'in Ghat' },
    { slug: 'libya', dbValues: ['Ubari', 'Awbari', 'أوباري'], ar: 'أوباري (فزان)', arIn: 'في أوباري', en: 'Ubari / Fezzan', enIn: 'in Ubari' },
];

export function resolveRegionBySlug(slug) {
    if (!slug) return null;
    const normalized = String(slug).trim().toLowerCase();
    return SEO_REGIONS.find((r) => r.slug === normalized) || null;
}

export function resolveRegionByDbName(name) {
    if (!name) return SEO_REGIONS[0];
    const normalized = String(name).trim().toLowerCase();
    const matchedPrimary = SEO_REGIONS.find(
        (r) =>
            r.slug === normalized ||
            r.en.toLowerCase() === normalized ||
            r.ar === name ||
            (Array.isArray(r.dbValues) && r.dbValues.some((v) => v.toLowerCase() === normalized))
    );
    if (matchedPrimary) return matchedPrimary;

    const matchedExtra = EXTRA_REGION_LABELS.find(
        (r) =>
            r.en.toLowerCase() === normalized ||
            r.ar === name ||
            r.dbValues.some((v) => v.toLowerCase() === normalized)
    );
    if (matchedExtra) return matchedExtra;

    return {
        slug: 'libya',
        dbValues: [name],
        ar: name,
        arIn: `في ${name}`,
        en: name,
        enIn: `in ${name}`,
    };
}

export function resolveCategoryBySlug(slug) {
    if (!slug) return null;
    const normalized = String(slug).trim().toLowerCase();
    return SEO_CATEGORIES.find((c) => c.slug === normalized) || null;
}

export function resolveCategoryByDbName(name) {
    if (!name) return null;
    const normalized = String(name).trim().toLowerCase();
    return (
        SEO_CATEGORIES.find(
            (c) =>
                c.slug === normalized ||
                c.ar === name ||
                c.dbValues.some((v) => v.toLowerCase() === normalized)
        ) || null
    );
}

export function getSchemaTypeForBusiness(business) {
    const categoryName = String(business?.category || '').trim();
    const bizName = String(business?.name || '').toLowerCase();

    if (!categoryName) return 'LocalBusiness';

    // High-precision overrides by entity keywords
    if (
        categoryName.toLowerCase() === 'tourism & landmarks' ||
        /لبدة|صبراتة|قورينا|شحات|غدامس|أكاكوس|السرايا الحمراء|قوس ماركوس|أبولونيا|بحيرات أوباري|leptis|sabratha|cyrene|ghadames|acacus|red castle|arch of marcus|apollonia|ubari lakes|unesco/i.test(bizName)
    ) {
        return 'TouristAttraction';
    }
    if (/فندق|hotel|radisson|corinthia|tolip|uzu/i.test(bizName) && !/جيم|سبا|health club|gym/i.test(bizName)) return 'Hotel';
    if (/طيران|خطوط|airlines|airways|air|fly oya|medsky/i.test(bizName)) return 'Airline';
    if (/تأجير|rent a car|sixt|europcar|الرفاهية لتأجير|الجميرا لتأجير|كاتو لتأجير|القلعة لتأجير|الأجواد لتأجير/i.test(bizName) || categoryName.toLowerCase() === 'car rental') return 'AutoRental';
    if (/جيم|لياقة|فتنس|صالة|نادي|gym|fitness|body station|maxfit|power gym|super lady/i.test(bizName) || categoryName.toLowerCase() === 'gyms & fitness') return 'ExerciseGym';
    if (/ذهب|مجوهرات|صياغة|jewelry|jeweler|gold souk/i.test(bizName) || categoryName.toLowerCase() === 'gold & jewelry') return 'JewelryStore';
    if (/مستشفى|hospital/i.test(bizName)) return 'Hospital';
    if (/سبا|spa|فيلا سيلين/i.test(bizName) && !/صالون|salon/i.test(bizName)) return 'DaySpa';
    if (/عيادة|جلدية|تجميل طبي|dermatology|beauty clinic|كلينك|لاروز|ديرميكا|سيف التجميلية/i.test(bizName)) return 'MedicalClinic';
    if (/صالون|salon|beauty|microblading|العناية الطبية بالبشرة/i.test(bizName) || categoryName.toLowerCase() === 'beauty & salon') return 'BeautySalon';
    if (/مول|mall/i.test(bizName)) return 'ShoppingCenter';
    if (/صيدلية|pharmacy/i.test(bizName) || categoryName.toLowerCase() === 'pharmacy') return 'Pharmacy';
    if (/مقهى|كافيه|cafe|coffee|espresso/i.test(bizName)) return 'CafeOrCoffeeShop';

    const matched = resolveCategoryByDbName(categoryName);
    return matched?.schemaType || 'LocalBusiness';
}

const REGION_GEO_MAP = {
    tripoli: { latitude: 32.8872, longitude: 13.1913, nameAr: 'طرابلس، ليبيا', nameEn: 'Tripoli, Libya' },
    benghazi: { latitude: 32.1194, longitude: 20.0868, nameAr: 'بنغازي، ليبيا', nameEn: 'Benghazi, Libya' },
    misrata: { latitude: 32.3754, longitude: 15.0925, nameAr: 'مصراتة، ليبيا', nameEn: 'Misrata, Libya' },
    sabratha: { latitude: 32.8053, longitude: 12.4847, nameAr: 'صبراتة، ليبيا', nameEn: 'Sabratha, Libya' },
    'al-khums': { latitude: 32.6392, longitude: 14.2906, nameAr: 'لبدة الكبرى، الخمس، ليبيا', nameEn: 'Leptis Magna, Al-Khums, Libya' },
    ghadames: { latitude: 30.1337, longitude: 9.5007, nameAr: 'غدامس، ليبيا', nameEn: 'Ghadames, Libya' },
    shahat: { latitude: 32.8256, longitude: 21.8579, nameAr: 'شحات (قورينا)، الجبل الأخضر، ليبيا', nameEn: 'Cyrene (Shahat), Libya' },
    ghat: { latitude: 24.9633, longitude: 10.1800, nameAr: 'تادرارت أكاكوس، غات، ليبيا', nameEn: 'Tadrart Acacus, Ghat, Libya' },
    ubari: { latitude: 26.5903, longitude: 12.7751, nameAr: 'بحيرات أوباري، فزان، ليبيا', nameEn: 'Ubari Lakes, Fezzan, Libya' },
    libya: { latitude: 32.8872, longitude: 13.1913, nameAr: 'ليبيا', nameEn: 'Libya' },
};

export function getRegionGeoCoordinates(regionInput) {
    if (!regionInput) return REGION_GEO_MAP.libya;
    const raw = String(regionInput).trim().toLowerCase();
    if (REGION_GEO_MAP[raw]) return REGION_GEO_MAP[raw];
    if (/بنغازي|benghazi/.test(raw)) return REGION_GEO_MAP.benghazi;
    if (/مصراتة|misrata/.test(raw)) return REGION_GEO_MAP.misrata;
    if (/طرابلس|tripoli/.test(raw)) return REGION_GEO_MAP.tripoli;
    if (/صبراتة|sabratha/.test(raw)) return REGION_GEO_MAP.sabratha;
    if (/لبدة|خمس|khums|khoms/.test(raw)) return REGION_GEO_MAP['al-khums'];
    if (/غدامس|ghadames/.test(raw)) return REGION_GEO_MAP.ghadames;
    if (/شحات|قورينا|البيضاء|الجبل|cyrene|shahat|bayda/.test(raw)) return REGION_GEO_MAP.shahat;
    if (/غات|أكاكوس|ghat|acacus/.test(raw)) return REGION_GEO_MAP.ghat;
    if (/أوباري|ubari|awbari/.test(raw)) return REGION_GEO_MAP.ubari;
    return REGION_GEO_MAP.libya;
}
