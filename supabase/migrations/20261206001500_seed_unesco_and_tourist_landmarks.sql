-- ============================================================================
-- Migration: Seed 10 Real Libyan Tourist Landmarks & UNESCO World Heritage Sites
--
-- Adds:
--   1. "Tourism & Landmarks" category + heritage destination regions in platform_config
--   2. 10 authentic Libyan landmarks (all 5 UNESCO World Heritage Sites + 5 iconic
--      cultural & natural landmarks) into public.businesses & public.storefronts
--      with verified Google Maps coordinates, bilingual English/Arabic descriptions,
--      UNESCO inscription metadata, and openly-licensed real photo credits.
--
-- Idempotent: safe to run multiple times on both Production and Staging.
-- ============================================================================

BEGIN;

-- 1. Ensure "Tourism & Landmarks" category exists in platform_config
UPDATE public.platform_config
SET value = value || jsonb_build_array(
    jsonb_build_object(
        'name', 'Tourism & Landmarks',
        'basePoints', 5,
        'isActive', true,
        'requiresReceipt', false
    )
),
updated_at = NOW()
WHERE key = 'categories'
  AND NOT EXISTS (
      SELECT 1
      FROM jsonb_array_elements(value) AS elem
      WHERE elem->>'name' = 'Tourism & Landmarks'
  );

-- 2. Ensure heritage destination regions exist in platform_config
DO $$
DECLARE
    r_name TEXT;
BEGIN
    FOREACH r_name IN ARRAY ARRAY['Al-Khums', 'Sabratha', 'Ghadames', 'Al-Bayda', 'Ghat', 'Ubari']
    LOOP
        UPDATE public.platform_config
        SET value = value || jsonb_build_array(jsonb_build_object('name', r_name, 'isActive', true)),
            updated_at = NOW()
        WHERE key = 'regions'
          AND NOT EXISTS (
              SELECT 1
              FROM jsonb_array_elements(value) AS elem
              WHERE elem->>'name' = r_name
          );
    END LOOP;
END $$;

-- 3. Upsert 10 Authentic Libyan Tourist Landmarks & UNESCO World Heritage Sites
DO $$
DECLARE
    rec RECORD;
    v_biz_id UUID;
BEGIN
    FOR rec IN
        SELECT * FROM (VALUES
            (
                'leptis-magna-libya',
                'لبدة الكبرى الأثرية',
                'Leptis Magna Archaeological Site',
                'Al-Khums',
                'لبدة الأثرية',
                'Labdah Coast',
                'Tourism & Landmarks',
                'https://www.google.com/maps/dir/?api=1&destination=32.6391,14.2906',
                '/images/landmarks/leptis-magna.jpg',
                'من أعظم المدن الرومانية المحفوظة في حوض المتوسط وموقع تراث عالمي مسجّل في اليونسكو منذ 1982. تضم المسرح الروماني المطل على البحر، قوس سيبتيموس سيفيروس، البازيليكا، والحمامات الهادريانية على بُعد قرابة 120 كم شرق طرابلس.',
                'One of the best-preserved Roman cities in the entire Mediterranean and a UNESCO World Heritage Site since 1982. Highlights include the seaside Roman Theatre, Arch of Septimius Severus, Severan Basilica, and Hadrianic Baths, roughly 120 km east of Tripoli.',
                true, 1982, '183',
                'ساعتان تقريباً بالسيارة شرق طرابلس عبر الطريق الساحلي باتجاه مدينة الخمس — يُنصح بالانطلاق صباحاً.',
                'About 1.5–2 hours east of Tripoli along the coastal highway toward Al-Khums. Start early in the morning for cool light and plenty of walking time.',
                'Luca Galuzzi (Lucag)', 'لوكا غالوتزي (Luca Galuzzi)', 'CC BY-SA 2.5', 'https://creativecommons.org/licenses/by-sa/2.5/', 'https://commons.wikimedia.org/wiki/File:Libya_5453_Leptis_Magna_Luca_Galuzzi_2007.jpg'
            ),
            (
                'sabratha-archaeological-site-libya',
                'صبراتة الأثرية',
                'Sabratha Archaeological Site',
                'Sabratha',
                'المسرح الروماني الساحلي',
                'Roman Theatre Coast',
                'Tourism & Landmarks',
                'https://www.google.com/maps/dir/?api=1&destination=32.8054,12.4842',
                '/images/landmarks/sabratha-theatre.jpg',
                'مدينة فينيقية ورومانية تاريخية وموقع تراث عالمي في اليونسكو منذ 1982، تشتهر بمسرحها الروماني الأيقوني ذي الطوابق الثلاثة من الأعمدة المطلة مباشرة على البحر المتوسط، على بُعد ساعة واحدة غرب طرابلس.',
                'Ancient Phoenician trading post and Roman coastal city inscribed as a UNESCO World Heritage Site in 1982. Famous for its iconic three-story colonnaded Roman Theatre overlooking the Mediterranean, about 70 km west of Tripoli.',
                true, 1982, '184',
                'قرابة ساعة واحدة بالسيارة غرب طرابلس عبر الطريق الساحلي السريع — مثالية لرحلة نصف يوم قبل الغروب.',
                'Roughly 1 hour west of Tripoli on the coastal highway — ideal for a half-day trip timed for golden sunset light on the limestone theatre.',
                'Houss 2020', 'المصور الليبي Houss 2020', 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/', 'https://commons.wikimedia.org/wiki/File:Ancient_Theatre_-_Sabratha_-_Libya_02.jpg'
            ),
            (
                'ghadames-old-town-libya',
                'مدينة غدامس القديمة',
                'Old Town of Ghadames',
                'Ghadames',
                'واحة غدامس وعين الفرس',
                'Ghadames Oasis & Ain Al-Faras',
                'Tourism & Landmarks',
                'https://www.google.com/maps/dir/?api=1&destination=30.1333,9.5000',
                '/images/landmarks/ghadames-old-town.jpg',
                '«لؤلؤة الصحراء» وموقع تراث عالمي في اليونسكو منذ 1986. واحة تاريخية مبنية بالطين والجير الأبيض بممرات مسقوفة مكيّفة طبيعياً وشبكة أسطح متصلة ونبع عين الفرس الشهير.',
                'Known as the "Pearl of the Desert" and a UNESCO World Heritage Site since 1986. An extraordinary whitewashed mud-brick oasis city engineered with shaded covered alleyways, interconnected rooftops, and the historic Ain Al-Faras spring.',
                true, 1986, '362',
                'رحلة برية جنوب غرب طرابلس عبر نالوت (حوالي 600 كم) أو رحلات موسمية — يُفضّل زيارتها بين أكتوبر وأبريل.',
                'Located ~600 km southwest of Tripoli via the Nafusa Mountains (Nalut). Best visited between October and April with an organized local desert guide.',
                'Franzfoto', 'فرانزفوتو (Franzfoto)', 'CC BY-SA 3.0', 'https://creativecommons.org/licenses/by-sa/3.0/', 'https://commons.wikimedia.org/wiki/File:Ghadames_-_Altstadt,_Thermalquelle.jpg'
            ),
            (
                'cyrene-shahat-libya',
                'شحات الأثرية (قورينا)',
                'Cyrene Archaeological Site (Shahat)',
                'Al-Bayda',
                'شحات — الجبل الأخضر',
                'Shahat, Al-Jabal Al-Akhdar',
                'Tourism & Landmarks',
                'https://www.google.com/maps/dir/?api=1&destination=32.8246,21.8580',
                '/images/landmarks/cyrene-temple.jpg',
                'إحدى أعظم مدن العالم الإغريقي القديم وموقع تراث عالمي في اليونسكو منذ 1982. تقع وسط خضرة الجبل الأخضر وتضم معبد زيوس، معبد أبولو، حمامات تراجان، ونبع أبولو بإطلالات بانورامية ساحرة.',
                'One of the principal cities of the ancient Hellenic world and a UNESCO World Heritage Site since 1982. Perched in the lush cedar hills of Al-Jabal Al-Akhdar, featuring the Temple of Zeus, Sanctuary of Apollo, and sweeping mountain terraces.',
                true, 1982, '190',
                'قرابة 200 كم شرق بنغازي عبر طريق البيضاء الجبلي الخلاب — اجمعها في يوم واحد مع ساحل سوسة (أبولونيا).',
                'Around 200 km east of Benghazi along the scenic Green Mountain (Al-Jabal Al-Akhdar) highway near Al-Bayda — pair it with coastal Apollonia (Susa) 20 minutes away.',
                'Saleh Tarab', 'صالح تراب (Saleh Tarab)', 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/', 'https://commons.wikimedia.org/wiki/File:8(Temple_of_Apollo,_Cyrene,_Libya).jpg'
            ),
            (
                'tadrart-acacus-libya',
                'جبال تادرارت أكاكوس',
                'Tadrart Acacus Rock-Art Sites',
                'Ghat',
                'صحراء أكاكوس — فزان',
                'Acacus Mountains, Fezzan',
                'Tourism & Landmarks',
                'https://www.google.com/maps/dir/?api=1&destination=24.8333,10.3333',
                '/images/landmarks/tadrart-acacus.jpg',
                'متحف مفتوح في قلب الصحراء الكبرى وموقع تراث عالمي في اليونسكو منذ 1985، يضم آلاف الرسوم الصخرية التي تعود إلى 12,000 عام قبل الميلاد إلى جانب أقواس حجرية طبيعية شاهقة مثل قوس فوزيجارين وكثبان رملية ذهبية.',
                'An open-air prehistoric museum in the Libyan Sahara and a UNESCO World Heritage Site since 1985. Famous for rock paintings spanning 12,000 BCE to 100 CE alongside towering sandstone arches like Fozzigiaren Arch and deep orange sand dunes.',
                true, 1985, '287',
                'الوصول عبر رحلات منظمة بسيارات الدفع الرباعي ومرشدي الطوارق المحليين انطلاقاً من مدينة غات أو أوباري (الموسم المثالي: نوفمبر – مارس).',
                'Requires licensed 4x4 desert expeditions and local Tuareg guides departing from Ghat or Ubari. Best season: November through March.',
                'Luca Galuzzi (Lucag)', 'لوكا غالوتزي (Luca Galuzzi)', 'CC BY-SA 2.5', 'https://creativecommons.org/licenses/by-sa/2.5/', 'https://commons.wikimedia.org/wiki/File:Libya_5101_Fozzigiaren_Arch_Tadrart_Acacus_Luca_Galuzzi_2007.jpg'
            ),
            (
                'red-castle-tripoli-libya',
                'السرايا الحمراء (القلعة الحمراء)',
                'Assaraya Al-Hamra (Red Castle of Tripoli)',
                'Tripoli',
                'ميدان الشهداء / المدينة القديمة',
                'Martyrs’ Square / Old City',
                'Tourism & Landmarks',
                'https://www.google.com/maps/dir/?api=1&destination=32.8957,13.1806',
                '/images/blog/tripoli-old-city-guide.jpg',
                'المعلم الأيقوني الأبرز في العاصمة طرابلس المطل على ميدان الشهداء والبحر المتوسط. قلعة تاريخية عمرها قرون تحتضن متحف السرايا الحمراء وتشكّل نقطة الانطلاق المثالية لكل زائر يستكشف المدينة القديمة.',
                'Tripoli’s most iconic landmark overlooking Martyrs’ Square and the Mediterranean waterfront. This centuries-old citadel houses the renowned Red Castle Museum and marks the gateway into Tripoli’s walled Old City.',
                false, NULL, NULL,
                'في قلب وسط طرابلس مباشرة على ميدان الشهداء — يسهل الوصول إليها سيراً من الفنادق المركزية أو بالتاكسي خلال دقائق.',
                'Right in central Tripoli on Martyrs’ Square — easily reached within minutes by taxi or on foot from downtown waterfront hotels.',
                'Abdulaziz alkeelani', 'عبدالعزيز الكيلاني (Abdulaziz alkeelani)', 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/', 'https://commons.wikimedia.org/wiki/File:Red_Castle_of_Tripoli.jpg'
            ),
            (
                'marcus-aurelius-arch-tripoli',
                'قوس ماركوس أوريليوس',
                'Arch of Marcus Aurelius',
                'Tripoli',
                'المدينة القديمة',
                'Old City Medina',
                'Tourism & Landmarks',
                'https://www.google.com/maps/dir/?api=1&destination=32.8998,13.1757',
                '/images/blog/libya-travel-essentials.jpg',
                'قوس نصر روماني من الرخام يعود إلى عام 165 ميلادي في قلب المدينة القديمة طرابلس، وهو الأثر الروماني الوحيد القائم من مدينة «أويا» العتيقة وتحيط به مقاهٍ ومطاعم تراثية خلابة.',
                'A remarkably preserved 2nd-century (165 AD) marble Roman triumphal arch in the northern Old City of Tripoli — the last standing monument of ancient Oea, surrounded by atmospheric courtyard restaurants and cafés.',
                false, NULL, NULL,
                'مسافة 10 دقائق مشياً عبر أزقة المدينة القديمة انطلاقاً من ميدان الشهداء أو باب البحر.',
                'A scenic 10-minute walk through the Old City alleys from Martyrs’ Square or directly accessible from the Bab Al-Bahr coastal side.',
                'Yonisab', 'المصور الليبي Yonisab', 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/', 'https://commons.wikimedia.org/wiki/File:Arch_of_Marcus_Aurelius,_Tripoli,_Libya_(1).jpg'
            ),
            (
                'tripoli-old-city-medina',
                'المدينة القديمة طرابلس وأسواقها التراثية',
                'Tripoli Old City (Medina) & Historic Souks',
                'Tripoli',
                'سوق المشير والترك والعطارة',
                'Al-Mushir, Al-Turk & Al-Attara Souks',
                'Tourism & Landmarks',
                'https://www.google.com/maps/dir/?api=1&destination=32.8981,13.1773',
                '/images/landmarks/tripoli-old-city.jpg',
                'قلب طرابلس العتيق بأسواقه المسقوفة التاريخية (سوق المشير، سوق الترك، سوق العطارة، سوق الصاغة)، برج الساعة العثماني، جامع أحمد باشا القره مانلي، والمقاهي التراثية الأصيلة.',
                'Tripoli’s vibrant historic walled quarter filled with vaulted Ottoman souks (Al-Mushir, Al-Turk, Al-Attara, Gold Souk), the landmark Clock Tower, Karamanli Mosque, artisan copper workshops, and authentic local eateries.',
                false, NULL, NULL,
                'ادخل من بوابة سوق المشير أمام السرايا الحمراء؛ الصباح الباكر مثالي للتصوير وبعد العصر تنبض الأسواق بالحياة.',
                'Enter via the Souk Al-Mushir archway facing the Red Castle. Weekday mornings are serene for photography; late afternoons bring the souks alive.',
                'Rob Schleiffert', 'روب شلايفرت (Rob Schleiffert)', 'CC BY-SA 2.0', 'https://creativecommons.org/licenses/by-sa/2.0/', 'https://commons.wikimedia.org/wiki/File:Tripoli_by_night_(12599404353).jpg'
            ),
            (
                'apollonia-susa-libya',
                'أبولونيا الأثرية (سوسة)',
                'Apollonia Ancient Coastal Ruins (Susa)',
                'Al-Bayda',
                'ساحل سوسة — الجبل الأخضر',
                'Susa Coast, Al-Jabal Al-Akhdar',
                'Tourism & Landmarks',
                'https://www.google.com/maps/dir/?api=1&destination=32.9016,21.9708',
                '/images/landmarks/apollonia-susa.jpg',
                'الميناء الإغريقي والبيزنطي العريق لمدينة قورينا على ساحل الجبل الأخضر، يتميّز بمسرحه الإغريقي المنحوت فوق أمواج البحر المتوسط مباشرة وكنائسه البيزنطية وبقايا الميناء الغارق.',
                'The ancient Greek and Byzantine harbor of Cyrene along the turquoise coast of Susa. Highlights include a dramatic cliffside Greek theatre directly above crashing Mediterranean waves, Byzantine basilicas, and submerged harbor ruins.',
                false, NULL, NULL,
                'قرابة 20 دقيقة شمال مدينة شحات (قورينا) نزولاً نحو ساحل سوسة — من أجمل المسارات الساحلية في شرق ليبيا.',
                'Just 20 minutes north down the coastal escarpment from Cyrene (Shahat) — one of the most scenic seaside archaeological walks in eastern Libya.',
                'Mdgl88', 'المصور الليبي Mdgl88', 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/', 'https://commons.wikimedia.org/wiki/File:%D9%85%D8%B3%D8%B1%D8%AD_%D8%A7%D8%BA%D8%B1%D9%8A%D9%82%D9%8A_%D9%85%D8%B7%D9%84_%D8%B9%D9%84%D9%89_%D8%A7%D9%84%D8%A8%D8%AD%D8%B1.jpg'
            ),
            (
                'ubari-lakes-gaberoun-libya',
                'بحيرات أوباري (قبر عون وأم الماء)',
                'Ubari Oasis Lakes (Gaberoun & Umm Al-Maa)',
                'Ubari',
                'بحر الرمال أوباري — فزان',
                'Idehan Ubari Sand Sea, Fezzan',
                'Tourism & Landmarks',
                'https://www.google.com/maps/dir/?api=1&destination=26.8031,13.5356',
                '/images/landmarks/ubari-lakes.jpg',
                'لوحة طبيعية نادرة في قلب بحر رمال أوباري بفزان: بحيرات مالحة زمردية محاطة بأشجار النخيل والكثبان الرملية الذهبية الشاهقة مثل بحيرة قبر عون وبحيرة أم الماء.',
                'A surreal Saharan oasis phenomenon deep inside the Idehan Ubari Sand Sea in Fezzan: emerald saltwater desert lakes like Gaberoun and Umm Al-Maa ringed by date palms and towering golden dunes.',
                false, NULL, NULL,
                'يتطلب سيارة دفع رباعي مع دليل محلي خبير بالقيادة في الكثبان انطلاقاً من أوباري أو جرمه (مثالي بين نوفمبر ومارس).',
                'Accessible exclusively by 4x4 with experienced local Fezzan dune drivers departing from Ubari or Germa — prime desert weather is November to March.',
                'Luca Galuzzi (Lucag)', 'لوكا غالوتزي (Luca Galuzzi)', 'CC BY-SA 2.5', 'https://creativecommons.org/licenses/by-sa/2.5/', 'https://commons.wikimedia.org/wiki/File:Libya_5391_Ubari_Lakes_Luca_Galuzzi_2007.jpg'
            )
        ) AS t(
            slug, name_ar, english_name, region, neighborhood_ar, neighborhood_en, category,
            google_maps_url, banner_url, desc_ar, desc_en,
            is_unesco, unesco_year, unesco_ref,
            getting_there_ar, getting_there_en,
            credit_author, credit_author_ar, credit_license, credit_license_url, credit_source_url
        )
    LOOP
        -- Check if storefront already exists by slug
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
                google_maps_url,
                is_shielded,
                status
            ) VALUES (
                rec.name_ar,
                rec.region,
                rec.neighborhood_ar,
                rec.category,
                'Curated Libya Heritage',
                rec.desc_ar,
                rec.google_maps_url,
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
                google_maps_url = rec.google_maps_url,
                updated_at = NOW()
            WHERE id = v_biz_id;
        END IF;

        -- Upsert storefront (note: auto-publish trigger may already have created one for new businesses)
        IF EXISTS (SELECT 1 FROM public.storefronts WHERE business_id = v_biz_id) THEN
            UPDATE public.storefronts
            SET slug = rec.slug,
                status = 'published',
                banner_url = rec.banner_url,
                description = rec.desc_ar,
                seo_metadata = COALESCE(seo_metadata, '{}'::jsonb) || jsonb_build_object(
                    'english_name', rec.english_name,
                    'description_en', rec.desc_en,
                    'neighborhood_ar', rec.neighborhood_ar,
                    'neighborhood_en', rec.neighborhood_en,
                    'is_unesco', rec.is_unesco,
                    'unesco_year', rec.unesco_year,
                    'unesco_ref', rec.unesco_ref,
                    'getting_there_ar', rec.getting_there_ar,
                    'getting_there_en', rec.getting_there_en,
                    'cover_image', rec.banner_url,
                    'photo_credit', jsonb_build_object(
                        'author', rec.credit_author,
                        'authorAr', rec.credit_author_ar,
                        'license', rec.credit_license,
                        'licenseUrl', rec.credit_license_url,
                        'sourceUrl', rec.credit_source_url,
                        'sourceLabel', 'Wikimedia Commons'
                    )
                ),
                updated_at = NOW()
            WHERE business_id = v_biz_id;
        ELSE
            INSERT INTO public.storefronts (
                business_id,
                slug,
                status,
                banner_url,
                description,
                theme_config,
                seo_metadata
            ) VALUES (
                v_biz_id,
                rec.slug,
                'published',
                rec.banner_url,
                rec.desc_ar,
                jsonb_build_object('primaryColor', '#059669', 'secondaryColor', '#0f172a'),
                jsonb_build_object(
                    'english_name', rec.english_name,
                    'description_en', rec.desc_en,
                    'neighborhood_ar', rec.neighborhood_ar,
                    'neighborhood_en', rec.neighborhood_en,
                    'is_unesco', rec.is_unesco,
                    'unesco_year', rec.unesco_year,
                    'unesco_ref', rec.unesco_ref,
                    'getting_there_ar', rec.getting_there_ar,
                    'getting_there_en', rec.getting_there_en,
                    'cover_image', rec.banner_url,
                    'photo_credit', jsonb_build_object(
                        'author', rec.credit_author,
                        'authorAr', rec.credit_author_ar,
                        'license', rec.credit_license,
                        'licenseUrl', rec.credit_license_url,
                        'sourceUrl', rec.credit_source_url,
                        'sourceLabel', 'Wikimedia Commons'
                    )
                )
            );
        END IF;
    END LOOP;
END $$;

COMMIT;
