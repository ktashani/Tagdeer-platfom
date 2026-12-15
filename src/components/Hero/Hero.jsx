import React from 'react';
import Link from 'next/link';
import { Search, Sparkles, PlusCircle } from 'lucide-react';

/**
 * Home hero: headline, search, and category shortcuts. The shortcuts come from
 * the server (buildCategoryShortcuts in src/lib/homeContent.js) so they link
 * only to categories that have businesses.
 */
export function Hero({
  t,
  lang,
  isRTL,
  searchQuery,
  setSearchQuery,
  navigateTo,
  categoryShortcuts = [],
}) {
  const ar = lang === 'ar';
  const goSearch = () => navigateTo(searchQuery ? `discover?q=${encodeURIComponent(searchQuery)}` : 'discover');

  return (
    <div className="relative bg-slate-900 overflow-hidden pt-8 pb-10 sm:pt-16 sm:pb-20">
      <div className={`absolute top-[-30%] ${isRTL ? 'right-[-10%]' : 'left-[-10%]'} w-[300px] sm:w-[480px] h-[300px] sm:h-[480px] bg-emerald-600/30 rounded-full blur-[100px] opacity-60 pointer-events-none`} aria-hidden="true"></div>
      <div className={`absolute bottom-[-30%] ${isRTL ? 'left-[-10%]' : 'right-[-10%]'} w-[300px] sm:w-[480px] h-[300px] sm:h-[480px] bg-green-500/20 rounded-full blur-[100px] opacity-60 pointer-events-none`} aria-hidden="true"></div>

      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 text-center">
        <div className="inline-flex items-center gap-2 py-1 px-3 rounded-full bg-white/10 border border-white/20 text-green-300 text-xs sm:text-sm font-semibold mb-4 sm:mb-6 max-w-full">
          <Sparkles className="h-4 w-4 text-yellow-400 shrink-0" aria-hidden="true" />
          <span className="truncate">{t('hero_badge')}</span>
        </div>

        <h1 className="text-3xl sm:text-5xl md:text-6xl font-extrabold text-white leading-tight mb-3 sm:mb-5 tracking-tight">
          {t('hero_title')}
        </h1>

        <p className="text-base sm:text-lg text-emerald-100/90 mb-6 sm:mb-8 max-w-2xl mx-auto leading-relaxed">
          {ar
            ? 'قيّم الشركات والمطاعم والمصحات في ليبيا، واطّلع على تجارب حقيقية قبل ما تدفع.'
            : 'Rate businesses, restaurants and clinics in Libya, and read real experiences before you pay.'}
        </p>

        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            goSearch();
          }}
          className="max-w-2xl mx-auto bg-white p-1.5 sm:p-2 rounded-2xl shadow-lg flex items-center gap-1.5"
        >
          <div className="flex-1 flex items-center min-w-0 ps-3">
            <Search className="h-5 w-5 text-slate-400 shrink-0" aria-hidden="true" />
            <input
              type="search"
              enterKeyHint="search"
              aria-label={t('hero_search_placeholder')}
              placeholder={t('hero_search_placeholder')}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full min-w-0 bg-transparent border-none outline-none text-base sm:text-lg text-slate-800 px-2.5 py-2.5 placeholder:text-slate-400"
            />
          </div>
          <button
            type="submit"
            className="min-h-[48px] bg-emerald-600 hover:bg-emerald-700 text-white px-5 sm:px-7 rounded-xl font-bold text-base transition-colors shrink-0 whitespace-nowrap"
          >
            {t('hero_search_btn')}
          </button>
        </form>

        {categoryShortcuts.length > 0 && (
          <nav aria-label={ar ? 'تصفح حسب القسم' : 'Browse by category'} className="mt-5 sm:mt-7">
            <ul className="flex gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden pb-1 -mx-4 px-4 sm:mx-0 sm:px-0 sm:flex-wrap sm:justify-center sm:overflow-visible">
              {categoryShortcuts.map((c) => (
                <li key={c.slug} className="shrink-0">
                  <Link
                    href={c.href}
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 text-white text-sm font-semibold transition-colors"
                  >
                    <span aria-hidden="true">{c.icon}</span>
                    <span>{ar ? c.ar : c.en}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}

        <button
          type="button"
          onClick={() => navigateTo('add')}
          className="mt-4 inline-flex items-center gap-1.5 min-h-[40px] text-sm font-semibold text-emerald-100 hover:text-white underline-offset-4 hover:underline"
        >
          <PlusCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{ar ? 'ما لقيت النشاط؟ أضفه الآن' : "Can't find it? Add a business"}</span>
        </button>
      </div>
    </div>
  );
}
