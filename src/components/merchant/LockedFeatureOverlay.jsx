"use client";

import React from 'react';
import { Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useRouter } from "next/navigation";

export default function LockedFeatureOverlay({
    title = "Unlock Tagdeer Pro",
    description = "This feature is available on the Pro and Business plans.",
    icon: Icon = Lock
}) {
    const router = useRouter();
    return (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center p-6 text-center bg-slate-100/60 dark:bg-slate-900/60 backdrop-blur-[2px] rounded-xl border border-slate-200 dark:border-slate-800">
            <div className="w-12 h-12 bg-amber-100 dark:bg-amber-900/30 text-amber-600 rounded-full flex items-center justify-center mb-4 shadow-sm border border-amber-200 dark:border-amber-800">
                <Icon className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-2">{title}</h3>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-[250px] mb-6">
                {description}
            </p>
            <Button
                onClick={() => router.push('/merchant/settings?tab=subscription')}
                className="bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white border-0 shadow-lg shadow-amber-500/20"
            >
                Upgrade to Pro
            </Button>
        </div>
    );
}
