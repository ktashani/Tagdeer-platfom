'use client';

import { usePathname } from 'next/navigation';
import AdminTopNav from '@/components/admin/AdminTopNav';
import AdminBottomNav from '@/components/admin/AdminBottomNav';
import AdminGuard from '@/components/admin/AdminGuard';
import ServiceWorkerRegister from '@/components/pwa/ServiceWorkerRegister';
import InstallPrompt from '@/components/pwa/InstallPrompt';

export default function AdminShell({ children }) {
    const pathname = usePathname();
    const isLogin = pathname === '/admin/login' || pathname === '/login';

    return (
        <div dir="ltr" className="min-h-screen bg-slate-900 text-slate-100 font-sans text-left overflow-x-clip">
            <ServiceWorkerRegister app="admin" />
            <AdminGuard>
                <AdminTopNav />
                <main className="p-3 sm:p-4 md:p-8 max-w-7xl mx-auto">
                    {children}
                </main>
                {!isLogin && <AdminBottomNav />}
                {!isLogin && <InstallPrompt app="admin" />}
            </AdminGuard>
        </div>
    );
}
