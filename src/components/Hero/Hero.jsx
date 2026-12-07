import React from 'react';
import {
  Search,
  ThumbsUp,
  ThumbsDown,
  MapPin,
  Facebook,
  Globe,
  AlertCircle,
  CheckCircle2,
  Menu,
  X,
  Twitter,
  Instagram,
  Mail,
  PlusCircle,
  Share2,
  MessageSquare,
  ShieldAlert,
  HeartHandshake,
  ChevronDown,
  ChevronUp,
  Store,
  HelpCircle,
  Sparkles,
  BadgeCheck,
  Gift,
  Award,
  Zap,
  BookOpen,
  Users,
  TrendingUp,
  LayoutGrid
} from 'lucide-react';

export function Hero({
  t,
  lang,
  isRTL,
  searchQuery,
  setSearchQuery,
  navigateTo,
  topBusiness,
  setShowPreRegModal,
  faqItems,
  openFaqIndex,
  toggleFaq
}) {
  return (
    <div>
      {/* Hero Section */}
      <div className="relative bg-slate-900 overflow-hidden pt-14 pb-20 sm:pt-24 sm:pb-32">
        <div className={`absolute top-[-20%] ${isRTL ? 'right-[-10%]' : 'left-[-10%]'} w-[320px] sm:w-[500px] h-[320px] sm:h-[500px] bg-blue-600/30 rounded-full blur-[100px] opacity-60 pointer-events-none`}></div>
        <div className={`absolute bottom-[-20%] ${isRTL ? 'left-[-10%]' : 'right-[-10%]'} w-[320px] sm:w-[500px] h-[320px] sm:h-[500px] bg-green-500/20 rounded-full blur-[100px] opacity-60 pointer-events-none`}></div>
        <div className="absolute inset-0 opacity-15 bg-[radial-gradient(#ffffff_1px,transparent_1px)] [background-size:24px_24px] pointer-events-none"></div>

        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 text-center">

          <div className="inline-flex items-center gap-2 py-1.5 px-3.5 sm:px-4 rounded-full bg-white/10 border border-white/20 text-green-300 text-xs sm:text-sm font-semibold tracking-wider mb-6 sm:mb-8 backdrop-blur-md shadow-lg max-w-full">
            <Sparkles className="h-4 w-4 text-yellow-400 shrink-0" aria-hidden="true" />
            <span className="truncate">{t('hero_badge')}</span>
          </div>

          <h1 className="text-3xl sm:text-5xl md:text-6xl lg:text-7xl font-extrabold text-white leading-tight mb-5 sm:mb-6 tracking-tight drop-shadow-md">
            {t('hero_title')}
          </h1>

          <p className="text-base sm:text-lg md:text-xl text-blue-100/90 mb-8 sm:mb-12 max-w-3xl mx-auto leading-relaxed font-medium">
            {t('hero_subtitle')}
          </p>

          {/* Search Engine */}
          <div className="max-w-2xl mx-auto bg-white p-2 sm:p-3 rounded-2xl shadow-[0_0_40px_-10px_rgba(59,130,246,0.5)] flex flex-col md:flex-row items-center gap-2 mb-7 sm:mb-8 transition-transform md:hover:scale-[1.01] duration-300">
            <div className={`flex-1 flex items-center w-full px-3 sm:px-4 py-2 border-b md:border-b-0 ${isRTL ? 'md:border-l' : 'md:border-r'} border-slate-100`}>
              <Search className="h-5 w-5 sm:h-6 sm:w-6 text-slate-400 shrink-0" aria-hidden="true" />
              <input
                type="search"
                aria-label={t('hero_search_placeholder')}
                placeholder={t('hero_search_placeholder')}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    navigateTo(searchQuery ? `discover?q=${encodeURIComponent(searchQuery)}` : 'discover');
                  }
                }}
                className="w-full min-w-0 bg-transparent border-none outline-none text-base sm:text-lg text-slate-800 px-2.5 sm:px-4 placeholder:text-slate-400"
              />
            </div>
            <button
              type="button"
              onClick={() => navigateTo(searchQuery ? `discover?q=${encodeURIComponent(searchQuery)}` : 'discover')}
              className="w-full md:w-auto min-h-[48px] bg-blue-600 hover:bg-blue-700 text-white px-6 sm:px-8 py-3.5 sm:py-4 rounded-xl font-bold text-base sm:text-lg transition-colors shrink-0 whitespace-nowrap"
            >
              {t('hero_search_btn')}
            </button>
          </div>

          {/* Floating Tags */}
          <div className="flex flex-wrap justify-center gap-2.5 sm:gap-4 text-xs sm:text-sm font-medium">
            <button type="button" onClick={() => navigateTo('add')} className="inline-flex items-center gap-1.5 sm:gap-2 min-h-[40px] bg-white/10 hover:bg-white/20 text-white px-3.5 sm:px-5 py-2 sm:py-2.5 rounded-full border border-white/20 backdrop-blur-md transition-colors">
              <PlusCircle className="h-4 w-4 shrink-0" aria-hidden="true" /> <span>{t('hero_tag_add')}</span>
            </button>
            <div className="inline-flex items-center gap-1.5 sm:gap-2 bg-gradient-to-r from-green-500/20 to-blue-500/20 text-green-200 px-3.5 sm:px-5 py-2 sm:py-2.5 rounded-full border border-green-500/30 backdrop-blur-md cursor-default">
              <Gift className="h-4 w-4 text-yellow-400 shrink-0" aria-hidden="true" /> <span>{t('hero_tag_earn')}</span>
            </div>
            <div className="inline-flex items-center gap-1.5 sm:gap-2 bg-white/5 text-blue-200 px-3.5 sm:px-5 py-2 sm:py-2.5 rounded-full border border-white/10 backdrop-blur-md cursor-default">
              <Zap className="h-4 w-4 text-blue-400 shrink-0" aria-hidden="true" /> <span>{t('hero_tag_trust')}</span>
            </div>
          </div>

        </div>
      </div>

    </div>
  );
}
