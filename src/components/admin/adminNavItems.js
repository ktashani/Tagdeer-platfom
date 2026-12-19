import {
    LayoutDashboard,
    ClipboardList,
    Building2,
    Users,
    AlertTriangle,
    DollarSign,
    Megaphone,
    BarChart3,
    Settings,
    ShieldAlert,
    Send,
    Activity,
    Link2,
    Gift,
    Trophy,
} from 'lucide-react';

export const ADMIN_NAV_GROUPS = [
    {
        id: 'command',
        label: 'Command',
        items: [
            { name: 'Dashboard', shortLabel: 'Pulse', href: '/admin', icon: LayoutDashboard },
            { name: 'Broadcasts', shortLabel: 'Push', href: '/admin/notifications', icon: Send },
        ],
    },
    {
        id: 'review',
        label: 'Review & Moderation',
        items: [
            { name: 'Requests', shortLabel: 'Claims', href: '/admin/requests', icon: ClipboardList, countKey: 'pendingClaims' },
            { name: 'Claim links', shortLabel: 'Links', href: '/admin/claim-links', icon: Link2 },
            { name: 'Disputes', shortLabel: 'Disputes', href: '/admin/disputes', icon: AlertTriangle, countKey: 'openDisputes' },
            { name: 'Vote audit', shortLabel: 'Audit', href: '/admin/vote-audit', icon: ShieldAlert, countKey: 'openAuditCases' },
        ],
    },
    {
        id: 'directory',
        label: 'Directory',
        items: [
            { name: 'Businesses', shortLabel: 'Stores', href: '/admin/businesses', icon: Building2 },
            { name: 'Users', shortLabel: 'Users', href: '/admin/users', icon: Users },
        ],
    },
    {
        id: 'revenue',
        label: 'Revenue & Growth',
        items: [
            { name: 'Financials', shortLabel: 'Treasury', href: '/admin/financials', icon: DollarSign, countKey: 'pendingTransfers' },
            { name: 'Free-plan offers', shortLabel: 'Offers', href: '/admin/plan-offers', icon: Gift },
            { name: 'Verified draws', shortLabel: 'Draws', href: '/admin/draws', icon: Trophy },
            { name: 'Campaigns', shortLabel: 'Coupons', href: '/admin/campaigns', icon: Megaphone },
            { name: 'Loyalty health', shortLabel: 'Health', href: '/admin/loyalty-health', icon: Activity },
            { name: 'Reports', shortLabel: 'Reports', href: '/admin/reports', icon: BarChart3 },
        ],
    },
    {
        id: 'system',
        label: 'Configuration',
        items: [
            { name: 'Settings', shortLabel: 'Config', href: '/admin/settings', icon: Settings },
        ],
    },
];

export const ADMIN_NAV_ITEMS = ADMIN_NAV_GROUPS.flatMap((group) => group.items);

export function resolveAdminPath(href, isSubdomain) {
    if (!isSubdomain) return href;
    return href.replace(/^\/admin/, '') || '/';
}

export function isAdminNavItemActive(pathname, href, isSubdomain) {
    if (!pathname) return false;
    const targetPath = resolveAdminPath(href, isSubdomain);
    const isRoot = targetPath === '/' || targetPath === '/admin';
    if (isRoot) {
        return pathname === '/' || pathname === '/admin';
    }
    return pathname === targetPath || pathname.startsWith(`${targetPath}/`);
}
