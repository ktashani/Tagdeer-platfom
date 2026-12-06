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
                        <Link href="/guides" className="hover:text-white transition-colors font-semibold text-emerald-400 hover:text-emerald-300">أدلة ليبيا • Guides</Link>
                        <Link href="/discover" className="hover:text-white transition-colors">Discover</Link>
                        <Link href="/about" className="hover:text-white transition-colors">About</Link>
                        <Link href="/pricing" className="hover:text-white transition-colors">Pricing</Link>
                        <a href="/merchant/login" className="hover:text-white transition-colors font-medium text-blue-400 hover:text-blue-300">Merchant Login</a>
                    </div>
                    <div className="flex flex-col items-center md:items-end gap-2">
                        <div className="flex items-center gap-3 text-sm">
                            <Link href="/terms" className="hover:text-white transition-colors">
                                Terms of Service | شروط الاستخدام
                            </Link>
                            <span className="text-slate-700" aria-hidden="true">•</span>
                            <Link href="/privacy" className="hover:text-white transition-colors">
                                Privacy Policy | سياسة الخصوصية
                            </Link>
                        </div>
                        <p className="text-sm">© 2026 Tagdeer Libya.</p>
                    </div>
                </div>

                {/* Crawlable Libya Hangout Guides + City & Sector Directory Links */}
                <nav aria-label="أدلة ليبيا ودليل الثقة" className="pt-6 border-t border-slate-800/80 space-y-3 text-xs text-slate-400">
                    <div className="flex flex-wrap justify-center gap-x-4 gap-y-2">
                        <Link href="/guides" className="text-emerald-400 font-bold hover:text-emerald-300 transition-colors">أدلة ليبيا</Link>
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
                        <Link href="/discover/libya/travel" className="hover:text-emerald-400 transition-colors">الطيران والفنادق</Link>
                        <Link href="/discover/libya/shopping" className="hover:text-emerald-400 transition-colors">المولات والمتاجر</Link>
                    </div>
                </nav>
            </div>
        </footer>
    );
}
