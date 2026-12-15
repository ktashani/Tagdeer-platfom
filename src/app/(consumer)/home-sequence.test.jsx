import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import HomePage from './HomeClient';
import { buildHomeBlogCards } from '@/lib/homeContent';

vi.mock('next/navigation', () => ({
    useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

vi.mock('@/context/TagdeerContext', () => ({
    useTagdeer: () => ({
        lang: 'ar',
        isRTL: true,
        isLoading: false,
        setShowPreRegModal: vi.fn(),
        businesses: [
            {
                id: 'biz-1',
                name: 'مطعم الآثار',
                region: 'Tripoli',
                neighborhood: 'المدينة القديمة',
                recommends: 12,
                complains: 1,
                isShielded: false,
                storefront: { slug: 'al-athar-restaurant-tripoli', status: 'published' },
                logs: [],
            },
        ],
        t: (key) => {
            const map = {
                hero_badge: 'سجل الثقة الليبي الموثّق',
                hero_title: 'أعطيهم تقديرك، واكسب قدرك',
                hero_subtitle: 'تقييمات حقيقية وموثّقة في ليبيا',
                hero_search_placeholder: 'ابحث عن نشاط تجاري...',
                hero_search_btn: 'بحث',
                hero_tag_add: 'أضف نشاطاً',
                hero_tag_earn: 'اكسب قدرك',
                hero_tag_trust: 'مؤشر القَدْر',
                top_biz_title: 'أبرز نشاط موثّق',
                top_biz_subtitle: 'الأكثر تفاعلاً هذا الأسبوع',
                promo_shield_title: 'درع الثقة للأعمال',
                promo_shield_desc: 'احمِ نشاطك التجاري من التقييمات الوهمية.',
                how_it_works: 'كيف يعمل تقدير؟',
                how_subtitle: 'ثلاث خطوات بسيطة',
                faq_title: 'الأسئلة الشائعة',
                faq_subtitle: 'كل ما تريد معرفته عن تقدير',
                faq_q1: 'ما هو مؤشر القَدْر؟',
                faq_a1: 'هو مؤشر الثقة الموزون للأنشطة التجارية في ليبيا.',
                faq_q2: 'كيف أكسب نقاط قَدْر؟',
                faq_a2: 'بمشاركة تجاربك الحقيقية.',
                faq_q3: 'هل الخدمة مجانية؟',
                faq_a3: 'نعم للمستهلكين والباقة الأساسية للتجار.',
                faq_q4: 'ما هي كوبونات الولاء؟',
                faq_a4: 'مكافآت مجتمعية من صندوق الاكتشاف المحايد.',
                faq_q5: 'كيف أوثّق نشاطي؟',
                faq_a5: 'عبر بوابة التجار مجاناً.',
            };
            return map[key] || key;
        },
    }),
}));

const topBusinesses = [
    {
        slug: 'al-athar-restaurant-tripoli',
        name: 'مطعم الآثار',
        cityAr: 'طرابلس',
        cityEn: 'Tripoli',
        categoryAr: 'مطاعم ومقاهي',
        categoryEn: 'Food & cafés',
        votes: 13,
        score: 82,
    },
];
const categoryShortcuts = [
    { slug: 'restaurants', icon: '🍽️', ar: 'مطاعم ومقاهي', en: 'Food & cafés', count: 56, href: '/discover/libya/restaurants' },
];

function renderHome() {
    return render(
        <HomePage
            topBusinesses={topBusinesses}
            categoryShortcuts={categoryShortcuts}
            blogCards={buildHomeBlogCards()}
            guidesCount={13}
        />
    );
}

describe('HomePage section sequence, FAQ JSON-LD, and mobile interactivity', () => {
    it('puts real businesses right after the search, then guides and blog, then why it matters', () => {
        const { container } = renderHome();

        const heroHeading = screen.getByRole('heading', { level: 1, name: 'أعطيهم تقديرك، واكسب قدرك' });
        const topHeading = screen.getByRole('heading', { name: 'الأكثر تقديراً في ليبيا' });
        const blogsAndGuidesContainer = container.querySelector('#home-blogs-and-guides');
        const howItWorksHeading = screen.getByRole('heading', { name: 'كيف يعمل تقدير؟' });

        expect(blogsAndGuidesContainer).not.toBeNull();
        // DOM document position bitmask: DOCUMENT_POSITION_FOLLOWING === 4
        expect(heroHeading.compareDocumentPosition(topHeading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(topHeading.compareDocumentPosition(blogsAndGuidesContainer) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(blogsAndGuidesContainer.compareDocumentPosition(howItWorksHeading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it('links each top business and category shortcut from the first screen', () => {
        renderHome();
        expect(screen.getByRole('link', { name: /مطعم الآثار/ })).toHaveAttribute('href', '/b/al-athar-restaurant-tripoli');
        const shortcuts = screen.getByRole('navigation', { name: 'تصفح حسب القسم' });
        expect(within(shortcuts).getByRole('link', { name: /مطاعم ومقاهي/ })).toHaveAttribute('href', '/discover/libya/restaurants');
    });

    it('shows a browse and add prompt when there are no businesses yet', () => {
        render(<HomePage topBusinesses={[]} categoryShortcuts={[]} blogCards={null} guidesCount={0} />);
        expect(screen.getByRole('link', { name: 'تصفح الأنشطة' })).toHaveAttribute('href', '/discover');
    });

    it('has one merchant section and guide cards that say what they open', () => {
        renderHome();
        expect(screen.getAllByRole('button', { name: 'التسجيل المسبق للشركات' })).toHaveLength(1);
        expect(screen.queryByText(/ابدأ الترتيب الآن/)).not.toBeInTheDocument();
        expect(screen.getAllByText(/اقرأ الدليل/).length).toBeGreaterThan(0);
        expect(screen.getByRole('link', { name: /تصفح كل الأدلة \(13\)/ })).toHaveAttribute('href', '/guides');
    });

    it('serves blog photos as small WebP copies, loaded lazily', () => {
        const { container } = renderHome();
        const sources = container.querySelectorAll('#home-blogs-and-guides picture source[type="image/webp"]');
        expect(sources.length).toBe(3);
        for (const source of sources) {
            expect(source.getAttribute('srcset')).toMatch(/^\/images\/covers\/.+-480\.webp 480w, \/images\/covers\/.+-960\.webp 960w$/);
        }
        for (const img of container.querySelectorAll('#home-blogs-and-guides img')) {
            expect(img).toHaveAttribute('loading', 'lazy');
        }
    });

    it('emits homepage FAQPage JSON-LD and expands FAQ accordion cleanly on click', () => {
        const { container } = renderHome();
        const ldScript = container.querySelector('script[type="application/ld+json"]');
        expect(ldScript).not.toBeNull();
        const parsed = JSON.parse(ldScript.textContent);
        expect(parsed['@type']).toBe('FAQPage');
        expect(parsed.mainEntity).toHaveLength(5);

        const q1Button = screen.getByRole('button', { name: /ما هو مؤشر القَدْر؟/ });
        expect(q1Button).toHaveAttribute('aria-expanded', 'false');
        fireEvent.click(q1Button);
        expect(q1Button).toHaveAttribute('aria-expanded', 'true');
        expect(screen.getByText('هو مؤشر الثقة الموزون للأنشطة التجارية في ليبيا.')).toBeInTheDocument();
    });
});
