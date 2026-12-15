'use client';

import { BadgeCheck } from 'lucide-react';
import Link from 'next/link';
import React from 'react';

export function Footer({ t }) {
    return (
        <footer className="bg-slate-900 text-slate-400 py-12 border-t border-slate-800">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
                <div className="flex flex-col md:flex-row justify-between items-center gap-6">
                    <div className="flex items-center gap-2">
                        <BadgeCheck className="h-8 w-8 text-green-500" aria-hidden="true" />
                        <span className="font-bold text-xl text-white">Tagdeer</span>
                    </div>
                    <div className="flex flex-wrap justify-center gap-4 items-center text-sm">
                        <Link href="/blog" className="hover:text-white transition-colors font-semibold text-amber-400 hover:text-amber-300">المدونة • Blog</Link>
                        <Link href="/guides" className="hover:text-white transition-colors font-semibold text-emerald-400 hover:text-emerald-300">أدلة ليبيا • Guides</Link>
                        <Link href="/discover" className="hover:text-white transition-colors">Discover</Link>
                        <Link href="/about" className="hover:text-white transition-colors">About</Link>
                        <Link href="/pricing" className="hover:text-white transition-colors">Pricing</Link>
                        <a href="/merchant/login" className="hover:text-white transition-colors font-medium text-emerald-500 hover:text-emerald-300">Merchant Login</a>
                    </div>
                    <div className="flex flex-col items-center md:items-end gap-2">
                        <div className="flex flex-wrap items-center justify-center md:justify-end gap-x-3 gap-y-1.5 text-xs sm:text-sm text-center">
                            <Link href="/terms" className="hover:text-white transition-colors">
                                Terms of Service | شروط الاستخدام
                            </Link>
                            <span className="text-slate-700 hidden sm:inline" aria-hidden="true">•</span>
                            <Link href="/privacy" className="hover:text-white transition-colors">
                                Privacy Policy | سياسة الخصوصية
                            </Link>
                        </div>
                        <p className="text-sm">© 2026 Tagdeer Libya.</p>
                    </div>
                </div>

                {/* Crawlable Libya Editorial Blog + Hangout Guides + City & Sector Directory Links */}
                <nav aria-label="مدونة تقدير وأدلة ليبيا ودليل الثقة" className="pt-6 border-t border-slate-800/80 space-y-3 text-xs text-slate-400">
                    <div className="flex flex-wrap justify-center gap-x-4 gap-y-2">
                        <Link href="/blog" className="text-amber-400 font-bold hover:text-amber-300 transition-colors">مدونة تقدير</Link>
                        <Link href="/blog/unesco-world-heritage-sites-libya-traveler-guide" className="hover:text-amber-300 transition-colors">مواقع اليونسكو في ليبيا</Link>
                        <Link href="/blog/libyan-traditional-sandwiches-street-food-culture-guide" className="hover:text-amber-300 transition-colors">ثقافة السندويتشات والأكل الشعبي</Link>
                        <Link href="/blog/international-restaurants-libya-indian-italian-turkish-asian-guide" className="hover:text-amber-300 transition-colors">المطاعم العالمية في ليبيا</Link>
                        <Link href="/blog/what-to-do-in-tripoli-libya-48-hour-guide" className="hover:text-amber-300 transition-colors">أين تذهب في طرابلس (48 ساعة)</Link>
                        <Link href="/blog/first-time-visiting-libya-essential-travel-advisory" className="hover:text-amber-300 transition-colors">دليل المسافر لأول مرة إلى ليبيا</Link>
                        <Link href="/blog/libyan-food-guide-bazeen-couscous-seafood" className="hover:text-amber-300 transition-colors">دليل المطبخ الليبي والأسماك</Link>
                        <Link href="/blog/specialty-coffee-culture-tripoli-neighborhood-walk" className="hover:text-amber-300 transition-colors">جولة القهوة المختصة في طرابلس</Link>
                        <Link href="/blog/visiting-benghazi-and-misrata-local-hangouts-guide" className="hover:text-amber-300 transition-colors">دليل الزائر لبنغازي ومصراتة</Link>
                        <Link href="/blog/best-hotels-malls-family-outings-libya" className="hover:text-amber-300 transition-colors">الفنادق والمولات العائلية</Link>
                        <Link href="/blog/best-ladies-salons-spas-skincare-tripoli-benghazi" className="hover:text-rose-300 transition-colors">صالونات التجميل وسبا السيدات</Link>
                        <Link href="/blog/best-women-friendly-cafes-brunch-boutiques-libya" className="hover:text-rose-300 transition-colors">مقاهي السيدات والتسوق النسائي</Link>
                        <Link href="/blog/libyan-bridal-guide-gold-souk-rida-preparations" className="hover:text-rose-300 transition-colors">دليل العروس والرداء الليبي</Link>
                        <Link href="/blog/libya-gold-markets-jewelry-buying-guide" className="hover:text-amber-300 transition-colors">دليل أسواق الذهب والمجوهرات</Link>
                        <Link href="/blog/best-gyms-fitness-salons-clubs-libya-guide" className="hover:text-emerald-300 transition-colors">أفضل صالات الرياضة والجيم</Link>
                        <Link href="/blog/how-to-rent-a-car-libya-tourist-driving-guide" className="hover:text-sky-300 transition-colors">كيف تستأجر سيارة في ليبيا</Link>
                    </div>
                    <div className="flex flex-wrap justify-center gap-x-4 gap-y-2">
                        <Link href="/guides" className="text-emerald-400 font-bold hover:text-emerald-300 transition-colors">أدلة ليبيا</Link>
                        <Link href="/guides/unesco-heritage-tourist-landmarks-libya" className="hover:text-emerald-400 transition-colors">معالم اليونسكو والسياحة</Link>
                        <Link href="/guides/unesco-heritage-tourist-landmarks-libya?lang=en" className="hover:text-emerald-400 transition-colors">Libya UNESCO Guide (EN)</Link>
                        <Link href="/guides/best-ladies-salons-spas-boutiques-libya" className="hover:text-rose-300 transition-colors">دليل عالم المرأة والجمال</Link>
                        <Link href="/guides/best-gold-jewelry-stores-libya" className="hover:text-amber-300 transition-colors">أسواق الذهب والمجوهرات</Link>
                        <Link href="/guides/best-gyms-fitness-clubs-libya" className="hover:text-emerald-300 transition-colors">صالات الرياضة واللياقة</Link>
                        <Link href="/guides/best-car-rental-companies-libya" className="hover:text-sky-300 transition-colors">شركات تأجير السيارات</Link>
                        <Link href="/guides/best-international-restaurants-libya" className="hover:text-emerald-400 transition-colors">المطاعم العالمية في ليبيا</Link>
                        <Link href="/guides/best-cafes-tripoli" className="hover:text-emerald-400 transition-colors">أفضل مقاهي طرابلس</Link>
                        <Link href="/guides/best-restaurants-tripoli" className="hover:text-emerald-400 transition-colors">أفضل مطاعم طرابلس</Link>
                        <Link href="/guides/best-cafes-restaurants-benghazi" className="hover:text-emerald-400 transition-colors">مقاهي ومطاعم بنغازي</Link>
                        <Link href="/guides/best-cafes-restaurants-misrata" className="hover:text-emerald-400 transition-colors">مقاهي ومطاعم مصراتة</Link>
                        <Link href="/guides/best-sweets-bakeries-libya" className="hover:text-emerald-400 transition-colors">الحلويات والمخابز</Link>
                        <Link href="/guides/best-traditional-libyan-food" className="hover:text-emerald-400 transition-colors">الأكل الليبي الشعبي</Link>
                    </div>
                    <div className="flex flex-wrap justify-center gap-x-4 gap-y-2">
                        <Link href="/discover/tripoli" className="hover:text-emerald-400 transition-colors">دليل طرابلس</Link>
                        <Link href="/discover/benghazi" className="hover:text-emerald-400 transition-colors">دليل بنغازي</Link>
                        <Link href="/discover/misrata" className="hover:text-emerald-400 transition-colors">دليل مصراتة</Link>
                        <span className="text-slate-700" aria-hidden="true">|</span>
                        <Link href="/discover/libya/telecom" className="hover:text-emerald-400 transition-colors">شركات الاتصالات والإنترنت</Link>
                        <Link href="/discover/libya/banks-fintech" className="hover:text-emerald-400 transition-colors">المصارف والدفع الإلكتروني</Link>
                        <Link href="/discover/tripoli/healthcare" className="hover:text-emerald-400 transition-colors">مصحات وعيادات طرابلس</Link>
                        <Link href="/discover/benghazi/healthcare" className="hover:text-emerald-400 transition-colors">مصحات بنغازي</Link>
                        <Link href="/discover/libya/shipping" className="hover:text-emerald-400 transition-colors">شركات الشحن والتوصيل</Link>
                        <Link href="/discover/libya/landmarks" className="hover:text-emerald-400 transition-colors">المعالم السياحية واليونسكو</Link>
                        <Link href="/discover/libya/beauty-wellness" className="hover:text-rose-300 transition-colors">صالونات التجميل والسبا</Link>
                        <Link href="/discover/libya/gold-jewelry" className="hover:text-amber-300 transition-colors">الذهب والمجوهرات</Link>
                        <Link href="/discover/libya/gyms-fitness" className="hover:text-emerald-300 transition-colors">صالات الرياضة والجيم</Link>
                        <Link href="/discover/libya/car-rental" className="hover:text-sky-300 transition-colors">تأجير السيارات</Link>
                        <Link href="/discover/libya/travel" className="hover:text-emerald-400 transition-colors">الطيران والفنادق</Link>
                        <Link href="/discover/libya/shopping" className="hover:text-emerald-400 transition-colors">المولات والمتاجر</Link>
                    </div>
                </nav>
            </div>
        </footer>
    );
}
