/**
 * S2 — Seasonal & high-intent search pages (Dec 2026), plus S6: answer guides
 * for internet packages, e-wallets, and bank accounts and Visa cards.
 *
 * Three bilingual guides built for searches where Libyans find no useful
 * local page today: Ramadan 2027, wedding halls, and shipping from Turkey
 * and China to Libya. They are appended to LIBYA_BLOG_POSTS in
 * libyaBlog.js, so the blog index, /blog/[slug], sitemap and JSON-LD pick
 * them up with no extra wiring.
 *
 * Editorial rules for these pages:
 * - No invented prices, dates or business claims. Dates that depend on the
 *   moon sighting are written as "expected".
 * - Featured places are existing published storefronts; the blog page drops
 *   any slug that is not published, so a missing one never breaks the page.
 * - Gader (قَدْر) is never called points; it is non-cash and non-transferable.
 * - Cover photos reuse openly licensed images already in /public/images/blog
 *   with their original credits.
 */

const BAZEEN_PHOTO = {
    coverImage: '/images/blog/libyan-bazeen-culture.jpg',
    photoCredit: {
        author: 'Wesam alhmale',
        authorAr: 'المصوّر الليبي وسام الهمالي (Wesam alhmale)',
        locationAr: 'فن الطهي الشعبي الليبي — ليبيا',
        locationEn: 'Libyan Heritage Culinary Craft, Libya',
        license: 'CC BY-SA 4.0',
        licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
        sourceUrl: 'https://commons.wikimedia.org/wiki/File:Inbound5341948087640157830.jpg',
        sourceLabel: 'Wikimedia Commons',
    },
};

const GOLD_SOUK_PHOTO = {
    coverImage: '/images/blog/libyan-bridal-gold-souk.jpg',
    photoCredit: {
        author: 'Abdul-Jawad Elhusuni',
        authorAr: 'المصوّر الليبي عبدالجواد الحسوني (Abdul-Jawad Elhusuni)',
        locationAr: 'سوق الصياغة وسوق الذهب، المدينة القديمة — طرابلس، ليبيا',
        locationEn: 'Souq Al-Siagha (Gold Souk), Old City Medina, Tripoli, Libya',
        license: 'CC BY-SA 3.0',
        licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
        sourceUrl: 'https://commons.wikimedia.org/wiki/File:Souq_el_Siagha_Tripoli_Libya.JPG',
        sourceLabel: 'Wikimedia Commons',
    },
};

const TRIPOLI_SKYLINE_PHOTO = {
    coverImage: '/images/blog/tripoli-hotels-malls.jpg',
    photoCredit: {
        author: 'Sulaiman Al-Barghouthi',
        authorAr: 'المصوّر الليبي سليمان البرغوثي (Sulaiman Al-Barghouthi)',
        locationAr: 'أبراج ذات العماد وواجهة طرابلس البحرية — ليبيا',
        locationEn: 'Tripoli Towers & Waterfront Skyline, Libya',
        license: 'CC BY-SA 4.0',
        licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
        sourceUrl:
            'https://commons.wikimedia.org/wiki/File:%D8%A7%D8%AD%D8%AF_%D8%B2%D9%88%D8%A7%D9%8A%D8%A7_%D8%A7%D9%84%D8%B9%D8%A7%D8%B5%D9%85%D8%A9_%D8%B7%D8%B1%D8%A7%D8%A8%D9%84%D8%B3_01.jpg',
        sourceLabel: 'Wikimedia Commons',
    },
};

export const LIBYA_OCCASION_POSTS = [
    {
        slug: 'ramadan-2027-libya-iftar-suhoor-sweets-guide',
        category: 'occasions',
        featured: false,
        publishedAt: '2026-12-15',
        updatedAt: '2026-12-15',
        readMinutes: 6,
        ...BAZEEN_PHOTO,
        coverAltAr: 'تحضير أكلة ليبية تقليدية على سفرة البيت — تصوير المصوّر الليبي وسام الهمالي',
        coverAltEn: 'Preparing a traditional Libyan home dish — photographed by Libyan photographer Wesam alhmale',
        cityTagAr: 'طرابلس وبنغازي ومصراتة',
        cityTagEn: 'Tripoli, Benghazi & Misrata',
        badgeAr: 'دليل رمضان 2027',
        badgeEn: 'Ramadan 2027 Guide',
        titleAr: 'رمضان 2027 في ليبيا: موعده المتوقع، سفرة الإفطار، السحور والحلويات وأين تسهر',
        titleEn: 'Ramadan 2027 in Libya: Expected Dates, Iftar Table, Suhoor, Sweets & Where to Go Out',
        excerptAr: 'متى يبدأ رمضان 2027 في ليبيا؟ دليل عملي لموعد الشهر المتوقع وعيد الفطر، أطباق الإفطار الليبية، السحور، حلويات رمضان، وأين تجد المقاهي ومحلات الحلويات المفتوحة بعد التراويح في طرابلس وبنغازي ومصراتة.',
        excerptEn: 'When does Ramadan 2027 start in Libya? A practical guide to the expected dates and Eid al-Fitr, the Libyan iftar table, suhoor, Ramadan sweets, and the cafés and sweet shops open after Taraweeh in Tripoli, Benghazi and Misrata.',
        seoTitleAr: 'رمضان 2027 في ليبيا: موعد أول يوم والعيد، الإفطار والحلويات | مدونة تقدير',
        seoTitleEn: 'Ramadan 2027 in Libya: Start Date, Eid, Iftar & Sweets Guide | Tagdeer',
        seoDescAr: 'موعد رمضان 2027 المتوقع في ليبيا (حوالي 8 فبراير) وعيد الفطر، أطباق الإفطار الليبية مثل الشربة والبريك، حلويات رمضان، ومقاهي ومحلات حلويات موثّقة على تقدير في طرابلس وبنغازي ومصراتة.',
        seoDescEn: 'Expected Ramadan 2027 dates in Libya (around 8 February) and Eid al-Fitr, classic Libyan iftar dishes like shorba and bourek, Ramadan sweets, and cafés and sweet shops on Tagdeer in Tripoli, Benghazi and Misrata.',
        keywords: [
            'رمضان 2027 ليبيا',
            'متى رمضان 2027',
            'موعد رمضان في ليبيا',
            'امساكية رمضان طرابلس',
            'عيد الفطر 2027 ليبيا',
            'سفرة رمضان الليبية',
            'حلويات رمضان ليبيا',
            'سهرات رمضان طرابلس',
            'Ramadan 2027 Libya',
            'Ramadan Tripoli',
            'Libyan iftar dishes',
        ],
        highlightsAr: [
            'يُتوقّع أن يبدأ رمضان 2027 في ليبيا حوالي 8 فبراير 2027، والموعد النهائي يتأكد برؤية الهلال.',
            'عيد الفطر متوقّع حوالي 9 أو 10 مارس 2027.',
            'الشربة الليبية والبريك والتمر والحليب أساس سفرة الإفطار في أغلب البيوت.',
            'كثير من المقاهي ومحلات الحلويات تفتح بعد التراويح وحتى السحور.',
        ],
        highlightsEn: [
            'Ramadan 2027 in Libya is expected to begin around 8 February 2027; the final date is confirmed by the moon sighting.',
            'Eid al-Fitr is expected around 9 or 10 March 2027.',
            'Libyan shorba, bourek, dates and milk anchor the iftar table in most homes.',
            'Many cafés and sweet shops open after Taraweeh and stay open until suhoor.',
        ],
        sections: [
            {
                id: 'dates',
                headingAr: '1. متى يبدأ رمضان 2027 في ليبيا؟',
                headingEn: '1. When Does Ramadan 2027 Start in Libya?',
                paragraphsAr: [
                    'حسب الحسابات الفلكية، يُتوقّع أن يكون أول أيام رمضان 1448 هـ في ليبيا حوالي يوم الاثنين 8 فبراير 2027. يُعلَن الموعد الرسمي ليلة الرؤية بعد تحرّي الهلال، لذلك قد يتقدّم أو يتأخّر يوماً واحداً.',
                    'يُتوقّع أن يكون عيد الفطر حوالي 9 أو 10 مارس 2027، حسب عدد أيام الشهر. خطّط لمشتريات العيد وملابسه وحلوياته قبل العشر الأواخر، لأن الزحام يشتد في الأسواق والمولات في الأيام الأخيرة.',
                ],
                paragraphsEn: [
                    'Based on astronomical calculations, the first day of Ramadan 1448 AH in Libya is expected to fall around Monday, 8 February 2027. The official start is announced on the night of the moon sighting, so it may move by one day.',
                    'Eid al-Fitr is expected around 9 or 10 March 2027, depending on the length of the month. Plan Eid clothes, gifts and sweets before the last ten nights, when souks and malls get the busiest.',
                ],
                proTipAr: 'تابع الإعلان الرسمي لرؤية الهلال مساء 29 شعبان، فهو الذي يحدّد أول يوم صيام في ليبيا.',
                proTipEn: 'Follow the official moon sighting announcement on the evening of 29 Sha’ban; it sets the first day of fasting in Libya.',
            },
            {
                id: 'iftar',
                headingAr: '2. سفرة الإفطار الليبية: الشربة والبريك وما بعدهما',
                headingEn: '2. The Libyan Iftar Table: Shorba, Bourek and What Follows',
                paragraphsAr: [
                    'يبدأ الإفطار في أغلب البيوت الليبية بالتمر والحليب أو اللبن، ثم صلاة المغرب، ثم الشربة الليبية الحارّة بلسان العصفور والنعناع والحمص، ومعها البريك المحشي باللحم أو التن والبيض.',
                    'بعدها يأتي الطبق الرئيسي حسب البيت والمدينة، مثل المبطّن أو الطاجين أو الكسكسي في بعض الأيام. أما من يفطر خارج البيت، فكثير من المطاعم الشعبية تقدّم وجبة إفطار كاملة بالشربة والبريك قبل الأذان.',
                ],
                paragraphsEn: [
                    'In most Libyan homes, iftar opens with dates and milk or laban, then Maghrib prayer, then a spicy Libyan shorba with orzo, mint and chickpeas, served with bourek filled with meat or tuna and egg.',
                    'A main dish follows, depending on the family and the city, such as mbattan, tajine, or couscous on some nights. For iftar outside the home, many traditional restaurants serve a full iftar set with shorba and bourek before the call to prayer.',
                ],
                proTipAr: 'إذا كنت ستفطر في مطعم، احجز أو اتصل قبلها بيوم، فالطاولات تمتلئ قبل الأذان بنصف ساعة.',
                proTipEn: 'If you plan to break your fast at a restaurant, book or call a day ahead; tables fill up about half an hour before sunset.',
                tryAtPlaces: [
                    {
                        slug: 'al-bayt-al-tarabulsi-tripoli',
                        dishNoteAr: 'مطبخ طرابلسي تقليدي يناسب من يبحث عن أطباق البيت الليبي خارج البيت.',
                        dishNoteEn: 'Traditional Tripoli kitchen for home-style Libyan dishes away from home.',
                    },
                    {
                        slug: 'al-sharif-traditional-tripoli',
                        dishNoteAr: 'أكل ليبي شعبي في طرابلس، اطّلع على تجارب الزبائن قبل زيارتك.',
                        dishNoteEn: 'Traditional Libyan food in Tripoli; check visitor experiences before you go.',
                    },
                ],
            },
            {
                id: 'sweets',
                headingAr: '3. حلويات رمضان: الزلابية والمخاريق والمقروض',
                headingEn: '3. Ramadan Sweets: Zlabia, Makharek and Maqrood',
                paragraphsAr: [
                    'لا يكتمل رمضان في ليبيا بدون الزلابية والمخاريق المغموسة بالعسل أو القَطر، والمقروض المحشي بالتمر. تزدحم محلات الحلويات بعد العصر وقبل الإفطار، ثم مرة ثانية بعد التراويح.',
                    'إذا كنت تشتري كميات للعائلة أو للعيد، اسأل عن الطلب المسبق، فبعض المحلات تأخذ طلبات الكعك والغريبة والمقروض قبل العيد بأسبوع أو أكثر.',
                ],
                paragraphsEn: [
                    'Ramadan in Libya is not complete without zlabia and makharek soaked in honey or syrup, and maqrood filled with dates. Sweet shops get crowded after Asr and before iftar, and again after Taraweeh.',
                    'If you are buying for the family or for Eid, ask about pre-orders; some shops take orders for ka’ak, ghraiba and maqrood a week or more before Eid.',
                ],
                tryAtPlaces: [
                    {
                        slug: 'al-aalam-sweets-tripoli',
                        dishNoteAr: 'محل حلويات في طرابلس، تابع تقييمات الزبائن على الطعم والنظافة والأسعار.',
                        dishNoteEn: 'Sweet shop in Tripoli; follow customer feedback on taste, cleanliness and prices.',
                    },
                    {
                        slug: 'bellamia-misrata',
                        dishNoteAr: 'من الأماكن المدرجة في مصراتة لسهرة حلوة بعد التراويح.',
                        dishNoteEn: 'One of the listed Misrata spots for a sweet evening after Taraweeh.',
                    },
                ],
            },
            {
                id: 'evenings',
                headingAr: '4. السهرة بعد التراويح والسحور خارج البيت',
                headingEn: '4. Evenings After Taraweeh and Suhoor Out',
                paragraphsAr: [
                    'بعد صلاة التراويح تنشط المقاهي في طرابلس وبنغازي ومصراتة، ويخرج الشباب والعائلات للقهوة والشاي والحلويات. بعض المقاهي تبقى مفتوحة حتى قرب السحور، خاصة في عطلة نهاية الأسبوع.',
                    'المدينة القديمة في طرابلس من أجمل الأماكن للمشي في ليالي رمضان. قبل الخروج، راجع على تقدير تجارب الناس مع المقهى أو المحل: الزحام، الخدمة، والجلسات العائلية.',
                ],
                paragraphsEn: [
                    'After Taraweeh, cafés in Tripoli, Benghazi and Misrata come alive, with young people and families out for coffee, tea and sweets. Some cafés stay open until close to suhoor, especially on weekends.',
                    'Tripoli’s Old City is one of the nicest places for a Ramadan night walk. Before heading out, check on Tagdeer what people say about a café or shop: crowding, service and family seating.',
                ],
                tryAtPlaces: [
                    {
                        slug: 'alhaj-fathi-cafe-tripoli',
                        dishNoteAr: 'مقهى معروف على طريق قرقارش في طرابلس.',
                        dishNoteEn: 'Well-known café on Gargaresh Road in Tripoli.',
                    },
                    {
                        slug: 'venesia-cafe-benghazi',
                        dishNoteAr: 'مقهى في بنغازي لسهرة ما بعد التراويح.',
                        dishNoteEn: 'Benghazi café for an after-Taraweeh evening.',
                    },
                    {
                        slug: 'layalina-cafe-misrata',
                        dishNoteAr: 'مقهى في مصراتة، اطّلع على آراء الزوار قبل السهرة.',
                        dishNoteEn: 'Misrata café; check visitor feedback before your evening out.',
                    },
                ],
            },
            {
                id: 'tagdeer-ramadan',
                headingAr: '5. شارك تجربتك في رمضان واكسب قَدْر',
                headingEn: '5. Share Your Ramadan Experience and Earn Gader',
                paragraphsAr: [
                    'كل تقدير تتركه لمطعم أو مقهى أو محل حلويات زرته يساعد غيرك يختار صح في زحمة رمضان. ومع كل تقدير تكسب قَدْر، وهو رصيد تقدير غير نقدي ولا يُحوَّل، يفتح لك كوبونات من الأنشطة المشاركة عند توفرها.',
                    'تجد كوبوناتك في صفحة «كوبوناتي» داخل التطبيق.',
                ],
                paragraphsEn: [
                    'Every Tagdeer you leave for a restaurant, café or sweet shop you visited helps others choose well in the Ramadan rush. Each Tagdeer earns you Gader, a non-cash, non-transferable recognition balance that unlocks coupons from participating businesses when they are available.',
                    'You will find your coupons under “My coupons” in the app.',
                ],
            },
        ],
        featuredPlaceSlugs: [
            'al-aalam-sweets-tripoli',
            'al-bayt-al-tarabulsi-tripoli',
            'al-sharif-traditional-tripoli',
            'al-medina-old-city-tripoli',
            'alhaj-fathi-cafe-tripoli',
            'venesia-cafe-benghazi',
            'bellamia-misrata',
            'layalina-cafe-misrata',
        ],
        relatedGuideSlugs: ['best-sweets-bakeries-libya', 'best-traditional-libyan-food', 'best-cafes-tripoli'],
        faqs: [
            {
                qAr: 'متى أول يوم رمضان 2027 في ليبيا؟',
                aAr: 'يُتوقّع أن يكون حوالي الاثنين 8 فبراير 2027، ويُعلَن الموعد الرسمي بعد رؤية الهلال، وقد يختلف بيوم واحد.',
                qEn: 'When is the first day of Ramadan 2027 in Libya?',
                aEn: 'It is expected around Monday, 8 February 2027. The official date is announced after the moon sighting and may differ by one day.',
            },
            {
                qAr: 'متى عيد الفطر 2027 في ليبيا؟',
                aAr: 'يُتوقّع أن يكون حوالي 9 أو 10 مارس 2027، حسب عدد أيام شهر رمضان.',
                qEn: 'When is Eid al-Fitr 2027 in Libya?',
                aEn: 'It is expected around 9 or 10 March 2027, depending on whether Ramadan lasts 29 or 30 days.',
            },
            {
                qAr: 'ما هي أشهر أكلات الإفطار في ليبيا؟',
                aAr: 'التمر والحليب، الشربة الليبية، البريك، ثم طبق رئيسي مثل المبطّن أو الطاجين. ومن الحلويات الزلابية والمخاريق والمقروض.',
                qEn: 'What are the most popular iftar dishes in Libya?',
                aEn: 'Dates and milk, Libyan shorba, bourek, then a main dish such as mbattan or tajine. Popular sweets include zlabia, makharek and maqrood.',
            },
        ],
    },
    {
        slug: 'wedding-halls-libya-how-to-choose-tripoli-benghazi-misrata',
        category: 'occasions',
        featured: false,
        publishedAt: '2026-12-15',
        updatedAt: '2026-12-15',
        readMinutes: 6,
        ...GOLD_SOUK_PHOTO,
        coverAltAr: 'سوق الصياغة في المدينة القديمة بطرابلس حيث تبدأ تجهيزات العرس الليبي — تصوير المصوّر الليبي عبدالجواد الحسوني',
        coverAltEn: 'Souq Al-Siagha in Tripoli’s Old City, where many Libyan wedding preparations begin — photographed by Libyan photographer Abdul-Jawad Elhusuni',
        cityTagAr: 'طرابلس وبنغازي ومصراتة',
        cityTagEn: 'Tripoli, Benghazi & Misrata',
        badgeAr: 'دليل الأفراح والمناسبات',
        badgeEn: 'Weddings & Events Guide',
        titleAr: 'كيف تختار قاعة أفراح في ليبيا؟ قائمة أسئلة قبل الحجز في طرابلس وبنغازي ومصراتة',
        titleEn: 'How to Choose a Wedding Hall in Libya: Questions to Ask Before Booking in Tripoli, Benghazi & Misrata',
        excerptAr: 'تبحث عن قاعة أفراح أو صالة مناسبات؟ قائمة عملية بما تسأل عنه قبل دفع العربون: السعة، قسم الرجال والنساء، المولّد عند انقطاع الكهرباء، التكييف، الضيافة، والعقد المكتوب.',
        excerptEn: 'Looking for a wedding or events hall? A practical checklist before you pay the deposit: capacity, separate men’s and women’s halls, generator backup for power cuts, air conditioning, catering, and a written contract.',
        seoTitleAr: 'قاعات أفراح طرابلس وبنغازي ومصراتة: كيف تختار وتحجز 2027 | مدونة تقدير',
        seoTitleEn: 'Wedding Halls in Tripoli, Benghazi & Misrata: How to Choose (2027) | Tagdeer',
        seoDescAr: 'دليل اختيار قاعات الأفراح والمناسبات في ليبيا: السعة، قسم النساء، المولّد، التكييف، الضيافة، العربون وشروط الإلغاء، مع روابط لصالونات العروس ومحلات الذهب والحلويات على تقدير.',
        seoDescEn: 'A guide to choosing wedding and event halls in Libya: capacity, women’s section, generator, air conditioning, catering, deposit and cancellation terms, with links to bridal salons, gold shops and sweet makers on Tagdeer.',
        keywords: [
            'قاعات افراح طرابلس',
            'قاعات أفراح بنغازي',
            'قاعات افراح مصراتة',
            'صالات أفراح ليبيا',
            'قاعة مناسبات طرابلس',
            'حجز قاعة عرس ليبيا',
            'تجهيزات العرس الليبي',
            'wedding halls Tripoli Libya',
            'wedding venues Benghazi',
            'event halls Libya',
        ],
        highlightsAr: [
            'اسأل عن السعة الحقيقية للجلوس، لا عن السعة القصوى فقط.',
            'تأكد من وجود مولّد يغطي القاعة كاملة مع التكييف عند انقطاع الكهرباء.',
            'اطلب عقداً مكتوباً فيه السعر، العربون، الساعات، وشروط الإلغاء والتأجيل.',
            'احجز مبكراً لمواسم الصيف والأعياد لأنها تمتلئ بسرعة.',
        ],
        highlightsEn: [
            'Ask for the real seated capacity, not just the maximum.',
            'Make sure a generator covers the whole hall, including air conditioning, during power cuts.',
            'Get a written contract with the price, deposit, hours, and cancellation and postponement terms.',
            'Book early for summer and holiday seasons, which fill up fast.',
        ],
        sections: [
            {
                id: 'capacity-layout',
                headingAr: '1. السعة وتقسيم القاعة',
                headingEn: '1. Capacity and Hall Layout',
                paragraphsAr: [
                    'أول سؤال: كم ضيف ستدعو فعلاً؟ اطلب من القاعة السعة بالجلوس على الطاولات، لأن السعة القصوى المعلنة غالباً تكون للوقوف أو لصفوف كراسي متلاصقة.',
                    'في الأعراس الليبية، كثير من العائلات تحتاج قسماً للنساء منفصلاً عن قسم الرجال، أو قاعتين في نفس المبنى. اسأل إن كان للنساء مدخل خاص وغرفة تجهيز للعروس، وإن كان المسرح والإضاءة في قسم النساء.',
                ],
                paragraphsEn: [
                    'First question: how many guests will you actually invite? Ask the hall for its seated capacity at tables, because the advertised maximum is often for standing or tightly packed chairs.',
                    'At Libyan weddings, many families need a women’s section separate from the men’s, or two halls in the same building. Ask whether women have their own entrance and a bridal preparation room, and whether the stage and lighting are on the women’s side.',
                ],
            },
            {
                id: 'power-ac',
                headingAr: '2. الكهرباء والمولّد والتكييف',
                headingEn: '2. Power, Generator and Air Conditioning',
                paragraphsAr: [
                    'انقطاع الكهرباء وارد، وأي انقطاع وسط الحفلة يوقف الإضاءة والصوت والتكييف. اسأل: هل عند القاعة مولّد؟ هل يغطي القاعة كلها مع التكييف أم الإضاءة فقط؟ ومن يدفع الوقود؟',
                    'في حفلات الصيف، جرّب التكييف بنفسك عند الزيارة إن أمكن، واسأل عن عدد الوحدات بالنسبة لحجم القاعة.',
                ],
                paragraphsEn: [
                    'Power cuts happen, and one in the middle of the party stops the lights, sound and air conditioning. Ask: does the hall have a generator? Does it run the whole hall including AC, or only the lights? Who pays for the fuel?',
                    'For summer weddings, test the air conditioning yourself during the visit if you can, and ask how many units cover the hall’s size.',
                ],
                proTipAr: 'اكتب في العقد ما يحدث إذا توقّف المولّد أو التكييف أثناء الحفلة.',
                proTipEn: 'Put in the contract what happens if the generator or AC fails during the party.',
            },
            {
                id: 'catering-services',
                headingAr: '3. الضيافة والخدمات المشمولة',
                headingEn: '3. Catering and Included Services',
                paragraphsAr: [
                    'بعض القاعات تقدّم العشاء والحلويات والمشروبات ضمن الباقة، وبعضها يسمح لك بجلب مطبخك أو حلوياتك. اسأل بوضوح: ما المشمول في السعر؟ هل هناك رسوم إضافية على الكيك أو الحلويات من الخارج؟',
                    'اسأل أيضاً عن الكوشة والزينة والإضاءة والصوت، وعن عدد العاملين في الخدمة، وعن موقف السيارات وقربه من المدخل، خاصة لكبار السن.',
                ],
                paragraphsEn: [
                    'Some halls include dinner, sweets and drinks in the package; others let you bring your own caterer or sweets. Ask clearly: what is included in the price? Are there extra fees for cake or sweets from outside?',
                    'Also ask about the kosha (bridal stage), decoration, lighting and sound, how many staff will serve, and parking and how close it is to the entrance, especially for elderly guests.',
                ],
                tryAtPlaces: [
                    {
                        slug: 'al-aalam-sweets-tripoli',
                        dishNoteAr: 'لحلويات العرس والضيافة في طرابلس، راجع تجارب الزبائن قبل الطلب.',
                        dishNoteEn: 'For wedding sweets in Tripoli; read customer experiences before ordering.',
                    },
                    {
                        slug: 'al-bayt-al-tarabulsi-tripoli',
                        dishNoteAr: 'مطبخ طرابلسي تقليدي، اسأل عن طلبات المناسبات.',
                        dishNoteEn: 'Traditional Tripoli kitchen; ask about event orders.',
                    },
                ],
            },
            {
                id: 'contract',
                headingAr: '4. العربون والعقد والمواسم',
                headingEn: '4. Deposit, Contract and Seasons',
                paragraphsAr: [
                    'لا تدفع العربون قبل أن يكون كل شيء مكتوباً: التاريخ، الساعات، السعر النهائي، ما هو مشمول، عدد الضيوف، وشروط الإلغاء والتأجيل واسترجاع العربون.',
                    'مواسم الصيف وما بعد العيدين هي الأكثر طلباً، والقاعات المعروفة قد تُحجز قبل أشهر. إذا كان تاريخك مرناً، اسأل عن أيام وسط الأسبوع.',
                ],
                paragraphsEn: [
                    'Do not pay the deposit until everything is in writing: the date, hours, final price, what is included, guest count, and the terms for cancellation, postponement and deposit refunds.',
                    'Summer and the weeks after the two Eids are the busiest seasons, and well-known halls can be booked months ahead. If your date is flexible, ask about midweek nights.',
                ],
            },
            {
                id: 'bridal-prep',
                headingAr: '5. باقي تجهيزات العرس على تقدير',
                headingEn: '5. The Rest of the Wedding Prep on Tagdeer',
                paragraphsAr: [
                    'العرس الليبي يبدأ قبل القاعة بكثير: الذهب، صالون العروس، الحلويات. على تقدير تجد صالونات ومحلات ذهب وحلويات مع تجارب حقيقية من الناس.',
                    'وإذا حجزت قاعة، شارك تجربتك معها بتقدير، فهذا ما يساعد العرسان بعدك. نعمل على إضافة قاعات الأفراح إلى دليل تقدير في طرابلس وبنغازي ومصراتة.',
                ],
                paragraphsEn: [
                    'A Libyan wedding starts well before the hall: gold, the bridal salon, sweets. On Tagdeer you will find salons, gold shops and sweet makers with real experiences from people.',
                    'If you book a hall, share your experience with a Tagdeer; that is what helps the couples after you. We are adding wedding halls to the Tagdeer directory in Tripoli, Benghazi and Misrata.',
                ],
                tryAtPlaces: [
                    {
                        slug: 'la-rose-beauty-center-tripoli',
                        dishNoteAr: 'مركز تجميل في طرابلس، اطّلعي على تجارب العرائس قبل الحجز.',
                        dishNoteEn: 'Beauty center in Tripoli; read brides’ experiences before booking.',
                    },
                    {
                        slug: 'souq-al-mushir-gold-souk-tripoli',
                        dishNoteAr: 'سوق الذهب التاريخي في المدينة القديمة بطرابلس.',
                        dishNoteEn: 'The historic gold souk in Tripoli’s Old City.',
                    },
                ],
            },
        ],
        featuredPlaceSlugs: [
            'la-rose-beauty-center-tripoli',
            'iconic-beauty-salon-spa-tripoli',
            'souq-al-mushir-gold-souk-tripoli',
            'abu-hajar-jewelry-tripoli',
            'al-bayt-al-tarabulsi-tripoli',
            'al-aalam-sweets-tripoli',
        ],
        relatedGuideSlugs: ['best-ladies-salons-spas-boutiques-libya', 'best-gold-jewelry-stores-libya', 'best-sweets-bakeries-libya'],
        faqs: [
            {
                qAr: 'ماذا أسأل قاعة الأفراح قبل دفع العربون؟',
                aAr: 'السعة بالجلوس، وجود قسم منفصل للنساء، المولّد والتكييف، ما يشمله السعر، عدد ساعات الحفلة، وشروط الإلغاء واسترجاع العربون، وكل ذلك في عقد مكتوب.',
                qEn: 'What should I ask a wedding hall before paying the deposit?',
                aEn: 'Seated capacity, a separate women’s section, generator and air conditioning, what the price includes, party hours, and the cancellation and refund terms, all in a written contract.',
            },
            {
                qAr: 'متى أحجز قاعة أفراح في ليبيا؟',
                aAr: 'كلما كان أبكر كان أفضل، خاصة لمواسم الصيف وما بعد العيدين، فالقاعات المعروفة قد تُحجز قبل أشهر.',
                qEn: 'How early should I book a wedding hall in Libya?',
                aEn: 'As early as you can, especially for summer and the weeks after the two Eids, when well-known halls can be booked months ahead.',
            },
            {
                qAr: 'هل توجد تقييمات لقاعات الأفراح على تقدير؟',
                aAr: 'نعمل على إضافة قاعات الأفراح إلى الدليل في طرابلس وبنغازي ومصراتة. عند إضافتها ستظهر تجارب الناس ومؤشر القَدْر لكل قاعة.',
                qEn: 'Are wedding halls listed on Tagdeer?',
                aEn: 'We are adding wedding halls to the directory in Tripoli, Benghazi and Misrata. Once listed, each hall will show people’s experiences and its Gader Index.',
            },
        ],
    },
    {
        slug: 'shipping-from-turkey-china-to-libya-guide',
        category: 'shipping',
        featured: false,
        publishedAt: '2026-12-15',
        updatedAt: '2026-12-15',
        readMinutes: 7,
        ...TRIPOLI_SKYLINE_PHOTO,
        coverAltAr: 'واجهة طرابلس البحرية وأبراج ذات العماد — تصوير المصوّر الليبي سليمان البرغوثي',
        coverAltEn: 'Tripoli waterfront and the Dat Al Imad towers — photographed by Libyan photographer Sulaiman Al-Barghouthi',
        cityTagAr: 'ليبيا • الشحن من الخارج',
        cityTagEn: 'Libya • Shipping from Abroad',
        badgeAr: 'دليل الشحن والتسوق من الخارج',
        badgeEn: 'Shipping & Online Shopping Guide',
        titleAr: 'الشحن من تركيا والصين إلى ليبيا: جوي أم بحري، الوزن الحجمي، الجمارك وكيف تختار شركة الشحن',
        titleEn: 'Shipping from Turkey and China to Libya: Air vs Sea, Volumetric Weight, Customs and Choosing a Shipping Company',
        excerptAr: 'تشتري من تركيا أو الصين أو من مواقع التسوق العالمية؟ دليل عملي للشحن إلى ليبيا: الفرق بين الجوي والبحري، كيف يُحسب السعر بالكيلو والوزن الحجمي، الجمارك، التتبّع، ومن يتحمّل الضياع والتلف.',
        excerptEn: 'Buying from Turkey, China or global shopping sites? A practical guide to shipping to Libya: air vs sea, how price per kilo and volumetric weight work, customs, tracking, and who pays for loss or damage.',
        seoTitleAr: 'الشحن من تركيا والصين إلى ليبيا 2027: الأسعار والمدة والجمارك | مدونة تقدير',
        seoTitleEn: 'Shipping from Turkey & China to Libya (2027): Cost, Time & Customs | Tagdeer',
        seoDescAr: 'كيف تشحن من تركيا والصين إلى طرابلس وبنغازي ومصراتة: الشحن الجوي والبحري، الوزن الحجمي، الجمارك، الممنوعات، التتبّع والتعويض، مع شركات شحن وتوصيل على تقدير.',
        seoDescEn: 'How to ship from Turkey and China to Tripoli, Benghazi and Misrata: air and sea freight, volumetric weight, customs, restricted items, tracking and compensation, plus shipping and delivery companies on Tagdeer.',
        keywords: [
            'الشحن من تركيا الى ليبيا',
            'شحن من الصين الى ليبيا',
            'شركات شحن في ليبيا',
            'شحن جوي من تركيا لطرابلس',
            'شحن بحري الى ليبيا',
            'الشراء من شي ان ليبيا',
            'الشراء من امازون ليبيا',
            'سعر الشحن بالكيلو ليبيا',
            'shipping from Turkey to Libya',
            'shipping from China to Libya',
            'shipping companies Libya',
        ],
        highlightsAr: [
            'الجوي أسرع وأغلى للكيلو، والبحري أرخص للبضائع الثقيلة والكبيرة لكنه أبطأ.',
            'الشركات تحسب على الوزن الفعلي أو الوزن الحجمي، أيهما أكبر.',
            'اسأل قبل الشحن عن الجمارك، الممنوعات، ومن يعوّض عند الضياع أو التلف.',
            'كثير من المتاجر العالمية لا تشحن مباشرة إلى ليبيا، فيستخدم الناس عنواناً وسيطاً في تركيا أو الصين.',
        ],
        highlightsEn: [
            'Air is faster and costs more per kilo; sea is cheaper for heavy and bulky goods but slower.',
            'Companies charge on actual weight or volumetric weight, whichever is higher.',
            'Before shipping, ask about customs, restricted items, and who compensates for loss or damage.',
            'Many global stores do not ship directly to Libya, so people use a forwarding address in Turkey or China.',
        ],
        sections: [
            {
                id: 'how-it-works',
                headingAr: '1. كيف يشحن الناس من الخارج إلى ليبيا؟',
                headingEn: '1. How Do People in Libya Ship from Abroad?',
                paragraphsAr: [
                    'كثير من المتاجر العالمية ومواقع التسوق لا تشحن مباشرة إلى ليبيا. لذلك يعتمد أغلب الناس على شركة شحن ليبية لها عنوان أو مخزن في إسطنبول أو في الصين: تشتري وتكتب عنوان الشركة هناك، ثم تجمع الشركة الطرود وتشحنها إلى ليبيا.',
                    'عند الوصول، تستلم طردك من مكتب الشركة في مدينتك، أو تطلب توصيله إلى باب بيتك مقابل رسوم إضافية في بعض الشركات.',
                ],
                paragraphsEn: [
                    'Many global stores and shopping sites do not ship directly to Libya. So most people use a Libyan shipping company with an address or warehouse in Istanbul or in China: you order to the company’s address there, and the company consolidates parcels and ships them to Libya.',
                    'On arrival you collect your parcel from the company’s office in your city, or ask for door delivery, which some companies charge extra for.',
                ],
            },
            {
                id: 'air-vs-sea',
                headingAr: '2. جوي أم بحري؟ وكيف يُحسب السعر',
                headingEn: '2. Air or Sea? And How Price Is Calculated',
                paragraphsAr: [
                    'الشحن الجوي أسرع، ويناسب الملابس والإلكترونيات الصغيرة والطلبات المستعجلة، لكنه أغلى للكيلو. الشحن البحري أبطأ بكثير، لكنه أرخص للأثاث والأجهزة الكبيرة والبضائع التجارية.',
                    'انتبه للوزن الحجمي: كثير من الشركات تحسب السعر على الوزن الفعلي أو على حجم الكرتونة (الطول × العرض × الارتفاع مقسوماً على رقم تحدده الشركة)، وتأخذ الأكبر. لذلك طرد خفيف لكن كبير الحجم قد يكلّفك أكثر مما تتوقع.',
                ],
                paragraphsEn: [
                    'Air freight is faster and suits clothes, small electronics and urgent orders, but it costs more per kilo. Sea freight is much slower but cheaper for furniture, large appliances and trade goods.',
                    'Watch out for volumetric weight: many companies charge on either the actual weight or the box size (length × width × height divided by a number the company sets), whichever is higher. So a light but bulky parcel can cost more than you expect.',
                ],
                proTipAr: 'اطلب من المتجر تقليل حجم التغليف أو اجمع طلباتك في طرد واحد قبل الشحن إن كانت الشركة تقدّم خدمة التجميع.',
                proTipEn: 'Ask the store to reduce packaging, or combine your orders into one parcel before shipping if the company offers consolidation.',
            },
            {
                id: 'customs-restricted',
                headingAr: '3. الجمارك والممنوعات',
                headingEn: '3. Customs and Restricted Items',
                paragraphsAr: [
                    'اسأل شركة الشحن: هل السعر يشمل الجمارك والتخليص، أم تُدفع عند الاستلام؟ بعض الشركات تعطي سعراً شاملاً للبضائع الشخصية، وتحسب البضائع التجارية بطريقة مختلفة.',
                    'لكل شركة قائمة ممنوعات، مثل البطاريات الكبيرة والسوائل القابلة للاشتعال وبعض الأدوية. اطلب القائمة قبل أن تشتري، حتى لا يُرفض طردك أو يتأخّر.',
                ],
                paragraphsEn: [
                    'Ask the shipping company: does the price include customs and clearance, or is it paid on pickup? Some companies give an all-in price for personal goods and price commercial goods differently.',
                    'Every company has a list of restricted items, such as large batteries, flammable liquids and some medicines. Ask for the list before you buy, so your parcel is not refused or delayed.',
                ],
            },
            {
                id: 'tracking-liability',
                headingAr: '4. التتبّع والتعويض عند الضياع أو التلف',
                headingEn: '4. Tracking and Compensation for Loss or Damage',
                paragraphsAr: [
                    'قبل أن تختار شركة، اسأل: هل عندكم رقم تتبّع؟ ماذا يحدث إذا ضاع الطرد أو وصل مكسوراً؟ هل التعويض بقيمة البضاعة أم بقيمة الشحن فقط؟ وهل هناك تأمين اختياري؟',
                    'احتفظ بفاتورة الشراء وصور الطرد قبل الشحن، فهي ما تحتاجه عند أي مطالبة.',
                ],
                paragraphsEn: [
                    'Before you choose a company, ask: do you give a tracking number? What happens if the parcel is lost or arrives broken? Is compensation the value of the goods or only the shipping fee? Is there optional insurance?',
                    'Keep the purchase invoice and photos of the parcel before shipping; that is what you need for any claim.',
                ],
                proTipAr: 'اقرأ تجارب الناس مع شركة الشحن على تقدير قبل أول طلب، خاصة عن المواعيد والتعامل مع الشكاوى.',
                proTipEn: 'Read people’s experiences with a shipping company on Tagdeer before your first order, especially on timing and complaint handling.',
            },
            {
                id: 'compare-companies',
                headingAr: '5. قارن شركات الشحن والتوصيل على تقدير',
                headingEn: '5. Compare Shipping and Delivery Companies on Tagdeer',
                paragraphsAr: [
                    'على تقدير تجد شركات شحن وتوصيل تعمل في ليبيا، ولكل شركة صفحة فيها تجارب الناس ومؤشر القَدْر. اقرأ ما يقوله الزبائن عن الالتزام بالمواعيد، حالة الطرود، والأسعار.',
                    'وبعد أن يصلك طردك، اترك تقديرك للشركة، فهذا يساعد غيرك يختار بثقة ويكسبك قَدْر.',
                ],
                paragraphsEn: [
                    'On Tagdeer you will find shipping and delivery companies operating in Libya, each with a page showing people’s experiences and its Gader Index. Read what customers say about timing, parcel condition and prices.',
                    'Once your parcel arrives, leave your Tagdeer for the company; it helps others choose with confidence and earns you Gader.',
                ],
                tryAtPlaces: [
                    {
                        slug: 'tripoli-online-shipping',
                        dishNoteAr: 'شركة شحن من الخارج إلى ليبيا، اطّلع على تجارب الزبائن.',
                        dishNoteEn: 'Shipping company for orders from abroad to Libya; see customer experiences.',
                    },
                    {
                        slug: 'aramex-libya',
                        dishNoteAr: 'شركة شحن دولية لها حضور في ليبيا.',
                        dishNoteEn: 'International courier with a presence in Libya.',
                    },
                    {
                        slug: 'vanex-shipping-libya',
                        dishNoteAr: 'شحن وتوصيل داخل ليبيا.',
                        dishNoteEn: 'Shipping and delivery within Libya.',
                    },
                ],
            },
        ],
        featuredPlaceSlugs: [
            'tripoli-online-shipping',
            'al-shaheen-shipping-libya',
            'al-rawahel-shipping-libya',
            'aramex-libya',
            'vanex-shipping-libya',
            'amyal-delivery-libya',
        ],
        relatedGuideSlugs: [],
        faqs: [
            {
                qAr: 'كم يستغرق الشحن من تركيا إلى ليبيا؟',
                aAr: 'يختلف حسب الشركة ونوع الشحن. الجوي أسرع بكثير من البحري. اسأل الشركة عن المدة المعتادة لآخر شحنات، واقرأ تجارب الزبائن عن الالتزام بالمواعيد.',
                qEn: 'How long does shipping from Turkey to Libya take?',
                aEn: 'It depends on the company and the method. Air is much faster than sea. Ask the company for typical recent delivery times and read customer feedback on punctuality.',
            },
            {
                qAr: 'ما هو الوزن الحجمي؟',
                aAr: 'هو وزن تحسبه شركة الشحن من أبعاد الكرتونة. إذا كان أكبر من الوزن الفعلي، تدفع على أساسه، لذلك الطرود الكبيرة الخفيفة قد تكلّف أكثر.',
                qEn: 'What is volumetric weight?',
                aEn: 'It is a weight the shipping company calculates from the box dimensions. If it is higher than the actual weight, you pay on it, so large light parcels can cost more.',
            },
            {
                qAr: 'هل أستطيع الشراء من مواقع مثل أمازون أو شي إن والشحن إلى ليبيا؟',
                aAr: 'كثير من هذه المواقع لا تشحن مباشرة إلى ليبيا، لكن يمكنك الطلب إلى عنوان شركة شحن ليبية في تركيا أو الصين أو غيرها، ثم تشحن الشركة الطرد إليك.',
                qEn: 'Can I buy from sites like Amazon or Shein and ship to Libya?',
                aEn: 'Many of these sites do not ship directly to Libya, but you can order to a Libyan shipping company’s address in Turkey, China or elsewhere, and the company ships the parcel to you.',
            },
        ],
    },
    {
        slug: 'internet-packages-libya-libyana-almadar-ltt-guide',
        category: 'internet',
        featured: false,
        publishedAt: '2026-12-16',
        updatedAt: '2026-12-16',
        readMinutes: 6,
        ...TRIPOLI_SKYLINE_PHOTO,
        coverAltAr: 'واجهة طرابلس البحرية وأبراج ذات العماد — تصوير المصوّر الليبي سليمان البرغوثي',
        coverAltEn: 'Tripoli waterfront and the Dat Al Imad towers — photographed by Libyan photographer Sulaiman Al-Barghouthi',
        cityTagAr: 'ليبيا • الإنترنت والاتصالات',
        cityTagEn: 'Libya • Internet & Mobile',
        badgeAr: 'دليل باقات الإنترنت',
        badgeEn: 'Internet Packages Guide',
        titleAr: 'باقات الإنترنت في ليبيا: ليبيانا أم المدار أم إنترنت البيت؟ كيف تختار الباقة المناسبة',
        titleEn: 'Internet Packages in Libya: Libyana, Almadar or Home Internet? How to Choose the Right Package',
        excerptAr: 'تبحث عن أفضل باقة إنترنت في ليبيا؟ دليل عملي يشرح الفرق بين إنترنت الجوال وإنترنت البيت والفايبر، وكيف تقارن الباقات بالسعة والمدة والتغطية في منطقتك، وماذا تسأل قبل أن تشترك.',
        excerptEn: 'Looking for the best internet package in Libya? A practical guide to mobile vs home internet and fibre, how to compare packages by data, validity and coverage in your area, and what to ask before you subscribe.',
        seoTitleAr: 'باقات الإنترنت في ليبيا 2027: ليبيانا والمدار وLTT، كيف تختار | مدونة تقدير',
        seoTitleEn: 'Internet Packages in Libya (2027): Libyana, Almadar & LTT Compared | Tagdeer',
        seoDescAr: 'مقارنة عملية لباقات الإنترنت في ليبيا: إنترنت الجوال من ليبيانا والمدار الجديد، الإنترنت المنزلي والفايبر من ليبيا للاتصالات والتقنية ومزوّدي الإنترنت، وكيف تختار حسب استخدامك ومنطقتك.',
        seoDescEn: 'A practical comparison of internet packages in Libya: mobile data from Libyana and Almadar Aljadid, home internet and fibre from LTT and internet providers, and how to choose for your use and area.',
        keywords: [
            'باقات الانترنت ليبيانا',
            'باقات المدار الجديد',
            'افضل باقة انترنت في ليبيا',
            'انترنت منزلي ليبيا',
            'فايبر ليبيا للاتصالات',
            'راوتر 4G ليبيا',
            'شركات الانترنت في طرابلس',
            'Libyana internet packages',
            'Almadar internet packages',
            'home internet Libya',
            'LTT fibre Libya',
        ],
        highlightsAr: [
            'إنترنت الجوال يأتي من ليبيانا أو المدار الجديد، والإنترنت المنزلي من ليبيا للاتصالات والتقنية (LTT) ومزوّدي الإنترنت.',
            'قارن الباقات بثلاثة أشياء: السعة بالجيجا، المدة بالأيام، والتغطية في شارعك أنت.',
            'الأسعار والعروض تتغيّر كثيراً، فخذها من تطبيق الشركة أو موقعها الرسمي يوم الاشتراك.',
            'تجارب الجيران في منطقتك على تقدير تخبرك عن السرعة الحقيقية أكثر من أي إعلان.',
        ],
        highlightsEn: [
            'Mobile internet comes from Libyana or Almadar Aljadid; home internet from Libya Telecom & Technology (LTT) and internet providers.',
            'Compare packages on three things: data in GB, validity in days, and coverage on your own street.',
            'Prices and offers change often, so take them from the company’s app or official site on the day you subscribe.',
            'Your neighbours’ experiences on Tagdeer tell you more about real speed than any advert.',
        ],
        sections: [
            {
                id: 'mobile-or-home',
                headingAr: '1. إنترنت الجوال أم إنترنت البيت؟',
                headingEn: '1. Mobile Internet or Home Internet?',
                paragraphsAr: [
                    'في ليبيا شركتان للهاتف المحمول: ليبيانا والمدار الجديد. كلتاهما تبيع باقات إنترنت 4G تشتغل على هاتفك، أو على راوتر منزلي يأخذ شريحة.',
                    'أما الإنترنت المنزلي الثابت فتقدّمه ليبيا للاتصالات والتقنية (LTT)، إلى جانب شركات مزوّدة للإنترنت تعمل في المدن. إذا كان في بيتك أكثر من شخص يشاهد الفيديو أو يعمل من البيت، فالاشتراك المنزلي غالباً أنسب من شحن باقات الجوال كل أسبوع.',
                ],
                paragraphsEn: [
                    'Libya has two mobile operators: Libyana and Almadar Aljadid. Both sell 4G internet packages that work on your phone, or on a home router that takes a SIM card.',
                    'Fixed home internet comes from Libya Telecom & Technology (LTT), alongside internet providers working in the cities. If several people at home stream video or work from home, a home subscription usually suits better than topping up mobile packages every week.',
                ],
            },
            {
                id: 'compare-packages',
                headingAr: '2. كيف تقارن بين الباقات؟',
                headingEn: '2. How to Compare Packages',
                paragraphsAr: [
                    'لا تقارن بالسعر وحده. اقسم سعر الباقة على عدد الجيجا لتعرف سعر الجيجا الواحدة، ثم انظر إلى المدة: باقة كبيرة لمدة قصيرة قد تنتهي قبل أن تستهلكها.',
                    'انتبه للشروط الصغيرة: هل السعة كلها متاحة في أي وقت أم جزء منها ليلي فقط؟ هل تتجدّد الباقة تلقائياً وتخصم من رصيدك؟ وماذا يحدث للسعة الباقية عند انتهاء المدة؟',
                    'العروض الموسمية، مثل عروض المباريات والأعياد ورمضان، تتغيّر كثيراً. خذ السعر والشروط من تطبيق الشركة أو موقعها الرسمي يوم الاشتراك، لا من منشور قديم.',
                ],
                paragraphsEn: [
                    'Do not compare on price alone. Divide the package price by its gigabytes to get the price per GB, then look at validity: a big package with a short validity can expire before you use it.',
                    'Watch the small print: is all the data available at any time, or is part of it night-only? Does the package renew automatically and deduct from your balance? What happens to unused data when it expires?',
                    'Seasonal offers, such as match, Eid and Ramadan offers, change often. Take the price and terms from the company’s app or official site on the day you subscribe, not from an old post.',
                ],
                proTipAr: 'اكتب استهلاكك الشهري من إعدادات هاتفك قبل أن تختار، حتى لا تدفع ثمن سعة لا تحتاجها.',
                proTipEn: 'Check your monthly usage in your phone’s settings before you choose, so you don’t pay for data you don’t need.',
            },
            {
                id: 'coverage',
                headingAr: '3. التغطية في منطقتك أهم من الإعلان',
                headingEn: '3. Coverage in Your Area Matters More Than the Advert',
                paragraphsAr: [
                    'سرعة الإنترنت تختلف من حي إلى حي ومن شبكة إلى أخرى. قبل أن تشتري راوتراً أو تدفع اشتراكاً طويلاً، جرّب شريحة الشبكة في بيتك أياماً قليلة، واسأل جيرانك عن تجربتهم.',
                    'في الإنترنت المنزلي، اسأل المزوّد: ما السرعة الفعلية في منطقتي؟ كم يستغرق التركيب؟ من يصلح العطل وكم ينتظر الزبون عادة؟ وهل هناك عقد بمدة أو رسوم إلغاء؟',
                ],
                paragraphsEn: [
                    'Internet speed varies from neighbourhood to neighbourhood and network to network. Before you buy a router or pay for a long subscription, try the network’s SIM at home for a few days and ask your neighbours about their experience.',
                    'For home internet, ask the provider: what is the real speed in my area? How long does installation take? Who fixes faults, and how long do customers usually wait? Is there a fixed-term contract or a cancellation fee?',
                ],
            },
            {
                id: 'fixed-line-changes',
                headingAr: '4. ماذا يتغيّر في الإنترنت الأرضي؟',
                headingEn: '4. What Is Changing for Fixed-Line Internet?',
                paragraphsAr: [
                    'حسب ما نُشر في ديسمبر 2025، بدأت شركة هاتف ليبيا إيقاف السنترالات القديمة على مراحل، مع نقل خدمات الخطوط الثابتة إلى ليبيا للاتصالات والتقنية، والتوسّع في الألياف الضوئية (الفايبر) وشبكات الجوال.',
                    'وحسب ما نُشر عن الخطة، يبقى مشتركو ADSL على خدمتهم حتى يصل الفايبر إلى مناطقهم. إذا كان اشتراكك ADSL، اسأل الشركة متى يصل الفايبر إلى حيّك وما المطلوب منك للانتقال.',
                ],
                paragraphsEn: [
                    'According to reports in December 2025, Hatif Libya began a phased shutdown of old telephone exchanges, moving fixed-line services to Libya Telecom & Technology and expanding fibre and mobile networks.',
                    'According to published reports on the plan, ADSL subscribers keep their service until fibre reaches their area. If you are on ADSL, ask the company when fibre reaches your neighbourhood and what you need to do to switch.',
                ],
            },
            {
                id: 'compare-on-tagdeer',
                headingAr: '5. قارن شركات الإنترنت والاتصالات على تقدير',
                headingEn: '5. Compare Internet and Telecom Companies on Tagdeer',
                paragraphsAr: [
                    'على تقدير لكل شركة اتصالات ومزوّد إنترنت صفحة فيها تجارب الناس ومؤشر القَدْر. اقرأ ما يقوله المشتركون عن السرعة، الانقطاع، وخدمة الزبائن في مدينتك.',
                    'وبعد تجربتك، اترك تقديرك للشركة، فهذا يساعد جيرانك يختارون بثقة ويكسبك قَدْر.',
                ],
                paragraphsEn: [
                    'On Tagdeer every telecom company and internet provider has a page with people’s experiences and its Gader Index. Read what subscribers say about speed, outages and customer service in your city.',
                    'After your experience, leave your Tagdeer for the company; it helps your neighbours choose with confidence and earns you Gader.',
                ],
                tryAtPlaces: [
                    {
                        slug: 'libyana-libya',
                        dishNoteAr: 'شركة هاتف محمول، باقات إنترنت 4G للجوال والراوتر.',
                        dishNoteEn: 'Mobile operator with 4G packages for phones and routers.',
                    },
                    {
                        slug: 'almadar-aljadid-libya',
                        dishNoteAr: 'شركة هاتف محمول، باقات إنترنت 4G للجوال والراوتر.',
                        dishNoteEn: 'Mobile operator with 4G packages for phones and routers.',
                    },
                    {
                        slug: 'ltt-libya',
                        dishNoteAr: 'الإنترنت المنزلي والخطوط الثابتة والفايبر.',
                        dishNoteEn: 'Home internet, fixed lines and fibre.',
                    },
                ],
            },
        ],
        featuredPlaceSlugs: [
            'libyana-libya',
            'almadar-aljadid-libya',
            'ltt-libya',
            'hatif-libya',
            'al-jeel-libya',
            'libyanet-libya',
        ],
        relatedGuideSlugs: [],
        faqs: [
            {
                qAr: 'ما أفضل باقة إنترنت في ليبيا؟',
                aAr: 'لا توجد باقة أفضل للجميع. الأنسب لك هي التي تغطي استهلاكك الشهري بأقل سعر للجيجا، على الشبكة الأقوى في منطقتك. قارن السعة والمدة، وجرّب التغطية في بيتك قبل الاشتراك الطويل.',
                qEn: 'What is the best internet package in Libya?',
                aEn: 'There is no single best package for everyone. The right one covers your monthly use at the lowest price per GB, on the strongest network in your area. Compare data and validity, and test coverage at home before a long subscription.',
            },
            {
                qAr: 'هل إنترنت الراوتر 4G أفضل من الإنترنت المنزلي الثابت؟',
                aAr: 'الراوتر 4G أسرع في التركيب وتستطيع نقله، لكنه يعتمد على قوة الشبكة في منطقتك. الإنترنت الثابت أو الفايبر أكثر استقراراً للبيوت التي فيها استهلاك كبير، إذا كان متاحاً في حيّك.',
                qEn: 'Is a 4G router better than fixed home internet?',
                aEn: 'A 4G router is quicker to set up and you can move it, but it depends on network strength in your area. Fixed internet or fibre is more stable for homes with heavy use, where it is available in your neighbourhood.',
            },
            {
                qAr: 'من أين أعرف أسعار الباقات الحالية؟',
                aAr: 'من تطبيق الشركة أو موقعها الرسمي أو مكاتبها. الأسعار والعروض تتغيّر كثيراً، لذلك لا يذكر هذا الدليل أسعاراً حتى لا تعتمد على رقم قديم.',
                qEn: 'Where can I find current package prices?',
                aEn: 'From the company’s app, official site or offices. Prices and offers change often, so this guide lists no prices, so you never rely on an old figure.',
            },
        ],
    },
    {
        slug: 'e-wallets-libya-how-to-pay-electronically-guide',
        category: 'money',
        featured: false,
        publishedAt: '2026-12-16',
        updatedAt: '2026-12-16',
        readMinutes: 6,
        ...GOLD_SOUK_PHOTO,
        coverAltAr: 'سوق الصياغة في المدينة القديمة بطرابلس — تصوير المصوّر الليبي عبدالجواد الحسوني',
        coverAltEn: 'Souq Al-Siagha in Tripoli’s Old City — photographed by Libyan photographer Abdul-Jawad Elhusuni',
        cityTagAr: 'ليبيا • الدفع الإلكتروني',
        cityTagEn: 'Libya • Electronic Payments',
        badgeAr: 'دليل المحافظ الإلكترونية',
        badgeEn: 'E-Wallets Guide',
        titleAr: 'المحافظ الإلكترونية في ليبيا: كيف تدفع وتحوّل بدون كاش، وكيف تختار محفظة آمنة',
        titleEn: 'E-Wallets in Libya: How to Pay and Transfer Without Cash, and How to Choose a Safe Wallet',
        excerptAr: 'مع أزمة السيولة صار الدفع الإلكتروني جزءاً من الحياة اليومية في ليبيا. دليل عملي للمحافظ الإلكترونية والدفع بالبطاقة المحلية: كيف تعمل، حدود التحويل اليومية، كيف تتأكد أن الشركة مرخّصة، وكيف تحمي حسابك.',
        excerptEn: 'With cash shortages, electronic payment is part of daily life in Libya. A practical guide to e-wallets and local card payments: how they work, daily transfer limits, how to check a company is licensed, and how to protect your account.',
        seoTitleAr: 'المحافظ الإلكترونية في ليبيا 2027: الدفع بدون كاش وحدود التحويل | مدونة تقدير',
        seoTitleEn: 'E-Wallets in Libya (2027): Paying Without Cash & Transfer Limits | Tagdeer',
        seoDescAr: 'كيف تستخدم المحافظ الإلكترونية والبطاقات المحلية في ليبيا: الدفع في المحلات، التحويل، حدود مصرف ليبيا المركزي اليومية، قائمة الشركات المرخّصة، ونصائح الأمان، مع تجارب الناس على تقدير.',
        seoDescEn: 'How to use e-wallets and local cards in Libya: paying in shops, transfers, the Central Bank of Libya’s daily limits, the licensed companies list and safety tips, with people’s experiences on Tagdeer.',
        keywords: [
            'محفظة الكترونية ليبيا',
            'الدفع الالكتروني في ليبيا',
            'تحويل فلوس بدون كاش ليبيا',
            'افضل محفظة الكترونية في ليبيا',
            'سداد',
            'ادفع لي',
            'موبي كاش',
            'معاملات',
            'حدود التحويل المحافظ الالكترونية المصرف المركزي',
            'e-wallet Libya',
            'electronic payment Libya',
        ],
        highlightsAr: [
            'محفظة الدفع الإلكتروني تطبيق على هاتفك تدفع وتحوّل به من رصيدك، مرتبط برقمك أو بحسابك المصرفي.',
            'مصرف ليبيا المركزي ينشر على موقعه قائمة الشركات المرخّصة للدفع الإلكتروني، فتأكّد منها قبل أن تودع مالك.',
            'حسب قرار المصرف المركزي في مارس 2026، حد التحويل اليومي بين الأفراد للمواطنين 100,000 دينار.',
            'لا تعطِ رمز التحقق أو كلمة المرور لأي أحد، حتى لو قال إنه من الشركة.',
        ],
        highlightsEn: [
            'An e-wallet is an app on your phone that pays and transfers from your balance, linked to your number or bank account.',
            'The Central Bank of Libya publishes a list of licensed electronic payment companies on its site; check it before you deposit money.',
            'Under the Central Bank’s March 2026 decision, the daily person-to-person transfer limit for citizens is 100,000 LYD.',
            'Never give your verification code or password to anyone, even if they say they are from the company.',
        ],
        sections: [
            {
                id: 'what-is-an-e-wallet',
                headingAr: '1. ما هي محافظ الدفع الإلكتروني؟',
                headingEn: '1. What Is an E-Wallet?',
                paragraphsAr: [
                    'محفظة الدفع الإلكتروني تطبيق على هاتفك فيه رصيد بالدينار. تشحنه من حسابك المصرفي أو من وكيل، ثم تدفع به في المحلات التي تقبله، أو تحوّل لشخص آخر، أو تسدّد فواتير وخدمات.',
                    'بجانب المحافظ، توجد البطاقات المصرفية المحلية التي تدفع بها على آلات الدفع (POS) في المحلات والصيدليات ومحطات الوقود. كثير من الناس يستخدمون الاثنين معاً لتقليل الحاجة إلى الكاش.',
                ],
                paragraphsEn: [
                    'An e-wallet is an app on your phone holding a balance in dinars. You top it up from your bank account or through an agent, then pay in shops that accept it, transfer to someone else, or pay bills and services.',
                    'Alongside wallets there are local bank cards you use on card machines (POS) in shops, pharmacies and fuel stations. Many people use both to rely less on cash.',
                ],
            },
            {
                id: 'licensed',
                headingAr: '2. تأكّد أن الشركة مرخّصة',
                headingEn: '2. Check the Company Is Licensed',
                paragraphsAr: [
                    'ينشر مصرف ليبيا المركزي على موقعه قائمة بخدمات الدفع الإلكتروني المعتمدة، وفيها شركات المحافظ الإلكترونية وشركات معالجة البطاقات المحلية مع أرقام قرارات الترخيص ومددها.',
                    'قبل أن تحمّل تطبيقاً جديداً أو تودع فيه مالاً، ابحث عن اسم الشركة في هذه القائمة. التطبيق غير المرخّص قد يختفي مع رصيدك، ولا تجد جهة تشتكي لها.',
                ],
                paragraphsEn: [
                    'The Central Bank of Libya publishes a list of approved electronic payment services on its site, including e-wallet companies and local card processors, with their licence decision numbers and periods.',
                    'Before you install a new app or deposit money in it, look the company up on that list. An unlicensed app can disappear with your balance, leaving you nowhere to complain.',
                ],
                proTipAr: 'نزّل التطبيق من متجر التطبيقات الرسمي فقط، ومن صفحة الشركة نفسها، لا من رابط وصلك في رسالة.',
                proTipEn: 'Install the app only from the official app store and the company’s own page, never from a link sent to you in a message.',
            },
            {
                id: 'limits',
                headingAr: '3. حدود التحويل اليومية',
                headingEn: '3. Daily Transfer Limits',
                paragraphsAr: [
                    'في مارس 2026 وجّه مصرف ليبيا المركزي المصارف وشركات الدفع بحدود يومية للتحويل عبر المحافظ الإلكترونية. للمواطنين: 100,000 دينار من فرد إلى فرد، و500,000 دينار من فرد إلى شركة. وسمح القرار نفسه للأجانب المقيمين بشكل رسمي باستخدام المحافظ، بحدود أقل.',
                    'هذه الحدود قد تتغيّر بقرار جديد، وقد تضع كل محفظة حداً أقل لحسابك حسب مستوى التوثيق. اسأل شركتك عن حدّك الفعلي قبل أي تحويل كبير.',
                ],
                paragraphsEn: [
                    'In March 2026 the Central Bank of Libya set daily limits for e-wallet transfers. For citizens: 100,000 LYD person to person, and 500,000 LYD person to company. The same decision allowed officially registered foreign residents to use e-wallets, with lower limits.',
                    'These limits can change with a new decision, and each wallet may set a lower limit for your account depending on your verification level. Ask your company for your actual limit before any large transfer.',
                ],
            },
            {
                id: 'safety',
                headingAr: '4. احمِ حسابك من الاحتيال',
                headingEn: '4. Protect Your Account from Fraud',
                paragraphsAr: [
                    'لا تعطِ رمز التحقق (الكود الذي يصلك برسالة) أو كلمة المرور لأي شخص، حتى لو قال إنه موظف في الشركة أو المصرف. الشركات لا تطلب هذا الرمز منك أبداً.',
                    'قبل أن تحوّل، تأكّد من رقم المستلم واسمه. التحويل في أغلب المحافظ فوري ويصعب استرجاعه. واحتفظ بصورة من إيصال كل عملية حتى تطالب بها عند أي مشكلة.',
                ],
                paragraphsEn: [
                    'Never give your verification code (the code you receive by message) or password to anyone, even if they say they work for the company or bank. Companies never ask you for this code.',
                    'Before you transfer, check the recipient’s number and name. Transfers in most wallets are instant and hard to reverse. Keep a screenshot of every receipt so you can claim it if anything goes wrong.',
                ],
            },
            {
                id: 'compare-on-tagdeer',
                headingAr: '5. قارن خدمات الدفع على تقدير',
                headingEn: '5. Compare Payment Services on Tagdeer',
                paragraphsAr: [
                    'على تقدير لكل خدمة دفع إلكتروني صفحة فيها تجارب الناس ومؤشر القَدْر. اقرأ ما يقوله المستخدمون عن سهولة التطبيق، سرعة الشحن والسحب، وكيف تتعامل الشركة مع الشكاوى.',
                    'وبعد تجربتك، اترك تقديرك للخدمة، فهذا يساعد غيرك يختار بثقة ويكسبك قَدْر.',
                ],
                paragraphsEn: [
                    'On Tagdeer every electronic payment service has a page with people’s experiences and its Gader Index. Read what users say about how easy the app is, how fast top-ups and withdrawals are, and how the company handles complaints.',
                    'After your experience, leave your Tagdeer for the service; it helps others choose with confidence and earns you Gader.',
                ],
                tryAtPlaces: [
                    {
                        slug: 'sadad-libya',
                        dishNoteAr: 'خدمة دفع إلكتروني، اطّلع على تجارب المستخدمين.',
                        dishNoteEn: 'Electronic payment service; see user experiences.',
                    },
                    {
                        slug: 'adfali-libya',
                        dishNoteAr: 'خدمة دفع إلكتروني، اطّلع على تجارب المستخدمين.',
                        dishNoteEn: 'Electronic payment service; see user experiences.',
                    },
                    {
                        slug: 'moamalat-libya',
                        dishNoteAr: 'معالجة البطاقات المحلية والدفع الإلكتروني.',
                        dishNoteEn: 'Local card processing and electronic payments.',
                    },
                ],
            },
        ],
        featuredPlaceSlugs: [
            'sadad-libya',
            'adfali-libya',
            'mobicash-libya',
            'moamalat-libya',
            'tadawul-libya',
            'masrafi-pay-libya',
        ],
        relatedGuideSlugs: [],
        faqs: [
            {
                qAr: 'ما أفضل محفظة إلكترونية في ليبيا؟',
                aAr: 'الأفضل لك هي محفظة مرخّصة من مصرف ليبيا المركزي، يقبلها أكثر المحلات التي تشتري منها، وتشحنها بسهولة من مصرفك. اقرأ تجارب الناس على تقدير قبل أن تختار.',
                qEn: 'What is the best e-wallet in Libya?',
                aEn: 'The best one for you is licensed by the Central Bank of Libya, accepted by most of the shops you buy from, and easy to top up from your bank. Read people’s experiences on Tagdeer before you choose.',
            },
            {
                qAr: 'كم الحد اليومي للتحويل عبر المحافظ الإلكترونية؟',
                aAr: 'حسب قرار مصرف ليبيا المركزي في مارس 2026، الحد للمواطنين 100,000 دينار يومياً من فرد إلى فرد، و500,000 دينار من فرد إلى شركة. قد تضع شركة الدفع التي تستخدمها حداً أقل، فاسألها.',
                qEn: 'What is the daily e-wallet transfer limit?',
                aEn: 'Under the Central Bank of Libya’s March 2026 decision, the limit for citizens is 100,000 LYD a day person to person and 500,000 LYD person to company. Your wallet may set a lower limit, so ask it.',
            },
            {
                qAr: 'هل يستطيع الأجنبي المقيم في ليبيا استخدام المحافظ الإلكترونية؟',
                aAr: 'نعم. في مارس 2026 سمح مصرف ليبيا المركزي للأجانب المقيمين بشكل رسمي باستخدام المحافظ الإلكترونية، بحدود تحويل يومية أقل من حدود المواطنين.',
                qEn: 'Can foreign residents in Libya use e-wallets?',
                aEn: 'Yes. In March 2026 the Central Bank of Libya allowed officially registered foreign residents to use e-wallets, with lower daily transfer limits than citizens.',
            },
        ],
    },
    {
        slug: 'open-bank-account-visa-card-libya-guide',
        category: 'money',
        featured: false,
        publishedAt: '2026-12-16',
        updatedAt: '2026-12-16',
        readMinutes: 7,
        ...GOLD_SOUK_PHOTO,
        coverAltAr: 'سوق الصياغة في المدينة القديمة بطرابلس — تصوير المصوّر الليبي عبدالجواد الحسوني',
        coverAltEn: 'Souq Al-Siagha in Tripoli’s Old City — photographed by Libyan photographer Abdul-Jawad Elhusuni',
        cityTagAr: 'ليبيا • المصارف والبطاقات',
        cityTagEn: 'Libya • Banks & Cards',
        badgeAr: 'دليل الحساب المصرفي وبطاقة الفيزا',
        badgeEn: 'Bank Account & Visa Guide',
        titleAr: 'فتح حساب مصرفي وبطاقة فيزا في ليبيا: المستندات، الأغراض الشخصية، وكيف تختار المصرف',
        titleEn: 'Opening a Bank Account and Getting a Visa Card in Libya: Documents, Personal Foreign Currency, and Choosing a Bank',
        excerptAr: 'تريد فتح حساب في مصرف ليبي أو الحصول على بطاقة فيزا للدفع والسفر والشراء من الخارج؟ دليل عملي للمستندات المطلوبة، الفرق بين البطاقة المحلية والدولية، منظومة حجز العملة الأجنبية للأغراض الشخصية، وكيف تختار مصرفك.',
        excerptEn: 'Want to open an account at a Libyan bank or get a Visa card for payments, travel and shopping abroad? A practical guide to the documents you need, local vs international cards, the personal foreign currency booking system, and choosing your bank.',
        seoTitleAr: 'فتح حساب وبطاقة فيزا في ليبيا 2027: المستندات والأغراض الشخصية | مدونة تقدير',
        seoTitleEn: 'Bank Account & Visa Card in Libya (2027): Documents & Personal FX | Tagdeer',
        seoDescAr: 'كيف تفتح حساباً مصرفياً في ليبيا، وما الفرق بين البطاقة المحلية وبطاقة الفيزا الدولية، وكيف تعمل منظومة حجز العملة الأجنبية للأغراض الشخصية من مصرف ليبيا المركزي، مع تجارب الناس مع المصارف على تقدير.',
        seoDescEn: 'How to open a bank account in Libya, the difference between local cards and international Visa cards, and how the Central Bank of Libya’s personal foreign currency booking works, with people’s experiences with banks on Tagdeer.',
        keywords: [
            'فتح حساب مصرفي في ليبيا',
            'بطاقة فيزا ليبيا',
            'الاغراض الشخصية ليبيا',
            'حجز العملة الاجنبية المصرف المركزي',
            'منظومة الاغراض الشخصية',
            'بطاقة فيزا مصرف الجمهورية',
            'افضل مصرف في ليبيا',
            'open bank account Libya',
            'Visa card Libya',
            'personal foreign currency Libya',
        ],
        highlightsAr: [
            'لفتح حساب يطلب المصرف عادة الرقم الوطني، وثيقة هوية سارية، وإثبات سكن، وقد يطلب إثبات دخل أو عمل.',
            'البطاقة المحلية تدفع بالدينار داخل ليبيا، وبطاقة الفيزا أو الماستركارد الدولية تُشحن بالعملة الأجنبية للسفر والشراء من الخارج.',
            'مصرف ليبيا المركزي يبيع العملة الأجنبية للأغراض الشخصية عبر منظومة حجز إلكترونية، بسقف سنوي للفرد وبالسعر الرسمي.',
            'السقف والسعر والإجراءات تتغيّر، فخذها من موقع المصرف المركزي أو من مصرفك يوم التقديم.',
        ],
        highlightsEn: [
            'To open an account, banks usually ask for your national number, valid ID, proof of address, and may ask for proof of income or work.',
            'A local card pays in dinars inside Libya; an international Visa or Mastercard is loaded with foreign currency for travel and shopping abroad.',
            'The Central Bank of Libya sells foreign currency for personal purposes through an electronic booking system, with a yearly cap per person at the official rate.',
            'The cap, rate and procedures change, so take them from the Central Bank’s site or your bank on the day you apply.',
        ],
        sections: [
            {
                id: 'open-account',
                headingAr: '1. كيف تفتح حساباً مصرفياً؟',
                headingEn: '1. How to Open a Bank Account',
                paragraphsAr: [
                    'تذهب إلى فرع المصرف الذي تختاره، وتملأ نموذج فتح الحساب. يطلب المصرف عادة الرقم الوطني، ووثيقة هوية سارية (البطاقة الشخصية أو جواز السفر)، وإثبات سكن، وقد يطلب صوراً شخصية أو إثبات دخل أو جهة عمل. بعض المصارف تتيح بدء الطلب من تطبيقها ثم إكماله في الفرع.',
                    'المستندات تختلف من مصرف لآخر ومن نوع حساب لآخر (حساب جاري، حساب مرتب، حساب توفير)، لذلك اتصل بالفرع أو اسأل في صفحته قبل أن تذهب.',
                ],
                paragraphsEn: [
                    'You go to a branch of the bank you choose and fill in the account opening form. Banks usually ask for your national number, a valid ID (national ID card or passport) and proof of address, and may ask for photos or proof of income or employer. Some banks let you start the request in their app and finish it at the branch.',
                    'Documents differ between banks and account types (current, salary, savings), so call the branch or ask on its page before you go.',
                ],
            },
            {
                id: 'local-vs-visa',
                headingAr: '2. البطاقة المحلية أم بطاقة الفيزا الدولية؟',
                headingEn: '2. Local Card or International Visa Card?',
                paragraphsAr: [
                    'البطاقة المحلية مرتبطة بحسابك بالدينار، وتدفع بها على آلات الدفع (POS) داخل ليبيا وتسحب بها من الصرّافات. هي ما تستخدمه في يومك.',
                    'بطاقة الفيزا أو الماستركارد الدولية تُشحن بالعملة الأجنبية، وتستخدمها في السفر، والدفع في مواقع التسوق العالمية، وحجز الفنادق والطيران. تصدرها المصارف التجارية، وغالباً تُشحن من مخصّصات الأغراض الشخصية.',
                ],
                paragraphsEn: [
                    'A local card is linked to your dinar account; you use it on card machines (POS) inside Libya and to withdraw from ATMs. It is what you use day to day.',
                    'An international Visa or Mastercard is loaded with foreign currency, and you use it for travel, paying on global shopping sites, and booking hotels and flights. Commercial banks issue them, and they are usually loaded from the personal-purpose foreign currency allocation.',
                ],
            },
            {
                id: 'personal-fx',
                headingAr: '3. منظومة حجز العملة الأجنبية للأغراض الشخصية',
                headingEn: '3. The Personal Foreign Currency Booking System',
                paragraphsAr: [
                    'يبيع مصرف ليبيا المركزي العملة الأجنبية للمواطنين للأغراض الشخصية (السفر، العلاج، الدراسة، التسوّق الإلكتروني) عبر منظومة حجز إلكترونية، بسقف سنوي للفرد وبالسعر الرسمي.',
                    'حسب ما نُشر عن المنظومة في 2025، يتطلّب التسجيل أن تكون ليبياً فوق 18 عاماً، ولك رقم وطني وجواز سفر ساري وحساب في مصرف مشارك ورقم هاتف مرتبط به. بعد الموافقة يُشحن المبلغ على بطاقتك الدولية أو يُصرف نقداً من المصرف حسب ما يعلنه المصرف المركزي.',
                    'السقف السنوي والسعر والرسوم ومواعيد فتح الحجز تتغيّر بقرارات المصرف المركزي. تابع إعلاناته على موقعه الرسمي، واسأل مصرفك عن الخطوات الحالية قبل أن تقدّم.',
                ],
                paragraphsEn: [
                    'The Central Bank of Libya sells foreign currency to citizens for personal purposes (travel, medical treatment, study, online shopping) through an electronic booking system, with a yearly cap per person at the official rate.',
                    'According to reports on the system in 2025, registering requires being a Libyan over 18, with a national number, a valid passport, an account at a participating bank and a phone number linked to it. Once approved, the amount is loaded onto your international card or paid in cash at the bank, as the Central Bank announces.',
                    'The yearly cap, rate, fees and booking windows change with Central Bank decisions. Follow its announcements on its official site, and ask your bank for the current steps before you apply.',
                ],
                proTipAr: 'لا تدفع لأي شخص يعرض أن "يحجز لك" في المنظومة. التسجيل مجاني ويتم باسمك أنت وبياناتك.',
                proTipEn: 'Never pay anyone who offers to “book for you” in the system. Registration is free and done in your own name with your own details.',
            },
            {
                id: 'choose-bank',
                headingAr: '4. كيف تختار مصرفك؟',
                headingEn: '4. How to Choose Your Bank',
                paragraphsAr: [
                    'اسأل عن خمسة أشياء: قرب الفروع والصرّافات منك، جودة تطبيق المصرف، سرعة إصدار البطاقات، الرسوم الشهرية ورسوم البطاقة، وكيف يتعامل المصرف مع طوابير السيولة والحجز.',
                    'تجارب الناس مع الفرع نفسه، لا المصرف فقط، تفرق كثيراً: فرعان لنفس المصرف قد يختلفان في السرعة والتعامل.',
                ],
                paragraphsEn: [
                    'Ask about five things: how close branches and ATMs are to you, how good the bank’s app is, how fast cards are issued, monthly and card fees, and how the bank handles cash queues and bookings.',
                    'People’s experiences with the branch itself, not just the bank, make a big difference: two branches of the same bank can differ in speed and service.',
                ],
            },
            {
                id: 'compare-on-tagdeer',
                headingAr: '5. قارن المصارف على تقدير',
                headingEn: '5. Compare Banks on Tagdeer',
                paragraphsAr: [
                    'على تقدير لكل مصرف صفحة فيها تجارب الناس ومؤشر القَدْر. اقرأ ما يقوله العملاء عن فتح الحسابات، إصدار البطاقات، والتطبيق.',
                    'وبعد تجربتك، اترك تقديرك للمصرف، فهذا يساعد غيرك يختار بثقة ويكسبك قَدْر.',
                ],
                paragraphsEn: [
                    'On Tagdeer every bank has a page with people’s experiences and its Gader Index. Read what customers say about opening accounts, card issuing and the app.',
                    'After your experience, leave your Tagdeer for the bank; it helps others choose with confidence and earns you Gader.',
                ],
                tryAtPlaces: [
                    {
                        slug: 'gumhouria-bank-libya',
                        dishNoteAr: 'مصرف تجاري، اطّلع على تجارب العملاء.',
                        dishNoteEn: 'Commercial bank; see customer experiences.',
                    },
                    {
                        slug: 'wahda-bank-libya',
                        dishNoteAr: 'مصرف تجاري، اطّلع على تجارب العملاء.',
                        dishNoteEn: 'Commercial bank; see customer experiences.',
                    },
                    {
                        slug: 'ncb-bank-libya',
                        dishNoteAr: 'مصرف تجاري، اطّلع على تجارب العملاء.',
                        dishNoteEn: 'Commercial bank; see customer experiences.',
                    },
                ],
            },
        ],
        featuredPlaceSlugs: [
            'gumhouria-bank-libya',
            'wahda-bank-libya',
            'ncb-bank-libya',
            'sahara-bank-libya',
            'aman-bank-libya',
            'bcd-bank-libya',
        ],
        relatedGuideSlugs: [],
        faqs: [
            {
                qAr: 'ما المستندات المطلوبة لفتح حساب مصرفي في ليبيا؟',
                aAr: 'عادة الرقم الوطني، ووثيقة هوية سارية، وإثبات سكن، وقد يُطلب إثبات دخل أو عمل وصور شخصية. تختلف القائمة من مصرف لآخر، فاسأل الفرع قبل الذهاب.',
                qEn: 'What documents do I need to open a bank account in Libya?',
                aEn: 'Usually your national number, a valid ID and proof of address; proof of income or work and photos may be asked for. The list differs between banks, so ask the branch before you go.',
            },
            {
                qAr: 'كيف أحصل على بطاقة فيزا في ليبيا؟',
                aAr: 'تطلبها من مصرفك التجاري بعد فتح الحساب، ثم تشحنها بالعملة الأجنبية، غالباً من مخصّصات الأغراض الشخصية عبر منظومة حجز العملة الأجنبية لمصرف ليبيا المركزي.',
                qEn: 'How do I get a Visa card in Libya?',
                aEn: 'You request it from your commercial bank after opening an account, then load it with foreign currency, usually from the personal-purpose allocation through the Central Bank of Libya’s foreign currency booking system.',
            },
            {
                qAr: 'كم مخصّص الأغراض الشخصية في السنة؟',
                aAr: 'يحدّده مصرف ليبيا المركزي، وقد تغيّر السقف والسعر أكثر من مرة. تحقّق من الرقم الحالي على موقع المصرف المركزي أو من مصرفك قبل أن تحجز.',
                qEn: 'How much is the yearly personal-purpose allocation?',
                aEn: 'The Central Bank of Libya sets it, and the cap and rate have changed more than once. Check the current figure on the Central Bank’s site or with your bank before you book.',
            },
        ],
    },
];
