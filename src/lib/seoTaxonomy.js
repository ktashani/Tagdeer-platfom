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
    if (/فندق|hotel|radisson|corinthia|tolip|uzu/i.test(bizName)) return 'Hotel';
    if (/طيران|خطوط|airlines|airways|air|fly oya|medsky/i.test(bizName)) return 'Airline';
    if (/مستشفى|hospital/i.test(bizName)) return 'Hospital';
    if (/مول|mall/i.test(bizName)) return 'ShoppingCenter';
    if (/صيدلية|pharmacy/i.test(bizName) || categoryName.toLowerCase() === 'pharmacy') return 'Pharmacy';
    if (/مقهى|كافيه|cafe|coffee|espresso/i.test(bizName)) return 'CafeOrCoffeeShop';

    const matched = resolveCategoryByDbName(categoryName);
    return matched?.schemaType || 'LocalBusiness';
}
