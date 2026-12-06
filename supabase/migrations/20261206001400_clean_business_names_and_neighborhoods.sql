-- ==============================================================================
-- TAGDEER LIBYA: SEPARATE PURE BRAND NAMES FROM STRUCTURED NEIGHBORHOODS
-- ==============================================================================
-- Goals (UX + UI + Local SEO):
--   1. Add nullable `neighborhood` column to `public.businesses` so community-added
--      listings (without storefronts yet) can also store clean street/district data.
--   2. Strip redundant " — <city/neighborhood>" suffixes from curated guide names
--      and trailing city clutter from landmark names, while preserving genuine
--      city-branded names (e.g. مول بنغازي, مصحة طرابلس الجديدة, طرابلس أونلاين).
--   3. Normalize `storefronts.seo_metadata` (`neighborhood_ar`, `neighborhood_en`,
--      and clean `english_name`) so city names are never duplicated as neighborhoods,
--      and backfill real Libyan districts for major clinics, hotels, and malls.
--   4. NEVER modify `storefronts.slug` — preserves 100% of indexed Google URLs.
--   5. 100% Idempotent — safe to re-run on Production and Staging.
-- ==============================================================================

ALTER TABLE public.businesses
    ADD COLUMN IF NOT EXISTS neighborhood TEXT;

DO $$
DECLARE
    rec RECORD;
BEGIN
    -- 1. Strip " — <location>" suffixes from Curated Libya Guides business names
    UPDATE public.businesses
    SET name = BTRIM(regexp_replace(name, '\s*—\s*.*$', '')),
        updated_at = NOW()
    WHERE source = 'Curated Libya Guides'
      AND name LIKE '%—%';

    -- 2. Deterministic cleanup of trailing redundant city/district suffixes + neighborhood backfill
    CREATE TEMP TABLE tmp_location_cleanup (
        slug TEXT PRIMARY KEY,
        clean_name TEXT,          -- NULL = keep existing name
        clean_en_name TEXT,       -- NULL = keep existing seo_metadata.english_name
        neighborhood_ar TEXT,     -- NULL = city-wide / unspecified district (remove city-only repeat)
        neighborhood_en TEXT
    ) ON COMMIT DROP;

    INSERT INTO tmp_location_cleanup (slug, clean_name, clean_en_name, neighborhood_ar, neighborhood_en)
    VALUES
    -- ═══ A. Curated Libya Guides — Clean English aliases & normalized neighborhoods ═══
    ('espressolab-tripoli',             'إسبريسولاب ليبيا',                    'Espressolab Libya',            'حي الأندلس / طريق الكورنيش',  'Hay Al-Andalus Corniche'),
    ('ella-cafe-tripoli',               'إيلا كافيه',                           'Ella Café',                    'قرجي / قرب حي الأندلس',        'Gurji / Near Hay Al-Andalus'),
    ('casamia-caffe-tripoli',           'كازاميا كافيه',                        'Casamia Caffè',                'بن عاشور',                     'Ben Ashour'),
    ('alhaj-fathi-cafe-tripoli',        'مقهى الحاج فتحي',                      'Alhaj Fathi Cafe',             'طريق قرقارش',                  'Gargaresh Road'),
    ('dip-n-dip-tripoli',               'ديب إن ديب',                           'Dip n Dip',                    'حي الأندلس الساحلي',           'Hay Al-Andalus Seaside'),
    ('al-kobtan-cafe-tripoli',          'مقهى القبطان',                         'Al Kobtan Cafe',               'شارع بن عاشور',                'Ben Ashour Street'),
    ('sugar-cafe-tripoli',              'شوغر كافيه',                           'SUGAR Cafe',                   'بن عاشور',                     'Ben Ashour'),
    ('solospresso-tripoli',             'سولوسبريسو',                           'SoloSpresso',                  'حي الأندلس / قرقارش',          'Hay Al-Andalus / Gargaresh'),
    ('cozy-coffee-lounge-tripoli',      'كوزي كوفي لاونج',                      'Cozy Coffee Lounge',           'بن عاشور / قرقارش',            'Ben Ashour / Gargaresh'),
    ('il-capo-espresso-tripoli',        'محمصة ومقهى إل كابو إسبريسو',          'IL CAPO Espresso Roastery',    'عين زارة',                     'Ain Zara'),

    ('al-athar-restaurant-tripoli',     'مطعم الآثار',                          'Al Athar Restaurant',          'المدينة القديمة / قوس ماركوس', 'Old City / Arch of Marcus Aurelius'),
    ('al-sharif-traditional-tripoli',   'مطعم الشريف للأكلات الشعبية',          'Al-Sharif Traditional Restaurant', 'شارع عمر المختار',         'Omar Al-Mukhtar Street'),
    ('al-medina-old-city-tripoli',      'مطعم المدينة',                         'Al Medina Restaurant',         'المدينة القديمة',              'Old City'),
    ('al-zarnaq-tripoli',               'مطعم الزرناق',                         'Al Zarnaq Restaurant',         'المدينة القديمة',              'Old City'),
    ('bab-al-bahr-seafood-tripoli',     'مطعم باب البحر للمأكولات البحرية',     'Bab Al Bahr Seafood',          'باب البحر / طريق الشط',        'Bab Al-Bahr Waterfront'),
    ('shrimp-nation-tripoli',           'شرمب نيشن',                            'Shrimp Nation',                'حي الأندلس / قرقارش',          'Hay Al-Andalus / Gargaresh'),
    ('al-roubian-seafood-tripoli',      'مطعم الروبيان للمأكولات البحرية',      'Al-Roubian Seafood',           NULL,                           NULL),
    ('el-forno-pizza-tripoli',          'بيتزا الفورنو',                        'El Forno Pizza',               'قرقارش / زناتة',               'Gargaresh / Zanata'),
    ('pizza-fakhry-tripoli',            'بيتزا فخري',                           'Pizza Fakhry',                 'شارع الزاوية',                 'Zawiya Street'),
    ('guns-and-buns-tripoli',           'غنز آند بانز برجر',                    'Guns & Buns Burger',           'حي الأندلس',                   'Hay Al-Andalus'),
    ('black-and-white-tripoli',         'بلاك آند وايت برجر',                   'Black & White Burger',         NULL,                           NULL),
    ('abu-sobhi-shawarma-tripoli',      'شاورما أبو صبحي',                      'Abu Sobhi Shawarma',           NULL,                           NULL),

    ('venesia-cafe-benghazi',           'مقهى ومطعم فينيسيا',                   'Venesia Cafe & Restaurant',    'شارع فينيسيا',                 'Venezia Street'),
    ('brisket-benghazi',                'مطعم بريسكيت',                         'Brisket',                      'الفويهات الغربية',             'Western Fuwaihat'),
    ('bala-seafood-benghazi',           'مطعم بالاس للمأكولات البحرية',         'Bala Seafood',                 'الحدائق',                      'Al-Hadayeq'),
    ('rustic-benghazi',                 'مطعم روستيك',                          'Rustic Restaurant',            'شارع فينيسيا',                 'Venezia Street'),
    ('pause-cafe-benghazi',             'بوز كافيه',                            'Pause Café',                   'الفويهات / فينيسيا',           'Fuwaihat / Venezia'),
    ('zafaran-benghazi',                'مطعم زعفران',                          'Zafaran Restaurant',           NULL,                           NULL),
    ('pisa-benghazi',                   'مطعم ومقهى بيزا',                      'Pisa Restaurant & Cafe',       'الفويهات / قرب الجامعة',       'Fuwaihat / University Area'),
    ('crosta-della-pizza-benghazi',     'كروستا ديلا بيتزا',                    'Crosta Della Pizza',           NULL,                           NULL),
    ('kudu-benghazi',                   'مطعم كودو',                            'Kudu',                         NULL,                           NULL),

    ('ahlan-wa-sahlan-misrata',         'مقهى ومطعم أهلاً وسهلاً',              'Ahlan Wa Sahlan',              'شارع طرابلس',                  'Tripoli Street'),
    ('bellamia-misrata',                'بيلاميا للحلويات والآيس كريم',         'Bellamia',                     'شارع طرابلس',                  'Tripoli Street'),
    ('layalina-cafe-misrata',           'مقهى ليالينا',                         'Caffee Layalina',              'شارع طرابلس',                  'Tripoli Street'),
    ('dolce-cafe-misrata',              'مقهى ومطعم دولتشي',                    'Dolce Cafe & Restaurant',      NULL,                           NULL),
    ('al-rabban-misrata',               'مطعم الربان',                          'Al-Rabban Restaurant',         'قصر أحمد',                     'Qasr Ahmed'),
    ('al-hurriya-grills-misrata',       'مطعم الحرية للمشاوي التركية',          'Al-Hurriya Turkish Grills',    NULL,                           NULL),
    ('pizza-acacus-misrata',            'بيتزا أكاكوس',                         'Pizza Acacus',                 'قرارة',                        'Grara'),
    ('meathouse-misrata',               'ميت هاوس وبرجر هاوس',                  'Meathouse & Burger House',     'شارع طرابلس',                  'Tripoli Street'),

    ('al-aalam-sweets-tripoli',         'حلويات العالم',                        'Al-Aalam Sweets',              NULL,                           NULL),
    ('al-bayt-al-tarabulsi-tripoli',    'حلويات البيت الطرابلسي',               'Al-Bayt Al-Tarabulsi Sweets',  NULL,                           NULL),
    ('nouh-al-haddad-tripoli',          'نوح الحداد للحلويات التراثية',         'Nouh Al-Haddad Heritage Sweets', 'المدينة القديمة',            'Old City'),
    ('thomas-bakery-tripoli',           'مخبز توماس',                           'Thomas Bakery',                NULL,                           NULL),
    ('mozart-patisserie-tripoli',       'موزارت باتيسري',                       'Mozart Patisserie',            'حي الأندلس',                   'Hay Al-Andalus'),
    ('al-faydi-sweets-benghazi',        'حلويات الفايدي',                       'Al-Faydi Sweets',              NULL,                           NULL),
    ('massaya-sweets-benghazi',         'حلويات مسايا',                         'Massaya Sweets',               'الهواري',                      'Al-Hawari'),

    -- ═══ B. Earlier Seeded Landmarks, Hotels, Malls & Clinics — Clean trailing city + backfill districts ═══
    ('corinthia-hotel-tripoli',         'فندق كورنثيا',                         'Corinthia Hotel',              'طريق الشط',                    'Al-Shatt Waterfront'),
    ('radisson-blu-mahari-tripoli',     'فندق المهاري راديسون بلو',             'Radisson Blu Al Mahary Hotel', 'طريق الشط',                    'Al-Shatt Road'),
    ('bab-al-bahr-hotel-tripoli',       'فندق باب البحر',                       'Bab Al Bahr Hotel',            'باب البحر',                    'Bab Al-Bahr'),
    ('libya-mall-tripoli',              'ليبيا مول',                            'Libya Mall',                   'طريق المطار',                  'Airport Road'),
    ('taj-mall-tripoli',                'تاج مول',                              'Taj Mall',                     'تاجوراء',                      'Tajoura'),
    ('bawabat-al-andalus-tripoli',      'بوابة الأندلس',                        'Bawabat Al-Andalus',           'حي الأندلس',                   'Hay Al-Andalus'),
    ('al-jaraba-mall-tripoli',          'مول الجرابة',                          'Al-Jaraba Mall',               'شارع الجرابة',                 'Al-Jaraba Street'),
    ('international-hospital-janzour-tripoli', 'المستشفى الدولي',               'International Hospital',       'جنزور',                        'Janzour'),

    ('al-masarra-clinic-tripoli',       NULL,                                   NULL,                           'بن عاشور',                     'Ben Ashour'),
    ('libyan-swiss-medical-tripoli',    NULL,                                   NULL,                           'شارع الجرابة',                 'Al-Jaraba Street'),
    ('saint-james-clinic-tripoli',      NULL,                                   NULL,                           'بن عاشور',                     'Ben Ashour'),
    ('al-baraa-hospital-tripoli',       NULL,                                   NULL,                           'بن عاشور',                     'Ben Ashour'),
    ('al-khalil-hospital-tripoli',      NULL,                                   NULL,                           'شارع الزاوية',                 'Zawiya Street'),
    ('al-razi-clinic-tripoli',          NULL,                                   NULL,                           'بن عاشور',                     'Ben Ashour'),
    ('al-shifa-clinic-tripoli',         NULL,                                   NULL,                           'غوط الشعال',                   'Ghout Al-Shaal'),
    ('al-firdaws-clinic-tripoli',       NULL,                                   NULL,                           'قرجي',                         'Gurji'),
    ('yashfeen-clinic-tripoli',         NULL,                                   NULL,                           'تاجوراء / طريق الشط',          'Tajoura / Al-Shatt Rd'),

    ('uzu-hotel-benghazi',              'فندق أوزو',                            'Uzu Hotel',                    NULL,                           NULL),
    ('tolip-hotel-benghazi',            'فندق توليب',                           'Tolip Hotel',                  NULL,                           NULL),
    ('amira-mall-benghazi',             'أميرة مول',                            'Amira Mall',                   NULL,                           NULL),
    ('budzirh-mall-benghazi',           'بودزيرة مول',                          'Budzirh Mall',                 NULL,                           NULL),
    ('mall-of-benghazi',                NULL,                                   NULL,                           'الطريق الدائري',               'Ring Road'),
    ('al-salam-hospital-benghazi',      'مستشفى السلام الدولي',                 'Al-Salam International Hospital', NULL,                        NULL),
    ('al-hilal-hospital-benghazi',      'مستشفى الهلال',                        'Al-Hilal Hospital',            'البركة',                       'Al-Barka'),
    ('venezia-hospital-benghazi',       'مستشفى فينيسيا',                       'Venezia Hospital',             'فينيسيا',                      'Venezia'),
    ('al-fuwaihat-clinic-benghazi',     NULL,                                   NULL,                           'الفويهات',                     'Fuwaihat'),
    ('nabd-al-hayat-benghazi',          'مصحة نبض الحياة',                      'Nabd Al-Hayat Clinic',         NULL,                           NULL),

    ('al-zahrawi-hospital-misrata',     'مستشفى الزهراوي التخصصي',              'Al-Zahrawi Specialist Hospital', NULL,                         NULL),
    ('al-hilal-hospital-misrata',       'مستشفى الهلال الجامعي',                'Al-Hilal University Hospital', NULL,                           NULL),
    ('al-abrar-clinic-misrata',         'مصحة الأبرار التخصصية',                'Al-Abrar Specialist Clinic',   NULL,                           NULL),
    ('al-zahraa-clinic-misrata',        'مصحة الزهراء التخصصية',                'Al-Zahraa Specialist Clinic',  NULL,                           NULL);

    -- Apply updates cleanly by matching storefront slug (preserves slug 100%)
    FOR rec IN SELECT * FROM tmp_location_cleanup LOOP
        UPDATE public.businesses b
        SET
            name = COALESCE(rec.clean_name, b.name),
            neighborhood = rec.neighborhood_ar,
            updated_at = NOW()
        FROM public.storefronts s
        WHERE s.business_id = b.id
          AND s.slug = rec.slug;

        UPDATE public.storefronts s
        SET
            seo_metadata = (
                COALESCE(s.seo_metadata, '{}'::jsonb)
                - 'neighborhood_ar'
                - 'neighborhood_en'
            )
            || CASE
                WHEN rec.clean_en_name IS NOT NULL
                THEN jsonb_build_object('english_name', rec.clean_en_name)
                ELSE '{}'::jsonb
            END
            || CASE
                WHEN rec.neighborhood_ar IS NOT NULL
                THEN jsonb_build_object(
                    'neighborhood_ar', rec.neighborhood_ar,
                    'neighborhood_en', COALESCE(rec.neighborhood_en, rec.neighborhood_ar)
                )
                ELSE '{}'::jsonb
            END,
            updated_at = NOW()
        WHERE s.slug = rec.slug;
    END LOOP;
END $$;
