/**
 * Any-language search for Discover (free, runs in the browser, no outside service).
 *
 * People type in Arabic, English, Turkish, French, Italian, German or Spanish,
 * in Arabic or Latin letters. This module:
 *   1. normalizes text (Arabic letter variants, accents, Turkish letters),
 *   2. understands category and city words in those languages and in the
 *      Libyan dialect ("Trablus restoran", "pharmacie Benghazi", "كوشة طرابلس",
 *      "سبيطار", "حانوت", "كاوتشو"),
 *   3. matches business names across scripts with a rough consonant skeleton
 *      ("al aalam" finds "العالم").
 *
 * Category slugs and city values come from seoTaxonomy, so the hubs and this
 * search stay in step.
 */
import { SEO_CATEGORIES, SEO_REGIONS, resolveCategoryByDbName } from '@/lib/seoTaxonomy';

const ARABIC_DIACRITICS = /[ؐ-ًؚ-ٰٟۖ-ۭـ]/g;

/** Lowercase, strip accents/diacritics, unify letter variants, keep letters and digits. */
export function normalizeSearchText(input) {
    if (input == null) return '';
    let s = String(input).toLowerCase();
    // Turkish dotted/dotless i before NFD
    s = s.replace(/ı/g, 'i').replace(/İ/g, 'i');
    s = s.normalize('NFD').replace(/[̀-ͯ]/g, '');
    s = s.replace(/ß/g, 'ss').replace(/æ/g, 'ae').replace(/œ/g, 'oe');
    s = s.replace(ARABIC_DIACRITICS, '');
    s = s
        .replace(/[أإآٱ]/g, 'ا')
        .replace(/ة/g, 'ه')
        .replace(/ى/g, 'ي')
        .replace(/ؤ/g, 'و')
        .replace(/ئ/g, 'ي')
        .replace(/ء/g, '');
    // Apostrophes and dashes split words ("Trablus'ta", "al-aalam")
    s = s.replace(/['’`´\-_/.,،؛;:!?()[\]{}"«»&+|]/g, ' ');
    return s.replace(/\s+/g, ' ').trim();
}

const AR_ARTICLE = /^(وال|بال|فال|كال|لل|ال)(?=..)/;

function tokenVariants(token) {
    const out = [token];
    const stripped = token.replace(AR_ARTICLE, '');
    if (stripped !== token) out.push(stripped);
    return out;
}

// ---------------------------------------------------------------------------
// Words people use, by language. Written plain; normalized when the table loads.
// ---------------------------------------------------------------------------

const CATEGORY_WORDS = {
    restaurants: [
        'restaurant', 'restaurants', 'restoran', 'lokanta', 'ristorante', 'restaurante',
        'cafe', 'kafe', 'coffee', 'kahve', 'kahveci', 'caffe', 'kaffee', 'cafeteria', 'coffee shop',
        'bakery', 'fırın', 'pastane', 'patisserie', 'boulangerie', 'panetteria', 'bäckerei', 'panaderia',
        'sweets', 'tatlı', 'tatlıcı', 'dessert', 'food', 'yemek', 'essen', 'cibo', 'comida', 'nourriture',
        'مطعم', 'مطاعم', 'كوشة', 'كوش', 'قهاوي', 'شاورما', 'سفنز', 'بازين', 'كسكسي', 'حلواني', 'فطاير', 'فطائر', 'مشروبات', 'مقهى', 'مقاهي', 'كافيه', 'كافي', 'قهوة', 'حلويات', 'حلوى', 'مخبز', 'مخابز', 'اكل', 'أكل',
    ],
    healthcare: [
        'hospital', 'hastane', 'hôpital', 'ospedale', 'krankenhaus', 'clinic', 'klinik', 'clinique', 'clinica',
        'doctor', 'doktor', 'médecin', 'arzt', 'medico', 'dentist', 'dişçi', 'diş hekimi', 'dentiste', 'zahnarzt', 'dentista',
        'pharmacy', 'eczane', 'pharmacie', 'farmacia', 'apotheke', 'sağlık', 'health', 'santé', 'laboratory', 'laboratuvar', 'lab',
        'مستشفى', 'مستشفيات', 'سبيطار', 'سبيطارات', 'سبيتار', 'طبيب اسنان', 'دكتور اسنان', 'تحليل', 'مصحة', 'مصحات', 'عيادة', 'عيادات', 'صيدلية', 'صيدليات', 'طبيب', 'دكتور', 'اسنان', 'أسنان', 'مختبر', 'تحاليل',
    ],
    telecom: [
        'telecom', 'telekom', 'internet', 'fiber', 'fibre', 'mobile', 'mobil', 'sim card', 'sim kart', 'gsm', 'wifi', 'data package', 'paket',
        'انترنت', 'إنترنت', 'اتصالات', 'شريحة', 'شرايح', 'شرائح', 'باقات', 'باقة', 'فايبر', 'نت', 'واي فاي', 'رصيد', 'كرت', 'كروت', 'كروت شحن',
    ],
    'banks-fintech': [
        'bank', 'banks', 'banka', 'banque', 'banca', 'banco', 'atm', 'döviz', 'exchange office', 'payment', 'ödeme', 'paiement', 'pagamento', 'pago', 'zahlung', 'fintech',
        'مصرف', 'مصارف', 'بنك', 'بنوك', 'صراف', 'صرافة', 'حوالة', 'حوالات', 'سيولة', 'كاش', 'بطاقة مصرفية', 'فيزا', 'ماستر كارد', 'دفع الكتروني', 'دفع إلكتروني',
    ],
    shipping: [
        'shipping', 'kargo', 'cargo', 'livraison', 'spedizione', 'versand', 'envio', 'delivery', 'teslimat', 'courier', 'kurye', 'nakliye', 'freight',
        'شحن', 'توصيل', 'بريد', 'شحنات', 'دليفري', 'ديليفري', 'ديلفري', 'مندوب توصيل', 'شحن من تركيا', 'شحن من الصين',
    ],
    travel: [
        'hotel', 'hotels', 'otel', 'albergo', 'hôtel', 'airline', 'airlines', 'havayolu', 'flight', 'flights', 'uçuş', 'uçak bileti', 'volo', 'flug', 'vuelo',
        'travel', 'seyahat', 'voyage', 'viaggio', 'reise', 'viaje', 'travel agency', 'seyahat acentesi', 'agence de voyage',
        'فندق', 'فنادق', 'اوتيل', 'أوتيل', 'طيران', 'سفر', 'رحلات', 'تذاكر', 'تيكت', 'تكت', 'حجز طيران', 'مكتب سفر', 'مكاتب سفر', 'سياحة وسفر',
    ],
    shopping: [
        'mall', 'avm', 'alışveriş merkezi', 'shopping', 'alışveriş', 'store', 'shop', 'mağaza', 'boutique', 'negozio', 'geschäft', 'tienda',
        'supermarket', 'süpermarket', 'market', 'supermarché', 'supermercato', 'supermercado',
        'electronics', 'elektronik', 'électronique', 'elettronica', 'clothes', 'giyim', 'vêtements', 'abbigliamento', 'kleidung', 'ropa', 'fashion', 'moda',
        'مول', 'مولات', 'متجر', 'متاجر', 'محل', 'محلات', 'حانوت', 'حوانيت', 'دكان', 'دكاكين', 'ماركت', 'سوبر ماركت', 'بوتيك', 'سوق', 'سوبرماركت', 'ملابس', 'الكترونيات', 'إلكترونيات', 'تسوق',
    ],
    automotive: [
        'car repair', 'mechanic', 'garage', 'garaj', 'oto tamir', 'oto servis', 'tamirci', 'sanayi', 'mécanicien', 'meccanico', 'werkstatt', 'taller',
        'tyre', 'tire', 'tires', 'lastik', 'pneu', 'car wash', 'oto yıkama',
        'ميكانيكي', 'ميكانيك', 'ميكانيكا', 'صيانة سيارات', 'ورشة', 'ورش', 'كاوتشو', 'كوتشو', 'كاوتش', 'بنشر', 'بنشري', 'سمكري', 'دهان سيارات', 'كهرباء سيارات', 'اطارات', 'إطارات', 'غسيل سيارات',
    ],
    education: [
        'school', 'schools', 'okul', 'école', 'scuola', 'schule', 'escuela', 'university', 'üniversite', 'université', 'università', 'universität', 'universidad',
        'course', 'courses', 'kurs', 'dershane', 'cours', 'corso', 'curso', 'training', 'eğitim', 'formation', 'academy', 'akademi', 'kindergarten', 'anaokulu',
        'مدرسة', 'مدارس', 'كورس', 'كورسات', 'دروس خصوصية', 'تقوية', 'جامعة', 'جامعات', 'دورات', 'دورة', 'تدريب', 'تعليم', 'معهد', 'روضة',
    ],
    landmarks: [
        'museum', 'müze', 'musée', 'museo', 'ruins', 'ören yeri', 'antik kent', 'ancient', 'tarihi', 'historic', 'historical', 'castle', 'kale',
        'unesco', 'landmark', 'landmarks', 'sightseeing', 'gezilecek yerler', 'attraction', 'attractions', 'tourism', 'turizm', 'tourisme', 'turismo', 'tourismus',
        'متحف', 'اثار', 'آثار', 'اثرية', 'معالم', 'سياحة', 'قلعة', 'السرايا الحمراء',
    ],
    'beauty-wellness': [
        'salon', 'kuaför', 'coiffeur', 'parrucchiere', 'friseur', 'peluqueria', 'barber', 'berber', 'beauty', 'güzellik', 'beauté', 'bellezza', 'schönheit', 'belleza',
        'spa', 'hammam', 'hamam', 'nails', 'manicure', 'skincare', 'cilt bakımı',
        'صالون', 'تجميل', 'حلاق', 'حلاقة', 'كوافيرة', 'ميك اب', 'مكياج', 'حنة', 'حناء', 'سبا', 'عناية بالبشرة', 'كوافير',
    ],
    'gold-jewelry': [
        'gold', 'altın', 'kuyumcu', 'oro', 'jewelry', 'jewellery', 'jeweler', 'mücevher', 'bijouterie', 'joaillerie', 'gioielleria', 'schmuck', 'juwelier', 'joyería',
        'ذهب', 'مجوهرات', 'صاغة', 'صائغ', 'صايغ', 'صياغة', 'فضة', 'سوق الذهب',
    ],
    'gyms-fitness': [
        'gym', 'fitness', 'spor salonu', 'salle de sport', 'palestra', 'gimnasio', 'fitnessstudio', 'crossfit', 'workout',
        'جيم', 'رياضة', 'لياقة', 'كمال اجسام', 'كمال أجسام', 'نادي رياضي', 'صالة رياضية',
    ],
    'car-rental': [
        'car rental', 'rent a car', 'rental car', 'araba kiralama', 'araç kiralama', 'oto kiralama', 'kiralık araba', 'location de voiture', 'location voiture',
        'autonoleggio', 'noleggio auto', 'autovermietung', 'mietwagen', 'alquiler de coches', 'alquiler de autos',
        'تأجير سيارات', 'ايجار سيارات', 'إيجار سيارات', 'تاجير', 'كراء سيارات', 'كراء', 'سيارات للايجار', 'سيارات ايجار',
    ],
    'wedding-halls': [
        'wedding', 'wedding hall', 'düğün', 'düğün salonu', 'nikah salonu', 'mariage', 'salle des fêtes', 'salle de mariage', 'matrimonio', 'sala ricevimenti',
        'hochzeit', 'hochzeitssaal', 'boda', 'salón de bodas', 'event hall', 'event venue', 'banquet hall',
        'قاعة', 'قاعات', 'صالة افراح', 'صالة أفراح', 'صالات افراح', 'صالات أفراح', 'افراح', 'أفراح', 'فرح', 'مناسبات', 'عرس', 'اعراس', 'أعراس', 'ليلة الحنة', 'حفلة', 'حفلات',
    ],
};

// City words: key → extra spellings. Values (dbValues) come from seoTaxonomy.
const CITY_WORDS = {
    Tripoli: ['tripoli', 'tripolis', 'trablus', 'trablous', 'tarabulus', 'trabulus', 'طرابلس', 'طرابلس الغرب'],
    Benghazi: ['benghazi', 'bengasi', 'bingazi', 'benghasi', 'banghazi', 'بنغازي'],
    Misrata: ['misrata', 'misurata', 'misratah', 'mısrata', 'misrate', 'مصراتة'],
    'Al-Khums': ['khoms', 'khums', 'al khums', 'el khoms', 'humus', 'الخمس'],
    Sabratha: ['sabratha', 'sabrata', 'sabratah', 'sabrate', 'صبراتة'],
    Ghadames: ['ghadames', 'gadames', 'ghadamis', 'gadamis', 'gadamès', 'ghadamès', 'غدامس'],
    'Al-Bayda': ['bayda', 'al bayda', 'beida', 'baida', 'el beida', 'البيضاء', 'shahat', 'shahhat', 'cyrene', 'şahhat', 'شحات', 'الجبل الاخضر'],
    Ghat: ['ghat', 'غات'],
    Ubari: ['ubari', 'awbari', 'obari', 'أوباري', 'اوباري'],
};

// Words that carry no meaning for the search ("best cafe in Tripoli").
const FILLER_WORDS = [
    'in', 'at', 'near', 'nearby', 'near me', 'me', 'around', 'best', 'top', 'good', 'the', 'a', 'an', 'of', 'for', 'and', 'cheap', 'open now',
    'en', 'iyi', 'en iyi', 'yakın', 'yakınımda', 'yakınımdaki', 'ucuz', 've', 'de', 'da', 'te', 'ta',
    'le', 'la', 'les', 'du', 'des', 'meilleur', 'meilleure', 'a', 'à',
    'il', 'lo', 'di', 'il migliore', 'migliore', 'vicino',
    'der', 'die', 'das', 'bester', 'beste', 'besten',
    'el', 'los', 'las', 'mejor', 'cerca',
    'libya', 'libye', 'libia', 'libyen', 'libyan', 'ليبيا',
    'في', 'افضل', 'أفضل', 'احسن', 'أحسن', 'قريب', 'قريب مني', 'مني', 'رخيص',
];

function buildPhrases(map) {
    const phrases = [];
    for (const [key, words] of Object.entries(map)) {
        for (const w of words) {
            const tokens = normalizeSearchText(w).split(' ').filter(Boolean);
            if (tokens.length) phrases.push({ key, tokens });
        }
    }
    // Longest phrases first so "düğün salonu" wins over "salon".
    return phrases.sort((a, b) => b.tokens.length - a.tokens.length || b.tokens.join(' ').length - a.tokens.join(' ').length);
}

const CATEGORY_PHRASES = buildPhrases(CATEGORY_WORDS);
const CITY_PHRASES = buildPhrases(CITY_WORDS);
const FILLER_SET = new Set(FILLER_WORDS.map(normalizeSearchText));

// Region db values per city key, from seoTaxonomy plus the key itself.
const CITY_DB_VALUES = Object.fromEntries(
    Object.keys(CITY_WORDS).map((key) => {
        const region = SEO_REGIONS.find((r) => Array.isArray(r.dbValues) && r.dbValues.includes(key));
        const values = new Set([key, ...(region?.dbValues || [])].map((v) => normalizeSearchText(v)));
        return [key, values];
    })
);

/** Does query token `tok` stand for phrase word `word`? Allows short suffixes on longer words. */
function wordMatches(tok, word) {
    for (const v of tokenVariants(tok)) {
        if (v === word) return true;
        if (word.length >= 4 && v.startsWith(word) && v.length - word.length <= 4) return true;
    }
    return false;
}

function consume(tokens, used, phrases) {
    const found = new Set();
    for (const { key, tokens: pt } of phrases) {
        for (let i = 0; i + pt.length <= tokens.length; i++) {
            let ok = true;
            for (let j = 0; j < pt.length; j++) {
                if (used[i + j] || !wordMatches(tokens[i + j], pt[j])) { ok = false; break; }
            }
            if (ok) {
                found.add(key);
                for (let j = 0; j < pt.length; j++) used[i + j] = true;
            }
        }
    }
    return found;
}

/**
 * Read a search query in any of the supported languages.
 * Returns { full, categories:Set<slug>, cities:Set<key>, rest } — all normalized.
 */
export function parseSearchQuery(query) {
    const full = normalizeSearchText(query);
    const tokens = full ? full.split(' ') : [];
    const used = tokens.map(() => false);
    const cities = consume(tokens, used, CITY_PHRASES);
    const categories = consume(tokens, used, CATEGORY_PHRASES);
    const restTokens = tokens.filter((t, i) => !used[i] && !FILLER_SET.has(t));
    return { full, categories, cities, rest: restTokens.join(' ') };
}

// ---------------------------------------------------------------------------
// Cross-script name matching: a rough consonant skeleton for Arabic and Latin.
// ---------------------------------------------------------------------------

const AR_TO_SKELETON = {
    'ب': 'b', 'ت': 't', 'ث': 't', 'ج': 'j', 'ح': 'h', 'خ': 'k', 'د': 'd', 'ذ': 'd', 'ر': 'r', 'ز': 'z',
    'س': 's', 'ش': 's', 'ص': 's', 'ض': 'd', 'ط': 't', 'ظ': 'z', 'غ': 'g', 'ف': 'f', 'ق': 'k', 'ك': 'k',
    'ل': 'l', 'م': 'm', 'ن': 'n', 'ه': 'h', 'پ': 'b', 'چ': 's', 'ڤ': 'f', 'گ': 'g',
    // vowels / weak letters vanish
    'ا': '', 'و': '', 'ي': '', 'ع': '',
};

const ARABIC_LETTER = /[\u0600-\u06FF]/;

const LATIN_ARTICLES = new Set(['al', 'el', 'il', 'ul', 'ad', 'ar', 'as', 'at', 'az', 'ash', 'an', 'ad', 'adh', 'at', 'az']);

function latinWordSkeleton(word) {
    return word
        .replace(/sh|ch/g, 's')
        .replace(/kh/g, 'k')
        .replace(/gh/g, 'g')
        .replace(/th/g, 't')
        .replace(/dh/g, 'd')
        .replace(/ph/g, 'f')
        .replace(/q/g, 'k')
        .replace(/c/g, 'k')
        .replace(/x/g, 'ks')
        .replace(/v/g, 'f')
        .replace(/p/g, 'b')
        .replace(/[aeiouyw]/g, '');
}

function arabicWordSkeleton(word) {
    const w = word.replace(AR_ARTICLE, '');
    let out = '';
    for (const ch of w) out += AR_TO_SKELETON[ch] ?? (/[a-z0-9]/.test(ch) ? ch : '');
    return out;
}

/**
 * Consonant skeleton of each word of a text, script-independent
 * ("حلويات العالم" → ["hlt", "lm"], "al aalam" → ["lm"]).
 */
export function nameSkeleton(text) {
    const words = normalizeSearchText(text).split(' ').filter(Boolean);
    const parts = [];
    words.forEach((word, i) => {
        let sk;
        if (ARABIC_LETTER.test(word)) {
            sk = arabicWordSkeleton(word);
        } else {
            if (LATIN_ARTICLES.has(word) && i < words.length - 1) return; // "al aalam" → "aalam"
            sk = latinWordSkeleton(word.replace(/^(al|el)(?=[a-z]{3,})/, ''));
        }
        sk = sk.replace(/(.)\1+/g, '$1');
        if (sk) parts.push(sk);
    });
    return parts;
}

// A taa marbuta is written "a", "ah" or "at" in Latin letters, so a final h/t may differ.
function sameWord(a, b) {
    if (a === b) return true;
    const strip = (x) => x.replace(/[ht]$/, '');
    return strip(a) === strip(b) && strip(a).length >= 2;
}

function skeletonContains(field, query, allowPrefixLast) {
    for (let i = 0; i + query.length <= field.length; i++) {
        let ok = true;
        for (let j = 0; j < query.length; j++) {
            const last = j === query.length - 1;
            const f = field[i + j];
            const q = query[j];
            if (sameWord(f, q)) continue;
            if (last && allowPrefixLast && q.length >= 2 && f.startsWith(q)) continue;
            ok = false;
            break;
        }
        if (ok) return true;
    }
    return false;
}

function textMatches(fields, needle) {
    if (!needle) return true;
    if (fields.some((f) => f.includes(needle))) return true;
    // Across scripts only: a Latin query against an Arabic name, or the other way.
    const q = nameSkeleton(needle);
    if (!q.length || q.join('').length < 2) return false;
    const needleArabic = ARABIC_LETTER.test(needle);
    return fields.some(
        (f) => ARABIC_LETTER.test(f) !== needleArabic && skeletonContains(nameSkeleton(f), q, true)
    );
}

/**
 * Does a business match a parsed query? Keeps the old behaviour (the text
 * appears in the name or neighborhood) and adds category/city understanding
 * plus cross-script name matching.
 */
export function businessMatchesQuery(business, parsed) {
    if (!parsed || !parsed.full) return true;
    const fields = [
        business.name,
        business.englishName,
        business.neighborhood,
        business.neighborhoodAr,
        business.neighborhoodEn,
    ]
        .filter((f) => typeof f === 'string' && f.trim())
        .map(normalizeSearchText);

    // 1. Plain match on the whole query (old behaviour, now letter-variant safe).
    if (fields.some((f) => f.includes(parsed.full))) return true;

    const hasStructure = parsed.categories.size > 0 || parsed.cities.size > 0;
    if (!hasStructure) return textMatches(fields, parsed.rest || parsed.full);

    // 2. Category and city words understood in any language.
    if (parsed.categories.size > 0) {
        const cat = resolveCategoryByDbName(business.category);
        if (!cat || !parsed.categories.has(cat.slug)) return false;
    }
    if (parsed.cities.size > 0) {
        const region = normalizeSearchText(business.region);
        const ok = [...parsed.cities].some((key) => CITY_DB_VALUES[key]?.has(region));
        if (!ok) return false;
    }
    return textMatches(fields, parsed.rest);
}

/** Labels for what the search understood, for a short line under the box. */
export function describeParsedQuery(parsed, lang = 'ar') {
    if (!parsed) return [];
    const labels = [];
    for (const slug of parsed.categories) {
        const c = SEO_CATEGORIES.find((x) => x.slug === slug);
        if (c) labels.push(lang === 'ar' ? c.ar : c.en);
    }
    for (const key of parsed.cities) {
        const r = SEO_REGIONS.find((x) => Array.isArray(x.dbValues) && x.dbValues.includes(key));
        if (r) labels.push(lang === 'ar' ? r.ar : r.en);
        else labels.push(key);
    }
    return labels;
}
