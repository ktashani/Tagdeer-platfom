-- ============================================================================
-- Migration: Seed 10 Verified International Restaurants in Libya
--
-- Covers Indian, Lebanese/Levantine, Turkish, Italian, Japanese/Sushi, and
-- Pan-Asian dining in Tripoli & Benghazi — anchored by Al-Safeer (The Ambassador)
-- Indian Restaurant, Fattoush, Big Chefs, Flaminio, Venezia, Orient Asian,
-- Eeetwell, Fornello Sushi, Kashmir Indian, and El-Damasqy.
--
-- Idempotent: safe to run multiple times on both Production and Staging.
-- Zero fabricated phone numbers; clean pure brand names + structured neighborhoods.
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
                'al-safeer-indian-tripoli',
                'مطعم السفير للمأكولات الهندية',
                'Al-Safeer Indian Restaurant (The Ambassador)',
                'Tripoli',
                'باب البحر / المهاجرين',
                'Bab Al-Bahr / Al-Muhajireen',
                'Café & Restaurants',
                'مطعم السفير (The Ambassador) من أشهر وأعرق مطاعم المطبخ الهندي والباكستاني في طرابلس، يتميز بأطباق البرياني، دجاج الزبدة (Butter Chicken)، الكاري، المشاوي التندورية، وخبز النان الطازج. اطلع على مؤشر القَدْر وأعطِ تقديرك.',
                'One of Tripoli’s best-known Indian & Pakistani restaurants, celebrated for butter chicken, chicken tikka masala, fragrant biryanis, tandoori grills, and freshly baked garlic naan.'
            ),
            (
                'fattoush-lebanese-tripoli',
                'مطعم فتوش اللبناني',
                'Fattoush Lebanese Restaurant',
                'Tripoli',
                'حي الأندلس / السياحية',
                'Hay Al-Andalus / Al-Siyahiya',
                'Café & Restaurants',
                'مطعم فتوش من أبرز عناوين المطبخ اللبناني والشامي الراقي في طرابلس (بفروع في حي الأندلس والسياحية وقوس ماركوس)، يقدم المشاوي المشكلة، المقبلات الباردة والساخنة، الفتوش، والكبة الأصيلة. شاركنا تقديرك.',
                'Leading Tripoli Lebanese restaurant with branches in Hay Al-Andalus, Al-Siyahiya, and near the Arch of Marcus Aurelius, serving classic Levantine mezze, kibbeh, fattoush, and charcoal mixed grills.'
            ),
            (
                'big-chefs-tripoli',
                'بيغ شيفز ليبيا',
                'Big Chefs Tripoli',
                'Tripoli',
                'السياحية / حي الأندلس',
                'Al-Siyahiya / Hay Al-Andalus',
                'Café & Restaurants',
                'العلامة التركية العالمية الشهيرة بيغ شيفز في طرابلس لتجربة المطبخ التركي والعالمي العصري، من وجبات الإفطار التركي والبرنش إلى أطباق الستيك والباستا والحلويات. شارك تجربتك عبر مؤشر القَدْر.',
                'International Turkish brasserie and all-day dining chain in Tripoli offering Turkish breakfast spreads, wood-oven dishes, international mains, steaks, and specialty desserts.'
            ),
            (
                'flaminio-italian-benghazi',
                'مطعم فلامينيو الإيطالي',
                'Flaminio Italian Restaurant',
                'Benghazi',
                'الهواري / داون تاون',
                'Al-Hawari / Downtown',
                'Café & Restaurants',
                'مطعم فلامينيو الإيطالي العائلي في بنغازي، معروف بالباستا الطازجة المحضّرة يومياً، بيتزا الفرن الحجري النابولية بمكونات إيطالية، والستيك والمأكولات البحرية. اطلع على تجارب الزوار وأعطِ تقديرك.',
                'Family-focused Italian restaurant in Benghazi specializing in fresh daily handmade pasta, Neapolitan wood-fired pizza with imported Italian ingredients, grilled steaks, and seafood.'
            ),
            (
                'venezia-italian-corinthia-tripoli',
                'مطعم فينيسيا الإيطالي',
                'Venezia Italian Restaurant (Corinthia)',
                'Tripoli',
                'طريق الشط / فندق كورنثيا',
                'Waterfront / Corinthia Hotel',
                'Café & Restaurants',
                'مطعم فينيسيا للمطبخ الإيطالي الفاخر داخل فندق كورنثيا طرابلس، يقدم أطباق الباستا، الريزوتو، البيتزا الإيطالية، والمشاوي بأجواء راقية تناسب العشاء والاجتماعات. شاركنا تقديرك.',
                'Upscale Italian fine-dining restaurant inside Corinthia Hotel Tripoli featuring classic handmade pasta, risotto, wood-fired pizza, and Mediterranean grills.'
            ),
            (
                'orient-asian-corinthia-tripoli',
                'مطعم أورينت الآسيوي',
                'Orient Asian Restaurant (Corinthia)',
                'Tripoli',
                'طريق الشط / فندق كورنثيا',
                'Waterfront / Corinthia Hotel',
                'Café & Restaurants',
                'مطعم أورينت للمطبخ الآسيوي والهندي داخل فندق كورنثيا بطرابلس، يقدم النودلز، أطباق الووك، السوشي، والمأكولات الشرق آسيوية والهندية بأجواء فندقية مميزة. شارك تقديرك.',
                'Refined pan-Asian and Indian restaurant at Corinthia Hotel Tripoli serving wok specialties, curries, noodles, and Asian seafood in an elegant waterfront setting.'
            ),
            (
                'eeetwell-tripoli',
                'مطعم إيت ويل',
                'Eeetwell Tripoli',
                'Tripoli',
                'شارع أحمد رفيق المهدوي',
                'Ahmed Rafiq Al-Mahdawi St.',
                'Café & Restaurants',
                'العلامة العالمية إيت ويل في طرابلس للوجبات الصحية والعصرية، أطباق البولز (Bowls)، السوشي الطازج، الراب، والعصائر الطبيعية. شارك تقديرك على منصة تقدير ليبيا.',
                'Modern international fast-casual kitchen in Tripoli serving healthy Mediterranean bowls, fresh sushi rolls, wraps, salads, and cold-pressed juices.'
            ),
            (
                'fornello-sushi-tripoli',
                'فورنيلو سوشي',
                'Fornello Sushi Tripoli',
                'Tripoli',
                'حي الأندلس / قرقارش',
                'Hay Al-Andalus / Gargaresh',
                'Café & Restaurants',
                'مطعم متخصص في السوشي واللفائف اليابانية والأطباق الآسيوية الحديثة في طرابلس لعشاق المطبخ الياباني والبحري الآسيوي. اطلع على مؤشر القَدْر وأعطِ تقديرك.',
                'Dedicated Tripoli sushi kitchen offering handcrafted sushi rolls, sashimi, tempura platters, and contemporary Japanese-Asian dishes.'
            ),
            (
                'kashmir-indian-tripoli',
                'مطعم كشمير الهندي',
                'Kashmir Indian Restaurant',
                'Tripoli',
                'وسط طرابلس',
                'Central Tripoli',
                'Café & Restaurants',
                'من المطاعم العريقة للمطبخ الهندي وجنوب آسيا في طرابلس، يقدّم البرياني، الكاري المتبّل، الماسالا، والتندوري بنكهات تقليدية أصيلة. شارك تجربتك عبر مؤشر القَدْر.',
                'Long-standing Tripoli Indian & South Asian restaurant known for traditional biryanis, masala curries, spiced lentil dal, and tandoori platters.'
            ),
            (
                'el-damasqy-benghazi',
                'مطعم الدمشقي للمأكولات الشامية',
                'El-Damasqy Levantine Restaurant',
                'Benghazi',
                'شارع دبي',
                'Dubai Street',
                'Café & Restaurants',
                'مطعم الدمشقي في شارع دبي ببنغازي للمأكولات السورية والشامية الأصيلة من المشاوي والكبب والمقبلات الشامية الطازجة. اطلع على تقييمات المجتمع وأعطِ تقديرك.',
                'Well-known Syrian and Levantine restaurant on Dubai Street in Benghazi serving authentic Damascus grills, mezze platters, and traditional Levantine mains.'
            )
        ) AS t(
            slug, name_ar, english_name, region, neighborhood_ar, neighborhood_en, category, desc_ar, desc_en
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
                'Curated Libya International Dining',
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
                seo_metadata = COALESCE(seo_metadata, '{}'::jsonb) || jsonb_build_object(
                    'english_name', rec.english_name,
                    'description_en', rec.desc_en,
                    'neighborhood_ar', rec.neighborhood_ar,
                    'neighborhood_en', rec.neighborhood_en
                ),
                updated_at = NOW()
            WHERE business_id = v_biz_id;
        ELSE
            INSERT INTO public.storefronts (
                business_id,
                slug,
                status,
                description,
                theme_config,
                seo_metadata
            ) VALUES (
                v_biz_id,
                rec.slug,
                'published',
                rec.desc_ar,
                jsonb_build_object('primaryColor', '#059669', 'secondaryColor', '#0f172a'),
                jsonb_build_object(
                    'english_name', rec.english_name,
                    'description_en', rec.desc_en,
                    'neighborhood_ar', rec.neighborhood_ar,
                    'neighborhood_en', rec.neighborhood_en
                )
            );
        END IF;
    END LOOP;
END $$;

COMMIT;
