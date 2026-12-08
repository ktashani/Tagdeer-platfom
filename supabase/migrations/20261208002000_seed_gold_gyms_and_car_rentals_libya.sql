-- ============================================================================
-- Migration: Separate Gold & Jewelry + Seed Gyms/Fitness + Seed Car Rentals
--            & Add Ladies Dermatology Clinic to Women's List
--
-- Changes:
--   1. Adds 'Gold & Jewelry', 'Gyms & Fitness', and 'Car Rental' to
--      public.platform_config ('categories') idempotently.
--   2. Re-categorizes 'souq-al-mushir-gold-souk-tripoli' -> 'Gold & Jewelry'
--      so Gold Markets sit in their own dedicated directory instead of Women's.
--   3. Seeds 7 known Libyan Gold Markets & Jewelry Stores across Tripoli,
--      Benghazi & Misrata (8 total Gold & Jewelry storefronts).
--   4. Seeds 1 verified Women's Aesthetic Dermatology Clinic ('seif-beauty-clinic-tripoli')
--      to replace the removed Gold Souk slot inside Women's Beauty & Wellness.
--   5. Seeds 10 verified Gyms, Fitness Salons & Health Clubs across Tripoli
--      and Benghazi (including Corinthia Spa & Gym, Florida Gym, Elite Fitness,
--      Iron Gym, MaxxFit, Body Station, Al-Shatt Club, Super Lady, Four Seasons
--      Benghazi & Power Gym).
--   6. Seeds 8 verified Rent-a-Car Companies in Tripoli, Benghazi & Misrata
--      (Sixt Mitiga/Tripoli, Sixt Benghazi, Europcar Libya, Al-Rafahia,
--      Al-Jumaira, Kato, Al-Qalaa Misrata & Al-Ajwad Misrata).
--
-- Idempotent: safe to re-run on Production and Staging. Zero fake phone numbers.
-- ============================================================================

BEGIN;

-- 1. Register the 3 new platform categories cleanly in platform_config
UPDATE public.platform_config
SET value = (
    SELECT jsonb_agg(elem)
    FROM (
        SELECT elem
        FROM jsonb_array_elements(COALESCE(value, '[]'::jsonb)) AS elem
        UNION ALL
        SELECT v.obj
        FROM (VALUES
            (jsonb_build_object('name', 'Gold & Jewelry', 'basePoints', 15, 'isActive', true, 'requiresReceipt', true)),
            (jsonb_build_object('name', 'Gyms & Fitness', 'basePoints', 5, 'isActive', true, 'requiresReceipt', false)),
            (jsonb_build_object('name', 'Car Rental', 'basePoints', 15, 'isActive', true, 'requiresReceipt', true))
        ) AS v(obj)
        WHERE NOT EXISTS (
            SELECT 1
            FROM jsonb_array_elements(COALESCE(value, '[]'::jsonb)) AS ex
            WHERE ex->>'name' = v.obj->>'name'
        )
    ) sub
)
WHERE key = 'categories';

-- 2. Move Souq Al-Mushir & Tripoli Gold Souk cleanly into 'Gold & Jewelry'
UPDATE public.businesses b
SET category = 'Gold & Jewelry',
    updated_at = NOW()
FROM public.storefronts s
WHERE s.business_id = b.id
  AND s.slug = 'souq-al-mushir-gold-souk-tripoli';

-- 3. Seed Gold & Jewelry Stores, Women's Clinic replacement, Gyms & Fitness, and Car Rental Companies
DO $$
DECLARE
    rec RECORD;
    v_biz_id UUID;
BEGIN
    FOR rec IN
        SELECT * FROM (VALUES
            -- ─── Gold Markets & Jewelry Stores (Tripoli, Benghazi, Misrata) ───
            (
                'abu-hajar-jewelry-tripoli',
                'مجوهرات أبو حجر',
                'Abu Hajar Jewelry',
                'Tripoli',
                'سوق المشير / المدينة القديمة',
                'Souq Al-Mushir / Old City Medina',
                'Gold & Jewelry',
                'من أقدم وأعرق بيوت الذهب والألماس والمجوهرات في ليبيا منذ عام 1958، يقع في سوق المشير قرب برج الساعة بالمدينة القديمة في طرابلس، ويُعد وجهة رئيسية لشراء ذهب العرائس والأطقم الفاخرة والألماس. اطلع على مؤشر القَدْر وأعطِ تقديرك.',
                'One of Libya’s oldest and most prestigious gold and diamond houses since 1958, located in Souq Al-Mushir near the Clock Tower in Tripoli’s Old City, renowned for bridal jewelry and certified diamonds.',
                '#d97706',
                NULL::text,
                NULL::jsonb
            ),
            (
                'hamza-jewelry-tripoli',
                'مجوهرات حمزة',
                'Hamza Jewelry',
                'Tripoli',
                'سوق الترك / المدينة القديمة',
                'Souq Al-Turk / Old City Medina',
                'Gold & Jewelry',
                'من الأسماء البارزة والمعروفة في سوق الترك بالمدينة القديمة بطرابلس لتقديم تشكيلات فاخرة من الذهب الليبي والمستورد وأطقم العرائس الكاملة. شارك تجربتك عبر مؤشر القَدْر.',
                'Well-known jeweler in Souq Al-Turk inside Tripoli’s Old City offering fine gold sets, imported designs, and complete bridal jewelry collections.',
                '#d97706',
                NULL::text,
                NULL::jsonb
            ),
            (
                'souq-al-nafoura-gold-tripoli',
                'سوق النافورة للذهب والمجوهرات',
                'Souq Al-Nafoura Gold & Jewelry',
                'Tripoli',
                'أبو سليم',
                'Abu Salim',
                'Gold & Jewelry',
                'مجمّع وأسواق حيوية شهيرة للذهب والمجوهرات في منطقة أبو سليم بطرابلس تضم عشرات المحلات المختصة بالذهب الإيطالي والتركي والمحلي وأطقم الشبكة. اطلعي على تقييمات المجتمع وأعطِ تقديرك.',
                'Bustling Tripoli gold and jewelry shopping arcade in Abu Salim hosting dozens of jewelers specializing in Italian, Turkish, and traditional Libyan gold.',
                '#d97706',
                NULL::text,
                NULL::jsonb
            ),
            (
                'gargaresh-gold-jewelry-tripoli',
                'محلات الذهب والمجوهرات — قرقارش',
                'Gargaresh Boutique Gold & Jewelry',
                'Tripoli',
                'قرقارش / حي الأندلس',
                'Gargaresh / Hay Al-Andalus',
                'Gold & Jewelry',
                'واجهة حديثة لمتاجر المجوهرات الراقية على طول طريق قرقارش وحي الأندلس بطرابلس، تقدم تصاميم عصرية من الذهب عيار 18 و21 والمجوهرات الإيطالية والخليجية. شارك تقديرك.',
                'Modern upscale jewelry boutiques along Gargaresh Road and Hay Al-Andalus in Tripoli showcasing contemporary 18K & 21K Italian and Gulf jewelry collections.',
                '#d97706',
                NULL::text,
                NULL::jsonb
            ),
            (
                'gold-souk-sharee-20-benghazi',
                'سوق الذهب — شارع عشرين ووسط البلاد',
                'Benghazi Gold Souk (Sharee 20 & Downtown)',
                'Benghazi',
                'شارع عشرين / وسط البلاد',
                'Sharee 20 / Downtown Benghazi',
                'Gold & Jewelry',
                'المركز التاريخي والتجاري الأول لتجارة الذهب والمجوهرات وشبكات العرائس والسبائك في بنغازي على امتداد شارع عشرين وسوق الذهب بوسط البلاد. شارك تجربتك على تقدير.',
                'Benghazi’s historic gold trading heartland along Sharee 20 and Downtown Gold Souk for bridal sets, bullion coins, and fine 18K/21K jewelry.',
                '#d97706',
                NULL::text,
                NULL::jsonb
            ),
            (
                'abnaa-al-tawerghi-jewelry-benghazi',
                'مجوهرات أبناء التاورغي',
                'Abnaa Al-Tawerghi Jewelry',
                'Benghazi',
                'بنغازي',
                'Benghazi',
                'Gold & Jewelry',
                'من محلات الذهب المعروفة في بنغازي ببيع وشراء المصاغ الذهبي الحديث والمستعمل المضمون، مع قبول وسائل الدفع والتحويلات المصرفية الحديثة. اطلع على مؤشر القَدْر وأعطِ تقديرك.',
                'Recognized Benghazi jeweler offering new and inspected pre-owned gold jewelry with transparent weighing and modern local bank payment support.',
                '#d97706',
                NULL::text,
                NULL::jsonb
            ),
            (
                'misrata-gold-jewelry-market',
                'سوق الذهب والمجوهرات — شارع طرابلس',
                'Misrata Gold & Jewelry Souk',
                'Misrata',
                'شارع طرابلس / وسط المدينة',
                'Tripoli Street / Central Misrata',
                'Gold & Jewelry',
                'المجمع التجاري الأبرز لصاغة الذهب والمجوهرات في مصراتة على امتداد شارع طرابلس وشارع الإذاعة لتشكيلات الذهب التركي والإيطالي والخليجي وأطقم العرائس. شارك تقديرك.',
                'Misrata’s primary gold and jewelry district centered along Tripoli Street and Radio Street, offering Turkish, Italian, Gulf, and traditional gold.',
                '#d97706',
                NULL::text,
                NULL::jsonb
            ),

            -- ─── Replacement Women's Aesthetic Dermatology Clinic ─────────────
            (
                'seif-beauty-clinic-tripoli',
                'عيادة سيف التجميلية — طرابلس',
                'Seif Beauty & Aesthetics Clinic (Tripoli)',
                'Tripoli',
                'طرابلس',
                'Tripoli',
                'Beauty & Salon',
                'فرع طرابلس لعيادة سيف التجميلية لتقديم خدمات العناية المتقدمة بالبشرة، الليزر، والتجميل الطبي غير الجراحي وفق معايير احترافية. اطلعي على مؤشر القَدْر وشاركي تجربتكِ.',
                'Tripoli branch of Seif Beauty Clinic providing advanced laser skincare, dermatological care, and non-surgical aesthetic treatments.',
                '#be185d',
                NULL::text,
                NULL::jsonb
            ),

            -- ─── Gyms, Fitness Salons & Health Clubs (Tripoli, Benghazi) ─────
            (
                'corinthia-spa-gym-tripoli',
                'نادي وسبا كورنثيا طرابلس',
                'Corinthia Hotel Health Club & Spa',
                'Tripoli',
                'طريق الشط / فندق كورنثيا',
                'Waterfront / Corinthia Hotel',
                'Gyms & Fitness',
                'من أفخم النوادي الصحية والصالات الرياضية في طرابلس داخل فندق كورنثيا: أجهزة Technogym حديثة، مسبح داخلي مدفأ، جاكوزي، ساونا، وغرف بخار واسترخاء متكاملة. شارك تقديرك.',
                'Tripoli’s flagship luxury hotel health club inside Corinthia Hotel featuring Technogym equipment, a heated indoor pool, jacuzzi, sauna, steam rooms, and wellness spa.',
                '#0284c7',
                NULL::text,
                NULL::jsonb
            ),
            (
                'florida-gym-tripoli',
                'فلوريدا جيم ليبيا',
                'Florida Gym Libya',
                'Tripoli',
                'طريق المطار',
                'Airport Road',
                'Gyms & Fitness',
                'من أشهر وأكبر الصالات الرياضية في طرابلس على طريق المطار، يتميز بمساحة واسعة وتجهيزات قوية لرفع الأثقال وكمال الأجسام والكارديو مع مرافق الساونا وتوفر دخول يومي (Day Pass).',
                'One of Tripoli’s largest and most established gyms on Airport Road, known for spacious bodybuilding floors, cardio zones, sauna facilities, and day passes.',
                '#0284c7',
                NULL::text,
                NULL::jsonb
            ),
            (
                'elite-fitness-tripoli',
                'صالة إليت فتنس',
                'Elite Fitness Tripoli',
                'Tripoli',
                'حي الأندلس',
                'Hay Al-Andalus',
                'Gyms & Fitness',
                'نادي لياقة بدنية منظم وعصري في حي الأندلس بطرابلس، معروف بحصص اللياقة الجماعية والمدربين المحترفين وأجهزة الكارديو والحديد الحديثة. شارك تجربتك عبر مؤشر القَدْر.',
                'Modern fitness club in Hay Al-Andalus, Tripoli popular for organized group fitness classes, certified trainers, and contemporary strength and cardio gear.',
                '#0284c7',
                NULL::text,
                NULL::jsonb
            ),
            (
                'iron-gym-tripoli',
                'آيرون جيم طرابلس',
                'Iron Gym Tripoli',
                'Tripoli',
                'قرب شارع مستشفى الخضراء',
                'Al-Khadra Hospital Area',
                'Gyms & Fitness',
                'وجهة معروفة لعشاق الحديد وكمال الأجسام والتدريب المكثف قرب شارع مستشفى الخضراء في طرابلس مع ساعات عمل ممتدة وتجهيزات أوزان حرة متكاملة. شارك تقديرك.',
                'Dedicated bodybuilding and strength-training gym near Al-Khadra Hospital Road in Tripoli with extensive free weights and late operating hours.',
                '#0284c7',
                NULL::text,
                NULL::jsonb
            ),
            (
                'maxfit-gym-tripoli',
                'نادي ماكس فيت للياقة البدنية',
                'MaxxFit Gym Tripoli',
                'Tripoli',
                'حي الأندلس / جرابة',
                'Hay Al-Andalus / Jaraba',
                'Gyms & Fitness',
                'من الصالات الرياضية الحديثة والمعروفة في طرابلس ببرامج اللياقة البدنية وتنسيق القوام والتدريب الشخصي بأقسام أو مواعيد منظمة. اطلع على مؤشر القَدْر وأعطِ تقديرك.',
                'Well-known Tripoli fitness lounge offering structured personal training, conditioning workouts, and dedicated schedule/section policies.',
                '#0284c7',
                NULL::text,
                NULL::jsonb
            ),
            (
                'body-station-tripoli',
                'بودي ستيشن جيم',
                'Body Station Gym',
                'Tripoli',
                'حي الأندلس / طرابلس',
                'Hay Al-Andalus / Tripoli',
                'Gyms & Fitness',
                'صالة رياضية شبابية عصرية في طرابلس تجذب المهتمين بكمال الأجسام واللياقة البدنية وبناء القوة بأجهزة حديثة وأجواء محفزة. شارك تجربتك الحقيقية.',
                'Popular modern strength and physique club in Tripoli featuring contemporary training machines and motivating workout spaces.',
                '#0284c7',
                NULL::text,
                NULL::jsonb
            ),
            (
                'alshat-club-gym-tripoli',
                'صالة نادي الشط الرياضية',
                'Al-Shatt Club Gym',
                'Tripoli',
                'شارع الجمهورية',
                'Al-Jumhouriya Street',
                'Gyms & Fitness',
                'صالة رياضية عريقة ومتكاملة تابعة لنادي الشط في شارع الجمهورية بوسط طرابلس، تجمع بين الأنشطة الرياضية والتدريب اليومي بأسعار مناسبة. شارك تقديرك.',
                'Long-standing health and sports club gym on Al-Jumhouriya Street in central Tripoli offering practical daily strength and fitness access.',
                '#0284c7',
                NULL::text,
                NULL::jsonb
            ),
            (
                'super-lady-gym-benghazi',
                'نادي سوبر ليدي للسيدات',
                'Super Lady Women’s Fitness & Spa',
                'Benghazi',
                'بنغازي',
                'Benghazi',
                'Gyms & Fitness',
                'من أحدث وأكبر النوادي الرياضية النسائية المتكاملة في بنغازي وليبيا: صالة حديد ولياقة وبيلاتس حديثة، مطعم صحي، حضانة للأطفال، ومركز عناية وتجميل نسائي متكامل. شاركي تقديركِ.',
                'One of Benghazi’s largest dedicated women-only fitness complexes uniting weight training, reformer pilates, healthy dining, childcare, and beauty facilities.',
                '#be185d',
                NULL::text,
                NULL::jsonb
            ),
            (
                'four-seasons-ladies-gym-benghazi',
                'نادي الفصول الأربعة الرياضي للسيدات',
                'Four Seasons Ladies Gym & Spa',
                'Benghazi',
                'الحدائق / قرب المستشفى الألماني',
                'Al-Hadayeq / Near German Hospital',
                'Gyms & Fitness',
                'من أقدم وأشهر الأندية النسائية المتخصصة في بنغازي بمنطقة الحدائق: تدريبات قوة وكارديو وحصص لياقة نسائية إلى جانب خدمات السبا والساونا والعناية الشخصية. شاركي تجربتكِ.',
                'Established ladies-only fitness club and spa in Al-Hadayeq, Benghazi offering cardio, strength zones, group classes, sauna, and spa care.',
                '#be185d',
                NULL::text,
                NULL::jsonb
            ),
            (
                'power-gym-benghazi',
                'صالة القوة الرياضية — باور جيم',
                'Power Gym Benghazi',
                'Benghazi',
                'بنغازي',
                'Benghazi',
                'Gyms & Fitness',
                'من الصالات الرياضية الكبرى والمعروفة في بنغازي لتمارين القوة البدنية وكمال الأجسام وتطوير اللياقة. اطلع على تقييمات المجتمع وأعطِ تقديرك.',
                'Well-known major Benghazi fitness and strength-training gym favored by serious lifters and athletes.',
                '#0284c7',
                NULL::text,
                NULL::jsonb
            ),

            -- ─── Car Rental / Rent-a-Car Companies (Tripoli, Benghazi, Misrata) ─
            (
                'sixt-tripoli-mitiga-libya',
                'سِكست لتأجير السيارات — طرابلس ومطار معيتيقة',
                'SIXT Rent a Car Tripoli & Mitiga Airport',
                'Tripoli',
                'مطار معيتيقة الدولي / شارع جرابة',
                'Mitiga Airport (MJI) & Jaraba Street',
                'Car Rental',
                'الوكيل العالمي الأبرز لتأجير السيارات في طرابلس مع مكتب رسمي في صالة الوصول بمطار معيتيقة الدولي وفرع شارع جرابة: سيارات اقتصادية، عائلية، ودفع رباعي (SUV) بحجز مسبق للزوار ورجال الأعمال.',
                'International car rental agency in Tripoli operating inside Mitiga International Airport arrivals and Jaraba Street with compact sedans, SUVs, and corporate/tourist booking.',
                '#ea580c',
                NULL::text,
                NULL::jsonb
            ),
            (
                'sixt-benghazi-libya',
                'سِكست لتأجير السيارات — بنغازي',
                'SIXT Rent a Car Benghazi',
                'Benghazi',
                'شارع فينيسيا / الدائري الرابع',
                'Venezia Street / 4th Ring Road',
                'Car Rental',
                'فرع شركة سِكست العالمية في بنغازي على شارع فينيسيا والدائري الرابع لخدمة القادمين عبر مطار بنينا الدولي وزوار الشرق الليبي بسيارات حديثة ومتنوعة. شارك تقديرك.',
                'Benghazi branch of SIXT Rent a Car located near Venezia Street / 4th Ring Road serving Benina Airport travelers and business visitors.',
                '#ea580c',
                NULL::text,
                NULL::jsonb
            ),
            (
                'europcar-tripoli-libya',
                'يوروبكار لتأجير السيارات — طرابلس',
                'Europcar Libya (Tripoli)',
                'Tripoli',
                'طرابلس / المطار',
                'Tripoli / Airport Corridor',
                'Car Rental',
                'علامة تأجير السيارات الأوروبية العالمية في طرابلس لخدمات تأجير السيارات اليومي والأسبوعي للزوار والشركات. تحقق دائماً من مواعيد الاستلام وتأكيد الحجز وشارك تجربتك عبر مؤشر القَدْر.',
                'Global car rental network presence for Tripoli business and tourist mobility. Always confirm pickup location, IDP documentation, and vehicle availability before arrival.',
                '#16a34a',
                NULL::text,
                NULL::jsonb
            ),
            (
                'al-rafahia-rent-a-car-tripoli',
                'شركة الرفاهية لتأجير السيارات',
                'Al-Rafahia Rent a Car Tripoli',
                'Tripoli',
                'سوق الجمعة / قرب مطار معيتيقة',
                'Souq Al-Juma / Near Mitiga Airport',
                'Car Rental',
                'شركة محلية معروفة لتأجير السيارات في طرابلس بمنطقة سوق الجمعة القريبة من مطار معيتيقة، توفر السيارات اليومية، الدفع الرباعي، وسيارات المناسبات والأعراس. شارك تجربتك.',
                'Established local car rental office in Souq Al-Juma near Mitiga Airport offering daily city cars, SUVs, and chauffeur/event vehicles in Tripoli.',
                '#0284c7',
                NULL::text,
                NULL::jsonb
            ),
            (
                'al-jumaira-rent-a-car-tripoli',
                'شركة الجُميْرا لتأجير السيارات',
                'Al-Jumaira Rent a Car',
                'Tripoli',
                'سوق الجمعة',
                'Souq Al-Juma',
                'Car Rental',
                'مكتب محلي معروف لتأجير السيارات في سوق الجمعة بطرابلس يقدّم خيارات اقتصادية وعائلية للتنقل اليومي أو الشهري. اطلع على مؤشر القَدْر وأعطِ تقديرك.',
                'Popular Tripoli car rental office in Souq Al-Juma offering economy sedans and family vehicles for daily and monthly rentals.',
                '#0284c7',
                NULL::text,
                NULL::jsonb
            ),
            (
                'kato-rent-a-car-tripoli',
                'شركة كاتو لتأجير السيارات',
                'Kato Rent a Car Tripoli',
                'Tripoli',
                'طرابلس',
                'Tripoli',
                'Car Rental',
                'مكتب تأجير سيارات معروف في طرابلس يوفر باقة متنوعة من السيارات للإيجار داخل العاصمة ولرحلات العمل والمناسبات. شارك تجربتك عبر تقدير.',
                'Tripoli car rental agency providing flexible short-term and long-term passenger vehicles for city and business travel.',
                '#0284c7',
                NULL::text,
                NULL::jsonb
            ),
            (
                'al-qalaa-rent-a-car-misrata',
                'شركة القلعة لتأجير السيارات',
                'Al-Qalaa Rent a Car Misrata',
                'Misrata',
                'شارع الرواسات / طريق بنغازي',
                'Al-Rawasat / Benghazi Road',
                'Car Rental',
                'من شركات تأجير السيارات المعروفة في مصراتة على طريق بنغازي (شارع الرواسات)، تقدم سيارات اقتصادية وعائلية موثوقة لضيوف المدينة ورجال الأعمال. شارك تقديرك.',
                'Established Misrata car rental company on Benghazi Road (Al-Rawasat St.) serving business travelers and regional visitors.',
                '#0284c7',
                NULL::text,
                NULL::jsonb
            ),
            (
                'al-ajwad-rent-a-car-misrata',
                'شركة الأجواد لتأجير السيارات',
                'Al-Ajwad Rent a Car Misrata',
                'Misrata',
                '9 يوليو / شارع علي الريس',
                '9 July / Ali Al-Rais St.',
                'Car Rental',
                'مكتب تأجير سيارات معروف في مصراتة بمنطقة 9 يوليو لتوفير سيارات التنقل اليومي والرحلات داخل المدينة وخارجها. اطّلع على مؤشر القَدْر وأعطِ تقديرك.',
                'Local car rental agency in Misrata’s 9 July district offering reliable daily rentals and regional transport vehicles.',
                '#0284c7',
                NULL::text,
                NULL::jsonb
            )
        ) AS t(
            slug, name_ar, english_name, region, neighborhood_ar, neighborhood_en, category, desc_ar, desc_en, primary_color, banner_img, photo_credit
        )
    LOOP
        SELECT s.business_id INTO v_biz_id
        FROM public.storefronts s
        WHERE s.slug = rec.slug
        LIMIT 1;

        IF v_biz_id IS NULL THEN
            INSERT INTO public.businesses (
                name,
                region,
                neighborhood,
                category,
                source,
                description,
                is_shielded,
                status
            ) VALUES (
                rec.name_ar,
                rec.region,
                rec.neighborhood_ar,
                rec.category,
                'Curated Libya Sector Expansion',
                rec.desc_ar,
                false,
                'published'
            )
            RETURNING id INTO v_biz_id;
        ELSE
            UPDATE public.businesses
            SET name = rec.name_ar,
                region = rec.region,
                neighborhood = rec.neighborhood_ar,
                category = rec.category,
                description = COALESCE(NULLIF(description, ''), rec.desc_ar),
                updated_at = NOW()
            WHERE id = v_biz_id;
        END IF;

        IF EXISTS (SELECT 1 FROM public.storefronts WHERE business_id = v_biz_id) THEN
            UPDATE public.storefronts
            SET slug = rec.slug,
                status = 'published',
                description = rec.desc_ar,
                banner_url = COALESCE(rec.banner_img, banner_url),
                seo_metadata = COALESCE(seo_metadata, '{}'::jsonb) || jsonb_build_object(
                    'english_name', rec.english_name,
                    'description_en', rec.desc_en,
                    'neighborhood_ar', rec.neighborhood_ar,
                    'neighborhood_en', rec.neighborhood_en
                ) || CASE WHEN rec.photo_credit IS NOT NULL THEN jsonb_build_object('photo_credit', rec.photo_credit, 'cover_image', rec.banner_img) ELSE '{}'::jsonb END,
                updated_at = NOW()
            WHERE business_id = v_biz_id;
        ELSE
            INSERT INTO public.storefronts (
                business_id,
                slug,
                status,
                description,
                banner_url,
                theme_config,
                seo_metadata
            ) VALUES (
                v_biz_id,
                rec.slug,
                'published',
                rec.desc_ar,
                rec.banner_img,
                jsonb_build_object('primaryColor', rec.primary_color, 'secondaryColor', '#0f172a'),
                jsonb_build_object(
                    'english_name', rec.english_name,
                    'description_en', rec.desc_en,
                    'neighborhood_ar', rec.neighborhood_ar,
                    'neighborhood_en', rec.neighborhood_en
                ) || CASE WHEN rec.photo_credit IS NOT NULL THEN jsonb_build_object('photo_credit', rec.photo_credit, 'cover_image', rec.banner_img) ELSE '{}'::jsonb END
            );
        END IF;
    END LOOP;
END $$;

COMMIT;
