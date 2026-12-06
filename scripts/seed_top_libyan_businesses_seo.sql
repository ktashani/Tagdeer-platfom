-- ==============================================================================
-- TAGDEER LIBYA: VERIFIED TOP-SEARCHED LIBYAN BUSINESSES SEO SEED SCRIPT
-- ==============================================================================
-- Total Entities: 84 real, highest-search-volume Libyan brands & institutions
-- Coverage: Telecom/ISPs, Banks, Fintech/Wallets, Tripoli/Benghazi/Misrata
--           Hospitals & Clinics, Shipping/Delivery, E-Commerce, Airlines,
--           Flagship Hotels, and Major Shopping Malls.
--
-- SEO & Trust Hygiene:
--   - ZERO placeholder or fabricated phone numbers (prevents NAP penalties).
--   - Unclaimed open community profiles (claimed_by = NULL, is_shielded = false)
--     so legitimate owners can claim & verify for free via Merchant Portal.
--   - Unique, factual Arabic descriptions per entity to pass Google's thin-content bar.
--   - Stores `english_name` in storefronts.seo_metadata so pages rank for BOTH
--     Arabic and English Google Libya queries while dynamically updating titles
--     with live Gader Index scores as verified community logs accumulate.
--   - 100% Idempotent: safe to re-run without creating duplicates.
-- ==============================================================================

DO $$
DECLARE
    rec RECORD;
    v_biz_id UUID;
    v_cats JSONB;
    v_regs JSONB;
BEGIN
    -- 1. Idempotently ensure 'Banking & Finance' category and 'Misrata' region exist in platform_config
    SELECT value INTO v_cats FROM public.platform_config WHERE key = 'categories';
    IF v_cats IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM jsonb_array_elements(v_cats) elem WHERE elem->>'name' = 'Banking & Finance'
    ) THEN
        UPDATE public.platform_config
        SET value = v_cats || jsonb_build_array(
            jsonb_build_object('name', 'Banking & Finance', 'isActive', true, 'basePoints', 5, 'requiresReceipt', false)
        ),
        updated_at = NOW()
        WHERE key = 'categories';
    END IF;

    SELECT value INTO v_regs FROM public.platform_config WHERE key = 'regions';
    IF v_regs IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM jsonb_array_elements(v_regs) elem WHERE elem->>'name' = 'Misrata'
    ) THEN
        UPDATE public.platform_config
        SET value = v_regs || jsonb_build_array(
            jsonb_build_object('name', 'Misrata', 'isActive', true)
        ),
        updated_at = NOW()
        WHERE key = 'regions';
    END IF;

    -- 2. Staging temp table of verified top-searched Libyan entities
    CREATE TEMP TABLE tmp_libya_seo_businesses (
        name TEXT,
        english_name TEXT,
        region TEXT,
        category TEXT,
        slug TEXT,
        website TEXT,
        description TEXT
    ) ON COMMIT DROP;

    INSERT INTO tmp_libya_seo_businesses (name, english_name, region, category, slug, website, description) VALUES
    -- ═══ TIER 1A: TELECOM & FIBER ISPs (9) ═══
    ('ليبيانا للهاتف المحمول', 'Libyana Mobile Phone', 'Tripoli', 'Tech & Telecommunication', 'libyana-libya', 'https://libyana.ly',
     'شركة ليبيانا للهاتف المحمول تُعد من أكبر مشغلي الاتصالات والإنترنت المحمول (4G/LTE) في ليبيا مع قاعدة مشتركين تمتد عبر كافة المدن الليبية وتطبيق My Libyana لإدارة الباقات والرصيد. اطلع هنا على تجارب المشتركين الفعلية حول جودة التغطية وسرعة الإنترنت وخدمة العملاء ومؤشر القَدْر الموثّق.'),
    ('المدار الجديد', 'Almadar Aljadid', 'Tripoli', 'Tech & Telecommunication', 'almadar-aljadid-libya', 'https://almadar.ly',
     'شركة المدار الجديد هي أول مشغّل للهاتف المحمول في ليبيا، وتقدم خدمات المكالمات وباقات الإنترنت والخدمات الرقمية مثل سداد للشركات والأفراد في طرابلس وبنغازي ومصراتة وباقي المناطق. شارك تقديرك حول استقرار الشبكة وتجربة مراكز الخدمة.'),
    ('ليبيا للاتصالات والتقنية', 'LTT Libya Telecom & Technology', 'Tripoli', 'Tech & Telecommunication', 'ltt-libya', 'https://ltt.ly',
     'شركة ليبيا للاتصالات والتقنية (LTT) المزود الوطني الرئيسي لخدمات الإنترنت الثابت واللاسلكي (ليبيا ماكس وADSL و4G) وخدمات الاستضافة والنطاق الليبي. تصفّح تقييمات المستخدمين وتجاربهم حول سرعة الاتصال والدعم الفني على منصة تقدير.'),
    ('هاتف ليبيا', 'Hatif Libya', 'Tripoli', 'Tech & Telecommunication', 'hatif-libya', 'https://hlc.ly',
     'شركة هاتف ليبيا المسؤولة عن البنية التحتية للاتصالات الثابتة وشبكات الألياف البصرية (الفايبر) الوطنية في ليبيا. اعرف آراء المشتركين حول خدمات التوصيل والصيانة ومؤشر القَدْر المجتمعي.'),
    ('الجيل الجديد للتقنية', 'Al-Jeel Al-Jadeed Technology', 'Tripoli', 'Tech & Telecommunication', 'al-jeel-libya', 'https://aljeel.ly',
     'شركة الجيل الجديد للتقنية متخصصة في خدمات الاتصالات المتكاملة والربط بالألياف البصرية والحلول الرقمية للقطاعين العام والخاص والمنازل في ليبيا. راجع تجارب العملاء الحقيقية حول سرعة التركيب واستقرار الخدمة.'),
    ('أوال للاتصالات والتكنولوجيا', 'Awal Telecom Libya', 'Tripoli', 'Tech & Telecommunication', 'awal-telecom-libya', 'https://awal.ly',
     'شركة أوال للاتصالات والتكنولوجيا من أبرز مزودي خدمات الإنترنت والفايبر وخطوط الربط للأعمال والمنازل في ليبيا. اطلع على تقييمات المشتركين الفعلية ومؤشر القَدْر لخدمة العملاء وجودة السرعات.'),
    ('ليبيا نت للإنترنت', 'Libyanet ISP', 'Tripoli', 'Tech & Telecommunication', 'libyanet-libya', NULL,
     'شركة ليبيا نت من أقدم مزودي خدمات الإنترنت والباقات المنزلية والتجارية في السوق الليبي. يمكنك هنا قراءة تجارب المشتركين مع الباقات ومستوى الدعم الفني ومشاركة تقديرك الموثّق.'),
    ('زاجل ليبيا للاتصالات', 'Zajel Libya', 'Tripoli', 'Tech & Telecommunication', 'zajel-libya', 'https://zajellibya.ly',
     'شركة زاجل ليبيا تقدم حلول الاتصالات والإنترنت والربط الشبكي المتقدم للشركات والمستخدمين في طرابلس والمدن الليبية. استعرض مؤشر القَدْر وآراء العملاء قبل الاشتراك.'),
    ('ليبيا سوفت للإنترنت', 'Libya Soft Internet', 'Tripoli', 'Tech & Telecommunication', 'libya-soft-tripoli', 'https://libyasoft.net',
     'شركة ليبيا سوفت توفر باقات الإنترنت المنزلي وخدمات الشبكات والهوت سبوت للمستخدمين في ليبيا. تابع تقييمات العملاء وتجاربهم الواقعية مع استقرار الخدمة والدعم الفني.'),

    -- ═══ TIER 1B: COMMERCIAL BANKS (10) ═══
    ('مصرف الجمهورية', 'Gumhouria Bank', 'Tripoli', 'Banking & Finance', 'gumhouria-bank-libya', 'https://jbank.ly',
     'مصرف الجمهورية من أكبر المصارف التجارية في ليبيا بأوسع شبكة فروع، ويقدم الخدمات المصرفية للأفراد والشركات وتطبيق مصرفي بلس والبطاقات المحلية والدولية. اطلع على تقييمات العملاء لتجربة الفروع والتطبيقات الإلكترونية ومؤشر القَدْر.'),
    ('المصرف التجاري الوطني', 'National Commercial Bank NCB', 'Tripoli', 'Banking & Finance', 'ncb-bank-libya', 'https://ncb.ly',
     'المصرف التجاري الوطني (NCB) يقدم خدمات الحسابات الجارية، الحوالات، البطاقات المصرفية، وخدمة موبي مال عبر فروعه المنتشرة في المدن الليبية. شارك تجربتك مع سرعة الإجراءات والخدمات الرقمية.'),
    ('مصرف التجارة والتنمية', 'Bank of Commerce & Development BCD', 'Benghazi', 'Banking & Finance', 'bcd-bank-libya', 'https://bcd.ly',
     'مصرف التجارة والتنمية (BCD) من أبرز المصارف الخاصة الرائدة في الخدمات الرقمية بليبيا ومؤسس خدمة إدفع لي وتطبيقات الدفع والبطاقات الدولية في بنغازي وطرابلس وسائر المدن. استعرض مؤشر القَدْر وتجارب العملاء.'),
    ('مصرف الصحارى', 'Sahara Bank', 'Tripoli', 'Banking & Finance', 'sahara-bank-libya', 'https://saharabank.ly',
     'مصرف الصحارى من أعرق المصارف التجارية في ليبيا، يوفر خدمات الأفراد والشركات والبطاقات المصرفية وخدمة الصحارى باي في طرابلس ومختلف المناطق. اقرأ تقييمات العملاء الموثّقة حول مستوى الخدمة.'),
    ('مصرف الوحدة', 'Wahda Bank', 'Benghazi', 'Banking & Finance', 'wahda-bank-libya', 'https://wahdabank.com.ly',
     'مصرف الوحدة يتخذ من بنغازي مقراً رئيسياً ويخدم العملاء في شرق وغرب ليبيا عبر خدمات موبي كاش والبطاقات المصرفية والخدمات التمويلية. تعرّف على تجارب المتعاملين ومؤشر القَدْر الحالي.'),
    ('مصرف الأمان للتجارة والاستثمار', 'Aman Bank Libya', 'Tripoli', 'Banking & Finance', 'aman-bank-libya', 'https://amanbank.ly',
     'مصرف الأمان مصرف تجاري خاص في طرابلس يقدم حلول الدفع الإلكتروني والبطاقات الدولية وخدمات التجار والأفراد. اطلع على آراء العملاء الحقيقية حول جودة التطبيق وخدمة الفروع.'),
    ('مصرف السراي للتجارة والاستثمار', 'Assaray Bank ATIB', 'Tripoli', 'Banking & Finance', 'assaray-bank-libya', 'https://atib.ly',
     'مصرف السراي للتجارة والاستثمار (ATIB) من المصارف الخاصة المعروفة بالخدمات المصرفية للشركات والأفراد وخدمات البطاقات الدولية والتحويلات الخارجية. شارك تقديرك وتجربتك الفعلية.'),
    ('مصرف النوران', 'Nuran Bank', 'Tripoli', 'Banking & Finance', 'nuran-bank-libya', 'https://nuranbank.com',
     'مصرف النوران مصرف تجاري حديث في ليبيا يقدم خدمات مصرفية إلكترونية وبطاقات دولية وحلول تمويل للأفراد والشركات. تصفّح تقييمات العملاء حول سرعة الاستجابة وموثوقية الخدمة.'),
    ('المصرف الليبي الإسلامي', 'Libyan Islamic Bank LIB', 'Tripoli', 'Banking & Finance', 'libyan-islamic-bank', 'https://lib.com.ly',
     'المصرف الليبي الإسلامي يقدم منتجات مصرفية وتمويلية متوافقة مع الشريعة الإسلامية إلى جانب التطبيقات الرقمية وبطاقات الدفع في طرابلس وبنغازي ومصراتة. اعرف مؤشر القَدْر من تجارب العملاء.'),
    ('مصرف اليقين', 'Yaqeen Bank', 'Tripoli', 'Banking & Finance', 'yaqeen-bank-libya', 'https://yaqeenbank.ly',
     'مصرف اليقين يقدم الخدمات المصرفية الإسلامية والتجارية والبطاقات الإلكترونية للأفراد والشركات في ليبيا. اطلع على تقييمات المتعاملين ومستوى جودة الخدمة في الفروع.'),

    -- ═══ TIER 1C: FINTECH & E-PAYMENT APPS (9) ═══
    ('أنيس للخدمات المالية والبطاقات', 'Anis.ly', 'Tripoli', 'Banking & Finance', 'anis-libya', 'https://anis.ly',
     'تطبيق ومنصة أنيس (Anis.ly) من أشهر المنصات الرقمية في ليبيا لشراء بطاقات الدفع المسبق المحلية والدولية، شحن الأرصدة والألعاب، وخدمات المحفظة الإلكترونية عبر شبكة وكلاء واسعة. راجع تجارب المستخدمين ومؤشر القَدْر.'),
    ('خدمة سداد للدفع الإلكتروني', 'Sadad Libya', 'Tripoli', 'Banking & Finance', 'sadad-libya', NULL,
     'سداد من أكثر خدمات الدفع الإلكتروني عبر الهاتف انتشاراً في ليبيا، تتيح للمستهلكين الدفع الفوري لدى المتاجر وتسديد الفواتير وشحن الرصيد بسهولة. اطلع على تجارب المستخدمين والتجار حول استقرار الخدمة.'),
    ('شركة تداول للتقنية المالية', 'Tadawul Technology', 'Tripoli', 'Banking & Finance', 'tadawul-libya', 'https://tadawul.ly',
     'شركة تداول للتقنية المالية رائدة في حلول نقاط البيع (POS) وبطاقات الدفع المحلي والدفع الإلكتروني للمتاجر والشركات في ليبيا. استعرض تقييمات التجار والمستهلكين ومؤشر القَدْر الموثّق.'),
    ('خدمة إدفع لي', 'Adfali Edfali', 'Benghazi', 'Banking & Finance', 'adfali-libya', NULL,
     'خدمة إدفع لي التابعة لمصرف التجارة والتنمية تمكّن العملاء من الدفع الفوري للمتاجر عبر رقم الهاتف المرتبط بالحساب المصرفي في كافة المدن الليبية. اقرأ آراء المستخدمين حول السرعة والموثوقية.'),
    ('خدمة موبي كاش', 'MobiCash Libya', 'Benghazi', 'Banking & Finance', 'mobicash-libya', NULL,
     'خدمة موبي كاش للدفع عبر الهاتف المحمول تتيح إتمام المشتريات والتحويلات الإلكترونية لعملاء مصرف الوحدة والمتاجر المشاركة في ليبيا. شارك تقديرك حول سهولة الاستخدام والدعم.'),
    ('يسر باي للدفع الإلكتروني', 'Yoser Pay', 'Tripoli', 'Banking & Finance', 'yoser-pay-libya', NULL,
     'يسر باي من خدمات الدفع الإلكتروني وبوابات التحصيل المحلية للمتاجر والتطبيقات في ليبيا. تعرّف على تقييمات العملاء والتجار حول سلاسة الدفع واستقرار البوابة.'),
    ('شركة معاملات للخدمات المالية', 'Moamalat Financial Services', 'Tripoli', 'Banking & Finance', 'moamalat-libya', 'https://moamalat.net',
     'شركة معاملات المشغّل الوطني لشبكة البطاقات المصرفية ونقاط البيع وأجهزة الصراف الآلي في ليبيا. راجع تجارب حاملي البطاقات والتجار حول جودة الخدمة والدعم الفني.'),
    ('مصرفي باي', 'Masrafi Pay', 'Tripoli', 'Banking & Finance', 'masrafi-pay-libya', NULL,
     'خدمة مصرفي باي تتيح الدفع الإلكتروني والتحويل الفوري عبر رمز QR والهاتف المحمول في نقاط البيع والمحلات بليبيا. اطلع على تقييمات المستخدمين وتجاربهم اليومية.'),
    ('ماي باي ليبيا', 'MyPay Libya', 'Tripoli', 'Banking & Finance', 'mypay-libya', 'https://mypay.ly',
     'منصة ماي باي تجمع وسائل الدفع الإلكتروني المحلية في واجهة موحدة لتسهيل البيع عبر الإنترنت للمتاجر الليبية. استعرض آراء التجار والمستخدمين ومؤشر القَدْر.'),

    -- ═══ TIER 2A: PRIVATE HOSPITALS & CLINICS — TRIPOLI (12) ═══
    ('مصحة المسرة الطبية', 'Al-Masarra Medical Clinic', 'Tripoli', 'Healthcare', 'al-masarra-clinic-tripoli', NULL,
     'مصحة المسرة الطبية في منطقة بن عاشور بطرابلس تُعد من أشهر المصحات الخاصة متعددة التخصصات، وتضم عيادات خارجية، أقسام طوارئ، جراحة، ومختبرات طبية. اطلع على تقييمات المرضى والمراجعين ومؤشر القَدْر قبل الحجز.'),
    ('المركز الليبي السويسري الطبي', 'Libyan Swiss Medical Center', 'Tripoli', 'Healthcare', 'libyan-swiss-medical-tripoli', NULL,
     'المركز الليبي السويسري الطبي في شارع الجرابة بطرابلس يشتهر بالتخصصات الدقيقة، الفحوصات التشخيصية، والكوادر الاستشارية. اقرأ تجارب المراجعين الحقيقية حول جودة الرعاية الطبية والالتزام بالمواعيد.'),
    ('مصحة يشفين التخصصية', 'Yashfeen Specialized Clinic', 'Tripoli', 'Healthcare', 'yashfeen-clinic-tripoli', NULL,
     'مصحة يشفين التخصصية على طريق الشط بتاجوراء في طرابلس تضم أقساماً استشارية وجراحية وإيواء طبي حديث. تعرّف على آراء المرضى وعائلاتهم حول مستوى العناية والنظافة ومؤشر القَدْر.'),
    ('مصحة الفردوس التخصصية', 'Al-Firdaws Clinic Tripoli', 'Tripoli', 'Healthcare', 'al-firdaws-clinic-tripoli', NULL,
     'مصحة الفردوس في منطقة قرجي بطرابلس من المصحات المعروفة بخدمات الجراحة، الإيواء، والعيادات التخصصية المتنوعة. استعرض تقييمات المجتمع وتجارب المراجعين الموثّقة على تقدير.'),
    ('مصحة الاستقلال التخصصية', 'Al-Istiqlal Specialized Clinic', 'Tripoli', 'Healthcare', 'al-istiqlal-clinic-tripoli', NULL,
     'مصحة الاستقلال التخصصية بطرابلس تستقطب استشاريين في الباطنية، الجراحة، النساء والولادة، والأطفال. راجع مؤشر القَدْر وآراء المرضى قبل الزيارة أو الحجز.'),
    ('مصحة الرازي التخصصية', 'Al-Razi Specialized Clinic', 'Tripoli', 'Healthcare', 'al-razi-clinic-tripoli', NULL,
     'مصحة الرازي التخصصية في شارع بن عاشور بطرابلس تقدم خدمات العيادات التخصصية والتصوير الطبي والمختبرات. شارك تقديرك حول تجربة الأطباء والاستقبال.'),
    ('مستشفى البراء التخصصي', 'Al-Baraa Hospital Tripoli', 'Tripoli', 'Healthcare', 'al-baraa-hospital-tripoli', NULL,
     'مستشفى البراء في منطقة بن عاشور بطرابلس معروف بأقسام الجراحة العامة، النساء والولادة، ورعاية الأطفال. اطلع على تجارب المراجعين الفعلية ومؤشر القَدْر.'),
    ('مصحة الشفاء للخدمات الطبية', 'Al-Shifa Medical Clinic Tripoli', 'Tripoli', 'Healthcare', 'al-shifa-clinic-tripoli', NULL,
     'مصحة الشفاء للخدمات الطبية بالقرب من غوط الشعال في طرابلس توفر عيادات خارجية وإسعافاً وتحاليل طبية يومية. اقرأ آراء المجتمع وشاركنا تقديرك.'),
    ('مستشفى الخليل التخصصي', 'Al-Khalil Hospital Tripoli', 'Tripoli', 'Healthcare', 'al-khalil-hospital-tripoli', NULL,
     'مستشفى الخليل في شارع الزاوية بطرابلس يقدم خدمات طبية وجراحية متكاملة وإيواء للمرضى. تصفّح تقييمات المراجعين حول مستوى الرعاية التمريضية والأسعار.'),
    ('المركز الليبي المالطي (سانت جيمس)', 'Saint James Libyan Maltese Clinic', 'Tripoli', 'Healthcare', 'saint-james-clinic-tripoli', NULL,
     'المركز الليبي المالطي (سانت جيمس) في بن عاشور بطرابلس يُعرف بالعيادات التخصصية وخدمات التشخيص الطبي ومعايير الاستقبال. راجع تجارب العملاء ومؤشر القَدْر الموثّق.'),
    ('المستشفى الدولي جنزور', 'International Hospital Janzour', 'Tripoli', 'Healthcare', 'international-hospital-janzour-tripoli', NULL,
     'المستشفى الدولي في جنزور غرب طرابلس يضم أقسام إيواء وجراحات متخصصة وطوارئ وتصوير تشخيصي بتجهيزات حديثة. اطلع على تقييمات المرضى وعائلاتهم.'),
    ('مصحة طرابلس الجديدة', 'New Tripoli Medical Clinic', 'Tripoli', 'Healthcare', 'new-tripoli-clinic', NULL,
     'مصحة طرابلس الجديدة تبرز في خدمات التصوير الطبي والإشعاعي إلى جانب العيادات الخارجية والتخصصات العامة. اعرف آراء المراجعين ومؤشر القَدْر قبل الحجز.'),

    -- ═══ TIER 2B: PRIVATE HOSPITALS & CLINICS — BENGHAZI (5) ═══
    ('مستشفى السلام الدولي بنغازي', 'Al-Salam International Hospital Benghazi', 'Benghazi', 'Healthcare', 'al-salam-hospital-benghazi', NULL,
     'مستشفى السلام الدولي من أبرز المستشفيات الخاصة في بنغازي، ويضم أقسام الطوارئ والجراحات الدقيقة والعناية الفائقة والعيادات الاستشارية. اطلع على تقييمات سكان بنغازي ومؤشر القَدْر.'),
    ('مستشفى فينيسيا بنغازي', 'Venezia Hospital Benghazi', 'Benghazi', 'Healthcare', 'venezia-hospital-benghazi', 'https://veneziahospital.ly',
     'مستشفى فينيسيا في بنغازي يُعد من أحدث المراكز الطبية الخاصة المجهزة للعيادات التخصصية، الجراحات، والتصوير الطبي. راجع تجارب المرضى والمراجعين الحقيقية على منصة تقدير.'),
    ('مصحة الفويهات التخصصية', 'Al-Fuwaihat Clinic Benghazi', 'Benghazi', 'Healthcare', 'al-fuwaihat-clinic-benghazi', NULL,
     'مصحة الفويهات التخصصية في بنغازي تحظى بإقبال واسع لتنوع عياداتها الخارجية ومختبراتها وأطبائها الاستشاريين. اقرأ آراء المراجعين وشارك تجربتك.'),
    ('مستشفى الهلال البركة بنغازي', 'Al-Hilal Hospital Benghazi', 'Benghazi', 'Healthcare', 'al-hilal-hospital-benghazi', NULL,
     'مستشفى الهلال بمنطقة البركة في بنغازي يقدم خدمات الإيواء والعمليات والعيادات الخارجية على مدار الساعة. تابع مؤشر القَدْر وتقييمات المجتمع الموثّقة.'),
    ('مصحة نبض الحياة بنغازي', 'Nabd Al-Hayat Clinic Benghazi', 'Benghazi', 'Healthcare', 'nabd-al-hayat-benghazi', NULL,
     'مصحة نبض الحياة في بنغازي تقدم الرعاية الطبية التخصصية والفحوصات المخبرية وخدمات الإيواء. شارك تقديرك حول جودة الخدمات الطبية والاستقبال.'),

    -- ═══ TIER 2C: PRIVATE HOSPITALS & CLINICS — MISRATA (4) ═══
    ('مستشفى الزهراوي التخصصي مصراتة', 'Al-Zahrawi Hospital Misrata', 'Misrata', 'Healthcare', 'al-zahrawi-hospital-misrata', NULL,
     'مستشفى الزهراوي التخصصي في مصراتة يُعد من أبرز المراكز المتخصصة في جراحات الأنف والأذن والحنجرة والفكين والتخصصات الدقيقة على مستوى ليبيا. اطلع على تقييمات المرضى ومؤشر القَدْر.'),
    ('مستشفى الهلال الجامعي مصراتة', 'Al-Hilal University Hospital Misrata', 'Misrata', 'Healthcare', 'al-hilal-hospital-misrata', NULL,
     'مستشفى الهلال الجامعي بالقرب من الدائري الثالث في مصراتة يقدم خدمات علاجية وجراحية وتشخيصية متطورة لأهالي المدينة والمناطق المجاورة. راجع تجارب المراجعين الحقيقية.'),
    ('مصحة الزهراء التخصصية مصراتة', 'Al-Zahraa Clinic Misrata', 'Misrata', 'Healthcare', 'al-zahraa-clinic-misrata', NULL,
     'مصحة الزهراء التخصصية في مصراتة تضم عيادات الباطنية، القلب، الغدد الصماء، النساء والولادة، والأطفال. اقرأ آراء المرضى وشارك تقديرك.'),
    ('مصحة الأبرار التخصصية مصراتة', 'Al-Abrar Clinic Misrata', 'Misrata', 'Healthcare', 'al-abrar-clinic-misrata', NULL,
     'مصحة الأبرار التخصصية من المصحات الخاصة المعروفة في مصراتة بخدمات الجراحة والعيادات الخارجية والمختبرات. تعرّف على مؤشر القَدْر من تجارب المجتمع.'),

    -- ═══ TIER 3A: DELIVERY, SHIPPING & RIDE-HAILING (10) ═══
    ('بريستو للتوصيل', 'Presto / Presto Eat Libya', 'Tripoli', 'Delivery & Shipping', 'presto-libya', 'https://presto.app',
     'تطبيق بريستو (Presto) من أشهر تطبيقات توصيل الطعام (Presto Eat) والبقالة والطلبات السريعة في طرابلس وبنغازي ومدن ليبيا. اطلع على تجارب العملاء حول سرعة التوصيل ودعم التطبيق ومؤشر القَدْر.'),
    ('ڤانكس للشحن السريع', 'Vanex Express Shipping', 'Tripoli', 'Delivery & Shipping', 'vanex-shipping-libya', 'https://vanex.ly',
     'شركة ڤانكس (Vanex) من أكبر شركات الشحن السريع والخدمات اللوجستية في ليبيا، توفر الشحن المحلي بين المدن وتخزين وتوصيل طلبات المتاجر الإلكترونية والتحصيل. راجع تقييمات التجار والزبائن الحقيقية.'),
    ('ركاب للنقل الذكي', 'Rakeb Ride-Hailing Libya', 'Tripoli', 'Delivery & Shipping', 'rakeb-libya', NULL,
     'تطبيق ركاب (Rakeb) من أبرز تطبيقات النقل الذكي وحجز سيارات الأجرة عبر الهاتف في طرابلس والمدن الليبية. اقرأ تقييمات الركاب حول التزام السائقين والأسعار ومؤشر القَدْر.'),
    ('أميال للتوصيل والشحن السريع', 'Amyal Express Delivery', 'Tripoli', 'Delivery & Shipping', 'amyal-delivery-libya', 'https://amyal.ly',
     'شركة أميال تقدم خدمات التوصيل والشحن السريع من الباب إلى الباب بين المدن الليبية مع حلول مخصصة للمتاجر الإلكترونية. استعرض تجارب العملاء في الالتزام بالمواعيد وسلامة الطرود.'),
    ('دروبي للتوصيل السريع', 'Drubi Delivery Libya', 'Tripoli', 'Delivery & Shipping', 'drubi-delivery-libya', 'https://drubi.ly',
     'شركة دروبي (Drubi) متخصصة في توصيل طلبات المتاجر الإلكترونية والشحن الداخلي مع خدمة الدفع عند الاستلام في ليبيا. تعرّف على آراء العملاء والتجار ومؤشر القَدْر.'),
    ('المعيار للتوصيل والشحن', 'Al-Mayar Delivery', 'Tripoli', 'Delivery & Shipping', 'al-mayar-delivery-libya', 'https://almayardelivery.com',
     'شركة المعيار للتوصيل تقدم خدمات شحن الطرود وتحصيل قيمة الطلبات لصالح المتاجر الإلكترونية عبر مختلف المدن الليبية. اطلع على تقييمات المتعاملين قبل الاعتماد عليها.'),
    ('طرابلس أونلاين للشحن الدولي', 'Tripoli Online Shipping', 'Tripoli', 'Delivery & Shipping', 'tripoli-online-shipping', 'https://tripolionline.com.ly',
     'شركة طرابلس أونلاين متخصصة في الشحن الدولي (خصوصاً من تركيا وأوروبا) والشحن الجوي والبحري والتسوق عبر الإنترنت لعملاء ليبيا. راجع تجارب الشحن والالتزام بمواعيد الوصول.'),
    ('الشاهين للشحن والتوصيل', 'Al-Shaheen Shipping Libya', 'Tripoli', 'Delivery & Shipping', 'al-shaheen-shipping-libya', NULL,
     'شركة الشاهين للشحن تقدم خدمات النقل اللوجستي والشحن الجوي والبحري والداخلي للطرود والبضائع في ليبيا. شارك تقديرك حول سرعة التسليم وخدمة العملاء.'),
    ('الرواحل للشحن ونقل الأمانات', 'Al-Rawahel Shipping Libya', 'Tripoli', 'Delivery & Shipping', 'al-rawahel-shipping-libya', NULL,
     'شركة الرواحل من الشركات المعروفة في النقل البري الداخلي وشحن الأمانات والطرود بين المدن الليبية. اطلع على تجارب المرسلين والمستلمين ومؤشر القَدْر.'),
    ('أرامكس ليبيا', 'Aramex Libya', 'Tripoli', 'Delivery & Shipping', 'aramex-libya', 'https://aramex.com',
     'أرامكس ليبيا تقدم خدمات الشحن الدولي السريع وخدمة Shop & Ship لاستلام المشتريات العالمية في طرابلس وبنغازي. اقرأ تجارب المستخدمين حول الجمارك وزمن التوصيل.'),

    -- ═══ TIER 3B: E-COMMERCE & MARKETPLACES (6) ═══
    ('السوق المفتوح ليبيا', 'OpenSooq Libya', 'Tripoli', 'Fashion & Retail', 'opensooq-libya', 'https://ly.opensooq.com',
     'السوق المفتوح ليبيا من أكبر منصات الإعلانات المبوبة لبيع وشراء السيارات، العقارات، الهواتف، والأثاث في كافة المدن الليبية. شارك تجربتك مع المنصة وخدماتها ومؤشر القَدْر.'),
    ('باهي للتسوق الإلكتروني', 'Baahy E-Commerce Libya', 'Tripoli', 'Fashion & Retail', 'baahy-libya', NULL,
     'منصة باهي (Baahy) من أقدم وأكبر متاجر التسوق الإلكتروني في ليبيا التي تضم الإلكترونيات، الأجهزة المنزلية، والأزياء مع توصيل محلي. راجع تجارب المشترين وجودة ما بعد البيع.'),
    ('تطبيق متاع للتسوق', 'Mataa Shopping App Libya', 'Tripoli', 'Fashion & Retail', 'mataa-libya', NULL,
     'تطبيق متاع (Mataa) للتسوق الإلكتروني في ليبيا يوفر الأزياء، العطور، والإلكترونيات بخيارات دفع محلية وتوصيل للمنازل. تعرّف على آراء المشترين ومؤشر القَدْر.'),
    ('ليبيا شوب', 'LibyaShop Online Mall', 'Tripoli', 'Fashion & Retail', 'libyashop-libya', 'https://libyashop.ly',
     'ليبيا شوب (LibyaShop) مول إلكتروني يجمع المتاجر والوكلاء المحليين لبيع الإلكترونيات والمنتجات المتنوعة عبر الإنترنت في ليبيا. اقرأ تقييمات العملاء قبل الشراء.'),
    ('منصة متاجر الليبية', 'Matager Libya', 'Tripoli', 'Tech & Telecommunication', 'matager-libya', 'https://matager.ly',
     'منصة متاجر (Matager) تساعد رواد الأعمال والتجار في ليبيا على إنشاء متاجرهم الإلكترونية وربطها بخدمات الدفع والشحن المحلية. استعرض تجارب التجار ومؤشر القَدْر.'),
    ('شوب ليباي', 'Shoplibay Libya', 'Tripoli', 'Fashion & Retail', 'shoplibay-libya', 'https://shoplibay.ly',
     'شوب ليباي منصة تجارة إلكترونية وتسوق رقمي في ليبيا تدعم وسائل الدفع المحلية والشحن للمدن. شارك تقديرك حول جودة المنتجات وسرعة التوصيل.'),

    -- ═══ TIER 4A: LIBYAN AIRLINES (7) ═══
    ('الخطوط الجوية الليبية', 'Libyan Airlines', 'Tripoli', 'Travel', 'libyan-airlines', NULL,
     'الخطوط الجوية الليبية الناقل الوطني التاريخي لليبيا لرحلات السفر الداخلية والإقليمية من مطاري معيتيقة وبنينا. اطلع على تقييمات المسافرين حول الالتزام بالمواعيد والخدمة على متن الطائرة ومؤشر القَدْر.'),
    ('الخطوط الجوية الإفريقية', 'Afriqiyah Airways', 'Tripoli', 'Travel', 'afriqiyah-airways', NULL,
     'الخطوط الجوية الإفريقية تسيّر رحلات دولية وإقليمية من ليبيا إلى وجهات عربية وأفريقية وأوروبية. راجع تجارب المسافرين الفعلية حول الحجز والأمتعة والمواعيد.'),
    ('برنيق للطيران', 'Berniq Airways', 'Benghazi', 'Travel', 'berniq-airways-libya', NULL,
     'شركة برنيق للطيران تتخذ من بنغازي مركزاً رئيسياً وتسيّر رحلات منتظمة داخلية وخارجية إلى مصر وتونس وتركيا ودبي. استعرض مؤشر القَدْر وآراء المسافرين قبل حجز تذكرتك.'),
    ('طيران البراق', 'Buraq Air Libya', 'Tripoli', 'Travel', 'buraq-air-libya', 'https://buraq.aero',
     'طيران البراق من أوائل شركات الطيران الخاصة في ليبيا وتسيّر رحلات داخلية وإقليمية من مطار معيتيقة الدولي. اقرأ تقييمات المسافرين وتجاربهم الحقيقية.'),
    ('الأجنحة الليبية للطيران', 'Libyan Wings Airlines', 'Tripoli', 'Travel', 'libyan-wings', 'https://libyanwings.aero',
     'شركة الأجنحة الليبية للطيران تتخذ من مطار معيتيقة الدولي بطرابلس مقراً لرحلاتها الإقليمية نحو تونس وإسطنبول والقاهرة. تعرّف على آراء المسافرين ومؤشر القَدْر.'),
    ('فلاي أويا للطيران', 'Fly Oya Airlines', 'Tripoli', 'Travel', 'fly-oya-libya', NULL,
     'فلاي أويا شركة طيران ليبية خاصة تعمل من طرابلس لتسيير رحلات إقليمية ودولية منتظمة. شارك تقديرك حول تجربة الحجز ومواعيد الإقلاع وجودة الطاقم.'),
    ('ميد سكاي للطيران', 'MedSky Airways Libya', 'Tripoli', 'Travel', 'medsky-airways-libya', NULL,
     'ميد سكاي للطيران شركة طيران خاصة تسيّر رحلات منتظمة تربط طرابلس وبنغازي بوجهات متوسطية وأوروبية مثل مالطا وإيطاليا. اطلع على تجارب المسافرين ومؤشر القَدْر.'),

    -- ═══ TIER 4B: FLAGSHIP HOTELS (5) ═══
    ('فندق كورنثيا طرابلس', 'Corinthia Hotel Tripoli', 'Tripoli', 'Travel', 'corinthia-hotel-tripoli', NULL,
     'فندق كورنثيا طرابلس من أبرز فنادق الخمس نجوم في العاصمة الليبية لضيافة رجال الأعمال والمؤتمرات والإقامة الفاخرة بإطلالة على البحر. اقرأ تقييمات النزلاء والزوار ومؤشر القَدْر.'),
    ('فندق المهاري راديسون بلو طرابلس', 'Radisson Blu Al Mahari Tripoli', 'Tripoli', 'Travel', 'radisson-blu-mahari-tripoli', NULL,
     'فندق المهاري راديسون بلو على طريق الشط بطرابلس يوفر غرفاً بإطلالة بحرية وقاعات مؤتمرات ومطاعم راقية. راجع تجارب الضيوف الحقيقية حول مستوى الضيافة والنظافة.'),
    ('فندق باب البحر طرابلس', 'Bab Al-Bahr Hotel Tripoli', 'Tripoli', 'Travel', 'bab-al-bahr-hotel-tripoli', NULL,
     'فندق باب البحر من المعالم الفندقية المعروفة وسط طرابلس بإطلالة مباشرة على الساحل وموقع قريب من الأنشطة التجارية. استعرض آراء النزلاء ومؤشر القَدْر.'),
    ('فندق أوزو بنغازي', 'Uzu Hotel Benghazi', 'Benghazi', 'Travel', 'uzu-hotel-benghazi', NULL,
     'فندق أوزو في بنغازي من أشهر فنادق المدينة لاستضافة الوفود ورجال الأعمال والمناسبات بموقع حيوي ومطاعم متعددة. تعرّف على تقييمات الزوار الحقيقية.'),
    ('فندق توليب بنغازي', 'Tolip Hotel Benghazi', 'Benghazi', 'Travel', 'tolip-hotel-benghazi', NULL,
     'فندق توليب بنغازي يقدم خدمات إقامة فندقية حديثة وقاعات اجتماعات ومرافق ضيافة للزوار ورجال الأعمال في شرق ليبيا. شارك تقديرك وتجربة إقامتك.'),

    -- ═══ TIER 5: MAJOR MALLS & RETAIL LANDMARKS (7) ═══
    ('ليبيا مول طرابلس', 'Libya Mall Tripoli', 'Tripoli', 'Fashion & Retail', 'libya-mall-tripoli', NULL,
     'ليبيا مول على طريق المطار في طرابلس من أبرز مراكز التسوق والترفيه العائلي التي تجمع محلات الأزياء والمقاهي والمطاعم ومناطق الألعاب. اطلع على تجارب الزوار ومؤشر القَدْر.'),
    ('تاج مول تاجوراء', 'Taj Mall Tajoura Tripoli', 'Tripoli', 'Fashion & Retail', 'taj-mall-tripoli', NULL,
     'تاج مول في تاجوراء شرق طرابلس وجهة تسوق حديثة تضم متاجر ملابس وعطور ومطاعم ومساحات عائلية. اقرأ آراء المتسوقين وشارك تقديرك للمكان.'),
    ('مول الجرابة طرابلس', 'Al-Jaraba Mall Tripoli', 'Tripoli', 'Fashion & Retail', 'al-jaraba-mall-tripoli', NULL,
     'مول الجرابة في قلب منطقة الجرابة بطرابلس يضم مجموعة من المحلات التجارية والأزياء والخدمات اليومية. استعرض تقييمات الزوار ومؤشر القَدْر.'),
    ('بوابة الأندلس طرابلس', 'Bawabat Al-Andalus Tripoli', 'Tripoli', 'Fashion & Retail', 'bawabat-al-andalus-tripoli', NULL,
     'مركز بوابة الأندلس التجاري في حي الأندلس بطرابلس يضم علامات تجارية ومقاهي وخدمات متنوعة في أحد أرقى أحياء العاصمة. تعرّف على آراء المرتادين.'),
    ('مول بنغازي', 'Mall of Benghazi', 'Benghazi', 'Fashion & Retail', 'mall-of-benghazi', NULL,
     'مول بنغازي على الطريق الدائري يُعد من أكبر وجهات التسوق والترفيه العائلي في بنغازي ويجمع بين العلامات التجارية والمطاعم والمقاهي. راجع تقييمات الزوار ومؤشر القَدْر.'),
    ('بودزيرة مول بنغازي', 'Budzirh Mall Benghazi', 'Benghazi', 'Fashion & Retail', 'budzirh-mall-benghazi', NULL,
     'بودزيرة مول في بنغازي وجهة تسوق تجارية تضم متاجر الملابس والإلكترونيات والمقاهي العائلية. شارك تجربتك مع الخدمات والمواقف والتنظيم.'),
    ('أميرة مول بنغازي', 'Amira Mall Benghazi', 'Benghazi', 'Fashion & Retail', 'amira-mall-benghazi', NULL,
     'أميرة مول في بنغازي مركز تسوق معروف بتشكيلة الأزياء والعطور والهدايا والخدمات التجارية. اطلع على آراء المتسوقين ومؤشر القَدْر الموثّق.');

    -- 3. Upsert into businesses + published storefronts cleanly (idempotent)
    FOR rec IN SELECT * FROM tmp_libya_seo_businesses LOOP
        SELECT id INTO v_biz_id
        FROM public.businesses
        WHERE name = rec.name AND region = rec.region
        LIMIT 1;

        IF v_biz_id IS NULL THEN
            -- Also check if a storefront already exists with this exact slug
            SELECT business_id INTO v_biz_id
            FROM public.storefronts
            WHERE slug = rec.slug
            LIMIT 1;
        END IF;

        IF v_biz_id IS NULL THEN
            INSERT INTO public.businesses (
                name,
                region,
                category,
                source,
                status,
                is_shielded,
                description,
                website
            )
            VALUES (
                rec.name,
                rec.region,
                rec.category,
                'Curated SEO',
                'published',
                false,
                rec.description,
                rec.website
            )
            RETURNING id INTO v_biz_id;
        ELSE
            UPDATE public.businesses
            SET description = COALESCE(NULLIF(description, ''), rec.description),
                website = COALESCE(NULLIF(website, ''), rec.website),
                updated_at = NOW()
            WHERE id = v_biz_id;
        END IF;

        -- Upsert published SEO storefront (triggers clean /b/[slug] & /sitemap.xml entry)
        -- Intentionally leaves seo_metadata.title & description unset so generateMetadata()
        -- dynamically injects live Arabic Gader Index scores as verified community logs arrive.
        INSERT INTO public.storefronts (
            business_id,
            slug,
            status,
            description,
            seo_metadata,
            contact_overrides
        )
        VALUES (
            v_biz_id,
            rec.slug,
            'published',
            rec.description,
            jsonb_build_object('english_name', rec.english_name),
            jsonb_strip_nulls(jsonb_build_object('website', rec.website))
        )
        ON CONFLICT (business_id) DO UPDATE SET
            slug = EXCLUDED.slug,
            status = 'published',
            description = COALESCE(NULLIF(public.storefronts.description, ''), EXCLUDED.description),
            seo_metadata = COALESCE(public.storefronts.seo_metadata, '{}'::jsonb) || jsonb_build_object('english_name', rec.english_name),
            contact_overrides = CASE
                WHEN rec.website IS NOT NULL AND COALESCE(public.storefronts.contact_overrides->>'website', '') = ''
                THEN COALESCE(public.storefronts.contact_overrides, '{}'::jsonb) || jsonb_build_object('website', rec.website)
                ELSE COALESCE(public.storefronts.contact_overrides, '{}'::jsonb)
            END,
            updated_at = NOW();
    END LOOP;

    RAISE NOTICE 'Seeded/updated % verified Libyan SEO businesses successfully.', (SELECT count(*) FROM tmp_libya_seo_businesses);
END $$;
