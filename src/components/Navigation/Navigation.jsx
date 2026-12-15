import React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { BadgeCheck, Menu, X, BookOpen, Bell } from 'lucide-react';
import { useTagdeer } from '../../context/TagdeerContext';
import { useDocumentDirection } from '../../hooks/useDocumentDirection';
import { useNotifications } from '../../hooks/useNotifications';
import { BottomTabBar } from './BottomTabBar';
import InstallAppButton from '../pwa/InstallAppButton';

function NotificationBellLink({ lang, isActive, mobile = false, onClick }) {
  const { unreadCount } = useNotifications({ limit: 20 });
  const label = lang === 'ar' ? 'الإشعارات' : 'Notifications';

  return (
    <Link
      href="/notifications"
      onClick={onClick}
      aria-label={unreadCount > 0 ? `${label} (${unreadCount})` : label}
      aria-current={isActive ? 'page' : undefined}
      className={
        mobile
          ? `relative min-h-[44px] min-w-[44px] rounded-xl inline-flex items-center justify-center transition-colors ${
              isActive
                ? 'bg-emerald-50 text-emerald-700'
                : 'text-slate-700 hover:text-emerald-700 hover:bg-slate-100'
            }`
          : `relative p-2.5 rounded-xl inline-flex items-center justify-center transition-colors ${
              isActive
                ? 'bg-emerald-50 text-emerald-700'
                : 'text-slate-600 hover:text-emerald-700 hover:bg-slate-100'
            }`
      }
    >
      <Bell className="w-5 h-5" aria-hidden="true" />
      {unreadCount > 0 && (
        <span className="absolute -top-0.5 -end-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center leading-none shadow-sm">
          {unreadCount > 99 ? '99+' : unreadCount}
        </span>
      )}
    </Link>
  );
}

const SSR_BILINGUAL_PREFIXES = ['/guides', '/blog', '/b/', '/discover'];

export function Navigation({
  lang,
  setLang,
  t,
  isRTL,
  currentPage,
  navigateTo,
  isMobileMenuOpen,
  setIsMobileMenuOpen,
  setShowVerifySoonModal
}) {
  const { user, setShowLoginModal } = useTagdeer();
  const pathname = usePathname();
  const router = useRouter();
  const langSuffix = lang === 'en' ? '?lang=en' : '';
  useDocumentDirection(lang);

  const handleToggleLang = () => {
    const nextLang = lang === 'en' ? 'ar' : 'en';
    setLang(nextLang);
    if (pathname && SSR_BILINGUAL_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(prefix))) {
      const params = new URLSearchParams(typeof window !== 'undefined' ? window.location.search : '');
      if (nextLang === 'en') {
        params.set('lang', 'en');
      } else {
        params.delete('lang');
      }
      const query = params.toString();
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    }
  };

  const navItems = [
    { key: 'home', href: '/', label: t('home') },
    { key: 'discover', href: '/discover', label: t('discover') },
    { key: 'guides', href: `/guides${langSuffix}`, label: lang === 'ar' ? 'أدلة ليبيا' : 'Libya Guides' },
    { key: 'blog', href: `/blog${langSuffix}`, label: lang === 'ar' ? 'المدونة' : 'Blog', isEditorial: true },
    { key: 'add', href: '/add', label: t('add_business') },
    { key: 'about', href: '/about', label: t('about') },
  ];

  const isItemActive = (key) => {
    if (key === 'home') return currentPage === 'home' || currentPage === '';
    return currentPage === key || currentPage.startsWith(`${key}/`);
  };

  return (
    <>
    <header className="bg-white shadow-md sticky top-0 z-50 pt-[env(safe-area-inset-top,0px)]">
      <nav aria-label={lang === 'ar' ? 'التنقل الرئيسي' : 'Primary Navigation'} className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16 sm:h-20">
          <Link
            href="/"
            onClick={() => setIsMobileMenuOpen(false)}
            className="flex items-center gap-2 shrink-0 focus-visible:outline-2 focus-visible:outline-emerald-600 rounded-lg"
          >
            <BadgeCheck className="h-8 w-8 sm:h-10 sm:w-10 text-green-600 shrink-0" aria-hidden="true" />
            <div>
              <span className="font-bold text-xl sm:text-2xl text-emerald-800 tracking-tight block leading-none">Tagdeer</span>
              <span className="block text-xs text-slate-500 uppercase tracking-wider font-semibold mt-0.5">تـقــديـــر • Libya</span>
            </div>
          </Link>

          <div className="hidden md:flex items-center gap-5">
            <ul className="flex items-center gap-5 list-none m-0 p-0">
              {navItems.map(item => {
                const isActive = isItemActive(item.key);
                return (
                  <li key={item.key}>
                    <Link
                      href={item.href}
                      aria-current={isActive ? 'page' : undefined}
                      className={`inline-flex items-center gap-1.5 text-sm lg:text-base py-1 border-b-2 transition-colors whitespace-nowrap ${
                        isActive
                          ? 'text-emerald-700 font-bold border-emerald-600'
                          : 'text-slate-600 font-medium border-transparent hover:text-emerald-700'
                      }`}
                    >
                      {item.isEditorial && (
                        <BookOpen className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                      )}
                      <span>{item.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>

            <InstallAppButton app="public" variant="light" size="regular" />

            <button
              type="button"
              onClick={handleToggleLang}
              aria-label={lang === 'en' ? 'Switch to Arabic' : 'التبديل إلى الإنجليزية'}
              className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-1.5 rounded-lg font-bold text-sm transition-colors"
            >
              {lang === 'en' ? 'AR' : 'EN'}
            </button>

            <div className={`px-4 ${isRTL ? 'border-r' : 'border-l'} border-slate-200`}>
              {user ? (
                <div className="flex items-center gap-2.5">
                  <NotificationBellLink
                    lang={lang}
                    isActive={isItemActive('notifications')}
                  />
                  <Link
                    href="/profile"
                    className="bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2.5 rounded-lg font-bold transition-colors shadow-sm tracking-wide inline-block"
                  >
                    {t('profile_nav') || (lang === 'ar' ? 'حسابي' : 'Profile')}
                  </Link>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowLoginModal(true)}
                  className="bg-emerald-700 hover:bg-emerald-800 text-white px-5 py-2.5 rounded-lg font-bold transition-colors shadow-sm tracking-wide"
                >
                  {t('login_nav') || 'Login / Signup'}
                </button>
              )}
            </div>
          </div>

          <div className="md:hidden flex items-center gap-1.5">
            {user && (
              <NotificationBellLink
                lang={lang}
                isActive={isItemActive('notifications')}
                mobile={true}
                onClick={() => setIsMobileMenuOpen(false)}
              />
            )}
            <InstallAppButton app="public" variant="light" size="compact" labelClassName="sr-only min-[420px]:not-sr-only" />
            <button
              type="button"
              onClick={handleToggleLang}
              aria-label={lang === 'en' ? 'Switch to Arabic' : 'التبديل إلى الإنجليزية'}
              className="bg-slate-100 hover:bg-slate-200 text-slate-800 min-h-[44px] min-w-[44px] px-3 rounded-xl font-bold text-sm inline-flex items-center justify-center transition-colors"
            >
              {lang === 'en' ? 'AR' : 'EN'}
            </button>
            <button
              type="button"
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              aria-expanded={isMobileMenuOpen}
              aria-controls="mobile-primary-menu"
              aria-label={lang === 'ar' ? 'فتح القائمة' : 'Toggle navigation menu'}
              className="text-slate-700 hover:text-emerald-700 min-h-[44px] min-w-[44px] rounded-xl inline-flex items-center justify-center hover:bg-slate-100 transition-colors"
            >
              {isMobileMenuOpen ? <X className="h-6 w-6" aria-hidden="true" /> : <Menu className="h-6 w-6" aria-hidden="true" />}
            </button>
          </div>
        </div>
      </nav>

      {isMobileMenuOpen && (
        <div
          id="mobile-primary-menu"
          className="md:hidden bg-white border-t border-slate-100 px-3 pt-2 pb-5 space-y-1 shadow-lg max-h-[calc(100dvh-4rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] overflow-y-auto"
        >
          <ul className="space-y-1 list-none m-0 p-0">
            {navItems.map(item => {
              const isActive = isItemActive(item.key);
              return (
                <li key={item.key}>
                  <Link
                    href={item.href}
                    aria-current={isActive ? 'page' : undefined}
                    onClick={() => setIsMobileMenuOpen(false)}
                    className={`flex items-center gap-2 w-full text-start px-3 py-3 rounded-lg transition-colors ${
                      isActive
                        ? 'bg-emerald-50 text-emerald-700 font-bold'
                        : 'font-medium text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {item.isEditorial && <BookOpen className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />}
                    <span>{item.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
          {user ? (
            <div className="flex flex-col gap-2 mt-4">
              <Link
                href="/notifications"
                onClick={() => setIsMobileMenuOpen(false)}
                className="flex items-center justify-center gap-2 w-full bg-slate-100 hover:bg-slate-200 text-slate-800 px-3 py-3 rounded-md font-bold transition-colors"
              >
                <Bell className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                <span>{lang === 'ar' ? 'الإشعارات' : 'Notifications'}</span>
              </Link>
              <Link
                href="/profile"
                onClick={() => setIsMobileMenuOpen(false)}
                className="block w-full text-center bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-3 rounded-md font-bold transition-colors"
              >
                {t('profile_nav') || (lang === 'ar' ? 'حسابي' : 'Profile')}
              </Link>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => { setIsMobileMenuOpen(false); setShowLoginModal(true); }}
              className="block w-full text-center mt-4 bg-emerald-700 hover:bg-emerald-800 text-white px-3 py-3 rounded-md font-bold transition-colors"
            >
              {t('login_nav') || 'Login / Signup'}
            </button>
          )}
        </div>
      )}
    </header>
    <BottomTabBar />
    </>
  );
}
