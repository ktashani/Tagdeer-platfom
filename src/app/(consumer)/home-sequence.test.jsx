import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import HomePage from './HomeClient';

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

describe('HomePage section sequence, FAQ JSON-LD, and mobile interactivity', () => {
    it('renders Blogs & Guides in 3rd sequence (after Hero and Featured/Shield section, before How It Works)', () => {
        const { container } = render(<HomePage />);

        const heroHeading = screen.getByRole('heading', { level: 1, name: 'أعطيهم تقديرك، واكسب قدرك' });
        const featuredHeading = screen.getByText('أبرز نشاط موثّق');
        const blogsAndGuidesContainer = container.querySelector('#home-blogs-and-guides');
        const howItWorksHeading = screen.getByRole('heading', { name: 'كيف يعمل تقدير؟' });

        expect(blogsAndGuidesContainer).not.toBeNull();
        // DOM document position bitmask: DOCUMENT_POSITION_FOLLOWING === 4
        expect(heroHeading.compareDocumentPosition(featuredHeading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(featuredHeading.compareDocumentPosition(blogsAndGuidesContainer) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(blogsAndGuidesContainer.compareDocumentPosition(howItWorksHeading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it('emits homepage FAQPage JSON-LD and expands FAQ accordion cleanly on click', () => {
        const { container } = render(<HomePage />);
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
