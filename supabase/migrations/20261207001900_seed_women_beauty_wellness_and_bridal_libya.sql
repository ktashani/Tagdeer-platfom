-- ============================================================================
-- Migration: Seed 8 Verified Women's Beauty, Spa, Skincare & Bridal Venues in Libya
--
-- Covers luxury ladies' salons, private wellness spas, medical dermatology &
-- skincare clinics in Tripoli & Benghazi, plus Tripoli's iconic Souq Al-Mushir
-- & Gold Souk (سوق المشير وسوق الصياغة) for bridal & traditional Rida shopping.
--
-- Idempotent: safe to run multiple times on both Production and Staging.
-- Zero fabricated phone numbers; pure brand names + structured neighborhoods.
-- ============================================================================

BEGIN;

DO $$
DECLARE
    rec RECORD;
    v_biz_id UUID;
BEGIN
    FOR rec IN
        SELECT * FROM (VALUES
            (
                'iconic-beauty-salon-spa-tripoli',
                'صالون وسبا أيكونيك للسيدات',
                'ICONIC Beauty Salon & Spa',
                'Tripoli',
                'بن عاشور',
                'Ben Ashour',
                'Beauty & Salon',
                'من أبرز صالونات التجميل وسبا السيدات العصرية في منطقة بن عاشور بطرابلس، يقدّم خدمات تصفيف وعلاجات الشعر، الهيد سبا، مكياج العرائس الاحترافي، المانيكير والباديكير العلاجي، وجلسات الهيدرا فيشل والعناية بالبشرة في أجواء نسائية هادئة وراقية. شاركي تقديرك الحقيقي.',
                'Premier ladies-only beauty salon and wellness spa in Ben Ashour, Tripoli offering hair styling & treatments, head spa rituals, bridal makeup packages, therapeutic nail care, and HydraFacial skincare in a serene setting.',
                NULL,
                NULL
            ),
            (
                'villa-celine-ladies-spa-tripoli',
                'فيلا سيلين سبا للسيدات',
                'Villa Celine Private Ladies Spa',
                'Tripoli',
                'طرابلس',
                'Tripoli',
                'Beauty & Salon',
                'مفهوم بوتيك سبا نسائي خاص بالكامل في طرابلس يتيح للسيدات وصديقات العروس حجز جلسات استرخاء وسبا وعناية طبيعية بالجسم والبشرة في خصوصية تامة بعيداً عن الزحام. اطلعي على مؤشر القَدْر وشاركي تجربتك.',
                'Private ladies-only boutique spa villa in Tripoli offering bespoke body rituals, relaxation massages, organic skincare, and private bridal party wellness bookings.',
                NULL,
                NULL
            ),
            (
                'cleopatra-beauty-clinic-tripoli',
                'عيادة كليوباترا للجلدية والتجميل',
                'Cleopatra Beauty & Dermatology Clinic',
                'Tripoli',
                'طرابلس',
                'Tripoli',
                'Beauty & Salon',
                'عيادة متخصصة في الأمراض الجلدية والتجميل الطبي في طرابلس بإشراف أطباء مختصين، تقدم جلسات الليزر، التقشير الطبي، الهيدرا فيشل، المايكرونيدلنغ، وعلاجات نضارة البشرة والشعر. شاركي تجربتك عبر مؤشر القَدْر.',
                'Specialized medical dermatology and cosmetic skincare clinic in Tripoli offering laser treatments, medical peels, HydraFacials, microneedling, and dermatologist-supervised skin rejuvenation.',
                NULL,
                NULL
            ),
            (
                'la-rose-beauty-center-tripoli',
                'مركز لاروز للجلدية والتجميل',
                'La Rose Dermatology & Beauty Center',
                'Tripoli',
                'طرابلس',
                'Tripoli',
                'Beauty & Salon',
                'مركز طبي تجميلي معروف في طرابلس للعناية بالبشرة وعلاج حب الشباب وتقنيات الليزر الحديثة وإشراقة البشرة بإشراف استشاريين وأخصائيي جلدية. اطلعي على تقييمات المجتمع وأعطي تقديرك.',
                'Well-known Tripoli dermatology and aesthetics center specializing in acne care, modern laser technology, clinical facials, and tailored skin health plans.',
                NULL,
                NULL
            ),
            (
                'lamasat-clinic-tripoli',
                'لمسات كلينك للجلدية والتجميل الطبي',
                'Lamasat Dermatology & Aesthetics Clinic',
                'Tripoli',
                'طرابلس',
                'Tripoli',
                'Beauty & Salon',
                'عيادة متخصصة في الجلدية والتجميل غير الجراحي والعناية المتقدمة بالبشرة والنضارة في العاصمة طرابلس. شاركي تجربتك الحقيقية لمساعدة السيدات قبل الحجز.',
                'Dedicated Tripoli clinic for clinical dermatology, non-surgical skin rejuvenation, and medical-grade facial treatments.',
                NULL,
                NULL
            ),
            (
                'dermica-dermatology-benghazi',
                'مركز ديرميكا للجلدية والتجميل',
                'Dermica Dermatology & Aesthetics Center',
                'Benghazi',
                'الليثي',
                'Al-Leithi',
                'Beauty & Salon',
                'مركز متخصص في الأمراض الجلدية والعناية التجميلية والطبية بالبشرة والليزر في منطقة الليثي ببنغازي بإشراف كادر طبي مختص. اطلعي على مؤشر القَدْر وشاركي تقديرك.',
                'Specialized dermatology, laser, and aesthetic skin care center in Al-Leithi, Benghazi staffed by clinical skin specialists.',
                NULL,
                NULL
            ),
            (
                'microblading-skincare-benghazi',
                'مركز العناية الطبية بالبشرة — الحدائق',
                'Benghazi Medical Skin Care & Brow Studio',
                'Benghazi',
                'الحدائق',
                'Al-Hadayeq',
                'Beauty & Salon',
                'وجهة نسائية معروفة في منطقة الحدائق ببنغازي للعناية بالبشرة وتنظيفها العميق، وتنسيق الحواجب والرموش بجودة ودقة عالية. شاركي تجربتك عبر منصة تقدير ليبيا.',
                'Popular ladies aesthetic studio in Al-Hadayeq, Benghazi recognized for precision brow artistry, lash styling, and clinical facial skin care.',
                NULL,
                NULL
            ),
            (
                'souq-al-mushir-gold-souk-tripoli',
                'سوق المشير وسوق الذهب — المدينة القديمة',
                'Souq Al-Mushir & Tripoli Gold Souk',
                'Tripoli',
                'المدينة القديمة',
                'Old City Medina',
                'Fashion & Retail',
                'قلب تجهيز العروس الليبية والتسوق التراثي في المدينة القديمة بطرابلس: محلات الذهب والمجوهرات التقليدية (المرتعشة، الدملج، الخلال) إلى جانب أرقى محلات الرداء الطرابلسي المطرز والملابس التقليدية والعطور. شاركي تجربتك وتقديرك.',
                'Tripoli’s historic Medina destination for Libyan bridal shopping, handcrafted gold jewelry (Souq Al-Siagha), embroidered traditional Libyan Rida attire, silk textiles, and heritage perfumes.',
                '/images/blog/libyan-bridal-gold-souk.jpg',
                jsonb_build_object(
                    'author', 'Abdul-Jawad Elhusuni',
                    'authorAr', 'عبدالجواد الحسوني (Abdul-Jawad Elhusuni)',
                    'license', 'CC BY-SA 3.0',
                    'sourceUrl', 'https://commons.wikimedia.org/wiki/File:Souq_el_Siagha_Tripoli_Libya.JPG'
                )
            )
        ) AS t(
            slug, name_ar, english_name, region, neighborhood_ar, neighborhood_en, category, desc_ar, desc_en, banner_img, photo_credit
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
                'Curated Libya Women Lifestyle & Wellness',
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
                jsonb_build_object('primaryColor', '#be185d', 'secondaryColor', '#0f172a'),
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
