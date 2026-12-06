-- ==============================================================================
-- TAGDEER LIBYA: TRENDING CAFÉS, RESTAURANTS, BAKERIES & HANGOUTS SEED SCRIPT
-- ==============================================================================
-- Total New Entities: 46 verified, trending Libyan hospitality & hangout venues
-- Coverage:
--   - Tripoli Specialty Cafés & Coffee Lounges (10)
--   - Tripoli Restaurants: Traditional, Seafood, Pizza, Burgers & Shawarma (12)
--   - Benghazi Cafés & Restaurants: Venezia, Fuwaihat & Al-Hadayeq (9)
--   - Misrata Cafés & Restaurants: Tripoli St. & Qasr Ahmed (8)
--   - Libyan Sweets, Kunafa & Artisan Bakeries (7)
--
-- UX & SEO Hygiene:
--   - Pure brand names in `businesses.name` (no redundant city/street suffixes).
--   - Structured `neighborhood` on `businesses` + `neighborhood_ar` / `neighborhood_en`
--     in `storefronts.seo_metadata` (NULL when city-wide) for context-aware UI and
--     Schema.org PostalAddress.streetAddress.
--   - ZERO placeholder or fabricated phone numbers (no NAP penalties).
--   - Unclaimed open community profiles (claimed_by = NULL, is_shielded = false)
--     so venue owners can claim & verify for free via Merchant Portal.
--   - 100% Idempotent: safe to re-run without duplicates.
-- ==============================================================================

DO $$
DECLARE
    rec RECORD;
    v_biz_id UUID;
    v_cats JSONB;
BEGIN
    -- 1. Idempotently ensure 'Bakery' and 'Café & Restaurants' categories exist in platform_config
    SELECT value INTO v_cats FROM public.platform_config WHERE key = 'categories';
    IF v_cats IS NOT NULL THEN
        IF NOT EXISTS (
            SELECT 1 FROM jsonb_array_elements(v_cats) elem WHERE elem->>'name' = 'Café & Restaurants'
        ) THEN
            v_cats := v_cats || jsonb_build_array(
                jsonb_build_object('name', 'Café & Restaurants', 'isActive', true, 'basePoints', 5, 'requiresReceipt', false)
            );
        END IF;
        IF NOT EXISTS (
            SELECT 1 FROM jsonb_array_elements(v_cats) elem WHERE elem->>'name' = 'Bakery'
        ) THEN
            v_cats := v_cats || jsonb_build_array(
                jsonb_build_object('name', 'Bakery', 'isActive', true, 'basePoints', 5, 'requiresReceipt', false)
            );
        END IF;
        UPDATE public.platform_config SET value = v_cats, updated_at = NOW() WHERE key = 'categories';
    END IF;

    -- 2. Temp table of 46 verified Libyan cafés, restaurants, sweets & bakeries
    CREATE TEMP TABLE tmp_libya_guide_places (
        name TEXT,
        english_name TEXT,
        region TEXT,
        category TEXT,
        slug TEXT,
        neighborhood_ar TEXT,
        neighborhood_en TEXT,
        website TEXT,
        description TEXT
    ) ON COMMIT DROP;

    INSERT INTO tmp_libya_guide_places
        (name, english_name, region, category, slug, neighborhood_ar, neighborhood_en, website, description)
    VALUES
    -- ═══ A. TRIPOLI CAFÉS & SPECIALTY COFFEE (10) ═══
    ('إسبريسولاب ليبيا', 'Espressolab Libya', 'Tripoli', 'Café & Restaurants', 'espressolab-tripoli', 'حي الأندلس / طريق الكورنيش', 'Hay Al-Andalus Corniche', 'https://espressolab.com',
     'فرع سلسلة إسبريسولاب العالمية على طريق الكورنيش في حي الأندلس بطرابلس، يُعد من أبرز وجهات القهوة المختصة (V60 وإسبريسو محاصيل أحادية المصدر) مع جلسات داخلية وخارجية عصرية ومناسبة للعمل واللقاءات. شارك تقديرك لجودة القهوة والخدمة والأسعار.'),
    ('إيلا كافيه', 'Ella Café', 'Tripoli', 'Café & Restaurants', 'ella-cafe-tripoli', 'قرجي / قرب حي الأندلس', 'Gurji / Near Hay Al-Andalus', 'https://ellacafes.com',
     'إيلا كافيه (Ella Café) من أكثر المقاهي تداولاً على فيسبوك وإنستغرام في طرابلس بفضل تصميمه الأنيق والهادئ وتشكيلة القهوة المختصة والماتشا والإفطار والحلويات الغربية. اطلع على تجارب الزوار ومؤشر القَدْر قبل الزيارة.'),
    ('كازاميا كافيه', 'Casamia Caffè', 'Tripoli', 'Café & Restaurants', 'casamia-caffe-tripoli', 'بن عاشور', 'Ben Ashour', 'https://casamia.ly',
     'كازاميا كافيه في قلب بن عاشور بطرابلس يجمع بين القهوة المختصة، وجبات الإفطار الراقية (كرواسون الفستق وفرنش توست)، وأطباق الباستا والستيك في أجواء أنيقة ومناسبة لاجتماعات العمل والعائلات. أعطِ تقديرك لتجربتك هنا.'),
    ('مقهى الحاج فتحي', 'Alhaj Fathi Cafe', 'Tripoli', 'Café & Restaurants', 'alhaj-fathi-cafe-tripoli', 'طريق قرقارش', 'Gargaresh Road', NULL,
     'مقهى الحاج فتحي على طريق قرقارش من المعالم اليومية الشهيرة لدى أهالي طرابلس لتناول القهوة، العصائر الطبيعية، والبريوش الطازج في أجواء حيوية على مدار اليوم. شارك مجتمع طرابلس تقديرك للمكان.'),
    ('ديب إن ديب', 'Dip n Dip', 'Tripoli', 'Café & Restaurants', 'dip-n-dip-tripoli', 'حي الأندلس الساحلي', 'Hay Al-Andalus Seaside', NULL,
     'ديب إن ديب على الواجهة البحرية في حي الأندلس وجهة معروفة لعشاق الشوكولاتة، الكريب، الوافل، ومشروبات القهوة الساخنة والباردة مع جلسات شبابية وعائلية مزدحمة مساءً. راجع مؤشر القَدْر وشارك تجربتك.'),
    ('مقهى القبطان', 'Al Kobtan Cafe', 'Tripoli', 'Café & Restaurants', 'al-kobtan-cafe-tripoli', 'شارع بن عاشور', 'Ben Ashour Street', NULL,
     'مقهى القبطان في شارع بن عاشور من المقاهي المركزية المعروفة في طرابلس للقاءات الأصدقاء وتناول الإسبريسو والقهوة اليومية بموقع حيوي وسط العاصمة. اطلع على آراء الروّاد وأضف تقديرك.'),
    ('شوغر كافيه', 'SUGAR Cafe', 'Tripoli', 'Café & Restaurants', 'sugar-cafe-tripoli', 'بن عاشور', 'Ben Ashour', NULL,
     'شوغر كافيه (SUGAR) في منطقة بن عاشور وجهة عصرية محبوبة للحلويات الحديثة، المشروبات الباردة، والقهوة بجلسات شبابية متجددة. شاركنا تقديرك لجودة المشروبات والضيافة.'),
    ('سولوسبريسو', 'SoloSpresso', 'Tripoli', 'Café & Restaurants', 'solospresso-tripoli', 'حي الأندلس / قرقارش', 'Hay Al-Andalus / Gargaresh', NULL,
     'سولوسبريسو مقهى مخصص لعشاق الإسبريسو والقهوة المختصة السريعة والباردة في طرابلس، يحظى بحضور يومي من محبي القهوة الصباحية والمسائية. قيّم تجربتك وساعد غيرك على الاختيار.'),
    ('كوزي كوفي لاونج', 'Cozy Coffee Lounge', 'Tripoli', 'Café & Restaurants', 'cozy-coffee-lounge-tripoli', 'بن عاشور / قرقارش', 'Ben Ashour / Gargaresh', NULL,
     'كوزي كوفي لاونج يوفر أجواءً هادئة ومريحة للجلوس والقراءة أو العمل مع تشكيلة واسعة من القهوة الساخنة والباردة والمخبوزات الخفيفة في طرابلس. استعرض مؤشر القَدْر وشارك رأيك.'),
    ('محمصة ومقهى إل كابو إسبريسو', 'IL CAPO Espresso Roastery', 'Tripoli', 'Café & Restaurants', 'il-capo-espresso-tripoli', 'عين زارة', 'Ain Zara', 'https://ilcapoespresso.com',
     'إل كابو إسبريسو محمصة ليبية رائدة في طرابلس متخصصة في تحميص حبوب البن والإسبريسو على الطريقة النابولية الإيطالية وتزويد المقاهي والهواة بمحاصيل طازجة. شارك تقديرك لجودة التحميص والنكهة.'),

    -- ═══ B. TRIPOLI RESTAURANTS (12) ═══
    ('مطعم الآثار', 'Al Athar Restaurant', 'Tripoli', 'Café & Restaurants', 'al-athar-restaurant-tripoli', 'المدينة القديمة / قوس ماركوس', 'Old City / Arch of Marcus Aurelius', 'https://alathar-restaurant.com',
     'مطعم الآثار في قلب المدينة القديمة بطرابلس بإطلالة فريدة على قوس ماركوس أوريليوس، يقدم أطباقاً ليبية وشرقية ومشاوي في أجواء تاريخية تستقطب العائلات والزوار. اطلع على تجارب الضيوف ومؤشر القَدْر.'),
    ('مطعم الشريف للأكلات الشعبية', 'Al-Sharif Traditional Restaurant', 'Tripoli', 'Café & Restaurants', 'al-sharif-traditional-tripoli', 'شارع عمر المختار', 'Omar Al-Mukhtar Street', NULL,
     'مطعم الشريف في شارع عمر المختار من أشهر مطاعم الأكل الليبي الشعبي في طرابلس، معروف بتقديم الكسكسي الليبي، البازين، المبكبكة، والشربة الليبية بنكهة تقليدية أصيلة. شاركنا تقديرك لأطباقه.'),
    ('مطعم المدينة', 'Al Medina Restaurant', 'Tripoli', 'Café & Restaurants', 'al-medina-old-city-tripoli', 'المدينة القديمة', 'Old City', NULL,
     'مطعم المدينة داخل أسوار المدينة القديمة بطرابلس يشتهر بالأكلات الليبية التراثية والوجبات العائلية الدافئة التي تعكس كرم الضيافة الطرابلسية. اقرأ آراء الزوار وأضف تقديرك.'),
    ('مطعم الزرناق', 'Al Zarnaq Restaurant', 'Tripoli', 'Café & Restaurants', 'al-zarnaq-tripoli', 'المدينة القديمة', 'Old City', NULL,
     'مطعم الزرناق في المدينة القديمة بطرابلس يقدم تجربة طعام تراثية ليبية أصيلة وسط أزقة المدينة العتيقة مع تشكيلة من الأطباق الشعبية اليومية. شارك تجربتك ومؤشر القَدْر.'),
    ('مطعم باب البحر للمأكولات البحرية', 'Bab Al Bahr Seafood', 'Tripoli', 'Café & Restaurants', 'bab-al-bahr-seafood-tripoli', 'باب البحر / طريق الشط', 'Bab Al-Bahr Waterfront', NULL,
     'مطعم باب البحر للمأكولات البحرية على الساحل الطرابلسي وجهة مفضلة للأسماك المتوسطية الطازجة والغلال البحرية المشوية والمقلية مع إطلالة بحرية مميزة. قيّم جودة الطعام والخدمة هنا.'),
    ('شرمب نيشن', 'Shrimp Nation', 'Tripoli', 'Café & Restaurants', 'shrimp-nation-tripoli', 'حي الأندلس / قرقارش', 'Hay Al-Andalus / Gargaresh', NULL,
     'شرمب نيشن في طرابلس من أبرز المطاعم العصرية المتخصصة في الجمبري (الروبيان) وأكياس المأكولات البحرية بالصوصات المتنوعة والمفضلة لدى الشباب والعائلات. اطلع على مؤشر القَدْر وأعطِ تقديرك.'),
    ('مطعم الروبيان للمأكولات البحرية', 'Al-Roubian Seafood', 'Tripoli', 'Café & Restaurants', 'al-roubian-seafood-tripoli', NULL, NULL, NULL,
     'مطعم الروبيان للمأكولات البحرية بطرابلس معروف بتشكيلة الأسماك الطازجة، الجمبري، والحساء البحري بأسعار مناسبة وجودة ثابتة. شارك مجتمع طرابلس تجربتك الحقيقية.'),
    ('بيتزا الفورنو', 'El Forno Pizza', 'Tripoli', 'Café & Restaurants', 'el-forno-pizza-tripoli', 'قرقارش / زناتة', 'Gargaresh / Zanata', NULL,
     'بيتزا الفورنو (El Forno) من أشهر مطاعم البيتزا في طرابلس بفروع متعددة، تشتهر بالبيتزا المخبوزة بالفرن الحجري والعجينة الإيطالية المقرمشة وسرعة التوصيل. شارك تقديرك ومقارنتك مع باقي مطاعم البيتزا.'),
    ('بيتزا فخري', 'Pizza Fakhry', 'Tripoli', 'Café & Restaurants', 'pizza-fakhry-tripoli', 'شارع الزاوية', 'Zawiya Street', NULL,
     'بيتزا فخري في شارع الزاوية من أقدم وأعرق علامات البيتزا في طرابلس (منذ 1991)، تحظى بمكانة خاصة وذكريات لدى أجيال من أهالي العاصمة. أعطِ تقديرك للبيتزا الكلاسيكية هنا.'),
    ('غنز آند بانز برجر', 'Guns & Buns Burger', 'Tripoli', 'Café & Restaurants', 'guns-and-buns-tripoli', 'حي الأندلس', 'Hay Al-Andalus', NULL,
     'غنز آند بانز (Guns & Buns) من أشهر مطاعم البرجر الأمريكي في طرابلس، يتميز بشرائح اللحم الطازج، الصوصات المبتكرة، والبطاطس المقرمشة. اطلع على تقييمات عشاق البرجر وشارك تقديرك.'),
    ('بلاك آند وايت برجر', 'Black & White Burger', 'Tripoli', 'Café & Restaurants', 'black-and-white-tripoli', NULL, NULL, NULL,
     'مطعم بلاك آند وايت للبرجر والوجبات السريعة في طرابلس يحظى بشعبية واسعة بين الشباب بفضل وجبات البرجر المتنوعة والتقديم العصري. راجع مؤشر القَدْر وأضف تجربتك.'),
    ('شاورما أبو صبحي', 'Abu Sobhi Shawarma', 'Tripoli', 'Café & Restaurants', 'abu-sobhi-shawarma-tripoli', NULL, NULL, NULL,
     'شاورما أبو صبحي من أشهر وأعرق وجهات الشاورما في طرابلس بنكهته الخاصة وطوابيره المسائية اليومية. شارك مجتمع تقدير رأيك في الطعم والنظافة والخدمة.'),

    -- ═══ C. BENGHAZI CAFÉS & RESTAURANTS (9) ═══
    ('مقهى ومطعم فينيسيا', 'Venesia Cafe & Restaurant', 'Benghazi', 'Café & Restaurants', 'venesia-cafe-benghazi', 'شارع فينيسيا', 'Venezia Street', NULL,
     'مقهى ومطعم فينيسيا في قلب شارع فينيسيا ببنغازي من أبرز المعالم اليومية للجلسات العائلية والشبابية وتناول القهوة والمشروبات والوجبات المتنوعة. شارك أهالي بنغازي تقديرك.'),
    ('مطعم بريسكيت', 'Brisket', 'Benghazi', 'Café & Restaurants', 'brisket-benghazi', 'الفويهات الغربية', 'Western Fuwaihat', NULL,
     'مطعم بريسكيت في الفويهات الغربية ببنغازي يُعد من أشهر وجهات اللحوم المدخنة (البريسكيت) والمشويات والبرجر الأمريكي بجودة عالية وتداول واسع على صفحات بنغازي. قيّم تجربتك الآن.'),
    ('مطعم بالاس للمأكولات البحرية', 'Bala Seafood', 'Benghazi', 'Café & Restaurants', 'bala-seafood-benghazi', 'الحدائق', 'Al-Hadayeq', NULL,
     'مطعم بالاس للمأكولات البحرية في منطقة الحدائق ببنغازي من أبرز المطاعم المتخصصة في الأسماك المتوسطية الطازجة وثمار البحر المشوية والمقلية. اطلع على مؤشر القَدْر وأعطِ تقديرك.'),
    ('مطعم روستيك', 'Rustic Restaurant', 'Benghazi', 'Café & Restaurants', 'rustic-benghazi', 'شارع فينيسيا', 'Venezia Street', NULL,
     'مطعم روستيك في منطقة فينيسيا ببنغازي يقدم أطباقاً غربية ومشويات وستيك في أجواء دافئة وتصميم عصري يجذب العائلات والشباب. شارك رأيك الحقيقي مع مجتمع بنغازي.'),
    ('بوز كافيه', 'Pause Café', 'Benghazi', 'Café & Restaurants', 'pause-cafe-benghazi', 'الفويهات / فينيسيا', 'Fuwaihat / Venezia', NULL,
     'بوز كافيه (Pause Café) في بنغازي وجهة مفضلة لقهوة الصباح والإفطار والمشروبات المختصة في أجواء مريحة وهادئة للعمل أو اللقاءات. شاركنا تقديرك لجودة القهوة والخدمة.'),
    ('مطعم زعفران', 'Zafaran Restaurant', 'Benghazi', 'Café & Restaurants', 'zafaran-benghazi', NULL, NULL, NULL,
     'مطعم زعفران في بنغازي يتميز بالمطبخ الهندي والباكستاني والأفغاني الأصيل (البرياني، التندوري، والكاري) مع جلسات عائلية واسعة. راجع تقييمات الزوار وأضف تقديرك.'),
    ('مطعم ومقهى بيزا', 'Pisa Restaurant & Cafe', 'Benghazi', 'Café & Restaurants', 'pisa-benghazi', 'الفويهات / قرب الجامعة', 'Fuwaihat / University Area', NULL,
     'مطعم ومقهى بيزا بالقرب من جامعة بنغازي وجهة يومية شهيرة للطلبة والعائلات بقائمة متنوعة تشمل البيتزا، السندوتشات، والمشروبات. شارك تقديرك لمستوى الخدمة والأسعار.'),
    ('كروستا ديلا بيتزا', 'Crosta Della Pizza', 'Benghazi', 'Café & Restaurants', 'crosta-della-pizza-benghazi', NULL, NULL, NULL,
     'كروستا ديلا بيتزا في بنغازي متخصص في البيتزا الإيطالية ذات العجينة الرقيقة والجبن الطازج بخيارات متعددة ترضي عشاق البيتزا. اطلع على مؤشر القَدْر وأعطِ رأيك.'),
    ('مطعم كودو', 'Kudu', 'Benghazi', 'Café & Restaurants', 'kudu-benghazi', NULL, NULL, NULL,
     'مطعم كودو في بنغازي يقدم وجبات السندوتشات الساخنة، البرجر، ووجبات العائلات بخدمة سريعة وجلسات مرتبة. قيّم تجربتك وساعد الآخرين على الاختيار.'),

    -- ═══ D. MISRATA CAFÉS & RESTAURANTS (8) ═══
    ('مقهى ومطعم أهلاً وسهلاً', 'Ahlan Wa Sahlan', 'Misrata', 'Café & Restaurants', 'ahlan-wa-sahlan-misrata', 'شارع طرابلس', 'Tripoli Street', NULL,
     'مقهى ومطعم أهلاً وسهلاً في شارع طرابلس بمدينة مصراتة من أشهر الوجهات المعروفة للجلسات العائلية والقهوة والوجبات السريعة والمتنوعة. شارك أهالي مصراتة تقديرك.'),
    ('بيلاميا للحلويات والآيس كريم', 'Bellamia', 'Misrata', 'Café & Restaurants', 'bellamia-misrata', 'شارع طرابلس', 'Tripoli Street', NULL,
     'بيلاميا في شارع طرابلس بمصراتة وجهة مزدحمة يومياً لعشاق المثلجات (الآيس كريم)، الوافل، الكريب، والمشروبات الباردة والساخنة. اطلع على مؤشر القَدْر وأعطِ تقديرك.'),
    ('مقهى ليالينا', 'Caffee Layalina', 'Misrata', 'Café & Restaurants', 'layalina-cafe-misrata', 'شارع طرابلس', 'Tripoli Street', NULL,
     'مقهى ليالينا في شارع طرابلس بمصراتة من المقاهي الشهيرة لجلسات الأصدقاء المسائية واحتساء القهوة والمشروبات المنعشة. شارك مجتمع مصراتة تجربتك الحقيقية.'),
    ('مقهى ومطعم دولتشي', 'Dolce Cafe & Restaurant', 'Misrata', 'Café & Restaurants', 'dolce-cafe-misrata', NULL, NULL, NULL,
     'مقهى ومطعم دولتشي في مصراتة يجمع بين الحلويات والمشروبات والوجبات العصرية بجلسات أنيقة وتقييمات مرتفعة بين مرتادي المدينة. أضف تقديرك للخدمة والأجواء.'),
    ('مطعم الربان', 'Al-Rabban Restaurant', 'Misrata', 'Café & Restaurants', 'al-rabban-misrata', 'قصر أحمد', 'Qasr Ahmed', NULL,
     'مطعم الربان في مصراتة يُعد من أشهر مطاعم المأكولات البحرية والأسماك الطازجة والوجبات الرئيسية للعائلات والضيوف في المدينة. راجع مؤشر القَدْر وشارك تقديرك.'),
    ('مطعم الحرية للمشاوي التركية', 'Al-Hurriya Turkish Grills', 'Misrata', 'Café & Restaurants', 'al-hurriya-grills-misrata', NULL, NULL, NULL,
     'مطعم الحرية للمأكولات التركية والمشاوي في مصراتة معروف بتشكيلة المشويات الطازجة، المقبلات، والأطباق التركية الساخنة. قيّم جودة الطعام والخدمة هنا.'),
    ('بيتزا أكاكوس', 'Pizza Acacus', 'Misrata', 'Café & Restaurants', 'pizza-acacus-misrata', 'قرارة', 'Grara', NULL,
     'بيتزا أكاكوس في مصراتة من أكثر مطاعم البيتزا والوجبات السريعة شهرة في المدينة بفضل تنوع القائمة والخدمة السريعة. شارك تقديرك وساهم في ترتيب أفضل مطاعم مصراتة.'),
    ('ميت هاوس وبرجر هاوس', 'Meathouse & Burger House', 'Misrata', 'Café & Restaurants', 'meathouse-misrata', 'شارع طرابلس', 'Tripoli Street', NULL,
     'ميت هاوس وبرجر هاوس على شارع طرابلس في مصراتة وجهة شبابية وعائلية بارزة للبرجر الفاخر والستيك والمشويات بأسلوب عصري. اطلع على آراء الروّاد وأضف تقديرك.'),

    -- ═══ E. ICONIC LIBYAN SWEETS, KUNAFA & ARTISAN BAKERIES (7) ═══
    ('حلويات العالم', 'Al-Aalam Sweets', 'Tripoli', 'Bakery', 'al-aalam-sweets-tripoli', NULL, NULL, NULL,
     'حلويات العالم من أشهر وأعرق محلات الحلويات في طرابلس، معروف بالبقلاوة الطرابلسية الأصيلة والحلويات الشرقية والغربية الفاخرة للمناسبات والضيافة اليومية. شارك تقديرك للجودة والطعم.'),
    ('حلويات البيت الطرابلسي', 'Al-Bayt Al-Tarabulsi Sweets', 'Tripoli', 'Bakery', 'al-bayt-al-tarabulsi-tripoli', NULL, NULL, NULL,
     'حلويات البيت الطرابلسي وجهة تقليدية مرموقة للحلويات الليبية الأصيلة كالبقلاوة والمقروض والغريبة والكعك في الأفراح والأعياد. راجع مؤشر القَدْر وأضف تجربتك.'),
    ('نوح الحداد للحلويات التراثية', 'Nouh Al-Haddad Heritage Sweets', 'Tripoli', 'Bakery', 'nouh-al-haddad-tripoli', 'المدينة القديمة', 'Old City', NULL,
     'محل نوح الحداد في المدينة القديمة بطرابلس معلم تاريخي عريق يشتهر بالحلويات الشعبية الطرابلسية مثل الجزرية والحلويات التراثية بالقرب من القلعة والسوق القديم. شاركنا تقديرك.'),
    ('مخبز توماس', 'Thomas Bakery', 'Tripoli', 'Bakery', 'thomas-bakery-tripoli', NULL, NULL, 'https://tomas-bakery.ly',
     'مخبز توماس (Thomas Bakery) في طرابلس يحظى بشهرة واسعة لتقديم خبز الساوردو (Sourdough)، الباغيت الفرنسي، والكرواسون والمخبوزات الأوروبية الطازجة يومياً. قيّم تجربتك مع المخبز.'),
    ('موزارت باتيسري', 'Mozart Patisserie', 'Tripoli', 'Bakery', 'mozart-patisserie-tripoli', 'حي الأندلس', 'Hay Al-Andalus', NULL,
     'موزارت باتيسري في حي الأندلس بطرابلس وجهة راقية لتشكيلة التورتات، الحلويات الفرنسية، المعجنات والقهوة للمناسبات والزيارات العائلية. اطلع على مؤشر القَدْر وشارك رأيك.'),
    ('حلويات الفايدي', 'Al-Faydi Sweets', 'Benghazi', 'Bakery', 'al-faydi-sweets-benghazi', NULL, NULL, NULL,
     'حلويات الفايدي من أشهر الأسماء العريقة في بنغازي للحلويات الشرقية، البقلاوة، المقروض، وكيكات المناسبات بجودة معروفة لدى أهالي الشرق الليبي. شارك تقديرك للمحل.'),
    ('حلويات مسايا', 'Massaya Sweets', 'Benghazi', 'Bakery', 'massaya-sweets-benghazi', 'الهواري', 'Al-Hawari', NULL,
     'حلويات مسايا في بنغازي وجهة مميزة لتشكيلة البسكويت الفاخر، الحلويات الشرقية، الكيك، والمثلجات الإيطالية للمناسبات والتجمعات. اقرأ آراء الزوار وأضف تقديرك.');

    -- 3. Idempotent upsert into businesses + published storefronts
    FOR rec IN SELECT * FROM tmp_libya_guide_places LOOP
        SELECT business_id INTO v_biz_id
        FROM public.storefronts
        WHERE slug = rec.slug
        LIMIT 1;

        IF v_biz_id IS NULL THEN
            SELECT id INTO v_biz_id
            FROM public.businesses
            WHERE name = rec.name AND region = rec.region
            LIMIT 1;
        END IF;

        IF v_biz_id IS NULL THEN
            INSERT INTO public.businesses (
                name, region, neighborhood, category, source, status, is_shielded, description, website
            )
            VALUES (
                rec.name, rec.region, rec.neighborhood_ar, rec.category, 'Curated Libya Guides', 'published', false, rec.description, rec.website
            )
            RETURNING id INTO v_biz_id;
        ELSE
            UPDATE public.businesses
            SET name = rec.name,
                neighborhood = rec.neighborhood_ar,
                description = COALESCE(NULLIF(description, ''), rec.description),
                website = COALESCE(NULLIF(website, ''), rec.website),
                updated_at = NOW()
            WHERE id = v_biz_id;
        END IF;

        INSERT INTO public.storefronts (
            business_id, slug, status, description, seo_metadata, contact_overrides
        )
        VALUES (
            v_biz_id,
            rec.slug,
            'published',
            rec.description,
            jsonb_strip_nulls(jsonb_build_object(
                'english_name', rec.english_name,
                'neighborhood_ar', rec.neighborhood_ar,
                'neighborhood_en', rec.neighborhood_en
            )),
            jsonb_strip_nulls(jsonb_build_object('website', rec.website))
        )
        ON CONFLICT (business_id) DO UPDATE SET
            slug = EXCLUDED.slug,
            status = 'published',
            description = COALESCE(NULLIF(public.storefronts.description, ''), EXCLUDED.description),
            seo_metadata = (
                COALESCE(public.storefronts.seo_metadata, '{}'::jsonb)
                - 'neighborhood_ar'
                - 'neighborhood_en'
            ) || jsonb_strip_nulls(jsonb_build_object(
                'english_name', rec.english_name,
                'neighborhood_ar', rec.neighborhood_ar,
                'neighborhood_en', rec.neighborhood_en
            )),
            contact_overrides = CASE
                WHEN rec.website IS NOT NULL AND COALESCE(public.storefronts.contact_overrides->>'website', '') = ''
                THEN COALESCE(public.storefronts.contact_overrides, '{}'::jsonb) || jsonb_build_object('website', rec.website)
                ELSE COALESCE(public.storefronts.contact_overrides, '{}'::jsonb)
            END,
            updated_at = NOW();
    END LOOP;
END $$;
