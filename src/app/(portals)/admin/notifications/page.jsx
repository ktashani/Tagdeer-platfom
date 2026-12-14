'use client';

import React, { useEffect, useState, useCallback } from 'react';
import {
    Bell,
    Send,
    Users,
    Smartphone,
    Store,
    Filter,
    Search,
    CheckCircle2,
    AlertCircle,
    Loader2,
    RotateCcw,
    Clock,
    Link2,
    UserCheck,
} from 'lucide-react';
import { Switch } from '@/components/ui/switch';

const TIERS = ['Guest', 'Bronze', 'Silver', 'Gold', 'VIP'];
const PLANS = ['all', 'Free', 'Pro', 'Enterprise'];
const URL_PRESETS = [
    { label: 'Notifications (default)', value: '' },
    { label: 'Discover (/discover)', value: '/discover' },
    { label: 'Wallet (/wallet)', value: '/wallet' },
    { label: 'Libya Guides (/guides)', value: '/guides' },
    { label: 'Profile (/profile)', value: '/profile' },
    { label: 'Merchant Dashboard (/dashboard)', value: '/dashboard' },
    { label: 'Merchant Coupons (/coupons)', value: '/coupons' },
];

const INITIAL_FILTERS = {
    audience: 'all',
    pushOnly: true,
    app: 'any',
    cities: [],
    gender: 'all',
    minAge: '',
    maxAge: '',
    tiers: [],
    minGader: '',
    maxGader: '',
    phoneVerified: 'all',
    merchantCategories: [],
    merchantRegions: [],
    merchantPlan: 'all',
    specificProfileId: null,
};

function summarizeFilters(f = {}) {
    if (f.specificProfileId) return 'Direct single user';
    const parts = [];
    if (f.audience && f.audience !== 'all') parts.push(f.audience);
    if (f.pushOnly) parts.push('push-only');
    if (f.app && f.app !== 'any') parts.push(`${f.app} app`);
    if (Array.isArray(f.cities) && f.cities.length) parts.push(`cities: ${f.cities.join(', ')}`);
    if (f.gender && f.gender !== 'all') parts.push(f.gender);
    if (f.minAge || f.maxAge) parts.push(`age ${f.minAge || '0'}–${f.maxAge || '∞'}`);
    if (Array.isArray(f.tiers) && f.tiers.length) parts.push(`tiers: ${f.tiers.join(', ')}`);
    if (f.phoneVerified && f.phoneVerified !== 'all') parts.push(f.phoneVerified);
    if (Array.isArray(f.merchantCategories) && f.merchantCategories.length) {
        parts.push(`biz: ${f.merchantCategories.join(', ')}`);
    }
    if (f.merchantPlan && f.merchantPlan !== 'all') parts.push(`plan: ${f.merchantPlan}`);
    return parts.length > 0 ? parts.join(' · ') : 'All active users';
}

export default function AdminNotificationsPage() {
    const [loadingMeta, setLoadingMeta] = useState(true);
    const [stats, setStats] = useState({
        totalSubscribedUsers: 0,
        publicDevices: 0,
        merchantDevices: 0,
        broadcastsSent: 0,
    });
    const [options, setOptions] = useState({
        cities: ['Tripoli', 'Benghazi', 'Misrata'],
        merchantCategories: [],
        merchantRegions: [],
    });
    const [history, setHistory] = useState([]);

    const [mode, setMode] = useState('segment'); // 'segment' | 'single'
    const [filters, setFilters] = useState(INITIAL_FILTERS);
    const [selectedUser, setSelectedUser] = useState(null);
    const [userQuery, setUserQuery] = useState('');
    const [userResults, setUserResults] = useState([]);
    const [searchingUsers, setSearchingUsers] = useState(false);

    const [preview, setPreview] = useState({
        loading: false,
        matchedUsers: 0,
        pushReachableUsers: 0,
        pushDevices: 0,
        publicDevices: 0,
        merchantDevices: 0,
    });

    const [title, setTitle] = useState('');
    const [message, setMessage] = useState('');
    const [targetUrl, setTargetUrl] = useState('');
    const [confirming, setConfirming] = useState(false);
    const [sending, setSending] = useState(false);
    const [feedback, setFeedback] = useState(null); // { type: 'success' | 'error', text: string }

    const loadMetadata = useCallback(async () => {
        setLoadingMeta(true);
        try {
            const res = await fetch('/api/admin/notifications', { credentials: 'include' });
            if (res.ok) {
                const data = await res.json();
                if (data.stats) setStats(data.stats);
                if (data.options) setOptions(data.options);
                if (Array.isArray(data.history)) setHistory(data.history);
            }
        } catch (err) {
            console.error('Failed to load broadcast metadata:', err);
        } finally {
            setLoadingMeta(false);
        }
    }, []);

    useEffect(() => {
        loadMetadata();
    }, [loadMetadata]);

    // Debounced live audience preview
    useEffect(() => {
        if (mode === 'single' && !filters.specificProfileId) {
            setPreview({
                loading: false,
                matchedUsers: 0,
                pushReachableUsers: 0,
                pushDevices: 0,
                publicDevices: 0,
                merchantDevices: 0,
            });
            return;
        }

        const timer = setTimeout(async () => {
            setPreview((prev) => ({ ...prev, loading: true }));
            try {
                const res = await fetch('/api/admin/notifications/preview', {
                    method: 'POST',
                    credentials: 'include',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ filters }),
                });
                if (res.ok) {
                    const data = await res.json();
                    setPreview({ loading: false, ...data });
                } else {
                    setPreview((prev) => ({ ...prev, loading: false }));
                }
            } catch {
                setPreview((prev) => ({ ...prev, loading: false }));
            }
        }, 250);

        return () => clearTimeout(timer);
    }, [filters, mode]);

    // Debounced single-user search
    useEffect(() => {
        if (mode !== 'single' || userQuery.trim().length < 2) {
            setUserResults([]);
            return;
        }
        const timer = setTimeout(async () => {
            setSearchingUsers(true);
            try {
                const res = await fetch(
                    `/api/admin/notifications?q=${encodeURIComponent(userQuery.trim())}`,
                    { credentials: 'include' }
                );
                if (res.ok) {
                    const data = await res.json();
                    setUserResults(data.users || []);
                }
            } finally {
                setSearchingUsers(false);
            }
        }, 250);
        return () => clearTimeout(timer);
    }, [mode, userQuery]);

    const toggleArrayFilter = (key, value) => {
        setConfirming(false);
        setFilters((prev) => {
            const list = prev[key] || [];
            const exists = list.includes(value);
            return {
                ...prev,
                [key]: exists ? list.filter((item) => item !== value) : [...list, value],
            };
        });
    };

    const updateFilter = (key, value) => {
        setConfirming(false);
        setFilters((prev) => ({ ...prev, [key]: value }));
    };

    const handleResetFilters = () => {
        setConfirming(false);
        setSelectedUser(null);
        setUserQuery('');
        setUserResults([]);
        setFilters(INITIAL_FILTERS);
    };

    const handleSwitchMode = (nextMode) => {
        setMode(nextMode);
        setConfirming(false);
        if (nextMode === 'segment') {
            setSelectedUser(null);
            setFilters((prev) => ({ ...prev, specificProfileId: null }));
        } else {
            setFilters({ ...INITIAL_FILTERS, specificProfileId: selectedUser?.id || null });
        }
    };

    const handleSend = async () => {
        if (sending) return;
        setFeedback(null);
        setSending(true);
        try {
            const res = await fetch('/api/admin/notifications/send', {
                method: 'POST',
                credentials: 'include',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    title: title.trim(),
                    message: message.trim(),
                    targetUrl: targetUrl.trim() || null,
                    filters,
                }),
            });
            const data = await res.json();
            if (!res.ok) {
                setFeedback({ type: 'error', text: data.error || 'Failed to send broadcast.' });
                setConfirming(false);
                return;
            }

            setFeedback({
                type: 'success',
                text: `Broadcast sent to ${data.matchedUsers} user(s) (${data.pushDevices} active push device(s)).`,
            });
            setTitle('');
            setMessage('');
            setTargetUrl('');
            setConfirming(false);
            loadMetadata();
        } catch {
            setFeedback({ type: 'error', text: 'Network error while sending broadcast.' });
        } finally {
            setSending(false);
        }
    };

    const canSubmit =
        title.trim().length >= 2 &&
        message.trim().length >= 2 &&
        preview.matchedUsers > 0 &&
        !preview.loading &&
        !sending;

    return (
        <div className="space-y-6">
            {/* Page Header */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                    <h1 className="text-2xl md:text-3xl font-black text-white flex items-center gap-3">
                        <Send className="w-7 h-7 text-emerald-400" />
                        Push Broadcasts & User Targeting
                    </h1>
                    <p className="text-slate-400 text-sm mt-1">
                        Classify users by demographics, Gader tier, verification, or merchant specs and dispatch targeted in-app + Web Push notifications.
                    </p>
                </div>
                <button
                    type="button"
                    onClick={handleResetFilters}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-medium border border-slate-700 transition-colors self-start"
                >
                    <RotateCcw className="w-4 h-4" />
                    Reset Filters
                </button>
            </div>

            {/* KPI Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-slate-800/70 border border-slate-700/70 rounded-xl p-4">
                    <div className="flex items-center gap-2 text-slate-400 text-xs font-semibold uppercase">
                        <Users className="w-4 h-4 text-emerald-400" />
                        Push Subscribers
                    </div>
                    <p className="text-2xl font-black text-white mt-2">
                        {loadingMeta ? '—' : stats.totalSubscribedUsers}
                    </p>
                </div>
                <div className="bg-slate-800/70 border border-slate-700/70 rounded-xl p-4">
                    <div className="flex items-center gap-2 text-slate-400 text-xs font-semibold uppercase">
                        <Smartphone className="w-4 h-4 text-sky-400" />
                        Public App Devices
                    </div>
                    <p className="text-2xl font-black text-white mt-2">
                        {loadingMeta ? '—' : stats.publicDevices}
                    </p>
                </div>
                <div className="bg-slate-800/70 border border-slate-700/70 rounded-xl p-4">
                    <div className="flex items-center gap-2 text-slate-400 text-xs font-semibold uppercase">
                        <Store className="w-4 h-4 text-amber-400" />
                        Merchant App Devices
                    </div>
                    <p className="text-2xl font-black text-white mt-2">
                        {loadingMeta ? '—' : stats.merchantDevices}
                    </p>
                </div>
                <div className="bg-slate-800/70 border border-slate-700/70 rounded-xl p-4">
                    <div className="flex items-center gap-2 text-slate-400 text-xs font-semibold uppercase">
                        <Bell className="w-4 h-4 text-purple-400" />
                        Broadcasts Sent
                    </div>
                    <p className="text-2xl font-black text-white mt-2">
                        {loadingMeta ? '—' : stats.broadcastsSent}
                    </p>
                </div>
            </div>

            {/* Main Grid: Classification Filters + Composer */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Left Column: Audience Classification */}
                <div className="lg:col-span-7 bg-slate-800/60 border border-slate-700/80 rounded-2xl p-6 space-y-6">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-700/80 pb-4">
                        <h2 className="text-lg font-bold text-white flex items-center gap-2">
                            <Filter className="w-5 h-5 text-emerald-400" />
                            Target Audience Classification
                        </h2>
                        <div className="inline-flex bg-slate-900 p-1 rounded-lg border border-slate-700">
                            <button
                                type="button"
                                onClick={() => handleSwitchMode('segment')}
                                className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors ${
                                    mode === 'segment'
                                        ? 'bg-emerald-600 text-white'
                                        : 'text-slate-400 hover:text-white'
                                }`}
                            >
                                By User Specs
                            </button>
                            <button
                                type="button"
                                onClick={() => handleSwitchMode('single')}
                                className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors ${
                                    mode === 'single'
                                        ? 'bg-emerald-600 text-white'
                                        : 'text-slate-400 hover:text-white'
                                }`}
                            >
                                Single User (Test)
                            </button>
                        </div>
                    </div>

                    {mode === 'single' ? (
                        <div className="space-y-4">
                            <div>
                                <label className="block text-xs font-semibold text-slate-300 mb-2">
                                    Search user by name, phone, or email
                                </label>
                                <div className="relative">
                                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                                    <input
                                        type="text"
                                        value={userQuery}
                                        onChange={(e) => setUserQuery(e.target.value)}
                                        placeholder="e.g. Ahmed, +21891..., user@email.com"
                                        className="w-full pl-9 pr-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                                    />
                                </div>
                            </div>

                            {selectedUser && (
                                <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/40 flex items-center justify-between gap-3">
                                    <div>
                                        <p className="text-sm font-bold text-emerald-300 flex items-center gap-2">
                                            <UserCheck className="w-4 h-4" />
                                            {selectedUser.full_name || 'Unnamed User'}
                                        </p>
                                        <p className="text-xs text-slate-300 mt-0.5">
                                            {selectedUser.role} · {selectedUser.city || 'No city'} · {selectedUser.vip_tier || 'Guest'} ({selectedUser.gader_points || 0} Gader) · {selectedUser.push_devices} push device(s)
                                        </p>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setSelectedUser(null);
                                            updateFilter('specificProfileId', null);
                                        }}
                                        className="text-xs text-slate-300 hover:text-white underline"
                                    >
                                        Clear
                                    </button>
                                </div>
                            )}

                            {searchingUsers && (
                                <div className="flex items-center gap-2 text-xs text-slate-400">
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" /> Searching users...
                                </div>
                            )}

                            {userResults.length > 0 && (
                                <div className="space-y-2 max-h-64 overflow-y-auto">
                                    {userResults.map((u) => (
                                        <button
                                            key={u.id}
                                            type="button"
                                            onClick={() => {
                                                setSelectedUser(u);
                                                setFilters({ ...INITIAL_FILTERS, specificProfileId: u.id });
                                                setConfirming(false);
                                            }}
                                            className={`w-full text-left p-3 rounded-xl border transition-colors ${
                                                selectedUser?.id === u.id
                                                    ? 'bg-emerald-500/15 border-emerald-500'
                                                    : 'bg-slate-900/70 border-slate-700 hover:border-slate-500'
                                            }`}
                                        >
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="text-sm font-semibold text-white">
                                                    {u.full_name || u.email || u.phone || u.id.slice(0, 8)}
                                                </span>
                                                <span
                                                    className={`text-xs px-2 py-0.5 rounded-full font-semibold ${
                                                        u.push_devices > 0
                                                            ? 'bg-emerald-500/20 text-emerald-300'
                                                            : 'bg-slate-700 text-slate-400'
                                                    }`}
                                                >
                                                    {u.push_devices} push device{u.push_devices === 1 ? '' : 's'}
                                                </span>
                                            </div>
                                            <p className="text-xs text-slate-400 mt-1">
                                                {u.role} · {u.phone || u.email || '—'} · {u.city || 'No city'} · {u.gader_points || 0} Gader
                                            </p>
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                    ) : (
                        <div className="space-y-5">
                            {/* Role & App */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs font-semibold text-slate-300 mb-2">
                                        User Type
                                    </label>
                                    <div className="grid grid-cols-3 gap-1.5">
                                        {[
                                            { id: 'all', label: 'All' },
                                            { id: 'consumers', label: 'Consumers' },
                                            { id: 'merchants', label: 'Merchants' },
                                        ].map((item) => (
                                            <button
                                                key={item.id}
                                                type="button"
                                                onClick={() => updateFilter('audience', item.id)}
                                                className={`py-2 px-2 rounded-lg text-xs font-bold border transition-colors ${
                                                    filters.audience === item.id
                                                        ? 'bg-emerald-600 border-emerald-500 text-white'
                                                        : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
                                                }`}
                                            >
                                                {item.label}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div>
                                    <label className="block text-xs font-semibold text-slate-300 mb-2">
                                        Installed PWA App
                                    </label>
                                    <div className="grid grid-cols-3 gap-1.5">
                                        {[
                                            { id: 'any', label: 'Any' },
                                            { id: 'public', label: 'Public' },
                                            { id: 'merchant', label: 'Merchant' },
                                        ].map((item) => (
                                            <button
                                                key={item.id}
                                                type="button"
                                                onClick={() => updateFilter('app', item.id)}
                                                className={`py-2 px-2 rounded-lg text-xs font-bold border transition-colors ${
                                                    filters.app === item.id
                                                        ? 'bg-emerald-600 border-emerald-500 text-white'
                                                        : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
                                                }`}
                                            >
                                                {item.label}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            </div>

                            {/* Push-only switch */}
                            <div className="flex items-center justify-between gap-4 p-3.5 rounded-xl bg-slate-900/70 border border-slate-700">
                                <div>
                                    <p className="text-sm font-semibold text-white">
                                        Push-subscribed devices only
                                    </p>
                                    <p className="text-xs text-slate-400">
                                        Turn off to also send in-app alerts to matching users who haven&apos;t enabled device push yet.
                                    </p>
                                </div>
                                <Switch
                                    checked={filters.pushOnly}
                                    aria-label="Push-subscribed devices only"
                                    onCheckedChange={(checked) => updateFilter('pushOnly', checked)}
                                />
                            </div>

                            {/* Cities */}
                            <div>
                                <label className="block text-xs font-semibold text-slate-300 mb-2">
                                    City (leave empty for all cities)
                                </label>
                                <div className="flex flex-wrap gap-2">
                                    {options.cities.map((city) => {
                                        const active = filters.cities.includes(city);
                                        return (
                                            <button
                                                key={city}
                                                type="button"
                                                onClick={() => toggleArrayFilter('cities', city)}
                                                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                                                    active
                                                        ? 'bg-emerald-600/20 border-emerald-500 text-emerald-300'
                                                        : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
                                                }`}
                                            >
                                                {city}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* Demographics: Gender, Age, Verification */}
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                <div>
                                    <label className="block text-xs font-semibold text-slate-300 mb-2">
                                        Gender
                                    </label>
                                    <select
                                        value={filters.gender}
                                        onChange={(e) => updateFilter('gender', e.target.value)}
                                        className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white"
                                    >
                                        <option value="all">All</option>
                                        <option value="male">Male</option>
                                        <option value="female">Female</option>
                                    </select>
                                </div>

                                <div>
                                    <label className="block text-xs font-semibold text-slate-300 mb-2">
                                        Age Range
                                    </label>
                                    <div className="flex items-center gap-2">
                                        <input
                                            type="number"
                                            min="13"
                                            max="100"
                                            placeholder="Min"
                                            value={filters.minAge}
                                            onChange={(e) => updateFilter('minAge', e.target.value)}
                                            className="w-full px-2.5 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white"
                                        />
                                        <span className="text-slate-500 text-xs">–</span>
                                        <input
                                            type="number"
                                            min="13"
                                            max="100"
                                            placeholder="Max"
                                            value={filters.maxAge}
                                            onChange={(e) => updateFilter('maxAge', e.target.value)}
                                            className="w-full px-2.5 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white"
                                        />
                                    </div>
                                </div>

                                <div>
                                    <label className="block text-xs font-semibold text-slate-300 mb-2">
                                        Phone Verification
                                    </label>
                                    <select
                                        value={filters.phoneVerified}
                                        onChange={(e) => updateFilter('phoneVerified', e.target.value)}
                                        className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white"
                                    >
                                        <option value="all">All</option>
                                        <option value="verified">Phone Verified Only</option>
                                        <option value="unverified">Unverified Only</option>
                                    </select>
                                </div>
                            </div>

                            {/* Gader Tier & Gader Range */}
                            <div className="space-y-3">
                                <div>
                                    <label className="block text-xs font-semibold text-slate-300 mb-2">
                                        Gader Tier (leave empty for all tiers)
                                    </label>
                                    <div className="flex flex-wrap gap-2">
                                        {TIERS.map((tier) => {
                                            const active = filters.tiers.includes(tier);
                                            return (
                                                <button
                                                    key={tier}
                                                    type="button"
                                                    onClick={() => toggleArrayFilter('tiers', tier)}
                                                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                                                        active
                                                            ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                                                            : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
                                                    }`}
                                                >
                                                    {tier}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                                            Min Gader
                                        </label>
                                        <input
                                            type="number"
                                            min="0"
                                            placeholder="e.g. 200"
                                            value={filters.minGader}
                                            onChange={(e) => updateFilter('minGader', e.target.value)}
                                            className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                                            Max Gader
                                        </label>
                                        <input
                                            type="number"
                                            min="0"
                                            placeholder="e.g. 5000"
                                            value={filters.maxGader}
                                            onChange={(e) => updateFilter('maxGader', e.target.value)}
                                            className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white"
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* Merchant Specs */}
                            {filters.audience !== 'consumers' && (
                                <div className="pt-4 border-t border-slate-700/80 space-y-4">
                                    <p className="text-xs font-bold text-amber-400 uppercase tracking-wider">
                                        Merchant Classification Specs
                                    </p>

                                    <div>
                                        <label className="block text-xs font-semibold text-slate-300 mb-2">
                                            Subscription Plan
                                        </label>
                                        <div className="flex flex-wrap gap-2">
                                            {PLANS.map((plan) => (
                                                <button
                                                    key={plan}
                                                    type="button"
                                                    onClick={() => updateFilter('merchantPlan', plan)}
                                                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                                                        filters.merchantPlan === plan
                                                            ? 'bg-emerald-600/20 border-emerald-500 text-emerald-300'
                                                            : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
                                                    }`}
                                                >
                                                    {plan === 'all' ? 'All Plans' : plan}
                                                </button>
                                            ))}
                                        </div>
                                    </div>

                                    {options.merchantCategories.length > 0 && (
                                        <div>
                                            <label className="block text-xs font-semibold text-slate-300 mb-2">
                                                Business Category
                                            </label>
                                            <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                                                {options.merchantCategories.map((cat) => {
                                                    const active = filters.merchantCategories.includes(cat);
                                                    return (
                                                        <button
                                                            key={cat}
                                                            type="button"
                                                            onClick={() => toggleArrayFilter('merchantCategories', cat)}
                                                            className={`px-2.5 py-1 rounded-md text-xs border transition-colors ${
                                                                active
                                                                    ? 'bg-emerald-600/20 border-emerald-500 text-emerald-300'
                                                                    : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
                                                            }`}
                                                        >
                                                            {cat}
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* Right Column: Live Reach + Message Composer */}
                <div className="lg:col-span-5 space-y-6">
                    {/* Live Audience Reach Preview */}
                    <div
                        data-testid="broadcast-audience-preview"
                        className="bg-gradient-to-br from-emerald-950/70 to-slate-800/90 border border-emerald-500/40 rounded-2xl p-5"
                    >
                        <div className="flex items-center justify-between mb-3">
                            <span className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                                Live Audience Preview
                            </span>
                            {preview.loading && <Loader2 className="w-4 h-4 animate-spin text-emerald-400" />}
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <div className="bg-slate-900/70 rounded-xl p-3 border border-slate-700/70">
                                <p className="text-xs text-slate-400">Matched Users</p>
                                <p className="text-2xl font-black text-white mt-0.5">{preview.matchedUsers}</p>
                            </div>
                            <div className="bg-slate-900/70 rounded-xl p-3 border border-slate-700/70">
                                <p className="text-xs text-slate-400">Active Push Devices</p>
                                <p className="text-2xl font-black text-emerald-400 mt-0.5">{preview.pushDevices}</p>
                                <p className="text-[11px] text-slate-400 mt-0.5">
                                    {preview.publicDevices} public · {preview.merchantDevices} merchant
                                </p>
                            </div>
                        </div>
                    </div>

                    {/* Composer Card */}
                    <div className="bg-slate-800/60 border border-slate-700/80 rounded-2xl p-6 space-y-4">
                        <h2 className="text-lg font-bold text-white flex items-center gap-2">
                            <Bell className="w-5 h-5 text-emerald-400" />
                            Compose Notification
                        </h2>

                        {feedback && (
                            <div
                                className={`p-3.5 rounded-xl border text-sm flex items-start gap-2.5 ${
                                    feedback.type === 'success'
                                        ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                                        : 'bg-rose-500/15 border-rose-500/40 text-rose-200'
                                }`}
                            >
                                {feedback.type === 'success' ? (
                                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                                ) : (
                                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                                )}
                                <span>{feedback.text}</span>
                            </div>
                        )}

                        <div>
                            <div className="flex justify-between items-center mb-1.5">
                                <label htmlFor="broadcast-title" className="text-xs font-semibold text-slate-300">
                                    Notification Title (AR / EN)
                                </label>
                                <span className="text-[11px] text-slate-400">{title.length}/120</span>
                            </div>
                            <input
                                id="broadcast-title"
                                type="text"
                                dir="auto"
                                maxLength={120}
                                value={title}
                                onChange={(e) => {
                                    setTitle(e.target.value);
                                    setConfirming(false);
                                }}
                                placeholder="مثال: 🎁 عروض جديدة في طرابلس هذا الأسبوع!"
                                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                            />
                        </div>

                        <div>
                            <div className="flex justify-between items-center mb-1.5">
                                <label htmlFor="broadcast-message" className="text-xs font-semibold text-slate-300">
                                    Message Body
                                </label>
                                <span className="text-[11px] text-slate-400">{message.length}/400</span>
                            </div>
                            <textarea
                                id="broadcast-message"
                                rows={4}
                                dir="auto"
                                maxLength={400}
                                value={message}
                                onChange={(e) => {
                                    setMessage(e.target.value);
                                    setConfirming(false);
                                }}
                                placeholder="اكتب نص الإشعار الذي سيظهر على شاشة هاتف المستخدم..."
                                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 resize-none"
                            />
                        </div>

                        <div>
                            <label htmlFor="broadcast-url" className="text-xs font-semibold text-slate-300 flex items-center gap-1.5 mb-1.5">
                                <Link2 className="w-3.5 h-3.5 text-emerald-400" />
                                Tap Destination (optional internal link)
                            </label>
                            <div className="flex flex-wrap gap-1.5 mb-2">
                                {URL_PRESETS.map((preset) => (
                                    <button
                                        key={preset.label}
                                        type="button"
                                        onClick={() => setTargetUrl(preset.value)}
                                        className={`px-2 py-1 rounded-md text-[11px] font-medium border transition-colors ${
                                            targetUrl === preset.value
                                                ? 'bg-emerald-600/20 border-emerald-500 text-emerald-300'
                                                : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-white'
                                        }`}
                                    >
                                        {preset.label}
                                    </button>
                                ))}
                            </div>
                            <input
                                id="broadcast-url"
                                type="text"
                                value={targetUrl}
                                onChange={(e) => setTargetUrl(e.target.value)}
                                placeholder="/discover or /wallet (leave blank for /notifications)"
                                className="w-full px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs font-mono text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                            />
                        </div>

                        {!confirming ? (
                            <button
                                type="button"
                                disabled={!canSubmit}
                                onClick={() => setConfirming(true)}
                                className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                                <Send className="w-4 h-4" />
                                Review & Send to {preview.matchedUsers} User{preview.matchedUsers === 1 ? '' : 's'}
                            </button>
                        ) : (
                            <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-400/50 space-y-3">
                                <p className="text-xs text-amber-200 leading-relaxed">
                                    Confirm sending <strong>&ldquo;{title.trim()}&rdquo;</strong> to{' '}
                                    <strong>{preview.matchedUsers}</strong> matched user(s) ({preview.pushDevices} active push device(s))?
                                </p>
                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        disabled={sending}
                                        onClick={handleSend}
                                        className="flex-1 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-2 disabled:opacity-60"
                                    >
                                        {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                                        Confirm & Push Now
                                    </button>
                                    <button
                                        type="button"
                                        disabled={sending}
                                        onClick={() => setConfirming(false)}
                                        className="px-4 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold"
                                    >
                                        Cancel
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Broadcast History */}
            <div className="bg-slate-800/60 border border-slate-700/80 rounded-2xl p-6">
                <h2 className="text-lg font-bold text-white flex items-center gap-2 mb-4">
                    <Clock className="w-5 h-5 text-emerald-400" />
                    Recent Broadcasts
                </h2>
                {history.length === 0 ? (
                    <p className="text-sm text-slate-400 py-6 text-center">
                        No admin broadcasts sent yet.
                    </p>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                            <thead>
                                <tr className="border-b border-slate-700 text-xs uppercase text-slate-400">
                                    <th className="pb-3 pr-4">Title & Message</th>
                                    <th className="pb-3 pr-4">Target Segment</th>
                                    <th className="pb-3 pr-4">Reach</th>
                                    <th className="pb-3">Sent At</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-700/60">
                                {history.map((row) => (
                                    <tr key={row.id} className="align-top">
                                        <td className="py-3 pr-4 max-w-xs">
                                            <p className="font-semibold text-white">{row.title}</p>
                                            <p className="text-xs text-slate-400 mt-0.5 line-clamp-2">{row.message}</p>
                                            {row.target_url && (
                                                <span className="inline-block mt-1 text-[11px] font-mono text-emerald-400">
                                                    → {row.target_url}
                                                </span>
                                            )}
                                        </td>
                                        <td className="py-3 pr-4 text-xs text-slate-300">
                                            {summarizeFilters(row.filters)}
                                        </td>
                                        <td className="py-3 pr-4 text-xs">
                                            <span className="font-bold text-white">{row.matched_users}</span>{' '}
                                            <span className="text-slate-400">users</span>
                                            <div className="text-emerald-400">{row.push_devices} push devices</div>
                                        </td>
                                        <td className="py-3 text-xs text-slate-400 whitespace-nowrap">
                                            {new Date(row.created_at).toLocaleString()}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
}
