'use client';
import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, Compass, ThumbsUp, Wallet, UserRound, LogIn } from 'lucide-react';
import { useTagdeer } from '../../context/TagdeerContext';
import { ux } from '../../i18n/uxStrings';

/**
 * Pages that keep their own bottom action bar (the storefront's call / Tagdeer
 * bar) or are one-off flows reached from a QR code: no tab bar there.
 */
const HIDDEN_PREFIXES = ['/b/', '/redeem/', '/verify-user/', '/auth/'];

export function isTabBarHidden(pathname) {
    if (!pathname) return false;
    return HIDDEN_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

/** Which tab a path belongs to, or null when none of them. */
export function activeTabFor(pathname) {
    if (!pathname || pathname === '/') return 'home';
    if (pathname === '/discover' || pathname.startsWith('/discover/')) return 'discover';
    if (pathname === '/wallet' || pathname.startsWith('/wallet/')) return 'wallet';
    if (pathname === '/profile' || pathname.startsWith('/profile/')) return 'account';
    return null;
}

function formatGader(value, lang) {
    const n = Number(value) || 0;
    try {
        return new Intl.NumberFormat(lang === 'ar' ? 'ar-LY' : 'en-US', { notation: n >= 10000 ? 'compact' : 'standard' }).format(n);
    } catch {
        return String(n);
    }
}

/**
 * Mobile-only bottom tab bar (U1). Thumb-reach navigation for the four places
 * people return to, plus a raised centre action to give a Tagdeer.
 * Hidden from md up, where the header navigation shows everything.
 */
export function BottomTabBar() {
    const { user, lang, setShowLoginModal } = useTagdeer();
    const pathname = usePathname();

    if (isTabBarHidden(pathname)) return null;

    const active = activeTabFor(pathname);
    const hasBalance = Boolean(user) && user.gader !== undefined && user.gader !== null;
    const gaderLabel = hasBalance ? formatGader(user.gader, lang) : null;

    const itemClass = (isActive) =>
        `flex flex-1 flex-col items-center justify-center gap-1 min-h-[56px] min-w-[44px] px-1 pt-1.5 pb-1 text-xs font-semibold transition-colors rounded-xl ${
            isActive ? 'text-emerald-700' : 'text-slate-600 hover:text-slate-900'
        }`;

    const indicator = (isActive) => (
        <span
            aria-hidden="true"
            className={`h-1 w-6 rounded-full mb-0.5 ${isActive ? 'bg-emerald-600' : 'bg-transparent'}`}
        />
    );

    return (
        <nav
            data-bottom-tabbar=""
            aria-label={ux(lang, 'tab_bar_label')}
            className="md:hidden fixed inset-x-0 bottom-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-[0_-2px_12px_rgba(15,23,42,0.06)] pb-[env(safe-area-inset-bottom)]"
        >
            <ul className="flex items-stretch justify-between max-w-lg mx-auto px-2 list-none m-0">
                <li className="flex flex-1">
                    <Link href="/" aria-current={active === 'home' ? 'page' : undefined} className={itemClass(active === 'home')}>
                        {indicator(active === 'home')}
                        <Home className="h-6 w-6" aria-hidden="true" />
                        <span>{ux(lang, 'tab_home')}</span>
                    </Link>
                </li>
                <li className="flex flex-1">
                    <Link href="/discover" aria-current={active === 'discover' ? 'page' : undefined} className={itemClass(active === 'discover')}>
                        {indicator(active === 'discover')}
                        <Compass className="h-6 w-6" aria-hidden="true" />
                        <span>{ux(lang, 'tab_discover')}</span>
                    </Link>
                </li>
                <li className="flex flex-1 justify-center">
                    <Link
                        href="/discover?rate=1"
                        className="flex flex-col items-center justify-center gap-1 min-h-[56px] min-w-[64px] px-1 pb-1 text-xs font-bold text-emerald-800"
                    >
                        <span className="-mt-5 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-600 text-white shadow-lg ring-4 ring-white">
                            <ThumbsUp className="h-6 w-6" aria-hidden="true" />
                        </span>
                        <span>{ux(lang, 'tab_give')}</span>
                    </Link>
                </li>
                <li className="flex flex-1">
                    <Link
                        href="/wallet"
                        aria-current={active === 'wallet' ? 'page' : undefined}
                        aria-label={gaderLabel !== null ? ux(lang, 'wallet_balance', gaderLabel) : undefined}
                        className={itemClass(active === 'wallet')}
                    >
                        {indicator(active === 'wallet')}
                        <span className="relative">
                            <Wallet className="h-6 w-6" aria-hidden="true" />
                            {gaderLabel !== null && (
                                <span
                                    aria-hidden="true"
                                    className="absolute -top-2 start-3.5 min-w-[1.5rem] rounded-full bg-amber-500 px-1.5 text-xs font-bold leading-5 text-white text-center"
                                >
                                    {gaderLabel}
                                </span>
                            )}
                        </span>
                        <span>{ux(lang, 'tab_wallet')}</span>
                    </Link>
                </li>
                <li className="flex flex-1">
                    {user ? (
                        <Link href="/profile" aria-current={active === 'account' ? 'page' : undefined} className={itemClass(active === 'account')}>
                            {indicator(active === 'account')}
                            <UserRound className="h-6 w-6" aria-hidden="true" />
                            <span>{ux(lang, 'tab_account')}</span>
                        </Link>
                    ) : (
                        <button type="button" onClick={() => setShowLoginModal(true)} className={itemClass(false)}>
                            {indicator(false)}
                            <LogIn className="h-6 w-6 rtl-flip" aria-hidden="true" />
                            <span>{ux(lang, 'tab_login')}</span>
                        </button>
                    )}
                </li>
            </ul>
        </nav>
    );
}

export default BottomTabBar;
