'use client';

import React, { useEffect, useState } from 'react';
import { Trophy, Star, Phone, User, Lock, CheckCircle2, Bell } from 'lucide-react';
import { DEFAULT_MIN_GADER_FOR_REWARDS } from '@/lib/couponEngine';

/**
 * MilestoneChecklist — shows the user's milestone progress toward
 * the Gader barrier and reward eligibility, using brand-aligned terminology.
 *
 * Every milestone listed here is paid once by claim_profile_milestones()
 * (migration 20261229000100), except the push opt-in, which the push
 * subscription itself pays. Amounts come from the server when it answers;
 * the numbers below are only what shows before it does.
 */
export const MILESTONES = [
    {
        key: 'phone_verified',
        icon: Phone,
        bonus: 25,
        labelEn: 'Verify Phone Number',
        labelAr: 'توثيق رقم الهاتف',
        check: (user) => !!user?.phone_verified
    },
    {
        key: 'push_notifications',
        icon: Bell,
        bonus: 25,
        labelEn: 'Turn on Device Notifications (once per account, active while on)',
        labelAr: 'تفعيل إشعارات الجهاز (مرة واحدة للحساب — تبقى طالما الإشعارات مفعّلة)',
        check: (user) => (user?.push_gader_awarded_amount || 0) > 0
    },
    {
        key: 'profile_complete',
        icon: User,
        bonus: 10,
        labelEn: 'Complete Profile (Name, City, Gender)',
        labelAr: 'أكمل ملفك الشخصي (الاسم، المدينة، الجنس)',
        check: (user) => !!(user?.full_name && user?.city && user?.gender)
    },
    {
        key: 'places_5',
        icon: Star,
        bonus: 5,
        labelEn: 'Rate 5 different places',
        labelAr: 'قيّم 5 أماكن مختلفة',
        check: () => false
    },
    {
        key: 'places_15',
        icon: Star,
        bonus: 10,
        labelEn: 'Rate 15 different places',
        labelAr: 'قيّم 15 مكاناً مختلفاً',
        check: () => false
    },
    {
        key: 'places_30',
        icon: Trophy,
        bonus: 15,
        labelEn: 'Rate 30 different places',
        labelAr: 'قيّم 30 مكاناً مختلفاً',
        check: () => false
    },
];

export function MilestoneChecklist({ user, lang = 'en', barrierProgress, supabase, setUser }) {
    const isRTL = lang === 'ar';
    // Server answer from claim_profile_milestones(): { milestones: [{key, bonus, met, paid}], newly_paid, places }
    const [server, setServer] = useState(null);
    const userId = user?.id;

    useEffect(() => {
        if (!supabase || !userId) return;
        let cancelled = false;
        (async () => {
            try {
                const { data, error } = await supabase.rpc('claim_profile_milestones');
                if (cancelled || error || !data || data.error) return;
                setServer(data);
                const gained = (data.newly_paid || []).reduce((sum, m) => sum + (Number(m.amount) || 0), 0);
                if (gained > 0 && typeof setUser === 'function') {
                    setUser(prev => prev ? {
                        ...prev,
                        gader: (prev.gader || 0) + gained,
                        ...(prev.gader_points != null ? { gader_points: prev.gader_points + gained } : {}),
                    } : prev);
                }
            } catch {
                // Keep the local view when the server can't be reached.
            }
        })();
        return () => { cancelled = true; };
    }, [supabase, userId, setUser]);

    const byKey = Object.fromEntries((server?.milestones || []).map(m => [m.key, m]));
    const rows = MILESTONES.map(m => {
        const s = byKey[m.key];
        return {
            ...m,
            bonus: s && Number.isFinite(Number(s.bonus)) ? Number(s.bonus) : m.bonus,
            completed: s ? !!(s.paid || s.met) : m.check(user),
        };
    });
    const completedCount = rows.filter(m => m.completed).length;
    const totalBonus = rows.filter(m => m.completed).reduce((sum, m) => sum + m.bonus, 0);
    const required = barrierProgress?.required || DEFAULT_MIN_GADER_FOR_REWARDS;

    return (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden mb-8">
            {/* Barrier Progress Header */}
            <div className="bg-gradient-to-r from-indigo-600 to-purple-600 p-6 text-white">
                <div className="flex justify-between items-start mb-3">
                    <div>
                        <h3 className="text-lg font-bold flex items-center gap-2">
                            <Trophy className="w-5 h-5 text-amber-300" />
                            {isRTL ? 'حاجز المكافآت' : 'Reward Barrier'}
                        </h3>
                        <p className="text-indigo-200 text-sm mt-1">
                            {isRTL
                                ? `اجمع ${required} قدر لتفتح المكافآت`
                                : `Collect ${required} Gader to unlock rewards`}
                        </p>
                    </div>
                    <div className="text-right">
                        <span className="text-3xl font-black text-amber-300">{barrierProgress?.current || 0}</span>
                        <span className="text-indigo-200 text-lg font-medium"> / {required}</span>
                    </div>
                </div>

                {/* Barrier progress bar */}
                <div className="relative h-4 bg-white/20 rounded-full overflow-hidden">
                    <div
                        className="absolute top-0 left-0 h-full bg-gradient-to-r from-amber-300 to-amber-400 transition-all duration-700 rounded-full"
                        style={{ width: `${barrierProgress?.percentage || 0}%` }}
                    />
                </div>

                {/* Status badges */}
                <div className="flex gap-3 mt-3">
                    <span className={`inline-flex items-center gap-1 text-xs font-semibold px-2 py-1 rounded-full ${
                        barrierProgress?.meetsBarrier ? 'bg-emerald-500/30 text-emerald-200' : 'bg-white/10 text-indigo-200'
                    }`}>
                        {barrierProgress?.meetsBarrier ? <CheckCircle2 className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                        {isRTL ? 'حاجز القدر' : 'Gader Barrier'}
                    </span>
                    <span className={`inline-flex items-center gap-1 text-xs font-semibold px-2 py-1 rounded-full ${
                        barrierProgress?.meetsPhone ? 'bg-emerald-500/30 text-emerald-200' : 'bg-white/10 text-indigo-200'
                    }`}>
                        {barrierProgress?.meetsPhone ? <CheckCircle2 className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                        {isRTL ? 'توثيق الهاتف' : 'Phone Verified'}
                    </span>
                </div>
            </div>

            {/* Milestone list */}
            <div className="p-6">
                <div className="flex justify-between items-center mb-4">
                    <h4 className="font-bold text-slate-700">
                        {isRTL ? 'الإنجازات' : 'Milestones'}
                    </h4>
                    <span className="text-xs font-semibold text-indigo-600 bg-indigo-50 px-2 py-1 rounded-full">
                        {completedCount}/{rows.length} • +{totalBonus} {isRTL ? 'قدر' : 'Gader'}
                    </span>
                </div>

                <div className="space-y-3">
                    {rows.map((milestone) => {
                        const completed = milestone.completed;
                        const Icon = milestone.icon;

                        return (
                            <div
                                key={milestone.key}
                                className={`flex items-center gap-3 p-3 rounded-xl transition-all ${
                                    completed
                                        ? 'bg-emerald-50 border border-emerald-100'
                                        : 'bg-slate-50 border border-slate-100'
                                }`}
                            >
                                <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                                    completed ? 'bg-emerald-500 text-white' : 'bg-slate-200 text-slate-400'
                                }`}>
                                    {completed ? <CheckCircle2 className="w-4 h-4" /> : <Icon className="w-4 h-4" />}
                                </div>
                                <span className={`flex-grow text-sm font-medium ${
                                    completed ? 'text-emerald-700 line-through' : 'text-slate-600'
                                }`}>
                                    {isRTL ? milestone.labelAr : milestone.labelEn}
                                </span>
                                <span className={`text-xs font-bold shrink-0 ${
                                    completed ? 'text-emerald-500' : 'text-amber-500'
                                }`}>
                                    +{milestone.bonus} {isRTL ? 'قدر' : 'Gader'}
                                </span>
                            </div>
                        );
                    })}
                </div>
            </div>
        </div>
    );
}
