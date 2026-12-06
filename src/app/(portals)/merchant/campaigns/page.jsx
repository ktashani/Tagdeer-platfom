'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Loader2, Ticket } from 'lucide-react';

/**
 * Legacy /merchant/campaigns route consolidated into the live
 * Coupon Command Center (/coupons on merchant subdomain, /merchant/coupons locally).
 */
export default function CampaignsRedirectPage() {
  const router = useRouter();
  const pathname = usePathname();
  const targetPath = pathname?.startsWith('/merchant') ? '/merchant/coupons' : '/coupons';

  useEffect(() => {
    router.replace(targetPath);
  }, [router, targetPath]);

  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] text-center space-y-4 p-6">
      <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
      <h1 className="text-lg font-bold text-slate-900">
        جاري التحويل إلى مركز حملات الكوبونات...
      </h1>
      <p className="text-sm text-slate-500 max-w-md">
        تم دمج حملات التجار في مركز الكوبونات الموحد لإدارة العروض والحصص من مكان واحد.
      </p>
      <Link
        href={targetPath}
        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 transition-colors"
      >
        <Ticket className="w-4 h-4" />
        الانتقال إلى الكوبونات
      </Link>
    </div>
  );
}
