'use client';

import { useState, useEffect, useMemo } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { useTagdeer } from '@/context/TagdeerContext';
import { useActiveBusiness } from '@/context/providers/ActiveBusinessProvider';
import { supabase as defaultSupabase } from '@/lib/supabaseClient';

/**
 * Merchant Analytics Dashboard
 *
 * Displays weighted Gader Index, Tagdeer breakdown (recommend/complain),
 * verified consumer count, daily Migdar activity chart, and coupon performance.
 */
export default function AnalyticsPage() {
  const tagdeer = useTagdeer?.() || {};
  const activeBusinessCtx = useActiveBusiness?.() || {};
  const supabase = tagdeer.supabase || defaultSupabase;
  const activeBusiness = activeBusinessCtx.activeBusiness || null;

  const [business, setBusiness] = useState(activeBusiness);
  const [logs, setLogs] = useState([]);
  const [coupons, setCoupons] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState(null);
  const [period, setPeriod] = useState('30'); // days

  const activeBusinessId = activeBusiness?.id || null;

  useEffect(() => {
    let isCancelled = false;

    const fetchAnalytics = async () => {
      if (!supabase) {
        setLoading(false);
        return;
      }

      setLoading(true);
      setErrorMsg(null);

      try {
        let targetBiz = activeBusiness;

        if (!targetBiz) {
          const { data: { session } } = await supabase.auth.getSession();
          if (!session) {
            if (!isCancelled) setLoading(false);
            return;
          }

          const { data: biz, error: bizErr } = await supabase
            .from('businesses')
            .select('id, name, display_score, shadow_score')
            .eq('claimed_by', session.user.id)
            .limit(1)
            .maybeSingle();

          if (bizErr) throw bizErr;
          targetBiz = biz;
        }

        if (!targetBiz) {
          if (!isCancelled) {
            setBusiness(null);
            setLogs([]);
            setCoupons([]);
            setLoading(false);
          }
          return;
        }

        if (!isCancelled) setBusiness(targetBiz);

        const since = new Date();
        since.setDate(since.getDate() - parseInt(period, 10));
        const sinceIso = since.toISOString();

        // Fetch Tagdeer logs using canonical schema columns
        const [logsRes, couponsRes] = await Promise.all([
          supabase
            .from('logs')
            .select('id, interaction_type, reason_text, created_at, profile_id, weight, is_flagged')
            .eq('business_id', targetBiz.id)
            .gte('created_at', sinceIso)
            .order('created_at', { ascending: false }),
          supabase
            .from('user_coupons')
            .select('id, status, created_at, merchant_coupons!inner(business_id)')
            .eq('merchant_coupons.business_id', targetBiz.id)
            .gte('created_at', sinceIso),
        ]);

        if (logsRes.error) throw logsRes.error;
        if (couponsRes.error) throw couponsRes.error;

        if (!isCancelled) {
          setLogs(logsRes.data || []);
          setCoupons(couponsRes.data || []);
        }
      } catch (err) {
        console.error('[MerchantAnalytics] fetch error:', err);
        if (!isCancelled) {
          setErrorMsg(err.message || 'Failed to load analytics');
        }
      } finally {
        if (!isCancelled) setLoading(false);
      }
    };

    fetchAnalytics();
    return () => {
      isCancelled = true;
    };
  }, [period, activeBusinessId, supabase]);

  const stats = useMemo(() => {
    const validLogs = logs.filter((l) => !l.is_flagged);
    const recommends = validLogs.filter((l) => l.interaction_type === 'recommend');
    const complains = validLogs.filter((l) => l.interaction_type === 'complain');
    const verifiedCount = validLogs.filter((l) => Boolean(l.profile_id)).length;
    const totalValid = recommends.length + complains.length;

    const weightedRec = recommends.reduce((sum, l) => sum + Number(l.weight || 1), 0);
    const weightedComp = complains.reduce((sum, l) => sum + Number(l.weight || 1), 0);
    const weightedTotal = weightedRec + weightedComp;
    const gaderIndex =
      weightedTotal === 0
        ? (business?.display_score ?? business?.shadow_score ?? 50)
        : Math.round((weightedRec / weightedTotal) * 100);

    const couponRedeemed = coupons.filter((c) => c.status === 'REDEEMED').length;
    const couponTotal = coupons.length;

    // Daily Migdar breakdown (chronological)
    const dailyMap = {};
    [...validLogs].reverse().forEach((log) => {
      const day = new Date(log.created_at).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
      });
      if (!dailyMap[day]) dailyMap[day] = { day, recommend: 0, complain: 0 };
      if (log.interaction_type === 'recommend') dailyMap[day].recommend += 1;
      else if (log.interaction_type === 'complain') dailyMap[day].complain += 1;
    });
    const dailyData = Object.values(dailyMap).slice(-14);

    return {
      recommends,
      complains,
      verifiedCount,
      totalValid,
      gaderIndex,
      couponRedeemed,
      couponTotal,
      dailyData,
    };
  }, [logs, coupons, business]);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="animate-spin rounded-full h-8 w-8 border-2 border-emerald-600 border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            تحليلات {business?.name || 'النشاط التجاري'}
          </h1>
          <p className="text-sm text-slate-500">
            مؤشر القَدْر ومقدار التقديرات خلال الفترة المحددة
          </p>
        </div>
        <div className="flex gap-1 bg-slate-100 rounded-lg p-1">
          {[
            { value: '7', label: '7 أيام' },
            { value: '30', label: '30 يوم' },
            { value: '90', label: '90 يوم' },
          ].map((opt) => (
            <button
              key={opt.value}
              onClick={() => setPeriod(opt.value)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all ${
                period === opt.value
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {errorMsg && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-4 text-sm">
          تعذر تحميل بعض بيانات التحليلات: {errorMsg}
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <KPICard
          label="مؤشر القَدْر"
          value={`${stats.gaderIndex}%`}
          icon="⚡"
          color={stats.gaderIndex >= 70 ? 'emerald' : stats.gaderIndex >= 40 ? 'amber' : 'red'}
        />
        <KPICard label="إجمالي التقديرات" value={stats.totalValid} icon="📊" color="blue" />
        <KPICard label="أنصح به" value={stats.recommends.length} icon="👍" color="emerald" />
        <KPICard label="لا أنصح به" value={stats.complains.length} icon="👎" color="red" />
        <KPICard label="تقديرات موثقة" value={stats.verifiedCount} icon="✓" color="indigo" />
      </div>

      {/* Activity Chart */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
        <h2 className="text-lg font-bold text-slate-900 mb-4">مقدار النشاط اليومي</h2>
        {stats.dailyData.length === 0 ? (
          <div className="text-center text-slate-400 py-8">
            <div className="text-3xl mb-2">📈</div>
            <p>لا يوجد نشاط في هذه الفترة</p>
          </div>
        ) : (
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.dailyData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip />
                <Bar dataKey="recommend" name="أنصح به" stackId="a" fill="#10b981" radius={[0, 0, 0, 0]} />
                <Bar dataKey="complain" name="لا أنصح به" stackId="a" fill="#f43f5e" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
        <div className="flex items-center gap-4 mt-3 text-xs text-slate-500">
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded bg-emerald-500 inline-block" /> أنصح به
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded bg-rose-500 inline-block" /> لا أنصح به
          </span>
        </div>
      </div>

      {/* Two-column: Coupons + Recent Feedback */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Coupon Performance */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
          <h2 className="text-lg font-bold text-slate-900 mb-4">أداء الكوبونات</h2>
          <div className="grid grid-cols-2 gap-4 mb-4">
            <div className="bg-emerald-50 rounded-xl p-4 text-center">
              <p className="text-2xl font-bold text-emerald-700">{stats.couponTotal}</p>
              <p className="text-xs text-emerald-700 mt-1">إجمالي الكوبونات الممنوحة</p>
            </div>
            <div className="bg-emerald-50 rounded-xl p-4 text-center">
              <p className="text-2xl font-bold text-emerald-700">{stats.couponRedeemed}</p>
              <p className="text-xs text-emerald-600 mt-1">تم استخدامها</p>
            </div>
          </div>
          {stats.couponTotal > 0 && (
            <div className="w-full bg-slate-100 rounded-full h-3 overflow-hidden">
              <div
                className="bg-gradient-to-r from-emerald-400 to-emerald-500 h-3 rounded-full transition-all duration-500"
                style={{ width: `${(stats.couponRedeemed / stats.couponTotal) * 100}%` }}
              />
            </div>
          )}
          <p className="text-xs text-slate-400 mt-2 text-center">
            نسبة الاستخدام:{' '}
            {stats.couponTotal > 0
              ? Math.round((stats.couponRedeemed / stats.couponTotal) * 100)
              : 0}
            %
          </p>
        </div>

        {/* Recent Tagdeer */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
          <h2 className="text-lg font-bold text-slate-900 mb-4">أحدث التقديرات</h2>
          {logs.length === 0 ? (
            <div className="text-center text-slate-400 py-6">
              <p>لا توجد تقديرات في هذه الفترة</p>
            </div>
          ) : (
            <div className="space-y-3 max-h-64 overflow-y-auto">
              {logs.slice(0, 8).map((log) => (
                <div key={log.id} className="flex items-start gap-2">
                  <span
                    className={`text-sm mt-0.5 ${
                      log.interaction_type === 'recommend' ? 'text-emerald-500' : 'text-red-500'
                    }`}
                  >
                    {log.interaction_type === 'recommend' ? '👍' : '👎'}
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-slate-700 truncate">
                      {log.reason_text ||
                        (log.interaction_type === 'recommend' ? 'أنصح به' : 'لا أنصح به')}
                    </p>
                    <span className="text-xs text-slate-400">
                      {new Date(log.created_at).toLocaleDateString('ar-LY', {
                        month: 'short',
                        day: 'numeric',
                      })}
                      {log.profile_id && ' ✓'}
                      {log.weight ? ` • ${log.weight}x` : ''}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function KPICard({ label, value, icon, color }) {
  const colors = {
    emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    red: 'bg-red-50 text-red-700 border-red-200',
    amber: 'bg-amber-50 text-amber-700 border-amber-200',
    blue: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    indigo: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  };
  return (
    <div className={`rounded-2xl border p-4 ${colors[color] || colors.blue}`}>
      <div className="flex items-center justify-between mb-2">
        <span className="text-lg">{icon}</span>
      </div>
      <div className="text-2xl font-bold">{value}</div>
      <div className="text-xs font-medium mt-1 opacity-80">{label}</div>
    </div>
  );
}
