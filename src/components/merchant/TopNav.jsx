"use client";

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { LayoutDashboard, MessageSquare, Ticket, Trophy, Settings, Bell, ChevronDown, Store, Plus, CheckCircle2, Lock, Wallet, BarChart3 } from 'lucide-react';
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from "@/components/ui/popover";
import { useState, useRef, useEffect, useMemo } from 'react';
import { useTagdeer } from '@/context/TagdeerContext';
import { useActiveBusiness } from '@/context/providers/ActiveBusinessProvider';
import { useNotifications } from '@/hooks/useNotifications';
import InstallAppButton from '@/components/pwa/InstallAppButton';

export default function TopNav() {
    const pathname = usePathname();
    const router = useRouter();
    const { user, businesses, supabase, logout, showToast } = useTagdeer();
    const { activeBusiness, myBusinesses, selectedBusinessId, setSelectedBusinessId, claimStatuses } = useActiveBusiness();
    const { notifications: merchantNotifications, unreadCount: merchantUnreadCount, markRead, markAllRead } = useNotifications({ limit: 10 });

    const [isStoreMenuOpen, setIsStoreMenuOpen] = useState(false);
    const storeMenuRef = useRef(null);

    // claimStatuses is now provided by ActiveBusinessProvider via useActiveBusiness()
    const [subTier, setSubTier] = useState('Free');

    useEffect(() => {
        if (!supabase || !user) return;
        const fetchTier = async () => {
            const { data } = await supabase
                .from('subscriptions')
                .select('tier')
                .eq('profile_id', user.id)
                .in('status', ['Active', 'Expiring Soon', 'Grace Period'])
                .order('created_at', { ascending: false })
                .limit(1)
                .maybeSingle();

            if (data?.tier) setSubTier(data.tier);
        };
        fetchTier();
    }, [supabase, user]);

    // Fetch actual pending resolution count for inbox badge
    const [inboxCount, setInboxCount] = useState(0);
    useEffect(() => {
        if (!supabase || !user?.id) return;
        const fetchInboxCount = async () => {
            try {
                // Count open resolution threads for this merchant
                const { count, error } = await supabase
                    .from('resolution_threads')
                    .select('id', { count: 'exact', head: true })
                    .eq('merchant_id', user.id)
                    .neq('status', 'resolved');
                if (!error) setInboxCount(count || 0);
            } catch (e) {
                // Silently fail — badge stays 0
            }
        };
        fetchInboxCount();
    }, [supabase, user?.id]);

    // Derive the pending claim for the header display (when user has no approved businesses)
    const pendingClaim = useMemo(() => {
        if (myBusinesses.length > 0) return null;
        // Check if user has any claims at all
        const claimEntries = Object.entries(claimStatuses);
        if (claimEntries.length === 0) return null;
        const [bizId, status] = claimEntries[0];
        const bInfo = businesses?.find(b => b.id === bizId);
        return {
            name: bInfo?.name || 'Pending Business',
            region: bInfo?.region || 'In Review',
            status: status
        };
    }, [myBusinesses, claimStatuses, businesses]);

    const activeStore = activeBusiness;

    // Business gating: lock business-dependent nav items when no approved business
    const isBusinessLocked = useMemo(() => {
        if (!activeBusiness) return true;
        const status = claimStatuses[activeBusiness.id];
        return status === 'pending' || status === 'missing_docs';
    }, [activeBusiness, claimStatuses]);

    // Location gating: dynamic based on actual subscription tier
    const isPro = subTier !== 'Free';
    const showAddButton = myBusinesses.length < 1 || isPro;

    const handleStoreSelect = (storeId) => {
        setSelectedBusinessId(storeId);
        setIsStoreMenuOpen(false);
    };

    // Close dropdown when clicking outside
    useEffect(() => {
        function handleClickOutside(event) {
            if (storeMenuRef.current && !storeMenuRef.current.contains(event.target)) {
                setIsStoreMenuOpen(false);
            }
        }
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    const basePath = pathname.startsWith('/merchant') ? '/merchant' : '';

    const navItems = [
        { href: `${basePath}/dashboard`, icon: LayoutDashboard, label: 'Home', requiresBusiness: true },
        {
            href: `${basePath}/inbox`,
            icon: MessageSquare,
            label: 'Inbox',
            badge: inboxCount > 0 ? String(inboxCount) : null, // Real count from pending resolutions
            requiresBusiness: true
        },
        { href: `${basePath}/coupons`, icon: Ticket, label: 'Coupons', requiresBusiness: true },
        { href: `${basePath}/draws`, icon: Trophy, label: 'Draws', requiresBusiness: true },
        { href: `${basePath}/analytics`, icon: BarChart3, label: 'Analytics', requiresBusiness: true },
        { href: `${basePath}/billing`, icon: Wallet, label: 'Billing', requiresBusiness: false },
        { href: `${basePath}/settings`, icon: Settings, label: 'Settings', requiresBusiness: false },
    ];

    return (
        <nav className="bg-[#1A1C23] border-b border-[#2C2E3E] text-slate-300 px-2 pb-2 pt-[calc(0.5rem+env(safe-area-inset-top,0px))] lg:px-6 flex justify-between items-center sticky top-0 z-50">
            {/* Logo area */}
            <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center text-white font-bold text-xl leading-none">
                    T
                </div>
                <div className="font-bold text-lg tracking-tight hidden sm:flex items-center gap-2 text-white">
                    Tagdeer <span className="font-normal text-slate-400">Merchant</span>
                    {subTier !== 'Free' && (
                        <Badge variant="outline" className={`ms-1 text-xs h-5 ${subTier === 'Enterprise' ? 'border-purple-500 text-purple-400 bg-purple-500/10' : 'border-emerald-500 text-emerald-500 bg-emerald-500/10'}`}>
                            {subTier}
                        </Badge>
                    )}
                </div>
            </div>

            {/* Centered Navigation Icons (Desktop & Tablet md+; phones use MerchantBottomNav) */}
            <div className="hidden md:flex items-center gap-1 lg:gap-2">
                {navItems.map((item) => {
                    const isActive = pathname.startsWith(item.href);
                    const Icon = item.icon;
                    const isLocked = item.requiresBusiness && isBusinessLocked;

                    if (isLocked) {
                        return (
                            <button
                                key={item.href}
                                onClick={() => showToast?.('Your business is still under review. This feature will unlock once approved.')}
                                className="flex items-center gap-2 px-3 sm:px-4 py-2 rounded-full transition-all duration-200 opacity-40 cursor-not-allowed relative group"
                                title={`${item.label} — Locked until business is approved`}
                            >
                                <Icon className="w-5 h-5 text-slate-500" />
                                <Lock className="w-3 h-3 text-slate-500 absolute -top-0.5 -right-0.5" />
                            </button>
                        );
                    }

                    return (
                        <Link
                            key={item.href}
                            href={item.href}
                            className={`flex items-center gap-2 px-3 sm:px-4 py-2 rounded-full transition-all duration-200 ${isActive
                                ? 'bg-indigo-500/20 text-indigo-400 font-medium'
                                : 'hover:bg-slate-800 hover:text-white'
                                }`}
                            title={item.label}
                        >
                            <Icon className={`w-5 h-5 ${isActive ? 'text-indigo-400' : 'text-slate-400'}`} />
                            {isActive && <span className="text-sm hidden sm:block">{item.label}</span>}
                            {item.badge && (
                                <Badge variant="destructive" className="h-5 min-w-[1.25rem] rounded-full px-1 py-0 flex items-center justify-center text-xs -ms-1">
                                    {item.badge}
                                </Badge>
                            )}
                        </Link>
                    );
                })}
            </div>

            {/* Right Side Actions & Profile */}
            <div className="flex items-center gap-2 md:gap-4 min-w-0">

                {/* Store Selector Dropdown (Compact on mobile, full on md+) */}
                <div className="relative" ref={storeMenuRef}>
                    <button
                        type="button"
                        onClick={() => setIsStoreMenuOpen(!isStoreMenuOpen)}
                        className={`flex items-center gap-2 md:gap-3 transition-colors rounded-full pl-2.5 pr-2.5 md:pl-3 md:pr-4 py-1.5 md:py-2 border hover:bg-slate-800 max-w-[160px] sm:max-w-[220px] md:max-w-none ${isStoreMenuOpen
                            ? 'bg-slate-800 border-emerald-500 shadow-[0_0_10px_rgba(59,130,246,0.2)]'
                            : 'bg-transparent border-slate-700/50'
                            }`}
                    >
                        <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform shrink-0 ${isStoreMenuOpen ? 'rotate-180' : ''}`} />
                        <div className="flex flex-col items-start leading-none min-w-0">
                            {myBusinesses.length > 0 ? (
                                <>
                                    <span className="text-xs md:text-sm font-bold text-white mb-0.5 md:mb-1 truncate max-w-[96px] sm:max-w-[150px] md:max-w-[180px]">{activeStore?.name || 'Select Business'}</span>
                                    {claimStatuses[activeStore?.id] === 'pending' ? (
                                        <span className="text-[11px] md:text-xs text-amber-400 flex items-center gap-1.5 font-medium">
                                            Pending <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse hidden sm:block"></span>
                                        </span>
                                    ) : claimStatuses[activeStore?.id] === 'missing_docs' ? (
                                        <span className="text-[11px] md:text-xs text-red-400 flex items-center gap-1.5 font-medium">
                                            Action Required <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse hidden sm:block"></span>
                                        </span>
                                    ) : (
                                        <span className="text-[11px] md:text-xs text-emerald-400 flex items-center gap-1.5 font-medium">
                                            Open <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse hidden sm:block"></span>
                                        </span>
                                    )}
                                </>
                            ) : pendingClaim ? (
                                <>
                                    <span className="text-xs md:text-sm font-bold text-white mb-0.5 md:mb-1 truncate max-w-[96px] sm:max-w-[150px]">{pendingClaim.name}</span>
                                    <span className="text-[11px] md:text-xs text-amber-400 flex items-center gap-1.5 font-medium">
                                        {pendingClaim.status === 'missing_docs' ? 'Action Required' : 'Pending'}
                                    </span>
                                </>
                            ) : (
                                <>
                                    <span className="text-xs md:text-sm font-bold text-slate-400 mb-0.5 md:mb-1">No Business</span>
                                    <span className="text-[11px] md:text-xs text-slate-500 font-medium hidden sm:inline">Claim your business</span>
                                </>
                            )}
                        </div>
                        <div className="w-7 h-7 md:w-8 md:h-8 rounded-full bg-emerald-600/20 text-emerald-500 flex items-center justify-center border border-emerald-500/30 shrink-0">
                            <Store className="w-3.5 h-3.5 md:w-4 md:h-4" />
                        </div>
                    </button>

                    {/* Dropdown Menu */}
                    {isStoreMenuOpen && (
                        <div className="absolute top-full right-0 mt-3 w-72 sm:w-80 max-w-[calc(100vw-1.5rem)] bg-[#16181D] border border-[#2A2D35] rounded-[24px] shadow-2xl overflow-hidden z-50 animate-in fade-in slide-in-from-top-2 duration-200">

                            <div className="px-6 py-5">
                                <p className="text-[13px] font-bold text-slate-400 tracking-[0.2em] text-center mb-4">YOUR BUSINESSES</p>

                                <div className="space-y-2">
                                    {myBusinesses.length > 0 ? (
                                        myBusinesses.map(store => {
                                            const isActive = store.id === selectedBusinessId;
                                            const storeClaimStatus = claimStatuses[store.id];
                                            const storeIsPending = storeClaimStatus === 'pending';
                                            const storeIsMissingDocs = storeClaimStatus === 'missing_docs';
                                            return (
                                                <button
                                                    key={store.id}
                                                    onClick={() => handleStoreSelect(store.id)}
                                                    className={`w-full px-5 py-4 text-left flex justify-between items-center transition-all rounded-xl group ${isActive
                                                        ? 'bg-[#1E222B] border border-[#2A2D35]'
                                                        : 'hover:bg-[#1A1C23] border border-transparent'
                                                        }`}
                                                >
                                                    <div className="flex flex-col items-start w-full">
                                                        <p className={`text-lg font-bold ${isActive ? 'text-white' : 'text-slate-300 group-hover:text-white'}`}>{store.name}</p>
                                                        <p className={`text-sm mt-1 ${storeIsPending ? 'text-amber-500' : storeIsMissingDocs ? 'text-red-500' : 'text-slate-500'}`}>
                                                            {storeIsPending ? 'Pending Approval' : storeIsMissingDocs ? 'Action Required' : (store.region || 'Libya')}
                                                        </p>
                                                    </div>
                                                    {isActive && (
                                                        <div className="w-6 h-6 rounded-full border-2 border-indigo-500 flex items-center justify-center shrink-0">
                                                            <CheckCircle2 className="w-4 h-4 text-indigo-400" />
                                                        </div>
                                                    )}
                                                </button>
                                            );
                                        })
                                    ) : (
                                        <div className="w-full px-5 py-6 text-center rounded-xl border border-dashed border-[#2A2D35]">
                                            <p className="text-slate-500 text-sm">No connected businesses</p>
                                        </div>
                                    )}
                                </div>
                            </div>

                            <div className="p-5 border-t border-[#2A2D35] bg-[#1A1C23]">
                                {showAddButton ? (
                                    <Button
                                        onClick={() => {
                                            setIsStoreMenuOpen(false);
                                            router.push(`${basePath}/onboarding`);
                                        }}
                                        className="w-full bg-transparent hover:bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 h-12 rounded-xl font-medium text-[15px] transition-all"
                                    >
                                        Claim Another Business <Plus className="w-5 h-5 ml-2" />
                                    </Button>
                                ) : (
                                    <div
                                        onClick={() => {
                                            setIsStoreMenuOpen(false);
                                            router.push(`${basePath}/settings?tab=subscription`);
                                        }}
                                        className="w-full bg-transparent hover:bg-slate-700 text-slate-400 border border-slate-700/50 h-12 rounded-xl font-medium text-[15px] flex items-center justify-center cursor-pointer transition-colors"
                                    >
                                        Upgrade to Pro for more
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                </div>

                <InstallAppButton app="merchant" variant="dark" size="compact" labelClassName="sr-only sm:not-sr-only" />

                <Popover>
                    <PopoverTrigger asChild>
                        <button
                            type="button"
                            aria-label={merchantUnreadCount > 0 ? `Notifications (${merchantUnreadCount} unread)` : 'Notifications'}
                            className="relative inline-flex items-center justify-center min-h-[40px] min-w-[40px] text-slate-300 hover:text-white transition-colors bg-slate-800 rounded-full focus:outline-none focus:ring-0"
                        >
                            <Bell className="w-4 h-4" />
                            {merchantUnreadCount > 0 && (
                                <span className="absolute -top-0.5 -end-0.5 min-w-[1.125rem] h-[1.125rem] px-1 rounded-full bg-rose-500 text-white text-[10px] font-black leading-none flex items-center justify-center border border-[#1A1C23]">
                                    {merchantUnreadCount > 99 ? '99+' : merchantUnreadCount}
                                </span>
                            )}
                        </button>
                    </PopoverTrigger>
                    <PopoverContent align="end" className="w-80 max-w-[calc(100vw-1.5rem)] bg-[#16181D] border-[#2A2D35] p-0 shadow-2xl">
                        <div className="p-4 border-b border-[#2A2D35] flex items-center justify-between gap-2">
                            <h4 className="font-bold text-white leading-none">Notifications</h4>
                            {merchantUnreadCount > 0 && (
                                <button
                                    type="button"
                                    onClick={() => markAllRead?.()}
                                    className="text-xs font-semibold text-indigo-400 hover:text-indigo-300"
                                >
                                    Mark all read
                                </button>
                            )}
                        </div>
                        {merchantNotifications.length === 0 ? (
                            <div className="py-8 px-4 text-center">
                                <div className="w-12 h-12 bg-slate-800 rounded-full flex items-center justify-center mx-auto mb-3 text-slate-500">
                                    <Bell className="w-6 h-6" />
                                </div>
                                <p className="text-slate-400 text-sm">You have no notifications yet.</p>
                            </div>
                        ) : (
                            <div className="max-h-80 overflow-y-auto divide-y divide-[#2A2D35]">
                                {merchantNotifications.map((notif) => (
                                    <button
                                        key={notif.id}
                                        type="button"
                                        onClick={() => {
                                            if (!notif.is_read) markRead?.(notif.id);
                                        }}
                                        className={`w-full text-left p-3.5 transition-colors hover:bg-[#1E222B] ${
                                            notif.is_read ? 'opacity-70' : 'bg-indigo-500/5'
                                        }`}
                                    >
                                        <div className="flex items-start justify-between gap-2">
                                            <p className="text-xs font-bold text-white leading-snug">{notif.title}</p>
                                            {!notif.is_read && <span className="w-2 h-2 rounded-full bg-indigo-400 shrink-0 mt-1" />}
                                        </div>
                                        {notif.message && (
                                            <p className="text-xs text-slate-400 mt-1 line-clamp-2">{notif.message}</p>
                                        )}
                                    </button>
                                ))}
                            </div>
                        )}
                        <div className="p-2.5 border-t border-[#2A2D35] text-center">
                            <Link
                                href={`${basePath}/settings`}
                                className="text-xs font-semibold text-slate-400 hover:text-white"
                            >
                                Manage device push alerts →
                            </Link>
                        </div>
                    </PopoverContent>
                </Popover>

                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <div className="flex items-center gap-2 pl-2 border-l border-slate-700 cursor-pointer hover:bg-slate-800 p-1.5 rounded-full pr-3 transition-colors outline-none focus:ring-0">
                            <span role="img" aria-label="Libya" className="text-sm leading-none hidden sm:inline-block select-none">🇱🇾</span>
                            <Avatar className="w-8 h-8 border border-slate-700">
                                <AvatarFallback className="bg-gradient-to-br from-indigo-500 to-purple-600 text-white text-xs">
                                    {user?.full_name?.substring(0, 2).toUpperCase() || 'TG'}
                                </AvatarFallback>
                            </Avatar>
                            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                        </div>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-56 bg-[#16181D] border-[#2A2D35] text-slate-300 shadow-2xl">
                        <DropdownMenuLabel className="font-bold text-white">
                            {user?.full_name || 'Tagdeer Merchant'}
                        </DropdownMenuLabel>
                        <DropdownMenuSeparator className="bg-[#2A2D35]" />
                        <DropdownMenuItem className="focus:bg-[#1E222B] focus:text-white cursor-pointer" onClick={() => router.push(`${basePath}/settings`)}>
                            Settings
                        </DropdownMenuItem>
                        <DropdownMenuItem className="focus:bg-red-900/50 focus:text-red-400 cursor-pointer text-red-500 font-medium" onClick={() => {
                            if (logout) logout();
                            router.push('/');
                        }}>
                            Log out
                        </DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
            </div>
        </nav>
    );
}
